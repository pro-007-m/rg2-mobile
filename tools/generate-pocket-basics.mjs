import fs from 'node:fs';
import assert from 'node:assert/strict';
import {home,turn,checkGoal,firstLayers,inverse,repeated,sune,swap,tokens,auf,compact} from '../data/pocket/engine.mjs';
import {ORTEGA_OLL,suggest2} from '../data/puzzles/solver-two.mjs';
const path=new URL('../data/pocket/',import.meta.url);
const advanced=JSON.parse(fs.readFileSync(new URL('advanced.json',path),'utf8'));
const rows=[];
const length=a=>tokens(a).length;
const cost=a=>length(a)+tokens(a).reduce((n,t)=>n+('DLB'.includes(t[0])?1.6:t[0]==='F'?.58:0)+(t.endsWith('2')?.22:0),0);
function add(id,title,hint,setup,goal,options,family){
  const state=turn(home,setup);
  assert(!checkGoal(state,goal),id);
  let choices=[...new Set(options.map(compact))].filter(a=>checkGoal(turn(state,a),goal));
  const take=by=>choices.sort((a,b)=>by(a)-by(b)).shift();
  const algorithms=[take(a=>length(a)*30+cost(a)),take(cost),take(a=>length(a)+cost(a))];
  assert(algorithms.every(Boolean),id+' has too few solutions');
  rows.push({id,title,hint,goal,setup,algorithms,family});
}
const algs=ORTEGA_OLL.map(x=>compact(x.alg));
const pool=new Set();
for(const alg of [...algs,...algs.map(inverse)]){
  for(const order of ['RFLB','FLBR','LBRF','BRFL'])for(const mirror of [false,true]){
    const seq=tokens(alg).map(t=>{
      let x=t.replace(/[RFLB]/,v=>order['RFLB'.indexOf(v)]);
      if(mirror)x=inverse(x.replace(/[LR]/,v=>v==='L'?'R':'L'));
      return x;
    });
    for(const u of auf)pool.add(compact([u,...seq]));
  }
}
for(const a of auf)for(const b of auf)for(const x of [sune,inverse(sune)])for(const y of [sune,inverse(sune)])pool.add(compact([a,x,b,y]));
const shapes=['Sune','Anti-Sune','T','L','U','Pi','H'];
const hints=[
 'Один жёлтый угол сверху. У двух соседних углов жёлтые наклейки смотрят по кругу в одном направлении. Проверьте передний ряд по схеме.',
 'Один жёлтый угол уже развёрнут. У остальных жёлтые наклейки идут в обратном направлении по сравнению с Sune.',
 'Два жёлтых угла рядом. У двух других жёлтые наклейки смотрят в противоположные стороны.',
 'Две жёлтые наклейки на U расположены по диагонали. Сверьте боковые наклейки перед началом.',
 'Два жёлтых угла рядом, ещё две жёлтые наклейки образуют пару на одной боковой грани.',
 'Сверху нет жёлтых наклеек. Одна жёлтая пара находится сбоку, две другие наклейки смотрят в разные стороны.',
 'Сверху нет жёлтых наклеек. Две жёлтые пары расположены на противоположных боковых гранях.'
];
for(const [i,alg] of algs.entries()){
  const st=turn(home,inverse(alg));
  const options=[...pool].filter(a=>checkGoal(turn(st,a),'oll')).sort((a,b)=>length(a)-length(b));
  const setup=inverse(options[0]);
  add('P2_LBL_OLL-'+i,shapes[i],hints[i],setup,'oll',options,'OLL');
  add('P2_ORT_OLL-'+i,shapes[i],hints[i],setup,'orient',options,'OLL');
}
function layerCase(id,title,hint,alg){
  const setup=inverse(alg);
  add(id,title,hint,setup,'layer',firstLayers(turn(home,setup),0,24,2),'Слой');
}
layerCase('BEGIN_2X2-0','Первый слой','Оставьте свободное место спереди справа. Поставьте нужный угол над ним. Поднимите правую грань, подведите угол и верните грань.',"R U R'");
layerCase('ADVANCED_2X2-1','Два последних угла','Проследите, как первый угол освобождает место для второго. Ищите второй угол до конца первой вставки.',"R U2 R' F U' F'");
layerCase('ADVANCED_2X2-4','Планирование слоя','Сначала найдите белую пару. Удерживайте её слева или сзади и проследите за двумя оставшимися белыми углами.',"R2 U' F' U' R F2");
const faceSetup=inverse("R U2 R' F U' F'");
const faceState=turn(home,faceSetup);
add('ORTEGA-0','Первая сторона','Следите только за белыми наклейками. Боковые цвета можно переставить на последнем этапе.',faceSetup,'face',
  [...suggest2(faceState,{maxCandidates:12}).candidates.map(r=>r.moves.join(' ')),...firstLayers(faceState,0,15,2)],'Сторона');
for(const [i,r] of advanced.filter(x=>x.family==='PLL').entries()){
  const bottom={CLL:'нижний слой собран',EG1:'снизу одна пара',EG2:'снизу нет пар'}[r.group];
  const up=['диагональ','соседние углы','верх собран'][r.number-1];
  const title='PBL '+(i+1)+' · '+up;
  add('P2_PBL-'+i,title,'Сверху — '+up+', '+bottom+'. '+r.hint,r.setup,'solved',r.algorithms,'PBL');
  if(i<2)add('P2_LBL_PLL-'+i,i?'Соседние углы':'Диагональная перестановка',r.hint,r.setup,'solved',r.algorithms,'PLL');
}
const line=rows.find(x=>x.id==='P2_LBL_OLL-0');
rows.push({...line,id:'BEGIN_2X2-2',title:'Жёлтая сторона',hint:'В этом примере один жёлтый угол смотрит вверх. Для любой другой позиции тренируйтесь с пошаговым решателем для начинающих.'});
const last=rows.find(x=>x.id==='P2_LBL_PLL-1');
rows.push({...last,id:'BEGIN_2X2-1',title:'Порядок углов',hint:'На одной боковой грани есть одноцветная пара. После обмена совместите верхний и нижний ряды поворотом U.'});
for(const [id,alg] of [['BEGIN_2X2-2',sune],['BEGIN_2X2-1',swap]]){
  const r=rows.find(row=>row.id===id);
  r.basic=repeated(turn(home,r.setup),alg,r.goal);
}
console.log(rows.length+' lessons',rows.map(r=>r.id+' '+r.algorithms.map(length).join('/')).join(', '));
fs.writeFileSync(new URL('basics.json',path),JSON.stringify(rows,null,2)+'\n');
