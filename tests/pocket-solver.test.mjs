import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {turn,home,solved,normalize} from '../data/pocket/engine.mjs';
import {methodNames} from '../data/pocket/syllabus.mjs';
import {plan2,setupForPlan} from '../data/pocket/plan.mjs';
import {firstScramble} from '../data/pocket/illustrations.mjs';
import {orientSolved} from '../data/puzzles/model.mjs';

const records=JSON.parse(readFileSync(new URL('../data/pocket/advanced.json',import.meta.url)));
test('Solver · reproduce all 24 orientations and five methods from a painted position',async()=>{
  assert.deepEqual(orientSolved(2,0),home);
  const variants=new Set();
  for(const a of ['','x',"x'",'x2','z',"z'"])for(const b of ['','y',"y'",'y2']){
    const state=turn(home,[firstScramble,a,b].filter(Boolean).join(' '));
    variants.add(state.join(''));
    for(const method of Object.keys(methodNames)){
      const plan=await plan2(state,{method,records});
      assert(solved(turn(state,plan.moves)));
      const setup=normalize(setupForPlan(plan));
      assert.deepEqual(turn(home,setup),state);
      for(const row of plan.rows)assert.deepEqual(turn(row.start,row.moves),row.state);
    }
  }
  assert.equal(variants.size,24);
});
test('Solver · impossible and incomplete cubes, solved position, cancellation',async()=>{
  const opts={method:'ortega',records};
  assert.equal((await plan2(home,opts)).rows.length,0);
  const twisted=home.slice();
  [twisted[3],twisted[4],twisted[9]]=[home[9],home[3],home[4]];
  await assert.rejects(plan2(twisted,opts),/разворотов/);
  await assert.rejects(plan2(Array(24).fill(-1),opts),/наклейка/);
  await assert.rejects(plan2(Array(24).fill(0),opts),/четыре раза/);
  await assert.rejects(plan2(turn(home,'R'),{...opts,signal:AbortSignal.abort()}),{name:'AbortError'});
  await assert.rejects(plan2(home,{method:'bad'}),/метод/);
});
