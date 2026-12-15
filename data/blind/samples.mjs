import { BLIND_ALGORITHMS, solveBlind } from './core.mjs';
import { generateScrambleMoves } from '../solver/scramble.mjs';

// Each staged scramble starts with white up and green in front. Keep the
// teaching order of the two bare swaps, even though a shorter setup exists.
const examples = Object.freeze({
  pair: [...BLIND_ALGORITHMS.south, ...BLIND_ALGORITHMS.west].join(' '),
  // Shortened inverse of К, Р, Ж, Ё. Its sticker permutation is tested below.
  four: "L' B' L2 B2 D2 L2 U2 F2 D2 F' R2 U2 D' R' D U' B U L'",
  U: 'U',
  break: "M2 U M2 U2 M2 U M2",
  double: "M2 D M2 D'",
  home: "M' D M D2 M' D M",
  flip: "U M' U M' U M' U2 M U M U M U",
  corners: "R U' L' U R' U' L U",
  cornerBreak: "F2 L U2 B2 L' F2 R D2 B2 R'",
  twist: "L' D' L D L' D' L D U' D' L' D L D' L' D L U",
});

let previousMoves;
export function sample(key, azbuka) {
  if (Object.hasOwn(examples, key)) return examples[key];
  if (key !== 'mixed') throw new Error('Для этого задания нет начальной позиции.');
  // A full practice round must have both blocks. Use the same random-turn
  // generator as the rest of the app, avoiding immediate repetitions.
  for (let attempt = 0; attempt < 8; attempt++) {
    previousMoves = generateScrambleMoves({ previousMoves });
    const raw = previousMoves.join(' ');
    const result = solveBlind(raw, azbuka);
    if (result.edges.length && result.corners.length) return raw;
  }
  throw new Error('Не удалось подобрать скрамбл для обоих блоков. Повторите попытку.');
}
