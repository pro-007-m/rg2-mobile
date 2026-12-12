/* Run with Node from the desktop repo. No downloads or changes to the source catalogue. */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SOLVED, applyAlg, applyMove, invertAlg, isOLL, validate, centers } from '../data/solver/core.mjs';
import { compileCatalog, moveMetrics } from '../data/solver/catalog.mjs';
import { snowflakeChoices } from '../data/lessons/snowflake-case.mjs';

// 1-based position in the old course -> common OLL number. Matched by the 21 stickers
// of the old diagrams, including the side bars. Several old texts mix mirror cases.
const numbers = [20,17,1,2,3,4,18,19,57,28,53,48,47,54,50,49,8,7,12,11,44,43,32,31,41,42,30,29,6,5,37,35,38,36,9,10,45,33,40,39,46,34,16,15,14,13,56,51,55,52,21,22,27,26,24,25,23];
const ordered = Uint8Array.from({ length: 54 }, (_, i)=>i);
const start = applyAlg(SOLVED,'x2');
const turns = ['R','L','U','D','B','F','Rw','Lw','Uw','Dw','Bw','Fw','M','S','E'].flatMap(face=>[face,face+"'",face+'2']);
const names = new Map(turns.map(t=>[applyMove(ordered,t).join(), t]));
const base = t=>t.replace(/[2']/g,'');
const mask = s=>[...s.slice(0,9),...s.slice(9,12),...s.slice(18,21),...s.slice(36,39),...s.slice(45,48)].map(c=>+(c===s[4])).join('');
const mapped = new Map();
function aroundY(token, spin) {
  const key = spin+token;
  if (!mapped.has(key)) {
    const frame = ['','y','y2',"y'"][spin];
    mapped.set(key,names.get(applyAlg(ordered,[...frame?[frame]:[],token,...invertAlg(frame)]).join()));
  }
  return mapped.get(key);
}
// Re-express a solver entry in one fixed grip. A leading U is a choice of view,
// a trailing U only aligns PLL. Reject algorithms which would rotate the centres.
function fixedMoves(moves) {
  let spin=0;
  const result=[];
  for(const token of moves){
    if (/^[xz]/.test(token)) return null;
    if (token[0]==='y') spin=(spin+(token==="y'"?3:token==='y2'?2:1))%4;
    else result.push(aroundY(token,spin));
  }
  if(spin) return null;
  while (result[0]?.match(/^U[2']?$/)) result.shift();
  while (result.at(-1)?.match(/^U[2']?$/)) result.pop();
  if (result.some((t,i)=>i && base(t)===base(result[i-1]))) return null;
  return result;
}

const triggers = ["R U R' U'", "R U' R' U", "U R U' R'", "U' R' U R", "R' F R F'", "F R' F' R", "L' U' L U", "L' U L U'", "R' U' R U", "R U R'", "R' U' R", "R U' R'", "R' U R", "R U2 R'", "L' U' L", "L' U L", "F R F'", "F R' F'", "Rw U R'", "Rw U' R'", "Rw U2 R'", "Rw' U2 R"];
function chunks(moves) {
  const best = [{value:0, sizes:[]}];
  for(let i=1;i<=moves.length;i++){
    let max=-Infinity;
    for(let n=1;n<=Math.min(i,5);n++){
      const piece=moves.slice(i-n,i).join(' ');
      const value=best[i-n].value + (triggers.includes(piece)?n*2:[0,-2,-1,.3,.5,0][n]);
      if(value>max) { max=value; best[i]={value,sizes:[...best[i-n].sizes,n]}; }
    }
  }
  return best.at(-1);
}

function candidate(moves,id) {
  const faces=moves.map(base);
  const score=moveMetrics(moves).score;
  const groups=chunks(moves);
  const effort=faces.reduce((sum,f)=>sum+({R:0,U:0,Rw:.12,F:.42,Fw:.48,L:.7,Lw:.8,M:.85,S:1.45,E:2.4,D:1.4,Dw:2,B:2.2,Bw:2.6}[f]??1),0);
  const repeated=moves.slice(2).filter((t,i)=>moves.slice(0,i).join(' ').includes(moves.slice(i,i+3).join(' '))).length;
  const ease=effort+new Set(faces).size*1.4+moves.length*.83-groups.value*.19-Math.min(4,repeated)*.58;
  return {moves,id,score,ease,groups:groups.sizes};
}

function select(records,num) {
  const variants = new Map();
  for (const record of records) {
    const fixed=fixedMoves(record.moves);
    if (!fixed) continue;
    for(let spin=0;spin<4;spin++){
      const moves=fixed.map(t=>aroundY(t,spin));
      const key=moves.join(' ');
      if(variants.has(key)) continue;
      const state=applyAlg(start,invertAlg(moves));
      if(!validate(state).valid || centers(state).join()!==centers(start).join() || !isOLL(applyAlg(state,moves))) continue;
      variants.set(key,{...candidate(moves,record.id),mask:mask(state)});
    }
  }
  const all=[...variants.values()].sort((a,b)=>a.score-b.score || a.ease-b.ease);
  // Use one view for all three variants. Choose the fastest in each grip first,
  // then compare grips, so a tiny speed difference doesn't force a left-hand Sune.
  const sets=[];
  for(const pattern of new Set(all.map(c=>c.mask))){
    const [speed,...options]=all.filter(c=>c.mask===pattern);
    if(options.length<2)continue;
    const [easy]=options.slice().sort((a,b)=>a.ease-b.ease || a.score-b.score);
    const [middle]=options.filter(c=>c!==easy).sort((a,b)=>a.score+.48*a.ease-b.score-.48*b.ease);
    const familiar = {26:"R U2 R' U' R U' R'",27:"R U R' U R U2 R'",33:"R U R' U' R' F R F'",45:"F R U R' U' F'"};
    const classic=[speed,...options].some(c=>c.moves.join(' ')===familiar[num]);
    const cost=speed.score+.06*speed.ease+.12*middle.score+.13*middle.ease+.19*easy.ease+
      Math.max(0,easy.moves.length-16)*.8-(classic?10:0);
    sets.push({cost,plans:[speed,middle,easy]});
  }
  if(!sets.length)throw Error('Missing direct solutions for OLL '+num);
  return sets.sort((a,b)=>a.cost-b.cost)[0].plans;
}

export function buildLessons(data){
  const catalog=compileCatalog({records:data.records.filter(r=>r.family==='OLL' && /^OLL \d+$/.test(r.caseId))});
  return Array.from({length:57},(_,i)=>{
    const number=i+1;
    const records=catalog.records.filter(r=>r.caseId==='OLL '+number);
    const choices=number===20?snowflakeChoices(data):select(records,number);
    const state=number===20?choices[0].frames[0]:applyAlg(start,invertAlg(choices[1].moves));
    if(!choices.every(c=>isOLL(applyAlg(state,c.moves)))) throw Error('Incompatible grip '+number);
    const pattern=mask(state);
    if(!['','U','U2',"U'"].some(u=>mask(applyAlg(records[0].inverseState,u))===pattern))throw Error('Wrong case '+number);
    return {number,id:'OLL-'+numbers.indexOf(number),pattern,choices:choices.map(({id,moves,groups})=>({id,formula:moves.join(' '),groups}))};
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const data=JSON.parse(readFileSync(new URL('../data/solver/algorithm-data.json',import.meta.url)));
  const lessons=buildLessons(data);
  writeFileSync(new URL('../data/lessons/oll.json',import.meta.url),'[\n'+lessons.map(row=>JSON.stringify(row)).join(',\n')+'\n]\n');
  console.log(lessons.length+' OLL lessons verified');
}
