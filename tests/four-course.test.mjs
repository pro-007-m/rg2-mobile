import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lessons,caseSetup} from '../data/four/cases.mjs';
import {stages,solution,scramble} from '../data/four/example.mjs';
import {grips,validatePersonal} from '../data/four/lesson.mjs';
import {applyAlg,parseAlg,isSolved} from '../data/puzzles/core.mjs';
import {cubeArt,masked,start} from '../data/four/art.mjs';

test('4×4 · 27 уроков и три входа со старыми идентификаторами',()=>{
 const data=JSON.parse(readFileSync(new URL('../data/catalog.json',import.meta.url)));
 const entries=data.phases.flatMap(p=>p.items).filter(i=>i.four);
 assert.equal(entries.length,30);
 for(const l of lessons)assert.equal(entries.find(i=>i.id===l.id)?.title,l.title);
 for(const [prefix,n] of [['BEGIN_4X4',8],['BLIND_4X4',6],['YAU_4X4',3]]){
  assert.ok(entries.some(i=>i.target_phase===prefix));
  for(let i=0;i<n;i++)assert.ok(entries.some(e=>e.id===prefix+'-'+i&&e.module==='TwistForge'));
 }
});

test('4×4 · 24 хвата, проверка своих алгоритмов и отсутствие повторов в распознавании',()=>{
 assert.equal(new Set(grips.map(g=>start(g).join(''))).size,24);
 const positions=new Set();
 for(const l of lessons)for(const c of l.cases){
  const before=start(caseSetup(c)),visible=masked(before,c.mask);
  assert.equal(visible.length,96);
  assert.equal(visible.filter(v=>v!==6).length,({centers:24,edges:48,all:96})[c.mask]);
  assert.ok(!positions.has(visible.join('')),c.title);positions.add(visible.join(''));
  assert.equal((cubeArt(before,c.mask).match(/rx="2.1"/g)||[]).length,48);
  for(const a of c.algorithms){
    assert.ok(validatePersonal(c,'',a));
    assert.ok(parseAlg(c.algorithms[0],4).length<=parseAlg(a,4).length);
  }
  assert.throws(()=>validatePersonal(c,'',''));
 }
 const c=lessons[0].cases[0];
 assert.equal(validatePersonal(c,'x','R'),'R');
 assert.throws(()=>validatePersonal(c,'y','R'));
 assert.throws(()=>validatePersonal(c,'','R2'));
});
test('4×4 · сквозной пример собирает один и тот же куб без сбросов',()=>{
 const a=start(scramble);let state=a;
 for(const [index,[,alg]] of stages.entries()){
  assert.ok(!isSolved(state,4));state=applyAlg(state,4,alg);
  for(let i=0;i<96;i+=16){
    for(const j of [6,9,10])assert.equal(state[i+5],state[i+j]);
    if(index>=1)for(const [x,y] of [[1,2],[4,8],[7,11],[13,14]])assert.equal(state[i+x],state[i+y]);
    if(index>=3&&i!==0)assert.ok(state.slice(i+4,i+16).every(v=>v===state[i+5]));
  }
  if(index>=2)for(const p of [1,2,4,8,7,11,13,14])assert.equal(state[48+p],0);
  if(index>=4)assert.ok(state.slice(0,16).every(v=>v===3));
 }
 assert.ok(isSolved(state,4));assert.deepEqual(state,applyAlg(a,4,solution));
});
