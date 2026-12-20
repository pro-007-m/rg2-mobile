import test from 'node:test';
import assert from 'node:assert/strict';
import {pathFor} from '../data/nxn/walk.mjs';
import {replay,applyAlg,isSolved} from '../data/puzzles/core.mjs';

test('6–50 · every guided stage leaves the stated pattern in the same grip',()=>{
  for(let n=6;n<=50;n++){
    const {stages,scramble}=pathFor(n);
    let s=replay(n,scramble);
    const at=(f,r,c)=>s[f*n*n+r*n+c];
    const sides=[1,2,4,5],last=n-1;
    const step=i=>{s=applyAlg(s,n,stages[i][1]);};
    const band=(f,from,to,color)=>{
      for(let r=from;r<to;r++)for(let c=0;c<n;c++)assert.equal(at(f,r,c),color,`${n} face ${f}, ${r},${c}`);
    };
    assert.deepEqual(stages.map(x=>x[0]),['Центры','Рёбра','Крест','F2L','OLL','PLL']);
    step(0);
    for(const [f,color] of [3,4,2,0,1,5].entries())
      for(let r=1;r<last;r++)for(let c=1;c<last;c++)assert.equal(at(f,r,c),color);
    step(1);
    for(let f=0;f<6;f++)for(let i=1;i<last;i++)for(const j of [0,last]){
      assert.equal(at(f,i,j),at(f,1,j));assert.equal(at(f,j,i),at(f,j,1));
    }
    for(let i=1;i<last;i++){assert.equal(at(0,last,i),0);assert.equal(at(2,0,i),2);}
    step(2);
    for(let i=1;i<last;i++){
      for(const j of [0,last]){assert.equal(at(3,i,j),0);assert.equal(at(3,j,i),0);}
      for(const f of sides)assert.equal(at(f,last,i),at(f,1,1));
    }
    step(3);
    band(3,0,n,0);
    for(const f of sides)band(f,1,n,at(f,1,1));
    assert.equal([0,last,last*n,n*n-1].filter(i=>s[i]===3).length,1);
    step(4);
    band(0,0,n,3);band(5,0,n,5);assert.ok(!isSolved(s,n));
    step(5);
    assert.ok(isSolved(s,n));
  }
});
