import {applyAlg,parseAlg,isSolved,solvedState,invertAlg,formatAlg,getPermutation} from '../puzzles/core.mjs';
import {isFirstSide2,isOriented2,suggest2,validate2,ORTEGA_OLL} from '../puzzles/solver-two.mjs';

// White down, yellow up, blue front and red right. Corners are ordered as in validate2.
export const home=applyAlg(solvedState(2),2,'x2');
export const turn=(s,m)=>applyAlg(s,2,m);
export const inverse=m=>formatAlg(invertAlg(m,2),2);
export const tokens=m=>parseAlg(m,2).map(x=>x.token);
export const auf=['','U','U2',"U'"];
export const grips=['','y','y2',"y'"];
export const corners=[[3,4,9],[2,8,17],[0,16,21],[1,20,5],[13,11,6],[12,19,10],[14,23,18],[15,7,22]];
export const solved=s=>isSolved(s,2);
export const layer=(s,color=0)=>isFirstSide2(s,color)&&[6,10,18,22].every(i=>s[i]===s[i+1]);
export const checkGoal=(s,goal,c=0)=>goal==='face'?isFirstSide2(s,c):goal==='layer'?layer(s,c):
  goal==='oll'?isOriented2(s,c)&&layer(s,c):goal==='orient'?isOriented2(s,c):solved(s);
export function maskFor(s,goal){
  if(goal==='face')return Array.from(s,c=>c===0);
  if(goal==='layer')return Array.from(s,(_,i)=>corners.find(set=>set.includes(i)).some(k=>s[k]===0));
  if(goal==='oll'||goal==='orient')return Array.from(s,c=>c===3||c===0);
}
export function normalize(raw){
  if(typeof raw!=='string'||raw.length>480)throw new Error('Формула слишком длинная.');
  const moves=tokens(raw.trim());
  if(!moves.length||moves.length>100)throw new Error('Введите от 1 до 100 ходов.');
  return moves.join(' ');
}
export function checkPersonal(record,raw,grip=''){
  if(!grips.includes(grip))throw new Error('Неизвестный хват.');
  const formula=normalize(raw),start=turn(turn(home,record.setup),grip);
  if(!checkGoal(turn(start,formula),record.goal))throw new Error('Цель урока не достигнута. Проверьте начальный хват и последние ходы.');
  return {formula,grip};
}
export function compact(seq){
  const out=[];
  for(const token of tokens(seq)){
    const last=out.at(-1),v=t=>t.endsWith('2')?2:t.endsWith("'")?3:1;
    if(last?.[0]===token[0]){
      const n=(v(last)+v(token))%4;
      out.pop();if(n)out.push(token[0]+['','','2',"'"][n]);
    }else out.push(token);
  }
  return out.join(' ');
}

// A corner's downward sticker position and its two other colours identify it uniquely.
// Four 5-bit indices encode the ordered lower layer. Ignore its global yaw.
const labels=Array.from('RUFLBD',face=>['',"'",'2'].map(s=>face+s)).flat();
const perms=labels.map(m=>{
  const result=new Uint8Array(24);
  getPermutation(2,m).forEach((source,target)=>result[source]=target);
  return result;
});
function encode(s,color){
  let key=0;
  const found=[];
  for(const set of corners){
    const i=set.find(i=>s[i]===color);
    if(i!==undefined)found.push([set.reduce((bits,j)=>bits|(1<<s[j]),0),i]);
  }
  if(found.length!==4)throw new Error('Не найдено четыре угла одного цвета.');
  found.sort((a,b)=>a[0]-b[0]).forEach(([,i],pos)=>key|=i<<(5*pos));
  return key;
}
const next=(key,p)=>p[key&31]|(p[(key>>5)&31]<<5)|(p[(key>>10)&31]<<10)|(p[key>>15]<<15);
let cache;
function table(){
  if(cache)return cache;
  const queue=new Uint32Array(136080),dist=new Uint8Array(1<<20).fill(255);
  let length=0;
  for(const y of grips){const key=encode(turn(home,y),0);dist[key]=0;queue[length++]=key;}
  for(let head=0;head<length;head++){
    const current=queue[head];
    for(const p of perms){
      const k=next(current,p);
      if(dist[k]!==255)continue;
      queue[length++]=k;dist[k]=dist[current]+1;
    }
  }
  if(length!==136080)throw new Error('Таблица первого слоя неполна.');
  return cache=dist;
}
export function firstLayers(s,color=0,limit=6,extra=0){
  // Re-label the requested colour to white by a rigid rotation of the colour scheme.
  const goal=solvedState(2);
  const orient=['x2','z','x',"","z'","x'"].map(a=>turn(goal,a)).find(v=>v[12]===color);
  const remap=Array(6);
  for(let i=0;i<6;i++)remap[orient[i*4]]=home[i*4];
  const initial=encode(s.map(c=>remap[c]),0),dist=table(),solutions=[];
  if(dist[initial]===255)throw new Error('Неверная позиция первого слоя.');
  function search(key,path,budget,prev){
    if(dist[key]>budget||solutions.length>=limit)return;
    if(!dist[key]){if(!budget)solutions.push(path.join(' '));return;}
    for(let i=0;i<18;i++){
      const label=labels[i];
      if(label[0]===prev)continue;
      const k=next(key,perms[i]);
      if(k===key||dist[k]>=budget)continue;
      search(k,[...path,label],budget-1,label[0]);
    }
  }
  for(let d=0;d<=extra&&solutions.length<limit;d++)search(initial,[],dist[initial]+d,'');
  return solutions;
}

