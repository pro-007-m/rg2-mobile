import { reaches, sceneDiagram } from './workshop.mjs';
export { indexWorkshop } from './workshop.mjs';
import { SOLVED, applyAlg, applyMove, invertAlg, isOLL, isF2L, isSolved } from '../solver/core.mjs';
import { pairDiagram } from './f2l.mjs';
export { indexPairs, pairGroups } from './f2l.mjs';
import { pllDiagram } from './pll.mjs';
export { indexPLL } from './pll.mjs';
import { collDiagram, isCOLL } from './coll.mjs';
export { indexCOLL, collGroups } from './coll.mjs';
import { snowflakeChoices } from './snowflake-case.mjs';
import { setups } from './setups.mjs';
export { gridKeys } from './keys.mjs';

export const marks = move => move.replace("'",'′');
const face = move => move.replace(/['2]/g,'');
const hand = (moves) => {
  const bases = new Set(moves.map(face));
  if (bases.has('Bw')) return 'Bw поворачивает два задних слоя. Удерживай передний слой и веди задние вместе.';
  if (bases.has('B')) return 'B крути со стороны задней грани. Удерживай переднюю большими пальцами, заднюю веди безымянным.';
  if (bases.has('D')) return 'Для D работай безымянным пальцем снизу. Верх остаётся на месте, куб не переворачивай.';
  if (bases.has('S')) return 'Удерживай переднюю и заднюю грани. S крутит слой между ними в направлении F, а S′ — в обратную сторону.';
  if (bases.has('M')) return 'Держи боковые слои. Для M опусти средний столбец к себе, для M′ подними его от себя.';
  if (bases.has('Fw')) return 'Fw захватывает два передних слоя. Придерживай заднюю грань, затем верни пальцы к обычному хвату.';
  if (bases.has('Lw')) return 'На Lw поверни два левых слоя вместе. Правую грань придерживай большим и средним пальцами.';
  if (bases.has('Rw')) return 'На Rw вращай два правых слоя, на R — только правый. Левой рукой удерживай левую грань.';
  if (bases.has('L') && bases.has('R')) return 'Положи большие пальцы на переднюю грань. Чередуй работу кистей, верх толкай указательными.';
  if (bases.has('L')) return 'Удерживай куб правой рукой. Левое запястье ведёт L, левый указательный толкает верх на U′.';
  if (bases.has('F')) return 'Большие пальцы спереди. На F веди верхний передний ряд вправо, на F′ — влево. Сохраняй хват второй рукой.';
  return 'Держи левую часть куба. Правое запястье крутит R, верх толкай указательными.'+(moves.includes('U2')?' На U2 сделай двойной щелчок.':'');
};

function hint(moves) {
  const text=moves.join(' ');
  for (const [pattern, name] of [["R U R' U'","пиф-паф"],["R' F R F'","связка R′ F R F′"],["L' U' L U","левый пиф-паф"],["R U R'","связка R U R′"],["R U' R'","связка R U′ R′"]]) {
    const n=(' '+text+' ').split(' '+pattern+' ').length-1;
    if(n) return (n>1?'Дважды встречается ':'Внутри — ')+name+'.';
  }
  const layers=[...new Set(moves.map(face))];
  if(layers.length<=3)return 'Всего '+layers.length+' типа движений: '+layers.join(', ')+'.';
  const ends=moves[0]===invertAlg([moves.at(-1)])[0];
  return ends ? 'В конце верни первый слой обратным ходом.' : 'Сначала отработай первую группу отдельно.';
}

export function preparation(lesson) {
  const family=lesson.family??'OLL';
  const record=family==='OLL'?setups[lesson.number-1]:{formula:lesson.setup};
  if(family==='OLL' && record?.pattern!==lesson.pattern)throw Error('Проверь схему OLL '+lesson.number);
  const moves=record.formula.split(' ');
  const frames=[applyAlg(SOLVED,'x2')];
  for(const move of moves)frames.push(applyMove(frames.at(-1),move));
  const parts=Math.ceil(moves.length/4);
  const groups=Array.from({length:parts},(_,i)=>Math.floor((i+1)*moves.length/parts)-Math.floor(i*moves.length/parts));
  return {key:'setup',family,moves,frames,groups,goal:lesson.goal,score:record.score};
}

export function lessonPlans(lesson, setup=preparation(lesson)) {
  const initial=setup.frames.at(-1);
  const complete=lesson.goal?state=>reaches(state,lesson.goal):{OLL:isOLL,F2L:isF2L,PLL:isSolved,COLL:isCOLL}[setup.family];
  if(setup.family==='OLL' && lesson.number===20) {
    return snowflakeChoices({records:lesson.choices.map(c=>({id:c.id,family:'OLL',caseId:'OLL 20',rawAlg:c.formula}))},initial);
  }
  return lesson.choices.map(({id,formula,groups,hint:instruction},i)=>{
    const moves=formula.split(' '),frames=[initial];
    for(const move of moves)frames.push(applyMove(frames.at(-1),move));
    if(!complete(frames.at(-1)))throw new Error('Проверь положение '+setup.family+' '+lesson.number);
    return {
      key:['speed','balance','memory'][i],title:['На скорость','Баланс','На удобство'][i],
      id,moves,groups,frames,grip:hand(moves),
      explanation:instruction??(['Быстрее всего по оценке решателя для этого хвата.','Сочетание темпа и удобства.','Учи по коротким связкам.'][i]+' '+hint(moves))
    };
  });
}

// U, R, F, L, B in face-local reading order. Back and right are reversed from above.
export function diagram(pattern) {
  if(pattern?.state)return sceneDiagram(pattern);
  if(pattern?.family==='COLL')return collDiagram(pattern);
  if(pattern?.family==='PLL')return pllDiagram(pattern);
  if(pattern?.family==='F2L')return pairDiagram(pattern);
  const cells=[...pattern].map((c,i)=>{
    const j=i%3, x=i<9?j+1:i<12?4:i<15?j+1:i<18?0:3-j;
    const y=i<9?Math.floor(i/3)+1:i<12?3-j:i<15?4:i<18?j+1:0;
    return `<rect x="${x===0?0:x===4?94:9+(x-1)*28}" y="${y===0?0:y===4?94:9+(y-1)*28}" width="${x===0||x===4?6:26}" height="${y===0||y===4?6:26}" rx="2.5" fill="${c==='1'?'#ffe600':i<9?'#666d78':'#9297a1'}" stroke="#1b232d" stroke-width="1"/>`;
  }).join('');
  return `<svg class="oll-diagram" role="img" aria-label="Вид сверху. Передняя грань снизу." viewBox="-1 -1 102 102"><rect x="7" y="7" width="86" height="86" rx="5" fill="#1b232d"/>${cells}</svg>`;
}

export function recognition({pattern:p,number}) {
  if(p.state||p.family==='F2L'||p.family==='PLL'||p.family==='COLL')return p.description;
  if(number===20)return 'Жёлтый центр и четыре угла образуют X. Держи жёлтый сверху, любой боковой центр к себе.';
  const edges=[1,3,5,7].filter(i=>p[i]==='1').length;
  const corners=[0,2,6,8].filter(i=>p[i]==='1').length;
  const front=p.slice(12,15),right=p.slice(9,12);
  const describe=row=>['нет жёлтых','справа','в центре','в центре и справа','слева','по краям','слева и в центре','весь ряд'][parseInt(row,2)];
  const shape=edges===4?'Крест':edges===0?(corners?'Без жёлтых рёбер':'Точка'):p[1]===p[7]?(p[1]==='1'?'Вертикальная линия':'Горизонтальная линия'):'Угол из рёбер';
  return `${shape}. Жёлтый сверху. Жёлтые наклейки в верхнем ряду передней грани — ${describe(front)}, правой — ${describe(right)}.`;
}

export function indexLessons(catalog, lessons) {
  const phase=catalog.phases.find(p=>p.id==='OLL');
  const map=new Map(phase.items.map(item=>[item.id,item]));
  if (lessons.length!==57 || new Set(lessons.map(l=>l.id)).size!==57)throw Error('Неполный каталог OLL');
  phase.items=lessons.map(lesson=>{
    const item=map.get(lesson.id);
    const name=item.title.replace(/^#\d+\s*/,'');
    // Keep source ID and index for old links and user favourites.
    return {...item,oll:{...lesson,name},title:`OLL ${lesson.number} · ${name}`,
      html:lesson.choices.map(c=>c.formula).join(' · ')};
  });
}
