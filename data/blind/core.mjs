import {
  applyAlg, centers, CORNER_FACELETS, EDGE_FACELETS, invertAlg,
  parseAlg, restoreFrameSequence, SOLVED, validate,
} from '../solver/core.mjs';

// The RG2 alphabet uses B,L,U,R,D,F. The 3D model uses U,R,F,D,L,B.
const TRAINER_TO_MODEL_FACE = [5, 4, 0, 1, 3, 2];
const IDENTITY = Uint8Array.from({ length: 54 }, (_, index) => index);
const targetCenters = centers(SOLVED);
const colorState = state => Uint8Array.from(state, index => Math.floor(index / 9));
const frozen = array => Object.freeze(array);

export const EQUATOR_WORD = 'экватор';
export const BLIND_ALGORITHMS = Object.freeze({
  west: frozen(parseAlg("R U R' U' R' F R2 U' R' U' R U R' F'")),
  south: frozen(parseAlg("R U R' F' R U R' U' R' F R2 U' R' U'")),
  equator: frozen(parseAlg("R U R' F' R U2 R' U2 R' F R U R U2 R' U'")),
  australia: frozen(parseAlg("F R U' R' U' R U R' F' R U R' U' R' F R F'")),
});

const algorithmNames = {
  west: 'Запад', south: 'Юг', equator: EQUATOR_WORD, australia: 'Австралия',
};
const algorithmLessons = {
  west: 'BLIND-2', south: 'BLIND-6', equator: 'BLIND-18', australia: 'BLIND-20',
};

// The setup moves are indexed by the oriented sticker in the bundled azbuka.
// Reference: Rozov Anton's RG2.kotlin BlindMoves.kt and the Chechnev lessons.
// The inverses are generated and the effect of every full recipe is checked.
const edgeSetups = {
  1: ["D2 M'", 'south'], 3: ['L', 'west'], 5: ["Dw2 L'", 'west'],
  7: ['M', 'south'], 10: ["Dw L'", 'west'], 12: ["D M'", 'south'],
  14: ["L2 D M'", 'south'], 16: ["Dw' L", 'west'], 19: ["M2 D' L2", 'west'],
  21: ['', 'west'], 25: ['', 'south'], 28: ['Dw L', 'west'],
  32: ["D' M'", 'south'], 34: ["Dw' L'", 'west'], 37: ['D L2', 'west'],
  39: ['D2 L2', 'west'], 41: ['L2', 'west'], 43: ["D' L2", 'west'],
  46: ["M D' L2", 'west'], 48: ["L'", 'west'], 50: ['Dw2 L', 'west'],
  52: ["M'", 'south'],
};
const cornerSetups = {
  0: 'D2 R', 2: "D' F'", 8: "R'", 9: "D2 F'", 15: 'D R', 17: 'F',
  20: "R D' F'", 24: "F' D R", 26: '', 27: "R2 F'", 29: "R F'",
  33: "R' F'", 35: "F'", 36: 'R2', 38: "D' R2", 42: 'D R2',
  44: 'D2 R2', 45: "F' D F'", 47: 'F R', 51: "D F'", 53: 'R',
};

const kindData = {
  edge: {
    groups: EDGE_FACELETS, next: 'dopEdge', addresses: 'mainEdge', buffer: 23,
    priority: [21, 25, 48, 3, 41, 43, 37, 39, 7, 34, 28],
  },
  corner: {
    groups: CORNER_FACELETS, next: 'dopCorner', addresses: 'mainCorner', buffer: 18,
    priority: [26, 44, 36, 42, 38, 20, 24],
  },
};

function isIdentity(state, indices) {
  return indices.every(index => state[index] === index);
}

function swapExpected(permutation, groupA, groupB, firstA, firstB) {
  const startA = groupA.indexOf(firstA);
  const startB = groupB.indexOf(firstB);
  for (let offset = 0; offset < groupA.length; offset++) {
    const a = groupA[(startA + offset) % groupA.length];
    const b = groupB[(startB + offset) % groupB.length];
    permutation[a] = b;
    permutation[b] = a;
  }
}