export const sune=ORTEGA_OLL[0].alg;
export const swap="R U R' U' R' F R2 U' R' U' R U R' F'";
export function repeated(state,alg,goal,color=0){
  const queue=[[state,[]]],visited=new Set();
  for(let i=0;i<queue.length;i++){
    const [s,seq]=queue[i],key=s.join('');
    if(visited.has(key))continue;
    visited.add(key);
    if(goal==='solved'){
      for(const u of auf)if(solved(turn(s,u)))return [...seq,u].filter(Boolean).join(' ');
    }else if(checkGoal(s,goal,color))return seq.join(' ');
    for(const u of auf)queue.push([turn(s,[u,alg]),[...seq,u,alg].filter(Boolean)]);
  }
  throw new Error('Не удалось выбрать поворот U.');
}

export async function suggestCourse(state,{method='ortega',crossColor=0,records,signal}={}){
  if(signal?.aborted)throw new DOMException('Отмена','AbortError');
  if(!validate2(state).valid)throw new Error('Проверьте положение углов.');
  if(solved(state))return {stage:'DONE',candidates:[]};
  const beginner=method==='beginner',eg=method==='eg';
  const faceOnly=eg||method==='ortega';
  function result(stage,title,goal,algs,link){
    const candidates=[...new Set(algs)].map(alg=>{
      const moves=tokens(alg),after=turn(state,moves);
      if(!moves.length||!checkGoal(after,goal,crossColor))throw new Error('Ошибка проверки этапа '+title);
      return {id:stage+'-'+moves.join('_'),title,stage,moves,htm:moves.length,method,state:after,lessonId:link};
    });
    return {stage,title,method,candidates,coverage:{complete:true,message:'Каждый вариант проверен на текущей позиции.'}};
  }
  if(!faceOnly&&!layer(state,crossColor)){
    return result('FIRST_LAYER','Первый слой','layer',firstLayers(Uint32Array.from(state),crossColor),beginner?'BEGIN_2X2-0':'ADVANCED_2X2-1');
  }
  if(method==='ortega'||(eg&&!isFirstSide2(state,crossColor))){
    const decision=suggest2(state,{crossColor,signal});
    for(const c of decision.candidates){
      c.lessonId=decision.stage==='D_FACE'?'ORTEGA-0':decision.stage==='OLL'?'P2_ORT_OLL-'+ORTEGA_OLL.findIndex(x=>x.caseId===c.caseId):'ORTEGA-2';
      if(eg)c.title=decision.title='Первая сторона · EG';
    }
    return decision;
  }
  if(beginner){
    const oll=!isOriented2(state,crossColor);
    return result(oll?'ORIENT':'SWAP',oll?'Разворот углов':'Расстановка углов',oll?'oll':'solved',
      [repeated(state,oll?sune:swap,oll?'oll':'solved',crossColor)],oll?'BEGIN_2X2-2':'BEGIN_2X2-1');
  }
  if(method==='lbl'&&!isOriented2(state,crossColor)){
    for(const [i,row] of ORTEGA_OLL.entries())for(const u of auf){
      const alg=compact([u,row.alg]);
      if(checkGoal(turn(state,alg),'oll',crossColor))return result('ORIENT','OLL · '+row.caseId,'oll',[alg],'P2_LBL_OLL-'+i);
    }
    throw new Error('Не удалось определить ориентацию.');
  }
  const {recognize2}=await import('./recognize.mjs');
  records??=await fetch(new URL('./advanced.json',import.meta.url)).then(r=>r.json());
  const found=recognize2(Uint32Array.from(state),records);
  if(!found)throw new Error('Проверьте нижнюю сторону.');
  const {record,algorithms}=found;
  const pll=method==='lbl'&&record;
  return result('LAST_2',pll?'PLL · '+(record.number===1?'Диагональ':'Соседние углы'):record?.title||'Совмещение слоёв',
    'solved',algorithms,pll?'P2_LBL_PLL-'+(record.number-1):record?.id);
}
