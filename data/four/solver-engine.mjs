// Four-by-four teaching plans. Every stage is replayed with the surface engine.
import {solvedState, faceletGeometry, applyAlg, parseAlg, formatMove, invertAlg, isSolved} from '../puzzles/core.mjs';
import {solveNxN, extractVirtual3, pllParityAlgorithm} from '../puzzles/solver-nxn.mjs';
import {CORNER_FACELETS, validate as validate3} from '../solver/core.mjs';

export const HOME = Uint8Array.from(solvedState(4));
export const COLORS = ['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const FACE = 'URFDLB';
const labels = Uint32Array.from(HOME, (_, i) => i);
const colors = cube => Array.from({length:6}, (_, i) => cube[i*16+5]);
const equal = (a,b) => a.length===b.length && a.every((t,i)=>t===b[i]);
const reverse = code => code%6*6 + Math.floor(code/6);
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
const at4 = i => Math.floor(i/9)*16 + (i%9>=6?12:0) + (i%3===2?3:0);
const centers = [], wings = [], corners = CORNER_FACELETS.flat().map(at4);

// An ordered pair of colours identifies one of the two chiral wings, even
// when both stickers of that wing were painted by hand in an arbitrary grip.
function collectSlots(){
  const groups = new Map(), pairs = new Map();
  for(const i of labels){
    const g = faceletGeometry(4,i), key = g.position.join();
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(g);
  }
  for(const group of groups.values()){
    if(group.length===1){centers.push(group[0].index);continue;}
    if(group.length!==2)continue;
    const [a,b] = group, key = [a.face,b.face].join('');
    const handed = dot(cross(a.normal,b.normal),a.position.map(t=>t*2-3));
    if(!pairs.has(key))pairs.set(key,[]);
    pairs.get(key).push(handed>0?[a.index,b.index]:[b.index,a.index]);
  }
  for(const pair of pairs.values())wings.push(...pair);
}
collectSlots();
const codeAt=(state,[i,j])=>state[i]*6+state[j];
const correctCodes = new Set(wings.map(w=>codeAt(HOME,w)));
const pieces = state=>Uint8Array.from([...centers.map(i=>state[i]),...wings.map(w=>codeAt(state,w))]);
const pairMatches = (model,i)=>model[i^1]===reverse(model[i]);
function paired(model){
  let count=0;
  for(let i=24;i<48;i+=2)if(pairMatches(model,i))count++;
  return count;
}
export function checkFour(input){
  const fail=(message,indices=[])=>({valid:false,message,indices});
  if(!input || input.length!==96)return fail('Для куба 4×4 нужны 96 наклеек.');
  const empty=[...labels].filter(i=>!Number.isInteger(input[i])||input[i]<0||input[i]>5);
  if(empty.length)return fail('Закрасьте оставшиеся наклейки · '+empty.length+'.',empty);
  for(const color of [0,1,2,3,4,5]){
    const cells=[...labels].filter(i=>input[i]===color);
    if(cells.length!==16)return fail('Цвет «'+COLORS[color]+'» встречается '+cells.length+' раз. Нужно 16.',cells);
    const group=centers.filter(i=>input[i]===color);
    if(group.length!==4)return fail('Цвет «'+COLORS[color]+'» должен встречаться на четырёх центральных деталях.',group);
  }
  const seen=new Map();
  for(const wing of wings){
    const key=codeAt(input,wing);
    if(!correctCodes.has(key))return fail('У половинки ребра недопустимое сочетание цветов.',wing);
    if(seen.has(key))return fail('Две одинаковые половинки ребра. Проверьте порядок цветов на отмеченных деталях.',[...seen.get(key),...wing]);
    seen.set(key,wing);
  }
  const template=Uint8Array.from(solvedState(3));
  for(const i of CORNER_FACELETS.flat())template[i]=input[at4(i)];
  const issue=validate3(template).errors.find(error=>error.code!=='PARITY');
  if(issue)return fail(issue.message, issue.indices?.length ? issue.indices.map(at4) : corners);
  return {valid:true,indices:[],message:'Все детали и ориентация углов проверены.'};
}

const orientations=[];
for(const tip of ['', 'x', "x'", 'x2','z',"z'"]){
  for(const side of ['', 'y', "y'", 'y2']){
    const moves=[tip,side].filter(Boolean);
    orientations.push({moves,goal:applyAlg(HOME,4,moves)});
  }
}
function frame(input,crossColor){
  if(!Number.isInteger(crossColor)||crossColor<0||crossColor>5)throw new Error('Выберите цвет креста.');
  // Keep the original grip on a mixed cube. On an already reduced cube never
  // disassemble matching centres just because the user chose another bottom.
  function score({goal}){
    let matched=0;
    for(let i=0;i<24;i++){
      const n=centers[i];
      if(input[n]===goal[n])matched++;
    }
    return matched;
  }
  const best = orientations.reduce((a,b)=>score(a)>=score(b)?a:b);
  const rotate = orientations.find(o=>applyAlg(best.goal,4,o.moves)[48]===crossColor);
  const moves = score(best)>=12 ? rotate.moves : [];
  const goal = score(best)>=12 ? applyAlg(best.goal,4,moves) :
    orientations.filter(o=>o.goal[48]===crossColor).reduce((a,b)=>score(a)>=score(b)?a:b).goal;
  return {moves,goal};
}

// Surface moves act on two 24-piece orbits. Index 0..23 is a centre, 24..47 a wing.
const faceletToSlot=new Int8Array(96).fill(-1);
centers.forEach((s,i)=>faceletToSlot[s]=i);
wings.forEach((pair,i)=>{for(const n of pair)faceletToSlot[n]=24+i;});
const indices=[...centers,...wings.map(([a])=>a)];
function permutation(tokens){
  const perm=applyAlg(labels,4,tokens);
  return Uint8Array.from(indices,n=>faceletToSlot[perm[n]]);
}
const outer=[...FACE];
const turns=outer.flatMap(f=>[f,'2'+f,f+'w']).flatMap(s=>['',"'",'2'].map(end=>{
  const token=s+end, perm=permutation(token), destinations=new Uint8Array(48);
  perm.forEach((source,destination)=>destinations[source]=destination);
  return {token,perm,destinations,layer:s};
}));
const keyFor=(a,b,c)=>a*48*48+b*48+c;
const cache=new Map();
function cycleTable(wing){
  if(cache.has(wing))return cache.get(wing);
  const table=new Map(), queue=[];
  function add(a,b,c,alg){
    if(table.has(keyFor(a,b,c)))return;
    table.set(keyFor(a,b,c),alg);
    table.set(keyFor(b,c,a),alg);
    table.set(keyFor(c,a,b),alg);
    queue.push([a,b,c,alg]);
  }
  // Start from verified three-cycles. Conjugate them by breadth-first search,
  // so a missing piece can always be placed without losing a locked one.
  for(const a of outer)for(const b of outer){
    if(FACE.indexOf(a)%3===FACE.indexOf(b)%3)continue;
    for(const dir of ['',"'"]){
      const A=wing?a:'2'+a, C='2'+(wing?a:FACE[(FACE.indexOf(a)+3)%6]);
      const alg=parseAlg('['+A+','+b+dir+' '+C+' '+b+(dir?'':"'")+']',4).map(t=>t.token);
      const perm=permutation(alg);
      const changed=[...perm.keys()].filter(i=>perm[i]!==i);
      if(changed.length!==3||changed.some(i=>(i>=24)!==wing))throw Error('Неверный цикл деталей.');
      const x=changed[0],y=perm[x],z=perm[y];
      add(x,y,z,alg);
      add(x,z,y,invertAlg(alg,4).map(m=>m.token));
    }
  }
  for(let head=0;head<queue.length && table.size<12144;head++){
    const [a,b,c,moves]=queue[head];
    for(const {destinations:p,token} of turns){
      const x=p[a],y=p[b],z=p[c];
      if(table.has(keyFor(x,y,z)))continue;
      add(x,y,z,[invertAlg(token,4)[0].token,...moves,token]);
    }
  }
  if(table.size!==12144)throw Error('Не удалось подготовить перемещения деталей.');
  cache.set(wing,table);
  return table;
}
function rotate3(model,a,b,c){
  const next=model.slice();
  next[a]=model[b];next[b]=model[c];next[c]=model[a];
  return next;
}
function simulate(model,permutation){
  const out=new Uint8Array(48);
  for(let i=0;i<48;i++)out[i]=model[permutation[i]];
  return out;
}
function shortPlan(model,goal,locked){
  const wrong=s=>{let n=0;for(let i=0;i<locked.length;i++)if(s[locked[i]]!==goal[locked[i]])n++;return n;};
  const initial=wrong(model);
  if(!initial)return [];
  let best=null;
  let queue=[{model,alg:[]}];
  const seen=new Set();
  for(let depth=1;depth<=5;depth++){
    const next=[];
    for(const node of queue){
      for(const move of turns){
        if(node.layer===move.layer)continue;
        const s=simulate(node.model,move.perm), misses=wrong(s);
        if(!misses)return [...node.alg,move.token];
        // A short insertion can save a full three-cycle even if the remaining
        // pieces do not fit within this search. Keep every locked piece intact.
        const score=(initial-misses)*8-depth;
        if(score>0&&(!best||score>best.score)&&locked.every(i=>model[i]!==goal[i]||s[i]===goal[i])){
          best={score,alg:[...node.alg,move.token]};
        }
        if(depth===5)continue;
        let key='',bonus=0;
        for(let i=0;i<48;i++){
          if(s[i]===goal[i])bonus++;
          if(i%4===0)key+=String.fromCharCode((s[i]<<6)+s[i+1],(s[i+2]<<6)+s[i+3]);
        }
        if(seen.has(key))continue;
        seen.add(key);
        next.push({model:s,score:misses*128-bonus-paired(s)*2,alg:[...node.alg,move.token],layer:move.layer});
      }
    }
    next.sort((a,b)=>a.score-b.score);
    queue=next.slice(0,48);
  }
  return best?.alg||null;
}

function align(model,goal,locked){
  const moves=[];
  for(let n=0;n<48;n++){
    const wrong=locked.filter(i=>model[i]!==goal[i]);
    if(!wrong.length)return moves;
    const direct=shortPlan(model,goal,locked);
    if(direct){
      moves.push(...direct);
      model=simulate(model,permutation(direct));
      continue;
    }
    let best;
    for(const a of wrong){
      const offset=a<24?0:24, table=cycleTable(offset!==0);
      for(let b=offset;b<offset+24;b++){
        if(model[b]!==goal[a])continue;
        for(let c=offset;c<offset+24;c++){
          if(c===a||c===b)continue;
          const next=rotate3(model,a,b,c);
          if(locked.some(i=>model[i]===goal[i]&&next[i]!==goal[i]))continue;
          const alg=table.get(keyFor(a,b,c));
          const gain=wrong.filter(i=>next[i]===goal[i]).length;
          const future=[a,b,c].filter(i=>next[i]===goal[i]).length;
          const score=gain*128-alg.length+future*2+paired(next);
          if(!best||score>best.score)best={score,alg,next};
        }
      }
    }
    if(!best)break;
    moves.push(...best.alg);
    model=best.next;
  }
  throw Error('Не удалось установить детали, сохранив предыдущий этап.');
}

function pairUntil(model,count){
  const moves=[];
  while(paired(model)<count){
    let best;
    const pool=[];
    for(let i=24;i<48;i++)if(!pairMatches(model,i))pool.push(i);
    for(const a of pool){
      const b=model.indexOf(reverse(model[a^1]),24);
      if(b<24||b===a||b===(a^1))continue;
      for(const c of pool){
        if(c===a||c===b||c===(a^1))continue;
        const next=rotate3(model,a,b,c);
        const alg=cycleTable(true).get(keyFor(a,b,c));
        const score=paired(next)*32-alg.length;
        if(!best||score>best.score)best={score,alg,next};
      }
    }
    if(!best||paired(best.next)<=paired(model))throw Error('Не удалось объединить половинки рёбер.');
    moves.push(...best.alg);
    model=best.next;
  }
  return moves;
}

const OLL_PARITY = "2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2".split(' ');
// Cancel adjoining return/setup moves at the boundaries of short insertions.
function simplify(moves){
  const stack=[];
  for(const move of parseAlg(moves,4)){
    const prev=stack.at(-1);
    if(prev&&prev.axis===move.axis&&equal(prev.layers,move.layers)){
      stack.pop();
      const turns=(prev.turns+move.turns+4)%4;
      if(turns)stack.push({axis:move.axis,layers:move.layers,turns:turns===3?-1:turns});
    }else stack.push(move);
  }
  return stack.map(move=>formatMove(move,4));
}
const downward=[];
for(let i=0;i<24;i+=2){
  const faces=wings[i].map(index=>Math.floor(index/16));
  if(faces.includes(3))downward.push({slots:[24+i,25+i],side:faces.find(face=>face!==3)});
}
downward.sort((a,b)=>Number(a.side===2)-Number(b.side===2));

export async function planFour(input,{method='reduction',crossColor=0}={}){
  const check=checkFour(input);
  if(!check.valid)throw new Error(check.message);
  if(!['reduction','hoya','yau','constructive'].includes(method))throw Error('Выберите метод решения.');
  if(isSolved(input,4))return [];
  let state=Uint8Array.from(input);
  const stages=[];
  function commit(id,title,note,moves,verify){
    const end=Uint8Array.from(applyAlg(state,4,moves));
    if(!verify(end))throw Error('Не прошла проверка этапа «'+title+'».');
    if(moves.length)stages.push({id,title,note,moves,state:end});
    state=end;
  }
  if(method==='constructive'){
    const result=await solveNxN(input,4);
    for(const step of result.stages){
      commit(step.id,step.title,'Резервная сборка по деталям. Длинный этап можно пролистать по ходам.',step.moves,
        end=>equal(end,step.state));
    }
    if(!isSolved(state,4))throw Error('Проверка итоговой сборки не пройдена.');
    return stages;
  }

  const {moves,goal}=frame(state,crossColor);
  const target=pieces(goal), locked=[], scheme=colors(goal);
  commit('orientation','Исходный хват','Поверните весь куб. Цвет креста снизу — '+COLORS[crossColor]+'.',moves,()=>true);
  function place(id,title,note,groups){
    const moves=[];
    let model=pieces(state);
    for(const group of groups){
      locked.push(...group);
      const alg=align(model,target,locked);
      moves.push(...alg);
      model=simulate(model,permutation(alg));
    }
    commit(id,title,note,simplify(moves),end=>{
      const check=pieces(end);
      return locked.every(i=>check[i]===target[i]);
    });
  }
  function putCenters(id,title,faces){
    const note=faces.map(i=>FACE[i]+' — '+COLORS[scheme[i]]).join(', ')+'. Проверьте квадраты 2×2 на этих гранях.';
    place(id,title,note,faces.map(i=>[i*4,i*4+1,i*4+2,i*4+3]));
  }
  function putCross(id,title,edges){
    const note='Снизу — '+COLORS[crossColor]+'. Боковые цвета рёбер креста в конце этапа — '+edges.map(e=>FACE[e.side]+' ('+COLORS[scheme[e.side]]+')').join(', ')+'.';
    place(id,title,note,edges.map(edge=>edge.slots));
  }

  const projection=()=>extractVirtual3(state,4);
  const initial=projection();
  if(!initial.centers||!initial.paired){
    if(method==='hoya'){
      putCenters('hoya-centers','Четыре центра · Hoya',[3,4,1,5]);
      putCross('hoya-cross','Крест до последних центров',downward);
      putCenters('hoya-last','Два последних центра',[0,2]);
    }else{
      putCenters('opposite','Два противоположных центра',[3,0]);
      if(method==='yau')putCross('yau-three','Три ребра креста · Яу',downward.slice(0,3));
      putCenters('sides','Четыре боковых центра',[4,1,5,2]);
      if(method==='yau')putCross('yau-four','Четвёртое ребро креста',downward.slice(3));
    }
    while(paired(pieces(state))<12){
      const model=pieces(state), start=paired(model);
      const moves=pairUntil(model,Math.min(start+3,12));
      const count=paired(simulate(model,permutation(moves)));
      commit('edges-'+count,'Сдвоенные рёбра · '+count+' из 12',
        'Сравните обе наклейки с каждой стороны ребра. У собранной пары они совпадают.',simplify(moves),
        end=>{
          const after=pieces(end);
          return paired(after)===count&&locked.every(i=>after[i]===target[i]);
        });
    }
  }
  const has=code=>projection().validation?.errors.some(issue=>issue.code===code);
  if(has('EDGE_FLIP'))commit('oll-parity','Паритет OLL',
    'Исправьте нечётное число перевёрнутых рёбер. Формула меняет ориентацию пары UF и сохраняет центры.',
    OLL_PARITY,end=>!extractVirtual3(end,4).validation?.errors.some(issue=>issue.code==='EDGE_FLIP'));
  if(has('PARITY'))commit('pll-parity','Паритет PLL',
    'Исправьте несовпадение чётности углов и рёбер до перехода к 3×3.',
    pllParityAlgorithm(4),end=>extractVirtual3(end,4).readyFor3);
  if(!projection().readyFor3)throw Error('Центры или парные рёбра не прошли проверку.');
  return stages;
}
