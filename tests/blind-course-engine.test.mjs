import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyAlg, SOLVED } from '../data/solver/core.mjs';
import { BLIND_ALGORITHMS } from '../data/blind/core.mjs';
import { generateBlind, listRecipes, listStickers, solveBlind, validateOverride } from '../data/blind/course-engine.mjs';

const { azbuka } = JSON.parse(readFileSync(new URL('../data/trainer-data.json', import.meta.url), 'utf8'));
const identity = Uint8Array.from({ length: 54 }, (_, i) => i);

function verifyReplay(result) {
  let state = applyAlg(identity, [...result.scramble, ...result.reorientation]);
  for (const step of result.steps) state = applyAlg(state, step.moves);
  assert.deepEqual(state, identity);
  assert.deepEqual(result.final, SOLVED);
}

test('the 48 oriented stickers include 5 buffer stickers and exactly 43 actionable targets', () => {
  const recipes = listRecipes(azbuka);
  assert.equal(new Set(recipes.map(r => r.id)).size, 43);
  assert.equal(new Set(recipes.map(r => r.target)).size, 43);
  for (const [kind,buffer,letter,size] of [['edge',5,'Б',2], ['corner',0,'А',3]]) {
    const labels = listStickers(azbuka, kind);
    assert.equal(new Set(labels.map(item => item.letter)).size, 24);
    assert.equal(labels.filter(item => item.buffer).length, size);
    assert.equal(labels.find(item => item.primary).target, buffer);
    assert.equal(labels.find(item => item.primary).letter, letter);
    for (const item of labels) {
      assert.equal(item.group.length, size);
      assert.ok(item.group.includes(item.target));
      assert.equal(item.group.includes(buffer), item.buffer);
      const recipe = recipes.find(r => r.target === item.target);
      if (item.buffer) { assert.equal(recipe, undefined); continue; }
      assert.equal(recipe.buffer, buffer);
      assert.equal(recipe.id, kind + ':' + item.letter);
      assert.deepEqual(recipe.moves, [...recipe.setup, ...recipe.algorithm, ...recipe.undo]);
      const state = applyAlg(identity, recipe.moves);
      assert.equal(state[buffer], recipe.target);
      assert.equal(state[recipe.target], buffer);
      assert.ok(validateOverride(azbuka, recipe.id, recipe.setup.join(' ')).valid);
    }
  }
});

test('personal setups and base algorithms must preserve the full permutation, including collateral effects', () => {
  const overrides = {};
  for (const [id,moves] of Object.entries(BLIND_ALGORITHMS)) {
    const raw = "L L' " + moves.join(' ');
    assert.ok(validateOverride(azbuka, id, raw).valid);
    assert.equal(validateOverride(azbuka, id, raw + ' D').valid, false);
    overrides[id] = raw;
  }
  for (const recipe of listRecipes(azbuka)) {
    const raw = "B B' " + recipe.setup.join(' ');
    assert.ok(validateOverride(azbuka, recipe.id, raw, overrides).valid);
    overrides[recipe.id] = raw;
  }
  for (const [id,raw] of [['edge:Б',''], ['corner:А','F'], ['edge:Г','R'], ['edge:Г','Q'],
    ['west',''], ['south',BLIND_ALGORITHMS.west.join(' ')], ['west','(R)151'], ['__proto__','D']]) {
    const check = validateOverride(azbuka, id, raw);
    assert.equal(check.valid, false);
    assert.ok(check.error);
  }
  const raw = BLIND_ALGORITHMS.west.join(' ');
  const result = solveBlind(raw, azbuka, { overrides });
  assert.ok(result.parity);
  assert.deepEqual(result.steps.map(step => step.letter), solveBlind(raw, azbuka).steps.map(step => step.letter));
  for (const step of result.steps) {
    if (step.kind !== 'parity') assert.equal(step.setup[0], 'B');
    assert.equal(step.algorithm[0], 'L');
  }
  verifyReplay(result);
  assert.throws(() => solveBlind(raw, azbuka, { overrides: { 'edge:Г':'R' } }));
});

function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

test('every unsolved sticker can start a disjoint cycle and changing it rebuilds only the suffix', () => {
  const result = generateBlind(azbuka, {edges:7, corners:5, breaks:4, rng:seeded(88)});
  const raw = result.scramble.join(' ');
  let checked = 0;
  result.steps.forEach((step,index) => {
    if (step.action !== 'break') return;
    assert.equal(step.letter, step.options[0].letter);
    const eligible = listStickers(azbuka, step.kind).filter(label =>
      !label.buffer && label.group.some(i => step.before[i] !== SOLVED[i]));
    assert.deepEqual(new Set(step.options.map(option => option.target)), new Set(eligible.map(label => label.target)));
    for (const {letter,target} of step.options) {
      const updated = solveBlind(raw, azbuka, {breaks:{ [index]:letter }});
      assert.deepEqual(updated.steps.slice(0,index), result.steps.slice(0,index));
      assert.equal(updated.steps[index].target, target);
      assert.equal(updated.steps[index].letter, letter);
      verifyReplay(updated);
      checked++;
    }
    assert.throws(() => solveBlind(raw, azbuka, {breaks:{ [index]:'?' }}), /переплавки/);
  });
  assert.ok(checked >= 10);
});

test('controlled scrambles replay exactly, including singletons, both parities and maximum letter counts', () => {
  const rng = seeded(227);
  for (const options of [
    {edges:2,corners:0,breaks:0}, {edges:0,corners:4,twisted:'yes'},
    {edges:4,corners:4,breaks:2,flipped:'yes',twisted:'yes'},
    {edges:1,corners:1,parity:'odd'}, {edges:22,corners:14,breaks:18},
    {edges:11,corners:7,breaks:0}, {parity:'even',flipped:'no',twisted:'no'},
    {parity:'odd',flipped:'yes',twisted:'no'}, {},
  ]) {
    const result = generateBlind(azbuka, { ...options, rng });
    assert.ok(result.scramble.length <= 31);
    assert.ok(result.scramble.every(move => /^[URFDLB]['2]?$/.test(move)));
    assert.ok(result.scramble.every((move,i,all) => i === 0 || move[0] !== all[i-1][0]));
    assert.equal(result.reorientation.length, 0);
    if (options.edges != null) assert.equal(result.edges.length, options.edges);
    if (options.corners != null) assert.equal(result.corners.length, options.corners);
    if (options.parity) assert.equal(Boolean(result.parity), options.parity === 'odd');
    if (options.breaks != null) assert.equal(result.steps.filter(s => s.action === 'break').length,options.breaks);
    if (options.flipped) assert.equal(result.edges.some(s => s.inPlaceOrientation),options.flipped === 'yes');
    if (options.twisted) assert.equal(result.corners.some(s => s.inPlaceOrientation),options.twisted === 'yes');
    verifyReplay(result);
  }
  for (const options of [
    {edges:0,corners:0}, {edges:1,corners:0}, {edges:2,parity:'odd'},
    {edges:1,flipped:'yes'}, {edges:22,flipped:'no'}, {corners:14,twisted:'no'},
    {breaks:19}, {edges:23}, {corners:-1}, {breaks:0,twisted:'yes'}, {parity:'maybe'},
  ]) assert.throws(() => generateBlind(azbuka, options));
});
