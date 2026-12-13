import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCollLessons } from '../tools/build-coll-lessons.mjs';
import { SOLVED, EDGE_FACELETS, applyAlg, analyze, isF2L, isOLL, isSolved, invertAlg,
  centers, validate, parseAlg, areEdgesOriented, areCornersSolved } from '../data/solver/core.mjs';
import { compileCatalog, cornerKey, getApplicable, moveMetrics } from '../data/solver/catalog.mjs';
import { regripExample } from '../data/lessons/f2l.mjs';

const read = file => JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const base = applyAlg(SOLVED,'x2');
const lessons = read('lessons/coll.json');
const records = read('solver/algorithm-data.json').records.filter(r =>
  r.family==='COLL' && r.source?.name==='SpeedCubeDB');
const catalog = compileCatalog({records},{setActive:false});
const yaws = ['','y','y2',"y'"], aufs = ['','U','U2',"U'"];
const sig = state => cornerKey(analyze(state));

test('COLL has 40 stable IDs and reproducible SpeedCubeDB data', () => {
  const codes = ['AS','H','L','Pi','S','T','U'].flatMap(f =>
    Array.from({length:f==='H'?4:6}, (_, i) => f+' '+(i+1)));
  assert.deepEqual(lessons.map(l=>l.code),codes);
  assert.deepEqual(lessons.map(l=>l.id),codes.map((_,i)=>'COLL-CASE-'+(i+1)));
  assert.deepEqual(lessons.map(l=>l.number),codes.map((_,i)=>i+1));
  assert.deepEqual(buildCollLessons(),lessons);
});

test('All 624 non-oriented upper corner states have exactly one COLL code, consistent with the source', () => {
  const cases = new Map();
  for (const {code,setup} of lessons) {
    const start = applyAlg(base,setup);
    assert.ok(validate(start).valid && isF2L(start) && areEdgesOriented(start) && !isOLL(start),code);
    assert.deepEqual(centers(start),centers(base));
    assert.equal(moveMetrics(setup).rotations,0);
    for (const y of yaws) for (const u of aufs) {
      const key = sig(applyAlg(applyAlg(start,y),u));
      if (cases.has(key)) assert.equal(cases.get(key),code);
      cases.set(key,code);
    }
  }
  // 4! permutations times 3^3 twists, excluding 4! already oriented positions.
  assert.equal(cases.size,24*(27-1));
  assert.equal(catalog.records.flatMap(r=>r.sourceRecords).length,records.length);
  for (const record of catalog.records) {
    const key = sig(applyAlg(base,invertAlg(record.moves)));
    for (const src of record.sourceRecords) assert.equal(cases.get(key),src.caseId);
  }
});

test('Three distinct options per case, execution estimate first and exact source references', () => {
  for (const {code,setup,choices} of lessons) {
    const start = applyAlg(base,setup);
    assert.equal(choices.length,3);
    assert.equal(new Set(choices.map(c=>c.formula)).size,3);
    const candidates = getApplicable(start,{catalog,stage:'COLL',_withoutContinuation:true});
    assert.ok(choices[0].score<=candidates[0].cost,code);
    for (const {id,formula,score,groups} of choices) {
      const moves = parseAlg(formula);
      assert.equal(moves.join(' '),formula);
      assert.ok(candidates.some(c=>c.recordId===id && c.caseId===code),code+' '+id);
      assert.equal(score,moveMetrics(moves).score);
      assert.ok(score>=choices[0].score);
      assert.equal(moveMetrics(moves).rotations,0);
      assert.ok(groups.every(n=>Number.isInteger(n) && n>0 && n<=5));
      assert.equal(groups.reduce((a,b)=>a+b,0),moves.length);
      assert.equal(sig(applyAlg(base,invertAlg(moves))),sig(start));
    }
  }
});

function permutations(values) {
  return values.length ? values.flatMap(v =>
    permutations(values.filter(n=>n!==v)).map(tail=>[v,...tail])) : [[]];
}

// Changing only the upper edges admits 12 permutations at fixed corner parity.
// Check all 24 possibilities with the physical cube validator.
function legalEdges(start) {
  const states = [];
  for (const order of permutations([0,1,2,3])) {
    const copy = start.slice();
    order.forEach((source,target) => {
      EDGE_FACELETS[target].forEach((index,j) => { copy[index] = start[EDGE_FACELETS[source][j]]; });
    });
    if (validate(copy).valid) states.push(copy);
  }
  assert.equal(new Set(states.map(String)).size,12);
  return states;
}

test('120 formulas solve the corners including final AUF for every legal edge order in all four grips', () => {
  let checked = 0;
  for (const {code,setup,choices} of lessons) {
    const states = legalEdges(applyAlg(base,setup));
    for (const yaw of yaws) {
      const expected = centers(applyAlg(base,yaw));
      const starts = states.map(s=>applyAlg(s,yaw));
      for (const {formula} of choices) {
        const moves = regripExample(parseAlg(formula),yaw);
        const outcomes = new Set();
        let skips = 0;
        for (const start of starts) {
          const result = applyAlg(start,moves);
          assert.deepEqual(centers(result),expected);
          assert.ok(isOLL(result) && areCornersSolved(result) && areEdgesOriented(result),code+' '+yaw);
          outcomes.add(String(result));
          if (isSolved(result)) skips++;
          checked++;
        }
        assert.equal(outcomes.size,12);
        assert.equal(skips,1);
      }
    }
  }
  assert.equal(checked,5760);
});
