// On a 5×5 the fixed centres, midges and corners always form a legal 3×3.
// The remaining pieces belong to three independent 24-piece orbits.
import {solvedState, faceletGeometry, applyAlg, parseAlg, invertAlg, formatMove, isSolved} from '../puzzles/core.mjs';
import {solveNxN, extractVirtual3} from '../puzzles/solver-nxn.mjs';
import {validate as validate3, rotateToCross} from '../solver/core.mjs';

export const HOME=Uint8Array.from(solvedState(5));
export const COLORS=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const FACE='URFDLB', labels=Uint32Array.from(HOME,(_,i)=>i);
const equal=(a,b)=>a.length===b.length&&a.every((t,i)=>t===b[i]);
const reverse=moves=>invertAlg(moves,5).map(m=>m.token);
const pos3=i=>Math.floor(i/9)*25+Math.floor(i%9/3)*10+(i%3)*2;
const virtual=Array.from({length:54},(_,i)=>pos3(i));
const fixed=Array.from({length:6},(_,i)=>i*25+12);
const centerSlots=offsets=>fixed.flatMap(i=>offsets.map(d=>[i+d]));
const X=centerSlots([-6,-4,4,6]), T=centerSlots([-5,-1,1,5]);
const W=[],edges=[];
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];

// A wing has a handedness. Its sticker order here follows the local
// outward normals, so its ordered colour pair remains invariant on turns.
function collectEdges(){
  const groups=new Map(), lines=new Map();
  for(const i of labels){
    const g=faceletGeometry(5,i),key=g.position.join();
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(g);
  }
  for(const group of groups.values()){
    if(group.length!==2)continue;
    const [a,b]=group,key=a.face+b.face;
    if(!lines.has(key))lines.set(key,{faces:[a.faceIndex,b.faceIndex]});
    const edge=lines.get(key);
    const chirality=dot(cross(a.normal,b.normal),a.position.map(t=>t-2));
    if(!chirality)edge.mid=[a.index,b.index];
    else if(chirality>0)edge.right=[a.index,b.index];
    else edge.left=[b.index,a.index];
  }
  for(const edge of lines.values()){
    edge.slots=[W.length,W.length+1];
    W.push(edge.right,edge.left);
    edges.push(edge);
  }
}
collectEdges();
const code=(cube,[a,b])=>cube[a]*6+cube[b];
const wingCodes=new Set(W.map(slot=>code(HOME,slot)));
const frames=['','x',"x'",'x2','z',"z'"].flatMap(tip=>['','y',"y'",'y2'].map(turn=>{
  const cube=applyAlg(HOME,5,[tip,turn].filter(Boolean));
  return fixed.map(i=>cube[i]);
}));
export function checkFive(input){
  const fail=(message,indices=[])=>({valid:false,message,indices});
  if(!input||input.length!==150)return fail('Для куба 5×5 нужны 150 наклеек.');
  const empty=[...labels].filter(i=>!Number.isInteger(input[i])||input[i]<0||input[i]>5);
  if(empty.length)return fail('Осталось закрасить наклеек · '+empty.length+'.',empty);
  if(!frames.some(frame=>equal(frame,fixed.map(i=>input[i]))))return fail('Проверьте шесть неподвижных центров. Белый, зелёный и красный задают исходный хват.',fixed);
  for(let c=0;c<6;c++){
    const cells=[...labels].filter(i=>input[i]===c);
    if(cells.length!==25)return fail('Цвет «'+COLORS[c]+'» встречается '+cells.length+' раз. Нужно 25.',cells);
    for(const orbit of [X,T]){
      const group=orbit.flat().filter(i=>input[i]===c);
      if(group.length!==4)return fail('Цвет «'+COLORS[c]+'» нужен на четырёх деталях '+(orbit===X?'X-центра по диагонали.':'Т-центра по прямой.'),group);
    }
  }
  const seen=new Map();
  for(const wing of W){
    const key=code(input,wing);
    if(!wingCodes.has(key))return fail('Недопустимая пара цветов на винге.',wing);
    if(seen.has(key))return fail('Два одинаковых винга. Проверьте порядок цветов на отмеченных деталях.',[...seen.get(key),...wing]);
    seen.set(key,wing);
  }
  const issue=validate3(virtual.map(i=>input[i])).errors[0];
  if(issue){
    const message=issue.code==='EDGE_FLIP'?'Перевёрнута одна средняя деталь ребра. Проверьте цвета средних деталей.':
      issue.code==='COLOR_COUNT'?'Проверьте наклейки на углах и средних деталях рёбер.':issue.message;
    return fail(message,issue.indices?.length?issue.indices.map(pos3):virtual.filter(i=>i%25!==12));
  }
  return {valid:true,indices:[],message:'Проверены оба типа центров, винги, средние детали рёбер и углы.'};
}

