import { scene, reaches } from './workshop.mjs';
import {
  SOLVED, CORNER_FACELETS, EDGE_FACELETS, parseAlg, applyAlg, applyMove,
  isF2L, isOLL, isCross, isSolved, solvedSlots, restoreFrameSequence
} from '../solver/core.mjs';
import { pairPattern, preservesPairs } from './f2l.mjs';
import { pllPattern } from './pll.mjs';
import { collPattern, isCOLL } from './coll.mjs';
import { marks } from './oll.mjs';

const stickers=Uint8Array.from({length:54},(_,i)=>i);
const view=[0,1,2,3,4,5,6,7,8,9,10,11,18,19,20,36,37,38,45,46,47];
const names=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const colors=['#fafafa','#f52a32','#00cb62','#ffe600','#ff7900','#1767ed'];

export function startingViews(setup) {
  return ['','y','y2',"y'"].map(rotation=>{
    const state=applyAlg(setup.frames.at(-1),rotation);
    const front=names[state[22]],right=names[state[13]];
    const pattern=setup.goal?scene(state,setup):setup.family==='COLL'?collPattern(state):setup.family==='PLL'?pllPattern(state):
      setup.family==='F2L'?pairPattern(state):view.map(i=>Number(state[i]===state[4])).join('');
    const label=rotation?marks(rotation):'Без поворота';
    const instruction=rotation
      ? `После подготовки поверни весь куб ${marks(rotation)}. Спереди ${front} центр, справа ${right}.`
      : 'Начни сразу после подготовки. Синий центр спереди, красный справа.';
    return {state,pattern,rotation,label,front,right,color:colors[state[22]],instruction,family:setup.family,goal:setup.goal,setup:setup.moves};
  });
}

function permutations(xs){
  if(!xs.length)return [[]];
  return xs.flatMap(x=>permutations(xs.filter(y=>y!==x)).map(rest=>[x,...rest]));
}
const parity=sequence=>sequence.reduce((n,x,i)=>n+sequence.slice(0,i).filter(y=>y>x).length,0)%2;
const permutations4=permutations([0,1,2,3]);
const pairs=permutations4.flatMap(cp=>permutations4.filter(ep=>parity(cp)===parity(ep)).map(ep=>[cp,ep]));

// Each cubie permutation uses the selected sticker orientation. Equal parity
// leaves 24 × 12 legal last layers. Compute the move permutation only once.
function allLastLayers(grip,moves) {
  const solved=applyAlg(SOLVED,'x2 '+grip.rotation);
  const map=applyAlg(stickers,moves);
  const cube=solved.slice(),result=solved.slice();
  const orientations=[CORNER_FACELETS,EDGE_FACELETS].map(tiles=>
    tiles.slice(0,4).map(facelets=>facelets.findIndex(i=>grip.state[i]===solved[4])));
  for(const [cp,ep] of pairs){
    for(const [kind,tiles,permutation] of [[0,CORNER_FACELETS,cp],[1,EDGE_FACELETS,ep]]){
      for(let pos=0;pos<4;pos++){
        const dest=tiles[pos],from=tiles[permutation[pos]],offset=orientations[kind][pos];
        for(let i=0;i<dest.length;i++)cube[dest[(i+offset)%dest.length]]=solved[from[i]];
      }
    }
    for(let i=0;i<54;i++)result[i]=cube[map[i]];
    if(!isOLL(result))return false;
  }
  return true;
}

