import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPllLessons } from '../tools/build-pll-lessons.mjs';
import { SOLVED, applyAlg, analyze, isOLL, isSolved, invertAlg, centers, validate, parseAlg } from '../data/solver/core.mjs';
import { compileCatalog, matchPLL, moveMetrics, pllKey } from '../data/solver/catalog.mjs';
import { regripExample } from '../data/lessons/f2l.mjs';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const base=applyAlg(SOLVED,'x2');
const lessons=read('lessons/pll.json');
const catalog=compileCatalog({records:read('solver/algorithm-data.json').records.filter(r=>r.family==='PLL')},{setActive:false});
const ids='Ua Ub Z H T Jb F Y Aa Ab E V Na Nb Rb Ra Ga Gc Gd Gb Ja'.split(' ');
const yaws=['','y','y2',"y'"],aufs=['','U','U2',"U'"];
const sig=state=>pllKey(analyze(state));

test('PLL catalogue is reproducible and references the 21 original lessons in order',()=>{
  const original=read('catalog.json').phases.find(p=>p.id==='PLL');
  assert.deepEqual(lessons.map(l=>l.code),ids);
  assert.deepEqual(lessons.map(l=>l.id),original.items.map(i=>i.id));
  assert.deepEqual(lessons.map(l=>l.number),ids.map((_,i)=>i+1));
  assert.deepEqual(buildPllLessons(),lessons);
});

test('All 284 non-trivial last-layer permutations agree with the source case codes and minimal arrow diagrams',()=>{
  const all=new Map();
  const changed=xs=>Array.from(xs.slice(0,4)).filter((v,i)=>v!==i).length;
  for(const {code,setup} of lessons){
    const state=applyAlg(base,setup);
    assert.ok(validate(state).valid&&isOLL(state)&&!isSolved(state));
    assert.deepEqual(centers(state),centers(base));
    const {cp,ep}=analyze(state);
    const target=code[0]==='U'?[0,3]:code[0]==='A'?[3,0]:code==='E'?[4,0]:
      ['H','Z'].includes(code)?[0,4]:code[0]==='G'?[3,3]:[2,2];
    assert.deepEqual([changed(cp),changed(ep)],target,code);
    for(const yaw of yaws)for(const auf of aufs){
      const k=sig(applyAlg(applyAlg(state,yaw),auf));
      if(all.has(k))assert.equal(all.get(k),code);
      all.set(k,code);
    }
  }
  assert.equal(all.size,284);
  for(const auf of aufs)assert.ok(!all.has(sig(applyAlg(base,auf))));
  for(const rec of catalog.records){
    const k=sig(applyAlg(base,invertAlg(rec.moves)));
    for(const src of rec.sourceRecords.filter(s=>s.source?.name==='SpeedCubeDB'))assert.equal(all.get(k),src.caseId);
  }
});

test('63 complete PLL solutions in all four grips, one setup per case, speed first and all final AUFs included',()=>{
  let checked=0;
  for(const {setup,choices,code} of lessons){
    const start=applyAlg(base,setup);
    assert.equal(choices.length,3);
    assert.equal(new Set(choices.map(c=>c.formula)).size,3);
    const speed=choices[0].score;
    assert.ok(speed<=matchPLL(start,{catalog})[0].cost,code);
    for(const {formula,score,groups,id} of choices){
      const moves=parseAlg(formula);
      assert.equal(moves.join(' '),formula);
      assert.ok(catalog.records.some(r=>r.id===id));
      assert.ok(groups.every(n=>Number.isInteger(n)&&n>=1&&n<=5));
      assert.equal(groups.reduce((a,b)=>a+b),moves.length);
      assert.equal(moveMetrics(moves).rotations,0);
      assert.equal(score,moveMetrics(moves).score);
      assert.ok(score>=speed);
      assert.deepEqual(applyAlg(base,invertAlg(moves)),start);
      for(const yaw of yaws){
        const result=applyAlg(applyAlg(start,yaw),regripExample(moves,yaw));
        assert.deepEqual(result,applyAlg(base,yaw),code+' '+yaw);
        checked++;
      }
    }
  }
  assert.equal(checked,252);
});
