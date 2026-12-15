import {applyAlg,invertAlg} from '../solver/core.mjs';
import {BLIND_ALGORITHMS,validateOverride} from './core.mjs';

export const bases={west:'Запад',south:'Юг',australia:'Австралия',equator:'Экватор'};
const identity=Uint8Array.from({length:54},(_,i)=>i);
const permutation=tokens=>applyAlg(identity,tokens);
const same=(a,b)=>a.every((v,i)=>v===b[i]);

export function shortcuts(azbuka,overrides={}){
  const moves={...BLIND_ALGORITHMS};
  for(const key of Object.keys(bases)){
    if(!Object.hasOwn(overrides,key))continue;
    const candidate=validateOverride(azbuka,key,overrides[key]);
    if(candidate.valid)moves[key]=candidate.moves;
  }
  return moves;
}

// One full exchange is setup, one named algorithm, then the inverse setup.
// Check sticker IDs rather than colours so that equivalent setups also work.
export function checkExchange(step,actions){
  const at=actions.findIndex(a=>a.key);
  if(at===-1)return 'Выберите основной алгоритм одной из четырёх кнопок.';
  if(actions.slice(at+1).some(a=>a.key))return 'Для одного назначения нужен один основной алгоритм.';
  const before=actions.slice(0,at).flatMap(a=>a.tokens);
  const after=actions.slice(at+1).flatMap(a=>a.tokens);
  const algorithm=actions[at];
  const target=permutation(step.moves);
  if(!same(permutation([...before,...algorithm.tokens,...invertAlg(before)]),target)){
    if(algorithm.key!==step.key)return 'Проверьте выбор основного алгоритма для этой установки.';
    return 'Проверьте установку перед основным алгоритмом.';
  }
  if(!same(permutation([...before,...after]),identity))return 'Проверьте возврат. Отмените установку с последнего хода.';
  return '';
}

export function compareBlock(steps,typed){
  const wanted=steps.map(s=>s.letter).join('');
  let n=0;
  while(n<wanted.length&&wanted[n]===typed[n])n++;
  const reason=typed===wanted?'':n>=typed.length?'пропуск':n>=wanted.length?'лишняя буква':'другая буква';
  return {wanted,typed,position:reason?n+1:0,reason};
}