const turns=[...FACE].flatMap(face=>[face,'2'+face,face+'w']).flatMap(base=>['',"'",'2'].map(suffix=>{
  const token=base+suffix, permutation=applyAlg(labels,5,token),dest=new Uint8Array(150);
  permutation.forEach((source,target)=>dest[source]=target);
  return {token,base,dest};
}));
const outer=turns.filter(t=>t.base.length===1);
const keyFor=(a,b,c)=>(a*24+b)*24+c;
const cache=new Map();

// Conjugate pure three-cycles. 24×23×22 ordered triples in each orbit.
// Reject a seed if its permutation affects even one unrelated sticker.
function cycleTable(orbit){
  if(cache.has(orbit))return cache.get(orbit);
  const slotOf=new Int16Array(150).fill(-1);
  orbit.forEach((slot,i)=>slot.forEach(k=>slotOf[k]=i));
  const table=new Map(), queue=[];
  function add(a,b,c,alg){
    if(table.has(keyFor(a,b,c)))return;
    table.set(keyFor(a,b,c),alg);
    table.set(keyFor(b,c,a),alg);
    table.set(keyFor(c,a,b),alg);
    queue.push([a,b,c,alg]);
  }
  for(const a of FACE)for(const b of FACE){
    if(FACE.indexOf(a)%3===FACE.indexOf(b)%3)continue;
    const opposite=FACE[(FACE.indexOf(a)+3)%6];
    const A=orbit===W?a:'2'+a,C=orbit===W?'2'+a:(orbit===X?'2':'3')+opposite;
    for(const dir of ['',"'"]){
      const alg=parseAlg('['+A+','+b+dir+' '+C+' '+b+(dir?'':"'")+']',5).map(m=>m.token);
      const perm=applyAlg(labels,5,alg);
      const changed=[...labels].filter(i=>perm[i]!==i);
      if(changed.length!==(orbit===W?6:3)||changed.some(i=>slotOf[i]<0))throw Error('Неверный цикл деталей 5×5.');
      const x=slotOf[changed[0]], y=slotOf[perm[changed[0]]], z=slotOf[perm[perm[changed[0]]]];
      add(x,y,z,alg);
      add(x,z,y,reverse(alg));
    }
  }
  const actions=turns.map(({dest,token})=>({token,inverse:reverse(token)[0],p:orbit.map(slot=>slotOf[dest[slot[0]]])}));
  for(let k=0;k<queue.length&&table.size<12144;k++){
    const [a,b,c,alg]=queue[k];
    for(const {p,token,inverse} of actions){
      if(!table.has(keyFor(p[a],p[b],p[c])))add(p[a],p[b],p[c],[inverse,...alg,token]);
    }
  }
  if(table.size!==12144)throw Error('Не удалось подготовить перемещения деталей 5×5.');
  cache.set(orbit,table);
  return table;
}

const read=(orbit,cube)=>orbit.map(slot=>orbit===W?code(cube,slot):cube[slot[0]]);
const centerGoal=(orbit,cube)=>orbit.map(([i])=>cube[fixed[Math.floor(i/25)]]);
const wingGoal=cube=>edges.flatMap(({mid:[a,b]})=>[code(cube,[a,b]),code(cube,[b,a])]);
const paired=(cube,edge)=>code(cube,edge.mid)===code(cube,edge.right)&&code(cube,edge.mid)===code(cube,edge.left.slice().reverse());
const complete=cube=>edges.filter(e=>paired(cube,e)).length;
const centerComplete=(cube,face)=>[X,T].every(orbit=>orbit.slice(face*4,face*4+4).every(([i])=>cube[i]===cube[fixed[face]]));
function simplify(moves){
  const stack=[];
  for(const move of parseAlg(moves,5)){
    const prev=stack.at(-1);
    if(prev&&prev.axis===move.axis&&equal(prev.layers,move.layers)){
      stack.pop();
      const turns=(prev.turns+move.turns+4)%4;
      if(turns)stack.push({axis:move.axis,layers:move.layers,turns:turns===3?-1:turns});
    }else stack.push(move);
  }
  return stack.map(m=>formatMove(m,5));
}

