import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BLIND_ALGORITHMS, listRecipes, solveBlind } from '../data/blind/core.mjs';
import { sample } from '../data/blind/samples.mjs';
import { lessons } from '../data/blind/syllabus.mjs';
import { applyAlg, EDGE_FACELETS, CORNER_FACELETS, invertAlg, SOLVED } from '../data/solver/core.mjs';
import { SCRAMBLE_LENGTH } from '../data/solver/scramble.mjs';

const { azbuka } = JSON.parse(readFileSync(new URL('../data/trainer-data.json', import.meta.url), 'utf8'));
const get = key => solveBlind(sample(key, azbuka), azbuka);
const text = block => block.map(step => step.letter).join('');
const breaks = block => block.filter(step => step.action === 'break').length;

test('all challenge lessons start in the right frame and can be solved from their actual scrambles', () => {
  const keys = new Set(Object.values(lessons)
    .filter(([,mode]) => ['chain', 'physical', 'virtual', 'recall'].includes(mode)).map(row => row[4]));
  for (const key of keys) {
    const r = get(key);
    assert.deepEqual(r.reorientation, [], key);
    assert.ok(r.steps.length, key);
    assert.deepEqual(applyAlg(r.initial, r.steps.flatMap(step => step.moves)), SOLVED, key);
    if (key !== 'mixed') assert.equal(sample(key, azbuka), r.scramble.join(' '));
    if (['pair', 'four', 'break', 'double', 'home', 'flip'].includes(key)) assert.equal(r.corners.length, 0, key);
    if (['corners', 'cornerBreak', 'twist'].includes(key)) assert.equal(r.edges.length, 0, key);
  }
  assert.throws(() => sample('unknown', azbuka), /начальной позиции/);
});

test('bare swaps and four-letter setup match the exact teaching algorithms', () => {
  assert.equal(sample('pair', azbuka), [...BLIND_ALGORITHMS.south, ...BLIND_ALGORITHMS.west].join(' '));
  const pair = get('pair');
  assert.equal(text(pair.edges), 'ГВ');
  assert.ok(pair.edges.every(step => !step.setup.length));
  const four = get('four');
  assert.equal(text(four.edges), 'КРЖЁ');
  const recipes = listRecipes(azbuka);
  const inverse = invertAlg([...'КРЖЁ'].flatMap(letter => recipes.find(r => r.kind === 'edge' && r.letter === letter).moves));
  const ids = Uint8Array.from({ length: 54 }, (_, i) => i);
  assert.deepEqual(applyAlg(ids, four.scramble), applyAlg(ids, inverse));
  assert.deepEqual(new Set(four.edges.filter(s => s.setup.length).map(s => s.key)), new Set(['west', 'south']));
  assert.equal(sample('U', azbuka), 'U');
  const u = get('U');
  assert.equal(u.edges.length, 3);
  assert.equal(u.corners.length, 3);
  assert.ok(u.parity);
});

test('separate examples cover a closed buffer, repeated breaks and a solved buffer', () => {
  const r = get('break');
  assert.equal(r.edges[0].action, 'shot');
  assert.equal(breaks(r.edges), 1);
  assert.ok(r.edges[r.edges.findIndex(s => s.action === 'break') - 1].closesCycle);
  const repeated = get('double');
  assert.equal(breaks(repeated.edges), 2);
  assert.equal(repeated.edges.filter(s => s.closesCycle).length, 2);
  const home = get('home');
  assert.ok(EDGE_FACELETS.find(g => g.includes(home.edges[0].buffer)).every(i => home.initial[i] === SOLVED[i]));
  assert.equal(home.edges[0].action, 'break');
  assert.equal(breaks(home.edges), 1);
  assert.equal(breaks(get('corners').corners), 0);
  const c = get('cornerBreak');
  assert.equal(c.corners[0].action, 'shot');
  assert.equal(breaks(c.corners), 1);
});

test('flipped edge and twisted corner each require two different letters on one piece', () => {
  for (const [key, block, groups] of [['flip', 'edges', EDGE_FACELETS], ['twist', 'corners', CORNER_FACELETS]]) {
    const steps = get(key)[block];
    assert.equal(steps.length, 2);
    const [first, last] = steps;
    assert.ok(first.inPlaceOrientation);
    assert.notEqual(first.letter, last.letter);
    assert.ok(groups.find(g => g.includes(first.target)).includes(last.target));
    assert.ok(last.closesCycle);
  }
});

test('full training uses fresh scrambles with both blocks', () => {
  let prev;
  for (let i = 0; i < 10; i++) {
    const r = get('mixed');
    assert.equal(r.scramble.length, SCRAMBLE_LENGTH);
    assert.ok(r.edges.length && r.corners.length);
    assert.notEqual(r.scramble.join(' '), prev);
    prev = r.scramble.join(' ');
  }
});
