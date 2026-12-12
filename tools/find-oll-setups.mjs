/**
 * Offline meet-in-the-middle search for the minimum execution score of a setup.
 * Run after building the OLL catalogue. No changes to the solver or its database.
 * The two fronts only have to agree on the first two layers and the centres:
 * the four U corners and edges can end up in ANY permutation.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { SOLVED, applyAlg, applyMove, invertAlg, isF2L, centers, CORNER_FACELETS, EDGE_FACELETS, CENTER_INDICES } from '../data/solver/core.mjs';
import { moveMetrics } from '../data/solver/catalog.mjs';

const lessons=JSON.parse(readFileSync(new URL('../data/lessons/oll.json',import.meta.url)));
const solved=applyAlg(SOLVED,'x2');
const unique=Uint8Array.from({length:54},(_,i)=>i);
const targets=new Map(lessons.map(l=>[l.pattern,l.number]));
const best=lessons.map(l=>invertAlg(l.choices[0].formula));
const scores=best.map(m=>moveMetrics(m).score);
const threshold=Math.ceil((Math.max(...scores)+.0001)*500000);
if(threshold>6900000)throw Error('Recheck the suffix memory budget');
const tokens='R U F L D B Rw Uw Fw Lw Dw Bw S M E'.split(' ').flatMap(t=>[t,t+"'",t+'2']);
const axes=tokens.map(t=>['RLM','UDE','FBS'].findIndex(v=>v.includes(t[0])));
const inverse=tokens.map(t=>tokens.indexOf(invertAlg([t])[0]));
// Retain the solver's unrounded weights, including its initial-turn exception.
// All repeated turns on one layer reduce to a single turn (or the identity).
const initialWeight=tokens.map(t=>Math.round(moveMetrics(Array(100).fill(t)).score*10000));
const weight=initialWeight.map((w,i)=>w+(/[BLD]/.test(tokens[i][0])?70000:0));

// Within each parallel block the layers commute. Keep only the cheapest spelling
// of each of the 64 transformations, separately for the very first block.
function blocks(first) {
  const paths=[];
  for(let axis=0;axis<3;axis++){
    const costs=new Map(),queue=[{position:unique,cost:0,path:[]}];
    while(queue.length){
      queue.sort((a,b)=>b.cost-a.cost);
      const {position,cost,path}=queue.pop(),key=position.join(',');
      if(costs.has(key))continue;
      costs.set(key,cost);
      if(path.length)paths.push(path);
      for(let i=0;i<tokens.length;i++)if(axes[i]===axis)
        queue.push({position:applyMove(position,tokens[i]),cost:cost+(first&&!path.length?initialWeight:weight)[i],path:[...path,i]});
    }
    if(costs.size!==64 || Math.max(...costs.values())>=threshold)throw Error('Unexpected parallel block');
  }
  return paths;
}
const regular=blocks(false);
function trie(reverse){
  const tree=[{axis:-1,children:new Map()}];
  const add=paths=>{
    for(const path of paths){
      let node=0;
      for(const i of path){
        const children=tree[node].children;
        if(!children.has(i))children.set(i,tree.push({axis:axes[i],children:new Map()})-1);
        node=children.get(i);
      }
    }
  };
  add(reverse?regular.map(path=>path.slice().reverse()):regular);
  const normal=tree[0].children;
  if(!reverse){
    tree[0].children=new Map();
    add(blocks(true));
  }
  return tree.map(({axis,children},node)=>{
    const moves=Array.from(children);
    if(node)for(const [i,target] of normal)if(axes[i]!==axis)moves.push([i,target]);
    return moves.map(([i,next])=>({token:i+1,next,cost:(node||reverse?weight:initialWeight)[i],table:tables[reverse?inverse[i]:i]}))
      .sort((a,b)=>a.cost-b.cost);
  });
}

// A single marked sticker identifies the position AND twist/flip of each cubie.
// Each word stores three sticker positions. The centres of U and R fix the frame.
const corners=CORNER_FACELETS.flat(),edges=EDGE_FACELETS.flat(),cs=[...CENTER_INDICES];
const pack=(a,b,c)=>a+(b<<5)+(c<<10);
const root=[pack(12,15,18),pack(8,10,12),pack(14,16,18),pack(21,20,22),pack(0,1,0)];
const tables=tokens.map((_,i)=>{
  const dest=applyMove(unique,tokens[inverse[i]]);
  function triple(a,b=a,c=b){
    const map=domain=>domain.map(x=>domain.indexOf(dest[x]));
    const A=map(a),B=map(b),C=map(c);
    const table=new Uint16Array(32768);
    for(let x=0;x<A.length;x++)for(let y=0;y<B.length;y++)for(let z=0;z<C.length;z++)
      table[pack(x,y,z)]=pack(A[x],B[y],C[z]);
    return table;
  }
  return {c:triple(corners),e:triple(edges),mix:triple(corners,edges),frame:triple(cs)};
});
const forward=trie(false),backward=trie(true);
function hash(a,b,c,d,e){
  return Math.imul(a,0x651addad)^Math.imul(b,0x971f649d)^Math.imul(c,0xd78f7adf)^Math.imul(d,0x1b873593)^Math.imul(e,0x85ebca6b);
}
function count(node,budget){
  let n=1;
  for(const entry of backward[node]){
    if(entry.cost>budget)break;
    n+=count(entry.next,budget-entry.cost);
  }
  return n;
}
const size=count(0,threshold);
const buckets=new Int32Array(2**Math.ceil(Math.log2(size)));
const fingerprints=new Int32Array(size+1),links=new Int32Array(size+1);
const paths=new Float64Array(size+1),costs=new Int32Array(size+1);
let at=0,probes=0,checked=0;
function insert(node,budget,path,a,b,c,d,e){
  const h=hash(a,b,c,d,e),slot=h&(buckets.length-1);
  links[++at]=buckets[slot];buckets[slot]=at;
  paths[at]=path;fingerprints[at]=h;costs[at]=threshold-budget;
  for(const entry of backward[node]){
    if(entry.cost>budget)break;
    const t=entry.table;
    insert(entry.next,budget-entry.cost,path*46+entry.token,t.c[a],t.e[b],t.e[c],t.mix[d],t.frame[e]);
  }
}
function unpack(path){
  const moves=[];
  while(path){moves.push(tokens[path%46-1]);path=Math.floor(path/46);}
  return moves;
}
// Avoid replaying millions of matches which either cancel or lead to another
// grip. Trace the nine yellow stickers before verifying the complete cube.
const locations=[0,1,2,3,4,5,6,7,8,9,10,11,18,19,20,36,37,38,45,46,47];
const bits=Uint32Array.from(unique,i=>locations.includes(i)?1<<(20-locations.indexOf(i)):0);
const targetIndex=new Uint8Array(1<<21);
for(const [mask,id] of targets)targetIndex[parseInt(mask,2)]=id;
const dest=tokens.map((_,i)=>applyMove(unique,tokens[inverse[i]]));
const buffer=new Uint8Array(20);
function verify(prefix,suffix){
  let left=9,right=9;
  for(let p=prefix;p;p=Math.floor(p/46))buffer[--left]=p%46-1;
  for(let p=suffix;p;p=Math.floor(p/46))buffer[right++]=p%46-1;
  let pattern=0;
  for(let i=0;i<9;i++){
    let pos=i;
    for(let k=left;k<right;k++)pos=dest[buffer[k]][pos];
    pattern|=bits[pos];
  }
  if(!targetIndex[pattern])return;
  const moves=unpack(prefix).reverse().concat(unpack(suffix));
  const state=applyAlg(solved,moves);
  if(!isF2L(state)||centers(state).join()!==centers(solved).join())return;
  const mask=[...state.slice(0,9),...state.slice(9,12),...state.slice(18,21),...state.slice(36,39),...state.slice(45,48)].map(c=>+(c===3)).join('');
  const n=targets.get(mask)-1;
  if(!Number.isInteger(n))return;
  const score=moveMetrics(moves).score;
  if(score<scores[n] || (score===scores[n] && moves.length<best[n].length)){
    scores[n]=score;best[n]=moves;
  }
}
const base=tokens.map(t=>t.replace(/[2']/g,''));
function search(node,cost,path,a,b,c,d,e){
  for(const entry of forward[node]){
    if(!node)console.log(tokens[entry.token-1],probes,checked);
    const t=entry.table,price=cost+entry.cost;
    const A=t.c[a],B=t.e[b],C=t.e[c],D=t.mix[d],E=t.frame[e];
    const word=path*46+entry.token;
    if(price<=threshold){
      if(A===root[0]&&B===root[1]&&C===root[2]&&D===root[3]&&E===root[4])verify(word,0);
      search(entry.next,price,word,A,B,C,D,E);
      continue;
    }
    probes++;
    const h=hash(A,B,C,D,E);
    for(let j=buckets[h&(buckets.length-1)];j;j=links[j]){
      if(fingerprints[j]!==h || price+costs[j]>2*threshold)continue;
      if(base[entry.token-1]===base[paths[j]%46-1])continue;
      checked++;
      verify(word,paths[j]); // full 54-sticker simulation also rejects hash collisions
    }
  }
}

console.log({threshold,size});
insert(0,threshold,0,...root);
console.log('Suffixes indexed',at);
search(0,0,0,...root);
const result=best.map((moves,i)=>({number:i+1,pattern:lessons[i].pattern,formula:moves.join(' '),score:scores[i]}));
console.log({probes,checked,improved:result.filter((r,i)=>r.score<moveMetrics(invertAlg(lessons[i].choices[0].formula)).score).length});
writeFileSync(new URL('../data/lessons/setups.mjs',import.meta.url),'// Generated by tools/find-oll-setups.mjs\nexport const setups = [\n'+result.map(r=>JSON.stringify(r)).join(',\n')+'\n];\n');