function checkGrip(grip,moves){
  const final=applyAlg(grip.state,moves);
  const restore=restoreFrameSequence(final,grip.state);
  const aligned=applyAlg(final,restore);
  if(grip.goal){
    const original=applyAlg(aligned,grip.rotation?grip.rotation==='y2'?'y2':grip.rotation==='y'?"y'":'y':'');
    return {ok:reaches(original,grip.goal),restore,error:'Цель упражнения не достигнута. Проверьте хват и сравните результат с контрольной схемой.'};
  }
  if(grip.family==='PLL'||grip.family==='COLL'){
    const coll=grip.family==='COLL',complete=coll?isCOLL:isSolved;
    if(complete(aligned))return {ok:true,restore};
    // Test the final AUF on the original U face even when the algorithm
    // ends in an x or z regrip. Never add a move without explicit consent.
    const auf=['U',"U'",'U2'].find(move=>complete(applyMove(aligned,move)));
    if(auf){
      const finish=final[4]===grip.state[4]?[auf]:[...restore,auf];
      const hint=coll?'Осталось совместить углы с центрами.':'Осталось совместить верхний слой с центрами.';
      return {ok:false,finish,error:hint+' Добавь '+finish.map(marks).join(' ')+'.'};
    }
    return {ok:false,error:!isF2L(aligned)?'Формула нарушает первые два слоя. Проверь ходы.':
      !isOLL(aligned)?'Нарушена ориентация верхнего слоя. Проверь ходы.':
      coll?'Углы стоят не на своих местах. Проверь случай COLL и начальный хват.':
      'Верхний слой остался перемешанным. Проверь случай PLL и начальный хват.'};
  }
  if(grip.family==='F2L'){
    const keep=solvedSlots(grip.state).every(slot=>solvedSlots(aligned).includes(slot));
    const ok=isF2L(aligned)&&preservesPairs(grip.setup,grip.rotation,[...moves,...restore]);
    const error=!isCross(aligned)?'Нарушен белый крест. Проверь повороты нижнего слоя.':
      !keep?'Разобрана другая пара F2L. Проверь, какой слот используешь.':
      'Сине-красная пара не встала в свой слот. Проверь положение угла и ребра.';
    return {restore,ok,error};
  }
  return {restore,f2l:isF2L(aligned),ok:isOLL(aligned)};
}

export function checkPersonal(views,raw,rotation) {
  const grip=views.find(view=>view.rotation===rotation);
  if(!grip)return {error:'Выбери положение куба.'};
  if(typeof raw!=='string' || raw.length>1500)return {error:'Проверь длину записи.'};
  let moves;
  try {
    moves=parseAlg(raw.replace(/([)\]])\s*[×*x]\s*(\d+)/g,'$1$2'));
  } catch(error) {
    return {error:'Проверь запись. '+error.message};
  }
  if(!moves.length)return {error:'Введи ходы алгоритма.'};
  if(moves.length>150)return {error:'Слишком длинная формула. После раскрытия скобок допускается до 150 ходов.'};
  const {ok,restore,f2l,error,finish}=checkGrip(grip,moves);
  if(!ok){
    const matches=views.filter(v=>v!==grip && checkGrip(v,moves).ok);
    if(finish)return {error,finish,matches};
    if(matches.length)return {error:'Формула подходит для другого положения. Выбери подходящую схему.',matches};
    if(error)return {error};
    return {error:f2l?'Первые два слоя целы, но жёлтая сторона не собрана. Проверь случай OLL и ходы.':
      'Формула нарушает первые два слоя. Проверь ходы и направление поворотов.'};
  }
  if((grip.family??'OLL')==='OLL'&&!allLastLayers(grip,[...moves,...restore]))return {error:'Формула работает не при всех перестановках этого OLL.'};
  const frames=[grip.state];
  for(const move of moves)frames.push(applyMove(frames.at(-1),move));
  const groups=[];
  for(let i=0;i<moves.length;i+=4)groups.push(Math.min(4,moves.length-i));
  const key='personal:'+rotation+':'+moves.join(' ');
  return {plan:{
    key:'personal',resultKey:key,title:'Личный',moves,groups,frames,view:grip,
    source:{raw:raw.trim(),rotation},restore,
    explanation:grip.instruction,
    grip:grip.instruction+' Поворот для выбора хвата выполняй до запуска таймера.'
  }};
}

export const planKey=plan=>plan.resultKey??plan.moves.join(' ');
