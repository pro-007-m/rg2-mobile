// Rebuild with node tools/build-pll-lessons.mjs. Only the local, verified solver is used.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SOLVED, applyAlg, applyMove, invertAlg, analyze, isSolved, centers,
  restoreFrameSequence, MOVE_PERMUTATIONS } from '../data/solver/core.mjs';
import { compileCatalog, matchPLL, moveMetrics, pllKey } from '../data/solver/catalog.mjs';

const read = file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const base=applyAlg(SOLVED,'x2');
const turns=['','y','y2',"y'"],aufs=['','U','U2',"U'"];
const labels=Uint8Array.from({length:54},(_,i)=>i);
const tokens=new Map(Object.keys(MOVE_PERMUTATIONS).map(m=>[applyMove(labels,m).join(),m]));
const face=move=>move.replace(/['2]/g,'');
const amount=t=>t.endsWith('2')?2:t.endsWith("'")?3:1;
const rotation=t=>/^[xyz]/.test(t);
const remaps=new Map(), wideMoves=new Map();
const key=state=>pllKey(analyze(state));
const order=(a,b)=>a.score-b.score||a.ease-b.ease||a.moves.length-b.moves.length||
  (a.formula<b.formula?-1:a.formula>b.formula?1:0);

// Trace actual corners and edges, independent of the alignment used in a source
// formula. Prefer showing exactly the cycles conventionally drawn on each case.
function views(record,code){
  const inv=applyAlg(base,invertAlg(record.moves)),states=new Map();
  const want=code.startsWith('A')?'30':code==='E'?'40':code.startsWith('U')?'03':
    code==='Z'||code==='H'?'04':code.startsWith('G')?'33':'22';
  const moved=perm=>Array.from(perm.slice(0,4)).filter((v,i)=>v!==i).length;
  for(const y of turns){
    const rotated=applyAlg(inv,y);
    const recolor=new Map(centers(rotated).map((value,i)=>[value,base[9*i+4]]));
    const fixed=rotated.map(value=>recolor.get(value));
    for(const u of aufs){
      const state=applyAlg(fixed,u);
      const {cp,ep}=analyze(state);
      if(String(moved(cp))+moved(ep)===want)states.set(key(state),state);
    }
  }
  if(!states.size)throw Error('Missing canonical view for '+code);
  return [...states.values()];
}

function append(moves,t){
  if(!moves.length||face(t)!==face(moves.at(-1))){moves.push(t);return;}
  const n=(amount(moves.pop())+amount(t))%4;
  if(n)moves.push(face(t)+['','','2',"'"][n]);
}

function outer(move){
  if(!move.includes('w'))return [move];
  if(!wideMoves.has(move)){
    const opposite={R:'L',L:'R',U:'D',D:'U',F:'B',B:'F'}[move[0]]+move.slice(2);
    const result=[opposite,...restoreFrameSequence(base,applyMove(base,move))];
    if(applyAlg(labels,result).join()!==applyMove(labels,move).join())throw Error('Bad wide turn '+move);
    wideMoves.set(move,result);
  }
  return wideMoves.get(move);
}

// Rewrite algorithm with any regrips absorbed into subsequent moves. Compare
// conjugations on all 54 distinct stickers, not merely on a solved cube.
function reframe(sequence){
  const frame=[],moves=[];
  for(const m of sequence){
    if(rotation(m)){append(frame,m);continue;}
    if(!frame.length){append(moves,m);continue;}
    const tag=frame.join(' ')+' '+m;
    if(!remaps.has(tag))remaps.set(tag,tokens.get(applyAlg(labels,[...frame,m,...invertAlg(frame)]).join()));
    append(moves,remaps.get(tag));
  }
  if(frame.length && centers(applyAlg(base,frame)).join()!==centers(base).join())return null;
  return moves;
}

const triggers=new Set(["R U R' U'","R U' R' U","R' U' R U","U R U' R'","U' R' U R",
  "R' F R F'","F R' F' R","L' U' L U","L' U L U'","R U R'","R U' R'","R U2 R'",
  "R' U R","R' U' R","R' U2 R","R' D' R","R' D R","R D R'","R D' R'",
  "F' U F","F' U' F","F R F'","F R' F'","M2 U M2","M2 U' M2","M' U2 M","M U2 M'"]);

// Split along familiar triggers rather than at arbitrary fixed intervals.
function chunks(moves){
  const best=[{value:0,groups:[]}];
  for(let i=1;i<=moves.length;i++){
    let max=-Infinity;
    for(let n=1;n<=Math.min(i,5);n++){
      const tag=moves.slice(i-n,i).join(' ');
      const weight=triggers.has(tag)?n*1.1:[0,-2,-.55,.35,.55,.18][n];
      const v=best[i-n].value+weight;
      if(v>max){best[i]={value:v,groups:[...best[i-n].groups,n]};max=v;}
    }
  }
  return best.at(-1);
}

function rate(moves,id){
  const faces=moves.map(face),{score}=moveMetrics(moves),{groups,value}=chunks(moves);
  const penalty=faces.reduce((s,f)=>s+({U:0,R:0,Rw:.22,F:.46,M:.56,L:.64,Uw:.78,D:1.5,B:2.6,S:1.8,E:2.2}[f]??1.25),0);
  const links=new Set(moves.slice(1).map((m,i)=>moves[i]+' '+m));
  const sliceOnly=faces.every(f=>f==='U'||f==='M');
  const familiar=[
    "R U R' U' R' F R2 U' R' U' R U R' F'",
    "R U R' F' R U R' U' R' F R2 U' R' U'",
    "F R U' R' U' R U R' F' R U R' U' R' F R F'",
    "R2 U2 R U2 R2 U2 R2 U2 R U2 R2"
  ].includes(moves.join(' '));
  // A repeated trigger helps memory, but it should not make a 25-turn trick
  // outrank a short familiar insertion. Two-generator M/U gets a grip bonus.
  const ease=penalty+new Set(faces).size*2+moves.length*.55+links.size*.42-value*.23+
    Math.max(0,moves.length-17)*1.6-(sliceOnly?3:0)-(familiar?7:0);
  return {id,moves,formula:moves.join(' '),score,ease,groups};
}

function select(state,catalog){
  const variants=new Map();
  function add(moves,id){
    if(!moves||moves.length<3||variants.has(moves.join(' ')))return;
    if(moves.some(rotation))return;
    variants.set(moves.join(' '),rate(moves,id));
  }
  for(const m of matchPLL(state,{catalog})){
    add(reframe(m.moves),m.recordId);
    if(m.wide)add(reframe(m.moves.flatMap(outer)),m.recordId);
  }
  const [speed,...rest]=[...variants.values()].sort(order);
  const [memory]=[...rest].sort((a,b)=>a.ease-b.ease||order(a,b));
  const balance=rest.filter(c=>c!==memory).sort((a,b)=>a.score+.55*a.ease-(b.score+.55*b.ease)||order(a,b))[0];
  if(!balance)throw Error('Missing PLL variant '+key(state));
  const setup=[speed,...rest].map(c=>rate(invertAlg(c.moves),c.id)).sort(order)[0].formula;
  const choices=[speed,balance,memory];
  for(const c of choices){
    if(!isSolved(applyAlg(state,c.moves))||applyAlg(state,c.moves).join()!==base.join())throw Error('Bad formula '+c.formula);
  }
  if(applyAlg(base,setup).join()!==state.join())throw Error('Bad setup '+setup);
  return {setup,choices,effort:memory.ease+balance.ease*.7+speed.ease*.4};
}

export function buildPllLessons(source=read('solver/algorithm-data.json'),library=read('catalog.json')){
  const originals=library.phases.find(p=>p.id==='PLL').items;
  const records=source.records.filter(r=>r.family==='PLL');
  const catalog=compileCatalog({records},{setActive:false});
  const seen=new Set();
  const result=originals.map(({title,id},index)=>{
    const code=title.match(/\(([A-Z][a-d]?)-Perm\)/)?.[1];
    if(!code||seen.has(code))throw Error('Unrecognised PLL '+title);
    seen.add(code);
    const record=catalog.records.find(r=>r.sourceRecords.some(s=>s.caseId===code&&s.source?.name==='SpeedCubeDB'));
    const options=views(record,code).map(state=>select(state,catalog));
    const [best]=options.sort((a,b)=>a.choices[0].score-b.choices[0].score||a.effort-b.effort||order(a.choices[0],b.choices[0]));
    const choices=best.choices.map(({id,formula,score,groups})=>({id,formula,score,groups}));
    return {number:index+1,id,code,setup:best.setup,choices};
  });
  if(seen.size!==21)throw Error('Incomplete PLL catalogue');
  return result;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const list=buildPllLessons();
  writeFileSync(new URL('../data/lessons/pll.json',import.meta.url),'[\n'+list.map(record=>JSON.stringify(record)).join(',\n')+'\n]\n');
  console.log('Verified PLL lessons',list.length);
}
