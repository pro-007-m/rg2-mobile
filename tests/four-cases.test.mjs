import test from 'node:test';
import assert from 'node:assert/strict';
import { lessons, checkCase, caseSetup } from '../data/four/cases.mjs';
import { applyAlg, isSolved, replay, parseAlg } from '../data/puzzles/core.mjs';

const lesson = id => lessons.find(l => l.id === id);
const initial = item => replay(4, caseSetup(item));
const solve = (item, alg) => applyAlg(initial(item), 4, alg);
const items = lessons.flatMap(l => l.cases);
const faces = 'URFDLB';

// An independent face-local oracle, deliberately separate from the geometry
// implementation in cases.mjs. Indices within each face run from 0 to 15.
const strips = [[1, 2], [4, 8], [7, 11], [13, 14]];
const face = (state, f) => Array.from(state.slice(16 * faces.indexOf(f), 16 * (faces.indexOf(f) + 1)));
function assertCenters(state, goal, names) {
  for (const f of names) for (const i of [5, 6, 9, 10]) {
    assert.equal(face(state, f)[i], face(goal, f)[i], 'Неверный центр ' + f);
  }
}
function assertPaired(state) {
  for (const f of faces) for (const [a, b] of strips) {
    assert.equal(face(state, f)[a], face(state, f)[b], 'Разрыв пары на ' + f);
  }
}
function assertWhiteCross(state) {
  for (const i of strips.flat()) assert.equal(face(state, 'D')[i], 0);
  for (const f of 'FRBL') for (const i of [13, 14]) {
    assert.equal(face(state, f)[i], face(state, f)[5], 'Ребро креста не совпало с центром ' + f);
  }
}

test('4×4 · Восемь прежних уроков и три Yau остаются доступны по своим адресам', () => {
  assert.equal(new Set(lessons.map(l => l.id)).size, lessons.length);
  assert.deepEqual(new Set(lessons.map(l => l.group)), new Set(['basics', 'beginner', 'centers', 'edges', 'parity', 'yau', 'hoya']));
  for (let i = 0; i < 8; i++) assert.equal(lesson('BEGIN_4X4-' + i).group, i < 5 ? 'centers' : i === 5 ? 'edges' : 'parity');
  for (let i = 0; i < 3; i++) assert.equal(lesson('YAU_4X4-' + i).group, 'yau');
  for (const l of lessons) {
    assert.ok(l.cases.length && l.steps.length >= 3, l.id);
    for (const text of [l.title, l.summary, l.goal, ...l.steps, l.check, l.tip]) assert.ok(text?.trim(), l.id);
  }
});

test('4×4 · Все варианты работают из одного состояния, ложный ответ отклоняется', () => {
  for (const item of items) {
    assert.ok(item.title && item.recognize && item.setup);
    assert.ok(['all', 'centers', 'edges', 'top'].includes(item.mask));
    assert.ok(item.algorithms.length >= 1);
    assert.equal(new Set(item.algorithms).size, item.algorithms.length);
    assert.equal(isSolved(initial(item), 4), false, item.title);
    for (const invalid of ['', ' ', "U U'", '5R', 'ABC', null]) {
      assert.equal(checkCase(item, item.setup, invalid), false, item.title + ' ' + invalid);
    }
    const goal = replay(4, item.frame);
    for (const alg of item.algorithms) {
      assert.ok(parseAlg(alg, 4).length > 0);
      assert.equal(checkCase(item, item.setup, alg), true, item.title + ' ' + alg);
      const state = solve(item, alg);
      assertCenters(state, goal, item.centers);
      if (item.finish) assert.deepEqual(state, goal, item.title);
      if (item.paired) assertPaired(state);
      if (item.cross.length === 4) assertWhiteCross(state);
      if (item.cross.length === 3) {
        for (const i of [4, 8, 7, 11, 13, 14]) assert.equal(face(state, 'L')[i], 0);
        for (const [f, idx] of [['B', [7, 11]], ['D', [4, 8]], ['F', [4, 8]]]) {
          for (const i of idx) assert.equal(face(state, f)[i], face(goal, f)[i]);
        }
      }
    }
  }
});

test('4×4 · Паритеты имеют заявленный рисунок и три полных решения каждый', () => {
  const [flip, wide] = lesson('BEGIN_4X4-6').cases;
  const [opposite, adjacent] = lesson('BEGIN_4X4-7').cases;
  const goal = replay(4, 'z2');
  const differences = item => {
    const state = initial(item);
    return Array.from(state.keys()).filter(i => state[i] !== goal[i]);
  };
  assert.deepEqual(differences(flip), [13, 14, 33, 34]);
  assert.deepEqual(face(initial(wide), 'U').slice(12), [2, 2, 2, 2]);
  assert.deepEqual(differences(opposite), [33, 34, 81, 82]);
  assert.deepEqual(differences(adjacent), [17, 18, 33, 34]);
  for (const item of [flip, wide, opposite, adjacent]) {
    assertPaired(initial(item));
    assertWhiteCross(initial(item));
    assert.equal(item.algorithms.length, 3);
    for (const alg of item.algorithms) assert.deepEqual(solve(item, alg), goal);
  }
  assert.equal(checkCase(adjacent, adjacent.setup, opposite.algorithms[0]), false);
});

test('4×4 · Проверка личных формул различает свободные детали и защищённые', () => {
  const first = lesson('BEGIN_4X4-0').cases[0];
  const edge = lesson('BEGIN_4X4-5').cases[0];
  const hoya = lesson('FOUR_HOYA_END').cases[0];
  assert.ok(checkCase(first, first.setup, first.algorithms[0] + ' B'));
  assert.ok(checkCase(edge, edge.setup, edge.algorithms[0] + ' U'));
  assert.equal(checkCase(edge, edge.setup, edge.algorithms[0] + ' D'), false);
  assert.equal(checkCase(edge, edge.setup, edge.algorithms[0] + "2U R 2U'"), false);
  assert.equal(checkCase(hoya, hoya.setup, "U 2R U' 2R'"), false);
  assert.equal(checkCase(hoya, 'ошибка', hoya.algorithms[0]), false);
});
