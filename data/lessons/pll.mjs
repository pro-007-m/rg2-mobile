import { SOLVED, applyAlg, isOLL, isSolved, analyze, CORNER_FACELETS, EDGE_FACELETS } from '../solver/core.mjs';

const start=applyAlg(SOLVED,'x2');
const palette=['#ffffff','#f52a32','#00cb62','#ffe600','#ff7900','#1767ed'];
const singular=['белая','красная','зелёная','жёлтая','оранжевая','синяя'];
const plural=['белые','красные','зелёные','жёлтые','оранжевые','синие'];
const upperCells=pieces=>pieces.slice(0,4).map(indices=>indices[0]);
const corners=upperCells(CORNER_FACELETS),edges=upperCells(EDGE_FACELETS);
const where=['спереди','справа','сзади','слева'];
const rowNames=['переднем','правом','заднем','левом'];
const edgeNames=['передним','правым','задним','левым'];

function rowHint([a,b,c]){
  if(a===b&&b===c)return 'все три наклейки '+plural[a];
  if(a===c)return `по краям ${plural[a]} наклейки, в центре ${singular[b]}`;
  if(a===b)return `две ${plural[a]} наклейки слева`;
  if(b===c)return `две ${plural[b]} наклейки справа`;
  return `слева направо — ${singular[a]}, ${singular[b]}, ${singular[c]}`;
}

// Use visible recognition features rather than a fixed hint for each code.
// The same clues then follow a newly selected grip or a different setup.
function clues(rows,turns,swaps){
  const stripe=rows.findIndex(([a,b,c])=>a===b&&b===c);
  const bars=rows.flatMap(([a,b,c],i)=>a!==c&&(a===b||b===c)?[i]:[]);
  const lights=rows.findIndex(([a,b,c])=>a===c&&a!==b);
  const row=i=>`В ${rowNames[i]} ряду ${rowHint(rows[i])}.`;
  const band=stripe<0?'':`Собранная полоска ${where[stripe]}.`;
  const head=lights<0?'':`Обе угловые наклейки ${where[lights]} ${plural[rows[lights][0]]}.`;
  if(!turns.length){
    if(stripe>=0)return `Углы на месте. ${band} ${row(stripe===0?1:0)}`;
    const front=swaps.find(a=>a.from===7||a.to===7);
    if(front?.both){
      const target=[7,5,1,3].indexOf(front.from===7?front.to:front.from);
      if(target===2)return `Углы на месте. Каждое ребро меняется с противоположным. ${row(0)}`;
      return `Углы на месте. Переднее ребро меняется с ${edgeNames[target]}. ${row(0)}`;
    }
  }
  if(!swaps.length){
    if(lights>=0&&bars.length)return `Рёбра на месте. ${head} ${row(bars[0])}`;
    return `Рёбра на месте. Совпадающих углов нет. ${row(0)}`;
  }
  if(stripe>=0){
    if(!bars.length)return `${band} На остальных трёх гранях все наклейки верхнего ряда разного цвета.`;
    return `${band} ${row(bars[0])} ${row(bars[1])}`;
  }
  if(bars.length===4){
    const side=rows[0][0]===rows[0][1]?'слева':'справа';
    return `На всех четырёх гранях две одинаковые наклейки ${side}. Углы меняются по диагонали.`;
  }
  if(lights>=0&&bars.length){
    const other=turns.length===3?'Меняются три угла и три ребра.':bars.length===2?row(bars[1]):'Других пар нет.';
    return `${head} ${row(bars[0])} ${other}`;
  }
  if(bars.length===2)return `Углы меняются по диагонали. ${row(bars[0])} ${row(bars[1])}`;
  return `${row(0)} ${row(1)}`;
}

// analyze() reports the cubie occupying each position. The cubie's identity
// is its destination, so arrows follow the solution rather than the scramble.
function paths(perm,cells,kind){
  return cells.flatMap((from,i)=>{
    const j=perm[i],both=perm[j]===i;
    if(j===i||(both&&i>j))return [];
    return [{from,to:cells[j],both,kind}];
  });
}

