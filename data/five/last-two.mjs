// The four wings are read from the left towards the right in a single fixed
// U view, UF first, then UB. A/B names the source midge and lowercase means
// the wing is flipped relative to that midge. The solved key AABB is omitted.
// Solutions grouped by simulated permutation, including reflections and
// compositions of shorter cases. See five-cases.test.mjs for exhaustive checks.
// L2E conventions: https://www.cubeskills.com/tutorials/last-2-edges-algorithms-5x5
export const lastTwo = {
  aaBB: ["Паритет на UF", "", "2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2", "Rw2 B2 U2 Lw U2 Rw' U2 Rw U2 F2 Rw F2 Lw' B2 Rw2", "Rw2 B2 Lw F2 Rw' F2 U2 Rw' U2 Rw U2 Lw' U2 B2 Rw2"],
  AAbb: ["Паритет на UB", "", "2R2 F2 U2 2L' U2 2R U2 2R' U2 B2 2R' B2 2L F2 2R2", "Rw2 F2 U2 Lw' U2 Rw U2 Rw' U2 B2 Rw' B2 Lw F2 Rw2", "Rw2 F2 Lw' B2 Rw B2 U2 Rw U2 Rw' U2 Lw U2 F2 Rw2"],
  aabb: ["Обе середины развёрнуты", "U' R' U R' F R F'", "2R' 2L U' R' U R' F R F' 2R 2L'", "Rw' Lw U' R' U R' F R F' Rw Lw'", "2L 2R' F R' F' R U' R U 2L' 2R"],
  BBAA: ["Обмен двух пар", "", "2R2 F2 U2 2R2 U2 F2 2R2", "Rw2 F2 U2 Rw2 U2 F2 Rw2", "2L2 F2 U2 2L2 U2 F2 2L2"],
  bbaa: ["Обмен пар с разворотом", "U' R' U R' F R F'", "2R2 F2 U2 2R2 U2 F2 2R 2L U' R' U R' F R F' 2R 2L'", "Rw2 F2 U2 Rw2 U2 F2 Rw Lw U' R' U R' F R F' Rw Lw'", "2L2 F2 U2 2L2 U2 F2 2L' 2R' F R' F' R U' R U 2L' 2R"],
  BaBa: ["Спереди справа зелёный сверху", "U' R' U R' F R F'", "2R' U' R' U R' F R F' 2R", "Rw' U' R' U R' F R F' Rw", "Rw' F R' F' R U' R U Rw"],
  aBaB: ["Спереди слева зелёный сверху", "U L U' L F' L' F", "2L U L U' L F' L' F 2L'", "Lw U L U' L F' L' F Lw'", "Lw F' L F L' U L' U' Lw'"],
  AbAb: ["Спереди справа синий сверху", "U R U' R B' R' B", "2R U R U' R B' R' B 2R'", "Rw U R U' R B' R' B Rw'", "Rw B' R B R' U R' U' Rw'"],
  bAbA: ["Спереди слева синий сверху", "U' L' U L' B L B'", "2L' U' L' U L' B L B' 2L", "Lw' U' L' U L' B L B' Lw", "Lw' B L' B' L U' L U Lw"],
  ABAB: ["Обмен по диагонали ↖", "F2", "2L2 U2 2L' U2 2L U2 2L' U2 2L' F2 2L' U2 2L U2 2L", "Lw2 U2 Lw' U2 Lw U2 Lw' U2 Lw' F2 Lw' U2 Lw U2 Lw", "2R2 U2 2R' U2 2R U2 2R' U2 2R' B2 2R' U2 2R U2 2R"],
  BABA: ["Обмен по диагонали ↗", "F2", "2R2 U2 2R U2 2R' U2 2R U2 2R F2 2R U2 2R' U2 2R'", "Rw2 U2 Rw U2 Rw' U2 Rw U2 Rw F2 Rw U2 Rw' U2 Rw'", "2L2 U2 2L U2 2L' U2 2L U2 2L B2 2L U2 2L' U2 2L'"],
  abab: ["Два ряда зелёный–синий", "", "2R' U2 2R2 U2 2R U2 2R' U2 2R U2 2R2 U2 2R'", "Rw' U2 Rw2 U2 Rw U2 Rw' U2 Rw U2 Rw2 U2 Rw'", "2L' U2 2L2 U2 2L U2 2L' U2 2L U2 2L2 U2 2L'"],
  baba: ["Два ряда синий–зелёный", "", "2R U2 2R2 U2 2R' U2 2R U2 2R' U2 2R2 U2 2R", "Rw U2 Rw2 U2 Rw' U2 Rw U2 Rw' U2 Rw2 U2 Rw", "2L U2 2L2 U2 2L' U2 2L U2 2L' U2 2L2 U2 2L"],
  ABba: ["Пёстрая полоса сзади · слева синий", "U' R' U R' F R F' U L U' L F' L' F", "2R' 2L U' R' U R' F R F' 2R U L U' L F' L' F 2L'", "Rw' Lw U' R' U R' F R F' Rw U L U' L F' L' F Lw'", "Rw' Lw U' R' U R' F R F' Rw F' L F L' U L' U' Lw'"],
  BAab: ["Пёстрая полоса сзади · слева зелёный", "", "2L 2R' F R' F' R U' R U 2L' U' R' U R' F R F' 2R", "Lw Rw' F R' F' R U' R U Lw' U' R' U R' F R F' Rw", "Lw Rw' F R' F' R U' R U Lw' F R' F' R U' R U Rw"],
  abBA: ["Пёстрая полоса спереди · слева зелёный", "F R' F' R U' R U U R U' R B' R' B", "2L 2R' F R' F' R U' R U 2L' 2R2 U R U' R B' R' B 2R'", "Lw Rw' F R' F' R U' R U Lw' Rw2 U R U' R B' R' B Rw'", "Lw Rw' F R' F' R U' R U Lw' Rw2 B' R B R' U R' U' Rw'"],
  baAB: ["Пёстрая полоса спереди · слева синий", "U' R' U R' F R F' U' L' U L' B L B'", "2R' 2L U' R' U R' F R F' 2R 2L2 U' L' U L' B L B' 2L", "Rw' Lw U' R' U R' F R F' Rw Lw2 U' L' U L' B L B' Lw", "Rw' Lw U' R' U R' F R F' Rw Lw2 B L' B' L U' L U Lw"],
  AbBa: ["Справа синий и зелёный", "L' U2 L' U2 x U2 L' U2 x' R U2 R' U2 L2", "Lw' U2 Lw' U2 x U2 Lw' U2 3Lw U2 Rw' U2 Lw2", "Lw2 U2 Rw U2 3Lw' U2 Lw U2 x' U2 Lw U2 Lw", "2L' U2 2L' U2 x U2 2L' U2 3Lw U2 2R' U2 2L2"],
  bAaB: ["Слева синий и зелёный", "R U2 R U2 x U2 R U2 L' x' U2 L U2 R2", "Rw U2 Rw U2 x U2 Rw U2 3Rw' U2 Lw U2 Rw2", "Rw2 U2 Lw' U2 3Rw U2 Rw' U2 x' U2 Rw' U2 Rw'", "2R U2 2R U2 x U2 2R U2 3Rw' U2 2L U2 2R2"],
  BaAb: ["Справа зелёный и синий", "L U2 L' U2 x L U2 L' U2 L' U2 L U2 L' U2 L2 x'", "Lw U2 Lw' U2 3Rw U2 Lw' U2 Lw' U2 Lw U2 Lw' U2 Lw2 x'", "Lw' U2 Lw U2 3Rw' U2 Lw U2 Lw U2 Lw' U2 Lw U2 Lw2 x", "2L U2 2L' U2 3Rw U2 2L' U2 2L' U2 2L U2 2L' U2 2L2 x'"],
  aBbA: ["Слева зелёный и синий", "R' U2 R U2 R' x U2 R U2 R U2 R' U2 R U2 R2 x'", "Rw' U2 Rw U2 3Lw' U2 Rw U2 Rw U2 Rw' U2 Rw U2 Rw2 x'", "Rw U2 Rw' U2 3Lw U2 Rw' U2 Rw' U2 Rw U2 Rw' U2 Rw2 x", "2R' U2 2R U2 3Lw' U2 2R U2 2R U2 2R' U2 2R U2 2R2 x'"],
  BBaa: ["Две зелёные наклейки сзади", "R2 F2 R U2 R U2 x U2 R U2 R' U2 R U2 R2 x'", "Rw2 F2 Rw U2 Rw U2 x U2 Rw U2 Rw' U2 Rw U2 Rw2 x'", "Lw2 F2 Lw' U2 Lw' U2 x U2 Lw' U2 Lw U2 Lw' U2 Lw2 x'", "2R2 F2 2R U2 2R U2 x U2 2R U2 2R' U2 2R U2 2R2 x'"],
  bbAA: ["Две синие наклейки спереди", "R2 B2 R' U2 R' U2 x' U2 R' U2 R U2 R' U2 R2 x", "Rw2 B2 Rw' U2 Rw' U2 x' U2 Rw' U2 Rw U2 Rw' U2 Rw2 x", "Lw2 B2 Lw U2 Lw U2 x' U2 Lw U2 Lw' U2 Lw U2 Lw2 x", "2R2 B2 2R' U2 2R' U2 x' U2 2R' U2 2R U2 2R' U2 2R2 x"]
};