function makeRecipe(setupText, algorithmKey, algorithms = BLIND_ALGORITHMS) {
  const setup = frozen(parseAlg(setupText));
  const algorithm = algorithms[algorithmKey];
  const undo = frozen(invertAlg(setup));
  return {
    key: algorithmKey, name: algorithmNames[algorithmKey], lessonId: algorithmLessons[algorithmKey],
    setup, algorithm, undo, moves: frozen([...setup, ...algorithm, ...undo]),
  };
}

const westEffect = applyAlg(IDENTITY, BLIND_ALGORITHMS.west);
const australiaEffect = applyAlg(IDENTITY, BLIND_ALGORITHMS.australia);
const equatorEffect = applyAlg(IDENTITY, BLIND_ALGORITHMS.equator);
const alphabetCache = new WeakMap();

function mapAlphabet(azbuka, kind) {
  const { groups, next, addresses, priority, buffer } = kindData[kind];
  const stickers = azbuka.alphabets?.maxim;
  if (!Array.isArray(stickers) || stickers.length !== 54 || !azbuka[next] || !azbuka[addresses]) {
    throw new Error('В приложении отсутствует полная азбука Максима Чечнева.');
  }

  const groupBySticker = new Map(groups.flatMap(group => group.map(index => [index, group])));
  const faceOfTrainerSticker = index => TRAINER_TO_MODEL_FACE[Math.floor(index / 9)];
  const originalToModel = new Map();
  for (const original of Object.values(azbuka[addresses])) {
    const pieceColors = [faceOfTrainerSticker(original)];
    let sibling = original;
    for (let side = 1; side < groups[0].length; side++) {
      sibling = azbuka[next][sibling];
      pieceColors.push(faceOfTrainerSticker(sibling));
    }
    const piece = groups.find(group => group.every(index => pieceColors.includes(SOLVED[index])));
    const sticker = piece?.find(index => SOLVED[index] === pieceColors[0]);
    if (sticker === undefined || originalToModel.has(original)) {
      throw new Error('Не удалось сопоставить наклейки азбуки и модели куба.');
    }
    originalToModel.set(original, sticker);
  }

  if (new Set(originalToModel.values()).size !== 24 ||
      new Set([...originalToModel.keys()].map(index => stickers[index])).size !== 24) {
    throw new Error('В каждом разделе азбуки должно быть 24 разные наклейки и буквы.');
  }

  const bufferSticker = originalToModel.get(buffer);
  const bufferGroup = groupBySticker.get(bufferSticker);
  const expectedBuffer = kind === 'edge' ? EDGE_FACELETS[0][0] : CORNER_FACELETS[2][0];
  if (bufferSticker !== expectedBuffer) throw new Error('Буфер азбуки не совпадает с заданным хватом.');

  const recipes = new Map();
  for (const [original, target] of originalToModel) {
    if (bufferGroup.includes(target)) continue;
    const [setup, key] = kind === 'edge' ? edgeSetups[original] : [cornerSetups[original], 'australia'];
    const recipe = makeRecipe(setup, key);
    const permutation = applyAlg(IDENTITY, recipe.moves);
    const collateral = kind === 'edge' ? CORNER_FACELETS.flat() : EDGE_FACELETS.flat();
    const collateralEffect = kind === 'edge' ? westEffect : australiaEffect;
    const expected = Uint8Array.from(IDENTITY);
    for (const index of collateral) expected[index] = collateralEffect[index];
    swapExpected(expected, bufferGroup, groupBySticker.get(target), bufferSticker, target);
    if (!expected.every((index, position) => permutation[position] === index)) {
      throw new Error(`Установочные ходы не совпали с адресом ${stickers[original]}.`);
    }
    recipes.set(target, { ...recipe, permutation, letter: stickers[original] });
  }
  const breakTargets = priority.map(index => originalToModel.get(index));
  if (new Set(breakTargets.map(index => groupBySticker.get(index))).size !== groups.length - 1 ||
      breakTargets.some(index => !recipes.has(index))) {
    throw new Error('Порядок переплавки не покрывает все детали.');
  }
  const labels = Array.from(originalToModel, ([original, target]) => ({
    letter: stickers[original], target, group: groupBySticker.get(target),
    buffer: bufferGroup.includes(target), primary: target === bufferSticker,
  }));
  return { recipes, breakTargets, groupBySticker, bufferSticker, bufferGroup, indices: groups.flat(), labels };
}

