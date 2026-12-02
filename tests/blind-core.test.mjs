import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BLIND_ALGORITHMS, EQUATOR_WORD, solveBlind } from '../data/blind/core.mjs';
import { applyAlg, centers, isSolved, SOLVED } from '../data/solver/core.mjs';
import { generateScrambleMoves } from '../data/solver/scramble.mjs';

const { azbuka } = JSON.parse(readFileSync(new URL('../data/trainer-data.json', import.meta.url), 'utf8'));
const letters = steps => steps.map(step => step.letter).join('');

function assertReplay(result) {
  let state = applyAlg(SOLVED, result.scramble);
  assert.deepEqual(state, result.scrambled);
  state = applyAlg(state, result.reorientation);
  assert.deepEqual(state, result.initial);
  assert.deepEqual(centers(state), centers(SOLVED));
  assert.equal(result.edges.length % 2, result.corners.length % 2);
  assert.equal(Boolean(result.parity), Boolean(result.edges.length % 2));
  assert.equal(result.steps.filter(step => step.kind === 'parity').length, result.parity ? 1 : 0);
  for (const step of result.steps) {
    assert.deepEqual(state, step.before);
    assert.deepEqual(step.moves, [...step.setup, ...step.algorithm, ...step.undo]);
    state = applyAlg(state, step.moves);
    assert.deepEqual(state, step.after);
    if (step.kind !== 'parity') {
      if (step.action === 'shot') assert.equal(state[step.target], SOLVED[step.target]);
      assert.ok(step.letter);
    } else {
      assert.equal(step.letter, null);
      assert.equal(step.name, EQUATOR_WORD);
      assert.equal(step.lessonId, 'BLIND-18');
    }
  }
  assert.deepEqual(state, result.final);
  assert.ok(isSolved(state));
}

test('the official lesson examples yield the exact Chechnev edge and corner sequences', () => {
  const edgeSample = solveBlind("U2 F2 L' D2 R U F' L2 B2 R L2 B2 U R", azbuka);
  assert.equal(letters(edgeSample.edges), 'КЁПОМВЛИЖЯЭ');
  assert.equal(edgeSample.edges[0].buffer, 5);
  assert.equal(edgeSample.edges.at(-1).closesCycle, true);
  assert.equal(edgeSample.steps[edgeSample.edges.length], edgeSample.parity);
  assertReplay(edgeSample);

  const cornerSample = solveBlind("U' L2 B2 R F' B2 L' R U2 D2", azbuka);
  assert.equal(letters(cornerSample.corners), 'УШЛПЗВЮ');
  assert.equal(cornerSample.corners[0].buffer, 0);
  assertReplay(cornerSample);
});

test('the West permutation yields one edge, an equator, then a separate corner cycle', () => {
  const result = solveBlind(BLIND_ALGORITHMS.west.join(' '), azbuka);
  assert.equal(letters(result.edges), 'Г');
  assert.equal(letters(result.corners), 'ВБВ');
  assert.deepEqual(result.steps.map(step => step.action), ['shot', 'parity', 'break', 'shot', 'shot']);
  assertReplay(result);
});

test('home orientation errors generate targets and a solved input has no phantom step', () => {
  const flipped = solveBlind("B2 D U2 R' L2 U2 R2 D F2 U' L2 R' B' D R", azbuka);
  assert.ok(flipped.edges.some(step => step.inPlaceOrientation));
  assertReplay(flipped);

  const twisted = solveBlind("R2 U2 D' B2 F L2 U' R F2 B2 D2", azbuka);
  assert.ok(twisted.corners.some(step => step.inPlaceOrientation));
  assertReplay(twisted);

  const solved = solveBlind("R R' x y", azbuka);
  assert.deepEqual(solved.steps, []);
  assert.ok(solved.reorientation.length);
  assertReplay(solved);
});

test('scramble rotations include wide moves and preserve the fixed post-scramble grip', () => {
  const source = solveBlind("x Rw y D S F2", azbuka);
  assert.ok(source.reorientation.length);
  assert.notDeepEqual(centers(source.scrambled), centers(SOLVED));
  const prime = solveBlind('R’ U²', azbuka);
  assert.deepEqual(prime.scramble, ["R'", "U2"]);
  assertReplay(source);
  assertReplay(prime);
  assert.throws(() => solveBlind('R Q', azbuka), /Неизвестный ход/);
  assert.throws(() => solveBlind(' ', azbuka), /Вставьте скрамбл/);
  assert.throws(() => solveBlind('(R)251', azbuka), /250 ходов/);
});

test('120 reproducible random cubes replay every shot, with matching parity and stable cycle breaks', () => {
  let seed = 0x22446688;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  let odd = 0;
  let even = 0;
  let breaks = 0;
  for (let index = 0; index < 120; index++) {
    const raw = generateScrambleMoves({ rng }).join(' ') + (index % 2 ? ' Rw x' : '');
    const result = solveBlind(raw, azbuka);
    if (result.parity) odd++;
    else even++;
    breaks += result.steps.filter(step => step.action === 'break').length;
    assertReplay(result);
    assert.deepEqual(result, solveBlind(raw, azbuka));
  }
  assert.ok(odd > 20);
  assert.ok(even > 20);
  assert.ok(breaks > 30);
});
