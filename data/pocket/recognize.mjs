// Match a 2×2 with a completed bottom face to CLL / EG in any color scheme.
// The index is built once, on demand, from the formulas shipped with the course.
import {applyAlg, isSolved, solvedState} from '../puzzles/core.mjs';
import {validate2} from '../puzzles/solver-two.mjs';

const home = solvedState(2).map(c => [3,1,5,0,4,2][c]);
const opposite = [3,4,5,0,1,2];
const top = [[3,4,9],[2,8,17],[0,16,21],[1,20,5]];
const bottom = [[13,11,6],[12,19,10],[14,23,18],[15,7,22]];
const cache = new WeakMap();
const turns = ['','U',"U'",'U2'];
const lowerTurns = ['','D',"D'",'D2'];
const join = (...steps) => steps.filter(Boolean).join(' ');

// Use the two lateral colors on the first corner as axes in each layer.
// Both layers admit independent cyclic relabelling. The remaining one-turn
// offset between them is measured as the final U adjustment after the solve.
function layerKey(state,slots,color) {
  const ring=[];
  let key=0;
  for(const slot of slots) {
    const twist=slot.findIndex(i=>state[i]===color);
    if(twist<0)return -1;
    const side=state[slot[(twist+1)%3]];
    if(!ring.length){
      const other=state[slot[(twist+2)%3]];
      ring.push(side,other,opposite[side],opposite[other]);
    }
    key=key*12+twist*4+ring.indexOf(side);
  }
  return key;
}
function key(state) {
  return layerKey(state,top,opposite[state[12]])*20736+layerKey(state,bottom,state[12]);
}
function indexOf(records) {
  if(cache.has(records))return cache.get(records);
  const index=new Map();
  for(const record of records)index.set(key(applyAlg(home,2,record.setup)),record);
  cache.set(records,index);
  return index;
}
function adjustment(state) {
  return turns.find(t=>isSolved(t ? applyAlg(state,2,t) : state,2));
}

// Cancel only adjacent turns of the same face when an AUF touches the formula.
function compact(alg) {
  const out=[];
  for(const move of alg.split(/\s+/)) {
    if(move[0]!==out.at(-1)?.[0]){out.push(move);continue;}
    const power=t=>t.endsWith('2')?2:t.endsWith("'")?3:1;
    const n=(power(out.pop())+power(move))%4;
    if(n)out.push(move[0]+['','','2',"'"][n]);
  }
  return out.join(' ');
}

/**
 * records is the array from advanced.json. Every returned sequence includes
 * preparation and the final alignment for this exact state. A pure AUF has
 * record=null. Return null if this is not a last-layer task or is complete.
 */
export function recognize2(state, records) {
  if(!Array.isArray(records) || !state || state.length!==24 ||
      state[12]!==state[13] || state[12]!==state[14] || state[12]!==state[15] ||
      !validate2(state).valid || isSolved(state,2))return null;
  const auf=adjustment(state);
  if(auf)return {record:null,prefix:'',suffix:auf,algorithms:[auf]};
  const index=indexOf(records);
  let best=null, bestCost=Infinity;
  for(const d of lowerTurns) {
    const aligned=d?applyAlg(state,2,d):state;
    for(const u of turns) {
      const prepared=u?applyAlg(aligned,2,u):aligned;
      const record=index.get(key(prepared));
      if(!record)continue;
      const suffix=adjustment(applyAlg(prepared,2,record.algorithms[0]));
      if(suffix===undefined)continue;
      const prefix=join(d,u);
      const cost=Number(!!d)+Number(!!u)+Number(!!suffix);
      if(cost>=bestCost)continue;
      const algorithms=record.algorithms.map(alg=>compact(join(prefix,alg,suffix)));
      if(!algorithms.every(alg=>isSolved(applyAlg(state,2,alg),2)))continue;
      bestCost=cost;
      best={record,prefix,suffix,algorithms};
      if(!cost)return best;
    }
  }
  return best;
}
