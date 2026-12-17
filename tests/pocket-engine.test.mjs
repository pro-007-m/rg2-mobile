import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyAlg, isSolved, solvedState, parseAlg} from '../data/puzzles/core.mjs';
import {checkPersonal, firstLayers, suggestCourse} from '../data/pocket/engine.mjs';

const read=file=>JSON.parse(readFileSync(new URL('../data/pocket/'+file,import.meta.url),'utf8'));
const records=read('advanced.json'), basics=read('basics.json');
const run=(state,algorithm)=>applyAlg(state,2,algorithm);
const home=run(solvedState(2),'x2');
const opposite=[3,4,5,0,1,2];

function meets(state,goal,color=0) {
  if(!goal || goal==='solved')return isSolved(state,2);
  const first=state.slice(12,16).every(c=>c===color);
  const layer=first && [6,10,18,22].every(i=>state[i]===state[i+1]);
  const oriented=first && state.slice(0,4).every(c=>c===opposite[color]);
  return {face:first,layer,orient:oriented,oll:oriented&&layer}[goal];
}
const holds=[['',''],['y',"y'"],["y'",'y'],['y2','y2']];
test('Personal formulas meet each lesson goal from all four grips, wrong answers are rejected',()=>{
  assert.equal(basics.length,30);
  assert.equal(records.length,128);
  const all=[...basics,...records];
  assert.equal(new Set(all.map(r=>r.id)).size,all.length);
  for(const row of all) {
    const start=run(home,row.setup);
    assert.equal(meets(start,row.goal),false,row.id);
    assert.equal(new Set(row.algorithms).size,3,row.id);
    assert.throws(()=>checkPersonal(row,"R R'"),undefined,row.id);
    for(const algorithm of row.algorithms) {
      for(const [grip,align] of holds) {
        const input=(align+' '+algorithm).trim();
        const response=checkPersonal(row,input,grip);
        assert.equal(response.grip,grip);
        assert.deepEqual(parseAlg(response.formula,2),parseAlg(input,2));
        const after=run(run(start,grip),response.formula);
        assert.ok(meets(after,row.goal),row.id+' '+grip+' '+algorithm);
      }
    }
  }
  for(const invalid of ['', 'Q', 'R '.repeat(101), '(U R)500', 'abc'.repeat(200)]){
    assert.throws(()=>checkPersonal(records[0],invalid));
  }
  assert.throws(()=>checkPersonal(records[0],records[0].algorithms[0],'x'));
});

// This test enumerates short paths without using the layer solver's distance
// table. Each reported shortest solution must be no longer than the setup,
// and must not miss a zero- or one-move solution for the very same stickers.
test('Layer planning returns shortest paths for short scrambles in each color frame',()=>{
  const moves=[...'URFDLB'].flatMap(face=>[face,face+"'",face+'2']);
  for(const view of ['','x2','x',"x'",'z',"z'"]){
    const base=run(home,view), color=base[12];
    for(let i=0;i<18;i++) {
      const start=run(base,[moves[i],moves[(i*7+3)%18]]);
      const solutions=firstLayers(start,color,3);
      assert.ok(solutions.length);
      const shortest=meets(start,'layer',color)?0:moves.some(m=>meets(run(start,m),'layer',color))?1:2;
      for(const solution of solutions){
        assert.equal(parseAlg(solution,2).length,shortest);
        assert.ok(meets(run(start,solution),'layer',color));
      }
    }
  }
});

const methods=['beginner','lbl','ortega','cll','eg'];
for(const method of methods) {
  test('Full 2×2 solves from every cross color and different candidate choices · '+method,async()=>{
    let seed=7629;
    const random=n=>((seed=(seed*16807)%2147483647)%n);
    const scrambles=[...'URFDLB'].flatMap(face=>[face,face+"'",face+'2']);
    const colors=new Set();
    for(let n=0;n<120;n++){
      const crossColor=n%6, options={method,crossColor,records};
      colors.add(crossColor);
      let state=run(home,Array.from({length:16},()=>scrambles[random(scrambles.length)]));
      for(let step=0;step<3&&!isSolved(state,2);step++){
        const before=state.slice();
        const {stage,candidates}=await suggestCourse(state,options);
        assert.deepEqual(state,before);
        assert.ok(candidates.length>0,method+' '+stage);
        const firstOnly=method==='eg'||method==='ortega';
        const firstGoal=firstOnly?'face':'layer';
        const nextGoal=firstOnly?'orient':'oll';
        const goal=!meets(state,firstGoal,crossColor)?firstGoal:
          (method==='eg'||method==='cll'||meets(state,nextGoal,crossColor))?'solved':nextGoal;
        for(const candidate of candidates) {
          const after=run(state,candidate.moves);
          assert.deepEqual(after,candidate.state);
          assert.ok(candidate.moves.length>0);
          assert.ok(meets(after,goal,crossColor),method+' '+stage+' '+goal);
        }
        state=candidates[(n+step)%candidates.length].state;
      }
      assert.ok(isSolved(state,2),method+' '+n);
      const final=await suggestCourse(state,options);
      assert.equal(final.stage,'DONE');
      assert.deepEqual(final.candidates,[]);
    }
    assert.equal(colors.size,6);
  });
}
test('An impossible twist and an aborted request never produce a plan',async()=>{
  const invalid=home.slice();
  [invalid[3],invalid[4],invalid[9]]=[invalid[4],invalid[9],invalid[3]];
  const abort=new AbortController();
  abort.abort();
  for(const method of methods){
    await assert.rejects(suggestCourse(invalid,{method,records}));
    await assert.rejects(suggestCourse(run(home,'F'),{method,records,signal:abort.signal}),{name:'AbortError'});
  }
});
