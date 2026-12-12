import { SOLVED, EDGE_FACELETS, applyAlg, applyMove, isOLL } from '../solver/core.mjs';
import { compileCatalog, moveMetrics } from '../solver/catalog.mjs';

// A legal, symmetric OLL 20 with yellow on U, blue on F and red on R.
// Each choice is replayed on this same cube, independent of its final PLL.
export function snowflakeState() {
  const state = applyAlg(SOLVED, 'x2');
  for (const [top, side] of EDGE_FACELETS.slice(0, 4)) {
    [state[top], state[side]] = [state[side], state[top]];
  }
  return state;
}

const plans = [
  {
    key: 'speed', title: 'На скорость', groups: [3, 3, 1, 3],
    explanation: 'Самый быстрый по оценке решателя. Две похожие связки по обе стороны от M2.',
    grip: 'Большие пальцы на передней грани. На M опусти средний столбец к себе. На M2 прокрути его на пол-оборота.'
  },
  {
    key: 'balance', title: 'Баланс', groups: [1, 4, 5, 1],
    record: 'scdb-bae141f8168c649f7d27',
    explanation: 'Всего на ход длиннее. Между S и S′ работают только правая и верхняя грани.',
    grip: 'Большие пальцы спереди. Сдвинь средний слой между передней и задней гранями по часовой стрелке (S). Дальше — пиф-паф правой рукой.'
  },
  {
    key: 'memory', title: 'Легко запомнить', groups: [4, 4, 4, 4],
    record: 'scdb-5e01bf9b732d1f0594eb',
    explanation: 'Два блока по четыре повтора. В середине меняется только направление среднего слоя.',
    grip: 'Держи куб за левую и правую части. На M′ подними средний столбец от себя, на M опусти к себе. Верх всегда крути в одну сторону.'
  }
];

export function snowflakeChoices(data, initial = snowflakeState()) {
  const catalog = compileCatalog({ records: data.records.filter(record =>
    record.family === 'OLL' && ['OLL 20', 'OLL-0'].includes(record.caseId)) });
  const direct = catalog.records.filter(({moves}) =>
    !moveMetrics(moves).rotations && !/^U/.test(moves[0]) && isOLL(applyAlg(initial, moves)));
  direct.sort((a, b) => moveMetrics(a.moves).score - moveMetrics(b.moves).score);
  return plans.map(plan => {
    const record = plan.record ? direct.find(r => r.id === plan.record) : direct[0];
    if (!record || record.moves.length !== plan.groups.reduce((n, size) => n + size, 0)) {
      throw new Error('Проверь формулу OLL 20 в каталоге: ' + plan.key);
    }
    const frames = [initial];
    for (const move of record.moves) frames.push(applyMove(frames.at(-1), move));
    return { ...plan, id: record.id, moves: record.moves, frames, score: moveMetrics(record.moves).score };
  });
}
