import { SOLVED, applyAlg, isF2L, isOLL, areCornersSolved } from '../solver/core.mjs';

const start=applyAlg(SOLVED,'x2');
export const collGroups=['AS','H','L','Pi','S','T','U'];
const codes=collGroups.flatMap(shape=>Array.from({length:shape==='H'?4:6},(_,i)=>shape+' '+(i+1)));
const palette=['#ffffff','#f52a32','#00cb62','#ffe600','#ff7900','#1767ed','#9099a5'];
const colors=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const positions=['слева сзади','справа сзади','слева спереди','справа спереди'];

// Keep the oriented cross visible. Only the four side colours can vary with edge
// permutation, so mask those in the side strips and ignore them for recognition.
export const isCOLL=state=>isOLL(state)&&areCornersSolved(state);

function describe(top,rows){
  const up=[0,2,6,8].flatMap((i,j)=>top[i]===top[4]?[positions[j]]:[]);
  const other=[0,2,6,8].filter(i=>top[i]!==top[4]);
  // Two diagonal cases can have identical front and right stickers.
  const yellow=other.length===2&&other[0]+other[1]===8?
    `Сверху жёлтые углы по диагонали, ${up.join(' и ')}. Два других цвета ${top[other[0]]===top[other[1]]?'совпадают':'различаются'}.`:
    up.length===0?'Сверху нет жёлтых углов.':
    up.length===1?'Жёлтый угол сверху '+up[0]+'.':'Жёлтые углы сверху '+up.join(' и ')+'.';
  const pair=([a,b])=>a===b?'оба угла одного цвета ('+colors[a]+')':colors[a]+' и '+colors[b];
  return `${yellow} Углы слева направо на передней грани — ${pair(rows[0])}, на правой — ${pair(rows[1])}.`;
}

export function collPattern(state){
  if(!isF2L(state)||![1,3,5,7].every(i=>state[i]===state[4])||isOLL(state))
    throw Error('Для COLL нужны два собранных слоя, крест сверху и неполная ориентация углов.');
  const top=Array.from(state.slice(0,9));
  const rows=[18,9,45,36].map(offset=>[state[offset],state[offset+2]]);
  return {family:'COLL',top,rows,description:describe(top,rows)};
}

export function collDiagram({top,rows,description}){
  const square=(x,y,w,h,color)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.5" fill="${palette[color]}" stroke="#202937" stroke-width="1.25"/>`;
  const offset=i=>13.5+34*i;
  const upper=top.map((color,i)=>square(offset(i%3),offset(Math.floor(i/3)),33,33,color)).join('');
  const strips=rows.map(([a,b],side)=>{
    // Rotate the front strip about the centre. This reverses right and back
    // correctly when the cube is seen from above.
    const cells=[a,6,b].map((c,i)=>square(offset(i),117,33,10,c)).join('');
    return `<g transform="rotate(${-90*side} 64 64)">${cells}</g>`;
  }).join('');
  return `<svg class="oll-diagram coll-diagram" role="img" aria-label="Вид сверху. Жёлтый крест. Передняя грань снизу. ${description}" viewBox="0 0 128 128">
    <rect x="12" y="12" width="104" height="104" rx="5" fill="#202937"/>${upper}${strips}</svg>`;
}

export function indexCOLL(catalog,list){
  if(list.length!==codes.length)throw Error('Неполный каталог COLL');
  const items=list.map((entry,index)=>{
    if(entry.number!==index+1||entry.id!=='COLL-CASE-'+entry.number||entry.code!==codes[index]||entry.choices.length!==3)
      throw Error('Проверь данные COLL '+codes[index]);
    const pattern=collPattern(applyAlg(start,entry.setup));
    const group=collGroups.indexOf(entry.code.split(' ')[0]);
    const lesson={...entry,family:'COLL',name:entry.code,group,pattern};
    return {id:entry.id,kind:'article',index,lesson,title:`COLL ${entry.code}`,
      html:[pattern.description,...entry.choices.map(c=>c.formula)].join(' · ')};
  });
  catalog.phases.push({id:'COLL_CASES',title:'40 случаев COLL',items});
}