// A remaining transposition of two wings cannot be resolved by three-cycles.
// Turn it into an exchange on one edge and apply the last-edge formula at UF.
const flip="2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2".split(' ');
const edgeSetup=new Map();
for(const setup of [[],...outer.map(a=>[a.token]),...outer.flatMap(a=>outer.map(b=>[a.token,b.token]))]){
  const source=applyAlg(labels,5,setup)[22];
  const edge=edges.find(e=>e.mid.includes(source));
  if(!edgeSetup.has(edge))edgeSetup.set(edge,setup);
}
function reorder(orbit,state,target,required,final=false){
  const moves=[], model=read(orbit,state);
  const locked=new Set(required);
  if(orbit!==W)for(let i=0;i<24;i++)if(model[i]===target[i])locked.add(i);
  while(true){
    const missing=required.filter(i=>model[i]!==target[i]);
    if(!missing.length)return {moves};
    const table=cycleTable(orbit);
    if(orbit===W&&final&&missing.length===2){
      const [a,b]=missing,c=a^1;
      if(c!==b)moves.push(...table.get(keyFor(b,a,c)));
      const setup=edgeSetup.get(edges[a>>1]);
      return {moves,parity:[...setup,...flip,...reverse(setup)]};
    }
    let best;
    for(const a of missing)for(let b=0;b<24;b++){
      if(model[b]!==target[a])continue;
      for(let c=0;c<24;c++){
        if(c===a||c===b)continue;
        if(locked.has(b)&&model[b]===target[b]&&model[c]!==target[b])continue;
        if(locked.has(c)&&model[c]===target[c]&&model[a]!==target[c])continue;
        const alg=table.get(keyFor(a,b,c));
        const score=(model[c]===target[b]&&model[b]!==target[b]?(locked.has(b)?64:16):0)
          +(model[a]===target[c]&&model[c]!==target[c]?(locked.has(c)?64:16):0)-alg.length;
        if(!best||score>best.score)best={score,alg,a,b,c};
      }
    }
    if(!best)throw Error('Не удалось поставить детали, сохранив предыдущий этап.');
    const {a,b,c,alg}=best;
    moves.push(...alg);
    [model[a],model[b],model[c]]=[model[b],model[c],model[a]];
  }
}

// Track only the cross-coloured sticker of each true middle edge.
// Breadth-first outer moves preserve the completed 3×3 centres and any
// wings already paired to their midge, even during the fourth insertion.
const down=edges.filter(edge=>edge.faces.includes(3)).sort((a,b)=>Number(a.faces.includes(2))-Number(b.faces.includes(2)));
function crossMoves(cube,required){
  let state=cube;
  const moves=[],goal=[],wanted=cube[fixed[3]];
  const key=positions=>positions.reduce((n,i)=>n*150+i,0);
  for(const edge of required){
    goal.push(edge.mid[edge.faces.indexOf(3)]);
    const target=key(goal);
    const start=goal.map((_,i)=>{
      const side=required[i].faces.find(f=>f!==3),color=state[fixed[side]];
      const {mid}=edges.find(({mid})=>mid.some(k=>state[k]===wanted)&&mid.some(k=>state[k]===color));
      return mid.find(k=>state[k]===wanted);
    });
    if(key(start)===target)continue;
    const queue=[{pos:start,path:[]}],seen=new Set([key(start)]);
    let path;
    for(let i=0;i<queue.length&&!path;i++){
      const current=queue[i];
      for(const {dest,base,token} of outer){
        if(base===current.last)continue;
        const pos=current.pos.map(index=>dest[index]),id=key(pos);
        if(seen.has(id))continue;
        const branch=[...current.path,token];
        if(id===target){path=branch;break;}
        seen.add(id);
        queue.push({pos,path:branch,last:base});
      }
    }
    if(!path)throw Error('Не удалось собрать средние детали креста.');
    state=applyAlg(state,5,path);
    moves.push(...path);
  }
  return moves;
}