function getAlphabet(azbuka) {
  if (!azbuka || typeof azbuka !== 'object') throw new Error('Не удалось загрузить азбуку Чечнева.');
  if (!alphabetCache.has(azbuka)) {
    alphabetCache.set(azbuka, { edge: mapAlphabet(azbuka, 'edge'), corner: mapAlphabet(azbuka, 'corner') });
  }
  return alphabetCache.get(azbuka);
}

export function listStickers(azbuka, kind) {
  if (kind !== 'edge' && kind !== 'corner') throw new Error('Выберите рёбра или углы.');
  return getAlphabet(azbuka)[kind].labels.map(label => ({ ...label, group: [...label.group] }));
}

function checkedMoves(raw, expected, setup = false) {
  if (typeof raw !== 'string' || raw.length > 1500) throw new Error('Допустимо до 1500 символов.');
  const moves = parseAlg(raw);
  if (!setup && !moves.length) throw new Error('Введите алгоритм.');
  if (moves.length > 150) throw new Error('Допустимо до 150 ходов после раскрытия скобок.');
  // Compare permutations, not colours. This includes the other piece type,
  // the centres and sticker orientation, even on a fully solved input.
  const full = setup ? [...moves, ...setup, ...invertAlg(moves)] : moves;
  const actual = applyAlg(IDENTITY, full);
  if (!actual.every((id, i) => id === expected[i])) {
    throw new Error(setup ? 'Эта установка меняет другую наклейку или нарушает побочную перестановку.'
      : 'Перестановка не совпадает с исходной. Проверьте все детали, ориентацию и хват.');
  }
  return frozen(moves);
}

function customized(azbuka, overrides) {
  const original = getAlphabet(azbuka);
  if (!overrides || !Object.keys(overrides).length) return { ...original, algorithms: BLIND_ALGORITHMS };
  const algorithms = { ...BLIND_ALGORITHMS };
  for (const [key, moves] of Object.entries(BLIND_ALGORITHMS)) {
    if (Object.hasOwn(overrides, key)) algorithms[key] = checkedMoves(overrides[key], applyAlg(IDENTITY, moves));
  }
  const alphabet = { algorithms: algorithms };
  for (const kind of ['edge', 'corner']) {
    const recipes = new Map();
    for (const [target, recipe] of original[kind].recipes) {
      const id = kind + ':' + recipe.letter;
      const algorithm = algorithms[recipe.key];
      const setup = Object.hasOwn(overrides, id)
        ? checkedMoves(overrides[id], recipe.permutation, algorithm) : recipe.setup;
      const undo = frozen(invertAlg(setup));
      recipes.set(target, { ...recipe, setup, algorithm, undo, moves: frozen([...setup, ...algorithm, ...undo]) });
    }
    alphabet[kind] = { ...original[kind], recipes };
  }
  return alphabet;
}

export function listRecipes(azbuka, overrides = {}) {
  const alphabet = customized(azbuka, overrides);
  return ['edge', 'corner'].flatMap(kind => {
    const { recipes, bufferSticker } = alphabet[kind];
    return Array.from(recipes, ([target, recipe]) => {
      const { letter, key, name, lessonId, setup, algorithm, undo, moves } = recipe;
      return { id: kind + ':' + letter, kind, letter, target, buffer: bufferSticker, key, name, lessonId,
        setup, algorithm, undo, moves };
    }).sort((a,b) => a.letter.localeCompare(b.letter, 'ru'));
  });
}

