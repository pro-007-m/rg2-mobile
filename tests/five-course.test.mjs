import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lessons,caseSetup} from '../data/five/cases.mjs';
import {grips,validatePersonal} from '../data/five/lesson.mjs';
import {parseAlg,faceletGeometry} from '../data/puzzles/core.mjs';
import {start,masked,cubeArt,colors} from '../data/five/art.mjs';
import {edgePlan} from '../data/five/edges.mjs';
import {studyFor} from '../data/large/study.mjs';

test('5×5 · каталог, избранное и переходы по прежним адресам',()=>{
 const catalog=JSON.parse(readFileSync(new URL('../data/catalog.json',import.meta.url)));
 const entries=catalog.phases.flatMap(p=>p.items).filter(i=>i.five);
 assert.equal(entries.length,33);
 assert.ok(entries.every(i=>i.module==='TwistForge'&&i.summary&&!i.html&&!i.icon));
 for(const l of lessons)assert.equal(entries.find(i=>i.id===l.id)?.title,l.title);
 for(const [id,target] of [['BIG_MAIN-2','BEGIN_5X5'],['FIVE_BLIND','BLIND_5X5']]){
  assert.equal(entries.find(i=>i.id===id).target_phase,target);
  assert.ok(catalog.phases.find(p=>p.id===target)?.five);
 }
 assert.equal(entries.find(i=>i.id==='BIG_CUBES-1').title,entries.find(i=>i.id==='BEGIN_5X5-8').title);
});

test('5×5 · 24 хвата, 62 различимых схемы, варианты и проверка своих ходов',()=>{
 assert.equal(new Set(grips.map(g=>start(g).join(''))).size,24);
 const patterns=new Set();
 for(const lesson of lessons)for(const c of lesson.cases){
  const first=start(caseSetup(c)),visible=masked(first,c.mask);
  assert.equal(first.length,150);
  assert.equal(visible.filter(v=>v!==6).length,({centers:54,edges:72,all:150})[c.mask]);
  assert.equal((cubeArt(first,c.mask).match(/rx="2.1"/g)||[]).length,75);
  patterns.add(visible.join(''));
  for(const a of c.algorithms){
   assert.ok(validatePersonal(c,'',a));
   assert.ok(parseAlg(c.algorithms[0],5).length<=parseAlg(a,5).length);
  }
  assert.throws(()=>validatePersonal(c,'','R R\''));
 }
 assert.equal(patterns.size,62);
 const c=lessons.flatMap(l=>l.cases).find(c=>c.finish&&c.algorithms[0]==='R');
 assert.equal(validatePersonal(c,'x','R'),'R');
 assert.throws(()=>validatePersonal(c,'y','R'));
});

test('5×5 · проекция UF и UB держит в одной колонке обе наклейки детали',()=>{
 const seen=new Set();
 for(const c of lessons.filter(l=>l.group==='parity').flatMap(l=>l.cases)){
  const state=start(caseSetup(c)),diagram=edgePlan(state);
  const fields=[...diagram.matchAll(/data-sticker="(\d+)"[^>]*fill="([^"]+)"/g)];
  assert.equal(fields.length,12);
  for(const [,idx,color] of fields)assert.equal(color,colors[state[+idx]]);
  const indices=fields.map(v=>+v[1]);
  assert.deepEqual(indices,[128,127,126,1,2,3,21,22,23,51,52,53]);
  for(const i of [0,1,2,6,7,8])assert.deepEqual(faceletGeometry(5,indices[i]).position,faceletGeometry(5,indices[i+3]).position);
  seen.add(diagram);
 }
 assert.equal(seen.size,23);
});

test('4×4 и 5×5 · замеры, рекорды и личные формулы независимы',()=>{
 const data=new Map([['twistforge.four.study.score.parity','{"hits":7,"total":8}']]);
 const old=globalThis.localStorage;
 globalThis.localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 try{
  const a=studyFor('twistforge.four.study.'),b=studyFor('twistforge.five.study.');
  b.writeStudy('score.parity',{hits:1,total:2});
  assert.equal(a.readStudy('score.parity').hits,7);
  assert.equal(b.readStudy('score.parity').hits,1);
  a.writeStudy('case',{personal:{grip:'y',alg:'R'},times:{'y|R':[560]}});
  assert.deepEqual(b.readStudy('case'),{});
 }finally{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;}
});