export async function planFive(input,{method='reduction',crossColor=0}={}){
  const check=checkFive(input);
  if(!check.valid)throw Error(check.message);
  if(!['reduction','hoya','yau','constructive'].includes(method))throw Error('Выберите метод решения.');
  if(!Number.isInteger(crossColor)||crossColor<0||crossColor>5)throw Error('Выберите цвет креста.');
  if(isSolved(input,5))return [];
  let state=Uint8Array.from(input);
  const stages=[];
  function commit(id,title,note,alg,verify){
    const moves=simplify(alg);
    const end=Uint8Array.from(applyAlg(state,5,moves));
    if(!verify(end)||!checkFive(end).valid)throw Error('Не прошла проверка этапа «'+title+'».');
    if(moves.length)stages.push({id,title,note,moves,state:end});
    state=end;
  }
  if(method==='constructive'){
    const result=await solveNxN(input,5);
    for(const step of result.stages)commit(step.id,step.title,'Резервная сборка по деталям. Длинный этап можно пролистать по ходам.',step.moves,
      end=>equal(end,step.state));
    if(!isSolved(state,5))throw Error('Проверка итоговой сборки не пройдена.');
    return stages;
  }

  const frame=rotateToCross(virtual.map(i=>state[i]),crossColor);
  commit('orientation','Исходный хват','Поверните весь куб. Цвет креста снизу — '+COLORS[crossColor]+'.',frame.moves,end=>end[fixed[3]]===crossColor);
  const scheme=fixed.map(i=>state[i]);
  const lockedFaces=[],cross=[];
  function intact(cube){
    return fixed.every((j,i)=>cube[j]===scheme[i])&&lockedFaces.every(f=>centerComplete(cube,f))
      &&cross.every(e=>paired(cube,e)&&e.mid.every((j,i)=>cube[j]===scheme[e.faces[i]]));
  }
  function putCenters(id,title,faces){
    const moves=[];
    let next=state;
    for(const f of faces){
      lockedFaces.push(f);
      const required=lockedFaces.flatMap(i=>[i*4,i*4+1,i*4+2,i*4+3]);
      for(const orbit of [X,T]){
        const alg=reorder(orbit,next,centerGoal(orbit,next),required).moves;
        moves.push(...alg);
        next=applyAlg(next,5,alg);
      }
    }
    commit(id,title,faces.map(i=>FACE[i]+' — '+COLORS[scheme[i]]).join(', ')+'. Проверьте квадраты 3×3 вокруг неподвижных центров.',moves,intact);
  }
  function putCross(id,title,add){
    cross.push(...add);
    const middle=crossMoves(state,cross);
    const next=applyAlg(state,5,middle);
    const wings=reorder(W,next,wingGoal(next),cross.flatMap(e=>e.slots)).moves;
    commit(id,title,'На нижней грани соберите рёбра из трёх деталей. Проверьте совпадение боковых цветов с центральными наклейками.',[...middle,...wings],intact);
  }
  if(extractVirtual3(state,5).readyFor3)return stages;
  if(method==='reduction'){
    // A single displaced slice is common in the first exercises.
    for(const turn of turns){
      if(!turn.base.startsWith('2'))continue;
      if(extractVirtual3(applyAlg(state,5,turn.token),5).readyFor3){
        commit('slice','Возврат среза','Верните внутренний слой. Сверьте полоски центров и тройки рёбер.',[turn.token],s=>extractVirtual3(s,5).readyFor3);
        return stages;
      }
    }
  }
  if(method==='hoya'){
    putCenters('hoya-centers','Четыре центра · Hoya',[3,4,1,5]);
    putCross('hoya-cross','Крест до последних центров',down);
    putCenters('hoya-last','Два последних центра',[0,2]);
  }else{
    putCenters('opposite','Два противоположных центра',[3,0]);
    if(method==='yau')putCross('yau-three','Три ребра креста · Яу',down.slice(0,3));
    putCenters('sides','Четыре боковых центра',[4,1,5,2]);
    if(method==='yau')putCross('yau-four','Четвёртое ребро креста',down.slice(3));
  }
  while(complete(state)<12){
    const todo=edges.filter(e=>!paired(state,e)),final=todo.length<=4;
    const required=edges.filter(e=>final||paired(state,e)||todo.indexOf(e)<3).flatMap(e=>e.slots);
    const {moves,parity}=reorder(W,state,wingGoal(state),required,final);
    const count=complete(applyAlg(state,5,moves));
    if(!parity&&count<=12-todo.length)throw Error('Не удалось объединить винги со средними деталями рёбер.');
    commit('edges-'+count,'Тройки рёбер · '+count+' из 12',
      'В каждом ребре найдите среднюю деталь. Оба винга должны совпадать с ней по цвету на обеих гранях.',
      moves,end=>intact(end)&&complete(end)===count);
    if(parity){
      commit('last-edge','Паритет последнего ребра','Поместите проблемное ребро в UF по ходам этапа. Поменяйте два винга местами, сохранив среднюю деталь, и верните ребро.',parity,
        end=>intact(end)&&complete(end)===12);
    }
  }
  if(!extractVirtual3(state,5).readyFor3)throw Error('Проверьте центры и рёбра перед переходом к 3×3.');
  return stages;
}