export function pllPattern(state){
  if(!isOLL(state))throw Error('Для PLL нужны два собранных слоя и одноцветный верх.');
  const {cp,ep}=analyze(state);
  const turns=paths(cp,corners,'corner'),swaps=paths(ep,edges,'edge');
  // All four rows are stored from left to right as seen facing the side.
  const rows=[18,9,45,36].map(offset=>Array.from(state.slice(offset,offset+3)));
  const description=clues(rows,turns,swaps);
  return {family:'PLL',top:state[4],rows,arrows:[...turns,...swaps],description};
}

const point=i=>[30+34*(i%3),30+34*Math.floor(i/3)];
const digits=n=>Number(n.toFixed(2));
function arrow({from,to,both,kind}){
  const [x,y]=point(from),[u,v]=point(to);
  const color=kind==='corner'?'#c62243':'#124ebc';
  // Bow adjacent corner paths outwards to keep the middle edge unobscured.
  const cx=(x+u)/2+(kind==='corner'&&x===u?Math.sign(x-64)*19:0);
  const cy=(y+v)/2+(kind==='corner'&&y===v?Math.sign(y-64)*19:0);
  const inset=both?1.5:5;
  function endpoint(a,b,head){
    const dx=cx-a,dy=cy-b,dist=Math.hypot(dx,dy),tx=dx/dist,ty=dy/dist;
    const x=digits(a+tx*inset),y=digits(b+ty*inset);
    // Inline heads avoid a shared marker ID between many independent SVGs.
    return {
      coords:`${digits(x+(head?7:0)*tx)} ${digits(y+(head?7:0)*ty)}`,
      tip:head?`<path transform="translate(${x} ${y}) rotate(${digits(Math.atan2(dy,dx)*180/Math.PI)})" d="M0 0 L10 -5 L8 0 L10 5 Z"/>`:''
    };
  }
  const a=endpoint(x,y,both),b=endpoint(u,v,true);
  const shaft=`M${a.coords} Q${cx} ${cy} ${b.coords}`;
  return `<g data-piece="${kind}" fill="${color}" stroke-linecap="round" stroke-linejoin="round">
    <path d="${shaft}" fill="none" stroke="#fff9db" stroke-width="5.6"/>
    <path d="${shaft}" fill="none" stroke="${color}" stroke-width="3.6"/>
    ${a.tip}${b.tip}</g>`;
}

export function pllDiagram({top,rows,arrows,description}){
  const tile=(x,y,w,h,color)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.5" fill="${palette[color]}" stroke="#202937" stroke-width="1.25"/>`;
  const upper=Array.from({length:9},(_,i)=>{
    const [x,y]=point(i);
    return tile(x-16.5,y-16.5,33,33,top);
  }).join('');
  const strips=Array.from({length:3},(_,j)=>{
    const t=13.5+34*j;
    // Projected from above, the right and rear rows read in reverse.
    return tile(t,117,33,10,rows[0][j])+tile(117,t,10,33,rows[1][2-j])+
      tile(t,1,33,10,rows[2][2-j])+tile(1,t,10,33,rows[3][j]);
  }).join('');
  return `<svg class="oll-diagram pll-diagram" role="img" aria-label="Вид сверху. Передняя грань снизу. ${description}" viewBox="0 0 128 128">
    <rect x="12" y="12" width="104" height="104" rx="5" fill="#202937"/>
    ${upper}${strips}${arrows.map(arrow).join('')}</svg>`;
}

export function indexPLL(catalog,list){
  const phase=catalog.phases.find(p=>p.id==='PLL');
  const records=new Map(list.map(lesson=>[lesson.id,lesson]));
  if(!phase||list.length!==21||phase.items.length!==21||records.size!==21||
    new Set(list.map(l=>l.code)).size!==21)throw Error('Неполный каталог PLL');
  phase.items=phase.items.map((item,index)=>{
    const record=records.get(item.id);
    if(record?.number!==index+1||record.choices.length!==3)throw Error('Проверь номер PLL '+item.id);
    const state=applyAlg(start,record.setup);
    if(isSolved(state))throw Error('Проверь подготовку PLL '+record.code);
    const pattern=pllPattern(state);
    const label=item.title.replace(/\s*\(\w+-Perm\)$/i,'').replace(/\s+\([^()]*\)/g,'');
    const name=`${record.code}-Perm · ${label}`;
    return {...item,lesson:{...record,family:'PLL',name,pattern},title:`PLL ${record.number} · ${name}`,
      html:[item.title,pattern.description,...record.choices.map(c=>c.formula)].join(' · ')};
  });
}