export function validateOverride(azbuka, id, raw, overrides = {}) {
  try {
    if (Object.hasOwn(BLIND_ALGORITHMS, id)) {
      return { valid: true, moves: checkedMoves(raw, applyAlg(IDENTITY, BLIND_ALGORITHMS[id])) };
    }
    const [kind, letter] = String(id).split(':');
    if (!letter || !['edge','corner'].includes(kind) || id !== kind + ':' + letter)
      throw new Error('Выберите нужную букву.');
    const { recipes } = getAlphabet(azbuka)[kind];
    const recipe = Array.from(recipes.values()).find(entry => entry.letter === letter);
    if (!recipe) throw new Error('Для этой буквы нет установки.');
    const algorithm = Object.hasOwn(overrides, recipe.key)
      ? checkedMoves(overrides[recipe.key], applyAlg(IDENTITY, recipe.algorithm)) : recipe.algorithm;
    return { valid: true, moves: checkedMoves(raw, recipe.permutation, algorithm) };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function followBuffer(initial, kind, alphabet, breaks, offset) {
  const { recipes, breakTargets, groupBySticker, bufferSticker, bufferGroup, indices } = alphabet;
  let state = initial;
  let cycle = 1;
  const steps = [];
  while (!isIdentity(state, indices)) {
    const inBuffer = state[bufferSticker];
    const breakCycle = bufferGroup.includes(inBuffer);
    // Keep the customary choice first, but allow a break at any unsolved
    // non-buffer sticker. No arbitrary target may override an ordinary shot.
    const options = breakCycle ? breakTargets.flatMap(first => {
      const group = groupBySticker.get(first);
      if (isIdentity(state, group)) return [];
      return [first, ...group.filter(i => i !== first)].map(target => ({ target, letter: recipes.get(target).letter }));
    }) : [];
    const requested = breaks?.[offset + steps.length];
    const selected = requested == null ? options[0] : options.find(option => option.letter === requested);
    if (requested != null && !selected) throw new Error('Выбранная буква не подходит для переплавки на этом шаге.');
    const target = breakCycle ? selected?.target : inBuffer;
    const recipe = recipes.get(target);
    if (!recipe || steps.length >= 30) {
      throw new Error(`Не удалось замкнуть цепочку ${kind === 'edge' ? 'рёбер' : 'углов'}.`);
    }

    const before = colorState(state);
    const targetGroup = groupBySticker.get(target);
    const inPlaceOrientation = breakCycle && targetGroup.every(index => targetGroup.includes(state[index]));
    state = Uint8Array.from(recipe.permutation, index => state[index]);
    steps.push({
      kind, action: breakCycle ? 'break' : 'shot', letter: recipe.letter,
      buffer: bufferSticker, target, cycle, options, key: recipe.key,
      closesCycle: bufferGroup.includes(state[bufferSticker]), inPlaceOrientation,
      before, after: colorState(state),
      moves: recipe.moves, setup: recipe.setup, algorithm: recipe.algorithm,
      undo: recipe.undo, name: recipe.name, lessonId: recipe.lessonId,
    });
    if (steps.at(-1).closesCycle) cycle++;
  }
  return { state, steps };
}

export function solveBlind(raw, azbuka, { breaks, overrides } = {}) {
  if (typeof raw !== 'string' || raw.length > 2000) throw new Error('Вставьте скрамбл длиной до 2000 символов.');
  if (!raw.trim()) throw new Error('Вставьте скрамбл или сгенерируйте новый.');
  const scramble = parseAlg(raw);
  if (scramble.length > 250) throw new Error('Скрамбл должен содержать не больше 250 ходов.');
  const scrambled = applyAlg(IDENTITY, scramble);
  const scrambledColors = colorState(scrambled);
  const reorientation = restoreFrameSequence(scrambledColors, targetCenters);
  let state = applyAlg(scrambled, reorientation);
  const initial = colorState(state);
  const validation = validate(initial);
  if (!validation.valid) throw new Error(validation.errors.map(error => error.message).join(' '));
  const alphabet = customized(azbuka, overrides);

  const edges = followBuffer(state, 'edge', alphabet.edge, breaks, 0);
  state = edges.state;
  let parity = null;
  if (edges.steps.length % 2 === 1) {
    const before = colorState(state);
    state = Uint8Array.from(equatorEffect, index => state[index]);
    parity = {
      kind: 'parity', action: 'parity', letter: null, buffer: null, target: null,
      before, after: colorState(state), ...makeRecipe('', 'equator', alphabet.algorithms),
    };
  }
  const corners = followBuffer(state, 'corner', alphabet.corner, breaks, edges.steps.length + Number(!!parity));
  if (edges.steps.length % 2 !== corners.steps.length % 2 || !isIdentity(corners.state, IDENTITY)) {
    throw new Error('Цепочка не прошла проверку полной сборки.');
  }

  return {
    scramble, scrambled: scrambledColors, reorientation, initial,
    edges: edges.steps, parity, corners: corners.steps, final: colorState(corners.state),
    steps: [...edges.steps, ...(parity ? [parity] : []), ...corners.steps],
  };
}
