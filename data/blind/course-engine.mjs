import { generateScrambleMoves } from '../solver/scramble.mjs';
import { solveBlind, listRecipes, BLIND_ALGORITHMS } from './core.mjs';
import { SOLVED, applyAlg, invertAlg, parseAlg, FACE_NAMES, EDGE_FACELETS, CORNER_FACELETS } from '../solver/core.mjs';
import { solvePattern } from '../puzzles/vendor/cubing/chunks/search-dynamic-solve-3x3x3-6UMZH4WB.js';

export { listRecipes, listStickers, validateOverride, solveBlind } from './core.mjs';

function count(value, maximum, title) {
  if (value == null || value === '' || value === 'any') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > maximum)
    throw new Error(title + ' — целое число от 0 до ' + maximum + '.');
  return n;
}

function condition(value, choices) {
  if (value == null || value === '') return 'any';
  if (!choices.includes(value)) throw new Error('Проверьте параметры учебного скрамбла.');
  return value;
}

// A cycle through the buffer costs one shot per other piece. Every disjoint
// cycle costs one extra shot (its beginning is the break). A singleton is a
// flipped edge or twisted corner, using two different stickers of one piece.
function profiles(size, wanted, orientation) {
  const choices = [];
  for (let used = 0; used <= size; used++) {
    for (let breaks = 0; breaks <= used; breaks++) {
      const letters = used + breaks;
      if (wanted != null && wanted !== letters) continue;
      const min = Math.max(0, 2 * breaks - used, orientation === 'yes' ? 1 : 0);
      const max = orientation === 'no' ? 0 : breaks;
      if (max >= min) choices.push({ letters, breaks, min, max });
    }
  }
  return choices;
}

function pick(items, rng) {
  return items[Math.floor(rng() * items.length)];
}

function block(profile, groups, recipes, rng) {
  const {letters, breaks, min, max} = profile;
  const singletons = min + Math.floor(rng() * (max - min + 1));
  const lengths = Array.from({length: breaks}, (_, i) => i < singletons ? 1 : 2);
  // Fill the longer cycles and the buffer cycle with remaining pieces.
  let bufferLength = 0;
  let spare = letters - breaks - (2 * breaks - singletons);
  for (; spare > 0; spare--) {
    const index = singletons + Math.floor(rng() * (breaks - singletons + 1));
    if (index === breaks) bufferLength++;
    else lengths[index]++;
  }
  const available = groups.filter(group => recipes.has(group[0]));
  const result = [];
  function take() {
    const index = Math.floor(rng() * available.length);
    const group = available.splice(index, 1)[0];
    const target = pick(group, rng);
    result.push(...recipes.get(target));
    return {group, target};
  }
  for (let i = 0; i < bufferLength; i++) take();
  for (const length of lengths) {
    const {group, target} = take();
    for (let i = 1; i < length; i++) take();
    // Closing on the same sticker for a singleton would cancel both shots.
    const end = length === 1 ? pick(group.filter(x => x !== target), rng) : target;
    result.push(...recipes.get(end));
  }
  return result;
}

// The last search turn can cancel the first turn of the inverse shift.
// Opposite faces commute, so R L R' can be reduced to just L as well.
function compactTurns(turns) {
  const opposite = { R:'L', L:'R', F:'B', B:'F', U:'D', D:'U' };
  const suffix = [null, '', '2', "'"];
  const output = [];
  for (const turn of turns) {
    const face = turn[0];
    const index = output.length - (output.at(-1)?.[0] === opposite[face] ? 2 : 1);
    if (output[index]?.[0] !== face) {
      output.push(turn);
      continue;
    }
    const sum = (suffix.indexOf(output[index].slice(1)) + suffix.indexOf(turn.slice(1))) % 4;
    if (sum) output[index] = face + suffix[sum];
    else output.splice(index, 1);
  }
  return output;
}

/** Compose valid blind cycles and give the student a short ordinary scramble.
 * The requested counts refer to letters, including cycle breaks, and never
 * include «экватор». Orientation flags refer to non-buffer singletons.
 */
export function generateBlind(azbuka, options = {}) {
  const rng = options.rng ?? Math.random;
  const edges = count(options.edges, 22, 'Число букв рёбер');
  const corners = count(options.corners, 14, 'Число букв углов');
  const breaks = count(options.breaks, 18, 'Число переплавок');
  const parity = condition(options.parity, ['odd','even','any']);
  const flipped = condition(options.flipped, ['yes','no','any']);
  const twisted = condition(options.twisted, ['yes','no','any']);
  if (edges === 0 && corners === 0) throw new Error('Выберите хотя бы одну букву. Иначе куб уже собран.');
  if (edges != null && corners != null && edges % 2 !== corners % 2)
    throw new Error('Чётность должна совпадать у рёбер и углов. Измените один из счётчиков.');
  if (parity !== 'any' && [edges,corners].some(n => n != null && (n % 2 === 1) !== (parity === 'odd')))
    throw new Error('Для экватора нужны два нечётных блока. Без экватора оба блока чётные.');
  const edgeProfiles = profiles(11, edges, flipped);
  const cornerProfiles = profiles(7, corners, twisted);
  const pairs = [];
  for (const edge of edgeProfiles) for (const corner of cornerProfiles) {
    if (edge.letters + corner.letters === 0 || edge.letters % 2 !== corner.letters % 2) continue;
    if (parity !== 'any' && (edge.letters % 2 === 1) !== (parity === 'odd')) continue;
    if (breaks != null && edge.breaks + corner.breaks !== breaks) continue;
    pairs.push([edge, corner]);
  }
  if (!pairs.length) throw new Error('Эти условия несовместимы. Измените число переплавок или разрешите случайную ориентацию деталей.');
  const [edge,corner] = pick(pairs, rng);
  // The target stickers of edge and corner recipes are disjoint.
  const recipes = new Map(listRecipes(azbuka).map(item => [item.target, item.moves]));
  const moves = [
    ...block(edge, EDGE_FACELETS, recipes, rng),
    ...(edge.letters % 2 ? BLIND_ALGORITHMS.equator : []),
    ...block(corner, CORNER_FACELETS, recipes, rng),
  ];
  const initial = applyAlg(SOLVED, invertAlg(moves));
  // min2phase uses the same face order. Keep the teaching algorithms separate:
  // the student sees an ordinary scramble even for hundreds of execution moves.
  // A pure superflip or an all-twist case is exceptionally slow for two-phase
  // search. Break its symmetry first, then undo these moves in the scramble.
  const shift = generateScrambleMoves({rng}).slice(0, 7);
  const facelets = Array.from(applyAlg(initial, shift), color => FACE_NAMES[color]).join('');
  const scramble = compactTurns(invertAlg([...shift, ...parseAlg(solvePattern(facelets))]));
  const result = solveBlind(scramble.join(' '), azbuka, { overrides: options.overrides });
  const matches = (steps, profile, orientation) =>
    steps.length === profile.letters &&
    steps.filter(step => step.action === 'break').length === profile.breaks &&
    (orientation === 'any' || steps.some(step => step.inPlaceOrientation) === (orientation === 'yes'));
  if (!initial.every((color,i) => result.initial[i] === color) ||
      !matches(result.edges, edge, flipped) || !matches(result.corners, corner, twisted)) {
    throw new Error('Не удалось подтвердить параметры учебного скрамбла.');
  }
  return result;
}
