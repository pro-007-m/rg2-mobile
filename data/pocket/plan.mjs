import {home,turn,solved,suggestCourse,inverse} from './engine.mjs';
import {validate2} from '../puzzles/solver-two.mjs';
import {methodNames} from './syllabus.mjs';

export function scramble(){
  let last='',seq=[];
  for(let i=0;i<11;i++){
    const choices=[...'RUF'].filter(m=>m!==last);
    last=choices[Math.floor(Math.random()*2)];
    seq.push(last+['',"'",'2'][Math.floor(Math.random()*3)]);
  }
  return seq.join(' ');
}

// Lessons and the standalone solver use the same candidates and stage order.
export async function plan2(input,{method,signal,records}){
  if(!Object.hasOwn(methodNames,method))throw Error('Выбери метод сборки.');
  const report=validate2(input);
  if(!report.valid)throw Error([...new Set(report.errors)].join(' '));
  let state=Uint32Array.from(input);
  const rows=[];
  for(let i=0;i<4&&!solved(state);i++){
    if(signal?.aborted)throw new DOMException('Отмена','AbortError');
    const decision=await suggestCourse(state,{method,signal,records});
    const entry=decision.candidates[0];
    if(!entry)throw Error('Не удалось подобрать этап.');
    rows.push({...entry,start:state});
    state=turn(state,entry.moves);
  }
  if(!solved(state))throw Error('Последний этап не завершён.');
  return {rows,moves:rows.flatMap(r=>r.moves),end:state};
}

// The orientation of a solved 2×2 is not fixed by centres. Restore that grip
// before reversing the solution, so all 24 colours match the painted net.
export function setupForPlan({end,moves,rows}){
  const same=(a,b)=>a.every((v,i)=>v===b[i]);
  for(const tip of ['','x',"x'",'x2','z',"z'"])for(const spin of ['','y',"y'",'y2']){
    const rotation=[tip,spin].filter(Boolean).join(' ');
    if(!same(turn(home,rotation),end))continue;
    const setup=[rotation,inverse(moves.join(' '))].filter(Boolean).join(' ');
    if(same(turn(home,setup),rows[0].start))return setup;
  }
  throw Error('Не удалось воспроизвести положение на виртуальном кубе.');
}
