import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SOLVED, applyAlg, applyMove, analyze, isCross, isF2L, solvedSlots, invertAlg,
  restoreFrameSequence, MOVE_PERMUTATIONS, centers } from '../data/solver/core.mjs';
import { compileCatalog, costScore, pairKey } from '../data/solver/catalog.mjs';

const solved=applyAlg(SOLVED,'x2');
const turns=['','y','y2',"y'"], aufs=['','U','U2',"U'"];
const sig=state=>pairKey(analyze(state),0).slice(2);
const canonical=state=>aufs.map(u=>sig(applyAlg(state,u))).sort()[0];
const stickers=Uint8Array.from({length:54},(_,i)=>i);
const tokens=new Map(Object.keys(MOVE_PERMUTATIONS).map(m=>[String(applyMove(stickers,m)),m]));
const remaps=new Map();

// Conjugate each move by the pending grip. This keeps F/R as the working
// slot even when the source demonstration used the back or the left slot.
function reframe(moves){
  const out=[],frame=[];
  for(const move of moves){
    if(/^[xyz]/.test(move)){frame.push(move);continue;}
    const key=[...frame,move].join(' ');
    if(!remaps.has(key))remaps.set(key,tokens.get(String(applyAlg(stickers,[...frame,move,...invertAlg(frame)]))));
    const mapped=remaps.get(key);
    if(!mapped)throw Error('Unknown conjugation '+key);
    append(out,mapped);
  }
  return out;
}
function append(out,m){
  const amount=t=>t.endsWith('2')?2:t.endsWith("'")?3:1;
  const face=t=>t.replace(/[2']/g,'');
  if(!out.length || face(out.at(-1))!==face(m)){out.push(m);return;}
  const n=(amount(out.pop())+amount(m))%4;
  if(n)out.push(face(m)+['','','2',"'"][n]);
}

function ease(moves){
  const faces=moves.map(m=>m.replace(/[2']/g,''));
  const difficult=faces.reduce((s,f)=>s+(/^[UR]$/.test(f)?0:f==='F'?.58:f==='L'?.85:/^[BD]$/.test(f)?1.8:2.1),0);
  const links=new Set(moves.slice(1).map((m,i)=>moves[i]+' '+m));
  return difficult+new Set(faces).size*1.6+links.size*.65+moves.length*.42;
}
function groups(moves){
  const sizes=[];
  for(let i=0;i<moves.length;){
    const left=moves.length-i;
    let n=left<=4?left:left===5?2:left===6?3:4;
    if(left>=6 && moves[i+1][0]==='U' && moves[i+2]===invertAlg([moves[i]])[0])n=3;
    sizes.push(n);i+=n;
  }
  return sizes;
}
const order=(a,b)=>a.score-b.score||a.ease-b.ease||a.moves.length-b.moves.length||(a.formula<b.formula?-1:a.formula>b.formula?1:0);
export function generate(source){
  const lib=compileCatalog({records:source.records.filter(r=>r.family==='F2L')},{setActive:false});
  const votes=Array.from({length:41},()=>new Map()),pool=new Map();
  function add(sequence,id){
    const moves=reframe(sequence);
    while(moves[0]?.match(/^U[2']?$/))moves.shift();
    while(moves.at(-1)?.match(/^U[2']?$/))moves.pop();
    if(!moves.length)return;
    const state=applyAlg(solved,invertAlg(moves));
    // A standard formula and its inverse setup must both keep the original grip.
    if(centers(state).join()!==centers(solved).join() || !isCross(state) || solvedSlots(state).join()!=='FL,BL,BR')return;
    const key=canonical(state);
    if(!pool.has(key))pool.set(key,new Map());
    const variants=pool.get(key);
    for(const u of (key.startsWith('4,') && key.includes('/8,')?['']:aufs)){
      const adjusted=u?[u,...moves]:moves;
      const formula=adjusted.join(' ');
      if(variants.has(formula))continue;
      const start=applyAlg(solved,invertAlg(adjusted));
      const signature=sig(start);
      // Discard a decorative prefix or suffix, even if it changes the last layer.
      let state=start,redundant=false;
      for(let j=0;j<adjusted.length-1;j++){
        state=applyMove(state,adjusted[j]);
        if(!isCross(state)||centers(state).join()!==centers(solved).join())continue;
        if(isF2L(state)||(solvedSlots(state).join()==='FL,BL,BR'&&sig(state)===signature)){redundant=true;break;}
      }
      if(redundant)continue;
      variants.set(formula,{id,formula,moves:adjusted,signature,score:costScore(adjusted),ease:ease(adjusted)});
    }
  }
  for(const r of lib.records){
    const inv=applyAlg(solved,invertAlg(r.moves));
    const yaw=turns.find(y=>!solvedSlots(applyAlg(inv,y)).includes('FR'));
    const key=canonical(applyAlg(inv,yaw));
    for(const src of r.sourceRecords){
      if(src.source?.name!=='SpeedCubeDB'||!/^F2L \d+$/.test(src.caseId))continue;
      const map=votes[Number(src.caseId.slice(4))-1];
      map.set(key,(map.get(key)||0)+1);
    }
    const normalized=[...invertAlg(yaw),...r.moves];
    add(normalized,r.id);
    // Convert wide moves into the equivalent opposite outer turn followed
    // by a regrip, then absorb the regrip into the subsequent moves.
    const outer=normalized.flatMap(move=>{
      if(!move.includes('w'))return [move];
      const opposite={R:'L',L:'R',U:'D',D:'U',F:'B',B:'F'}[move[0]]+move.slice(2);
      const rotation=restoreFrameSequence(solved,applyMove(solved,move));
      const replacement=[opposite,...rotation];
      if(String(applyAlg(stickers,replacement))!==String(applyMove(stickers,move)))throw Error(move);
      return replacement;
    });
    add(outer,r.id);
  }
  // Include familiar insertion triggers in the same ranking as the solver's
  // imported variants. Only exact cross-preserving solutions reach the pool.
  const triggers=aufs.slice(1).flatMap(u=>[['R',u,"R'"],["F'",u,'F']]);
  triggers.push(["R'",'F','R',"F'"],['F',"R'","F'",'R']);
  for(const a of triggers)for(const b of triggers)for(const u of aufs){
    const ab=[...a,...(u?[u]:[]),...b];
    add(ab,'triggers');
    for(const c of triggers.slice(0,6))for(const v of aufs)
      add([...ab,...(v?[v]:[]),...c],'triggers');
  }
  const seen=new Set();
  return votes.map((map,i)=>{
    const number=i+1,key=[...map].sort((a,b)=>b[1]-a[1])[0][0];
    if(seen.has(key))throw Error('Duplicate case '+number);
    seen.add(key);
    const variants=[...pool.get(key).values()].sort(order);
    const speed=variants[0],signature=speed.signature;
    const same=variants.filter(v=>v.signature===signature);
    const remaining=same.filter(v=>v!==speed && !/(?:S Fw|Fw S|M Rw|Rw M)/.test(v.formula.replace(/[2']/g,'')));
    const memory=[...remaining].sort((a,b)=>a.ease-b.ease||order(a,b))[0];
    const balance=remaining.filter(v=>v!==memory).sort((a,b)=>(a.score+.55*a.ease)-(b.score+.55*b.ease)||order(a,b))[0];
    if(!balance)throw Error('Missing options for '+number);
    const setup=same.map(v=>invertAlg(v.moves)).sort((a,b)=>costScore(a)-costScore(b)||ease(a)-ease(b))[0];
    const initial=applyAlg(solved,setup);
    const choices=[speed,balance,memory].map(({moves,score,formula,id})=>{
      if(!isF2L(applyAlg(initial,moves)))throw Error('Invalid solution '+number);
      return {id,formula,score,groups:groups(moves)};
    });
    return {number,signature,setup:setup.join(' '),choices};
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const source=JSON.parse(readFileSync(new URL('../data/solver/algorithm-data.json',import.meta.url)));
  const list=generate(source);
  writeFileSync(new URL('../data/lessons/f2l.json',import.meta.url),'[\n'+list.map(v=>JSON.stringify(v)).join(',\n')+'\n]\n');
  console.log('F2L lessons',list.length);
}
