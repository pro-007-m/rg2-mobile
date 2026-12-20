// Generic teaching solver. Colour validation runs on the input, before choosing a method.
// Every planned stage is then replayed on the full surface of the selected size.
import {solvedState,faceletGeometry,applyAlg,parseAlg,invertAlg,formatMove,isSolved} from '../puzzles/core.mjs';
import {extractVirtual3,pllParityAlgorithm,solveNxN} from '../puzzles/solver-nxn.mjs';
import {validate as validate3,CORNER_FACELETS} from '../solver/core.mjs';

export const COLORS=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const FACE='URFDLB',faces=[0,1,2,3,4,5];
const equal=(a,b)=>a.length===b.length&&a.every((k,i)=>k===b[i]);
const code=(state,[i,j])=>state[i]*6+state[j];
const reversePair=value=>value%6*6+Math.floor(value/6);
const reverse=(moves,n)=>invertAlg(moves,n).map(m=>m.token);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const frameList=['','x',"x'",'x2','z',"z'"].flatMap(t=>['','y',"y'",'y2'].map(y=>{
  const moves=[t,y].filter(Boolean);
  const pattern=applyAlg(solvedState(3),3,moves);
  return {moves,colors:faces.map(f=>pattern[f*9])};
}));

// Each centre orbit consists of 4 locations per face. The two mirror obliques
// (r,c) and (c,r) never interchange. Grouping them together would accept
// impossible hand-painted positions even with correct totals on each face.
function centreSlots(n,r,c){
  const result=[];
  for(const f of faces)for(let k=0;k<4;k++){
    result.push([f*n*n+r*n+c]);
    [r,c]=[c,n-r-1];
  }
  return result;
}
function edgeLines(n){
  const parts=new Map(),lines=new Map();
  const half=Math.floor(n/2);
  for(let index=0;index<6*n*n;index++){
    const r=Math.floor(index/n)%n,c=index%n;
    if((r===0||r===n-1)===(c===0||c===n-1))continue;
    const g=faceletGeometry(n,index),key=g.position.join();
    if(!parts.has(key))parts.set(key,[]);
    parts.get(key).push(g);
  }
  for(const [a,b] of parts.values()){
    const key=a.face+b.face;
    if(!lines.has(key))lines.set(key,{faces:[a.faceIndex,b.faceIndex],wings:Array.from({length:half-1},()=>[])});
    const line=lines.get(key);
    const direction=dot(cross(a.normal,b.normal),a.position.map(v=>v*2-n+1));
    if(!direction)line.mid=[a.index,b.index];
    else {
      const depth=(n-1-Math.abs(direction))/2;
      line.wings[depth-1][direction>0?0:1]=direction>0?[a.index,b.index]:[b.index,a.index];
    }
  }
  return [...lines.values()].sort((a,b)=>a.faces[0]-b.faces[0]||a.faces[1]-b.faces[1]);
}
let last;
function geometry(n){
  if(!Number.isInteger(n)||n<6||n>50)throw Error('Выберите целый размер от 6 до 50.');
  if(last?.n===n)return last;
  const home=Uint8Array.from(solvedState(n)),odd=n%2===1,h=n>>1,area=n*n;
  const fixed=odd?faces.map(i=>i*area+h*n+h):[];
  const virtual=Array.from({length:54},(_,i)=>Math.floor(i/9)*area+[0,h,n-1][Math.floor(i/3)%3]*n+[0,h,n-1][i%3]);
  const centers=[];
  for(let r=1;r<h;r++){
    for(let c=1;c<h;c++)centers.push({type:r===c?'X':r<c?'A':'B',a:Math.min(r,c)+1,b:Math.max(r,c)+1,slots:centreSlots(n,r,c)});
    if(odd)centers.push({type:'T',a:r+1,b:h+1,slots:centreSlots(n,r,h)});
  }
  const lines=edgeLines(n);
  const wings=Array.from({length:h-1},(_,i)=>({type:'W',a:i+2,slots:lines.flatMap(e=>e.wings[i])}));
  const codes=new Set(wings[0].slots.map(pair=>code(home,pair)));
  const down=lines.filter(e=>e.faces.includes(3)).sort((a,b)=>Number(a.faces.includes(2))-Number(b.faces.includes(2)));
  return last={n,odd,h,area,fixed,home,virtual,lines,wings,centers,codes,down};
}
export function checkNx(input,n){
  const {area,odd,fixed,virtual,centers,wings,codes}=geometry(n);
  const fail=(message,indices=[])=>({valid:false,message,indices});
  if(!input||input.length!==area*6)return fail('Для этого куба нужно наклеек · '+area*6+'.');
  const cells=Array.from({length:6},()=>[]),empty=[];
  for(let i=0;i<input.length;i++){
    const v=input[i];
    if(!Number.isInteger(v)||v<0||v>5)empty.push(i);
    else cells[v].push(i);
  }
  if(empty.length)return fail('Осталось закрасить наклеек · '+empty.length+'.',empty);
  if(odd&&!frameList.some(frame=>equal(frame.colors,fixed.map(i=>input[i]))))return fail('Проверьте ориентацию неподвижных центров.',fixed);
  for(const f of faces){
    if(cells[f].length!==area)return fail('Цвет «'+COLORS[f]+'» встречается '+cells[f].length+' раз. Нужно '+area+'.',cells[f]);
  }
  for(const orbit of centers){
    const totals=[0,0,0,0,0,0];
    for(const [i] of orbit.slots)totals[input[i]]++;
    const extra=totals.findIndex(x=>x>4);
    if(extra>=0){
      const label=orbit.type==='X'?'диагональных':orbit.type==='T'?'осевых':'косых';
      return fail('В этой группе '+label+' центров должно быть четыре детали цвета «'+COLORS[extra]+'».',orbit.slots.flat().filter(i=>input[i]===extra));
    }
  }
  for(const {slots,a} of wings){
    const seen=new Map();
    for(const pair of slots){
      const value=code(input,pair);
      if(!codes.has(value))return fail('Недопустимая пара цветов крыла в слое '+a+'.',pair);
      if(seen.has(value))return fail('Два одинаковых крыла в слое '+a+'. Проверьте порядок цветов.',[...pair,...seen.get(value)]);
      seen.set(value,pair);
    }
  }
  const sample=Uint8Array.from(solvedState(3));
  if(odd)sample.set(virtual.map(i=>input[i]));
  else for(const i of CORNER_FACELETS.flat())sample[i]=input[virtual[i]];
  const issue=validate3(sample).errors.find(error=>odd||error.code!=='PARITY');
  if(issue){
    const mapped=issue.indices?.length?issue.indices.map(i=>virtual[i]):[];
    return fail(issue.message,mapped.length?mapped:odd?virtual:CORNER_FACELETS.flat().map(i=>virtual[i]));
  }
  return {valid:true,message:odd?'Проверены центры, крылья, средние рёбра и углы.':'Проверены центры, крылья и углы.',indices:[]};
}

// The 7×7 contains prototypes of all five types of orbits. Cycles depend only
// on whether two depths coincide, differ or lie on the middle plane. Reuse
// five lookup tables across all sizes, substituting the actual depths later.
const tables=new Map();
const keyFor=(a,b,c)=>a*576+b*24+c;
function prototypeTable(type){
  if(tables.has(type))return tables.get(type);
  const wing=type==='W';
  const slots=wing?edgeLines(7).flatMap(e=>e.wings[0]):
    centreSlots(7,...({X:[1,1],A:[1,2],B:[2,1],T:[1,3]})[type]);
  const labels=Uint32Array.from({length:294},(_,i)=>i),loc=new Int16Array(294).fill(-1);
  slots.forEach((s,k)=>s.forEach(i=>loc[i]=k));
  const table=new Map(),queue=[];
  function add(a,b,c,moves){
    if(table.has(keyFor(a,b,c)))return;
    table.set(keyFor(a,b,c),moves);table.set(keyFor(b,c,a),moves);table.set(keyFor(c,a,b),moves);
    queue.push([a,b,c,moves]);
  }
  for(const i of faces)for(const j of faces){
    if(i%3===j%3)continue;
    const a=FACE[i],b=FACE[j],opposite=FACE[(i+3)%6];
    const left=wing?a:'2'+a,right=wing?'2'+a:(type==='X'?'2':type==='T'?'4':'3')+opposite;
    for(const dir of ['',"'"]){
      const moves=parseAlg('['+left+','+b+dir+' '+right+' '+b+(dir?'':"'")+']',7).map(m=>m.token);
      const perm=applyAlg(labels,7,moves);
      const changed=labels.filter(i=>perm[i]!==i);
      if(changed.length!==(wing?6:3)||changed.some(i=>loc[i]===-1))continue;
      const a=changed[0],x=loc[a],y=loc[perm[a]],z=loc[perm[perm[a]]];
      add(x,y,z,moves);add(x,z,y,reverse(moves,7));
    }
  }
  const actions=[];
  for(const face of FACE)for(const layer of ['','2',...(['X','W'].includes(type)?[]:[type==='T'?'4':'3'])]){
    for(const suffix of ['',"'","2"]){
      const token=layer+face+suffix;
      const perm=applyAlg(labels,7,token),dest=[];
      slots.forEach(([i],k)=>{dest[loc[perm[i]]]=k;});
      if(dest.some((v,i)=>v!==i))actions.push({token,undo:reverse(token,7)[0],dest});
    }
  }
  for(let k=0;k<queue.length&&table.size<12144;k++){
    const [a,b,c,moves]=queue[k];
    for(const {token,undo,dest} of actions){
      const i=dest[a],j=dest[b],l=dest[c];
      if(!table.has(keyFor(i,j,l)))add(i,j,l,[undo,...moves,token]);
    }
  }
  if(table.size!==12144)throw Error('Не удалось построить таблицу для орбиты '+type+'.');
  tables.set(type,table);
  return table;
}
function orbitMoves(orbit,template){
  return template.map(token=>token.replace(/^[234]/,depth=>depth==='2'?orbit.a:orbit.b));
}
function simplify(tokens,n){
  const stack=[];
  for(const move of parseAlg(tokens,n)){
    const prev=stack.at(-1);
    if(prev&&prev.axis===move.axis&&equal(prev.layers,move.layers)){
      stack.pop();
      const turns=(prev.turns+move.turns+4)%4;
      if(turns)stack.push({axis:move.axis,layers:move.layers,turns:turns===3?-1:turns});
    }else stack.push(move);
  }
  return stack.map(m=>formatMove(m,n));
}

// Place required pieces in their target slots while preserving fixed points.
// If the last two wings form an odd permutation, first move both to UF; a
// depth-specific parity sequence can exchange them without moving other rings.
function align(orbit,state,target,required){
  const wing=orbit.type==='W',moves=[];
  const model=orbit.slots.map(pair=>wing?code(state,pair):state[pair[0]]);
  const locked=new Set(required);
  if(!wing)for(let i=0;i<24;i++)if(model[i]===target[i])locked.add(i);
  for(let pass=0;pass<=24;pass++){
    const wrong=required.filter(i=>target[i]!==model[i]);
    if(!wrong.length)return {moves};
    const table=prototypeTable(orbit.type);
    if(wing&&required.length===24&&wrong.length===2){
      const [a,b]=wrong,c=a^1;
      if(c!==b)moves.push(...orbitMoves(orbit,table.get(keyFor(b,a,c))));
      return {moves,parityEdge:a>>1};
    }
    let best;
    for(const a of wrong)for(let b=0;b<24;b++){
      if(model[b]!==target[a])continue;
      for(let c=0;c<24;c++){
        if(c===a||c===b)continue;
        if(locked.has(b)&&model[b]===target[b]&&model[c]!==target[b])continue;
        if(locked.has(c)&&model[c]===target[c]&&model[a]!==target[c])continue;
        const alg=table.get(keyFor(a,b,c));
        const score=(model[c]===target[b]&&model[b]!==target[b]?(locked.has(b)?64:16):0)
          +(model[a]===target[c]&&model[c]!==target[c]?(locked.has(c)?64:16):0)-alg.length;
        if(!best||score>best.score)best={score,a,b,c,alg};
      }
    }
    if(!best)break;
    const {a,b,c,alg}=best;
    moves.push(...orbitMoves(orbit,alg));
    [model[a],model[b],model[c]]=[model[b],model[c],model[a]];
  }
  throw Error('Не удалось сохранить предыдущий этап при перестановке деталей.');
}

function orientation(input,geo,crossColor){
  const {area,odd,fixed,centers}=geo;
  let colors;
  if(odd)colors=fixed.map(i=>input[i]);
  else{
    const totals=faces.map(()=>faces.map(()=>0));
    for(const orbit of centers)for(const [i] of orbit.slots)totals[Math.floor(i/area)][input[i]]++;
    const score=frame=>frame.colors.reduce((sum,c,f)=>sum+totals[f][c],0);
    colors=frameList.reduce((a,b)=>score(a)>=score(b)?a:b).colors;
  }
  const turn=frameList.find(f=>colors[f.colors[3]]===crossColor);
  return {moves:turn.moves,scheme:turn.colors.map(i=>colors[i])};
}
const outer=[...FACE].flatMap(f=>[f,f+"'",f+'2']);
function edgePrep(geo,line){
  const {area,n,h,lines}=geo;
  const index=lines.indexOf(line);
  const onTop=area-n+1;
  const labels=Uint32Array.from({length:6*area},(_,i)=>i);
  const target=lines[index].wings[0].flat();
  for(const setup of [[],...outer.map(a=>[a]),...outer.flatMap(a=>outer.map(b=>[a,b]))]){
    if(target.includes(applyAlg(labels,n,setup)[onTop]))return setup;
  }
  throw Error('Не удалось поставить ребро в UF.');
}
const parity=depth=>"2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2".split(' ').map(t=>t.replace(/^2/,depth));
const slots24=Array.from({length:24},(_,i)=>i);
function targetForWings(geo,state,scheme,crossEdges){
  const {lines,codes,odd}=geo;
  if(odd)return lines.flatMap(e=>[code(state,e.mid),code(state,e.mid.slice().reverse())]);
  const result=[],pool=new Set(codes);
  const set=(i,v)=>{result[2*i]=v;result[2*i+1]=reversePair(v);pool.delete(v);pool.delete(reversePair(v));};
  for(const e of crossEdges)set(lines.indexOf(e),code(scheme,e.faces));
  // Give priority to complete or nearly complete edge bars even if unsolved.
  const votes=lines.map(e=>{
    const score=Array(36).fill(0);
    for(const [a,b] of e.wings){score[code(state,a)]++;score[reversePair(code(state,b))]++;}
    return score;
  });
  while(pool.size){
    let best;
    for(let i=0;i<12;i++)if(result[i*2]===undefined){
      for(const value of pool){
        const score=votes[i][value]*32+Number(code(scheme,lines[i].faces)===value);
        if(!best||score>best.score)best={score,i,value};
      }
    }
    set(best.i,best.value);
  }
  return result;
}

// Outer moves can align the four true middle edges of an odd cube without
// damaging any completed centres. Search only on their 3×3 projection.
function alignMidges(geo,state,scheme,crossEdges){
  const midges=geo.lines.map(e=>e.mid.map(i=>geo.virtual.indexOf(i)));
  const turns=outer.map(token=>{
    const dest=[];
    applyAlg(Array.from({length:54},(_,i)=>i),3,token).forEach((source,i)=>dest[source]=i);
    return {dest,token};
  });
  const key=positions=>positions.reduce((sum,i)=>sum*54+i,0);
  const target=[],moves=[];
  let cube=geo.virtual.map(i=>state[i]);
  for(const e of crossEdges){
    target.push(midges[geo.lines.indexOf(e)][e.faces.indexOf(3)]);
    const expected=key(target);
    const start=target.map((_,j)=>{
      const side=crossEdges[j].faces.find(f=>f!==3);
      const pair=midges.find(pair=>pair.some(i=>cube[i]===scheme[3])&&pair.some(i=>cube[i]===scheme[side]));
      return pair.find(i=>cube[i]===scheme[3]);
    });
    if(key(start)===expected)continue;
    const queue=[{pos:start,path:[]}],seen=new Set([key(start)]);
    let path;
    for(let i=0;i<queue.length&&!path;i++){
      const node=queue[i];
      for(const {token,dest} of turns){
        if(token[0]===node.path.at(-1)?.[0])continue;
        const pos=node.pos.map(v=>dest[v]),k=key(pos);
        if(seen.has(k))continue;
        const next=[...node.path,token];
        if(k===expected){path=next;break;}
        seen.add(k);
        queue.push({pos,path:next});
      }
    }
    if(!path)throw Error('Не удалось поставить средние рёбра креста.');
    moves.push(...path);
    cube=applyAlg(cube,3,path);
  }
  return moves;
}
const formatSize=n=>n+'×'+n;
export async function planNx(input,n,{method='reduction',crossColor=0,onProgress,signal}={}){
  const geo=geometry(n),{odd,area,h,lines,wings,centers,down}=geo;
  const check=checkNx(input,n);
  if(!check.valid)throw Error(check.message);
  if(!['reduction','hoya','yau','constructive'].includes(method))throw Error('Выберите метод решения.');
  if(!Number.isInteger(crossColor)||crossColor<0||crossColor>5)throw Error('Выберите цвет креста.');
  if(isSolved(input,n))return [];
  const stages=[];
  let state=Uint8Array.from(input);
  const progress=title=>{
    if(signal?.aborted)throw new DOMException('Расчёт отменён','AbortError');
    onProgress?.(title);
  };
  function commit(id,title,note,tokens,verify){
    progress(title);
    const moves=simplify(tokens,n);
    const next=Uint8Array.from(applyAlg(state,n,moves));
    if(!verify(next)||!checkNx(next,n).valid)throw Error('Не прошла проверка этапа «'+title+'».');
    if(moves.length)stages.push({id,title,note,moves,state:next});
    state=next;
  }
  if(method==='constructive'){
    const result=await solveNxN(input,n,{signal,onProgress:({title,moves})=>progress(title+' · '+moves)});
    if(!isSolved(result.state,n))throw Error('Итоговое состояние не прошло проверку.');
    return result.stages.map(s=>({id:s.id,title:s.title,moves:s.moves,state:Uint8Array.from(s.state),
      note:'Сборка по деталям. Сверяйтесь с моделью и переходите между этапами.'}));
  }
  const {moves,scheme}=orientation(state,geo,crossColor);
  const projection=()=>extractVirtual3(state,n);
  commit('orientation','Исходный хват','Поверните весь куб. Цвет креста снизу — '+COLORS[crossColor]+'.',moves,()=>scheme[3]===crossColor);
  if(projection().readyFor3)return stages;
  if(method==='reduction'&&n<=12){
    for(let layer=2;layer<=h+Number(odd);layer++)for(const base of outer){
      const move=layer+base;
      if(extractVirtual3(applyAlg(state,n,move),n).readyFor3){
        commit('slice','Возврат среза','Совместите полосы центров и проверьте все рёбра.',[move],s=>extractVirtual3(s,n).readyFor3);
        return stages;
      }
    }
  }
  const locked=[],crossEdges=[];
  const intact=cube=>locked.every(f=>centers.every(o=>o.slots.slice(f*4,f*4+4).every(([i])=>cube[i]===scheme[f])))
    &&crossEdges.every(e=>{
      const target=code(scheme,e.faces);
      return (!odd||code(cube,e.mid)===target)&&e.wings.every(([a,b])=>code(cube,a)===target&&code(cube,b)===reversePair(target));
    });
  function putCenters(id,title,order){
    progress(title);
    locked.push(...order);
    const required=locked.flatMap(i=>[i*4,i*4+1,i*4+2,i*4+3]);
    const target=scheme.flatMap(c=>[c,c,c,c]);
    const tokens=[];
    for(const orbit of centers)tokens.push(...align(orbit,state,target,required).moves);
    commit(id,title,order.map(f=>FACE[f]+' — '+COLORS[scheme[f]]).join(', ')+'. Проверьте квадраты '+formatSize(n-2)+' на этих гранях.',tokens,intact);
  }
  function putCross(id,title,extra){
    progress(title);
    crossEdges.push(...extra);
    const tokens=odd?alignMidges(geo,state,scheme,crossEdges):[];
    const cube=applyAlg(state,n,tokens);
    const target=targetForWings(geo,cube,scheme,crossEdges);
    const required=crossEdges.flatMap(e=>[lines.indexOf(e)*2,lines.indexOf(e)*2+1]);
    for(const orbit of wings)tokens.push(...align(orbit,cube,target,required).moves);
    commit(id,title,'Сверьте боковые цвета рёбер на нижней грани. '+crossEdges.map(e=>e.faces.find(f=>f!==3)).map(f=>FACE[f]+' — '+COLORS[scheme[f]]).join(', ')+'.',tokens,intact);
  }
  const reduced=projection();
  if(!reduced.centers||!reduced.paired){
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
    const target=targetForWings(geo,state,scheme,crossEdges);
    const ordered=wings.slice().reverse();
    for(let i=0;i<ordered.length;i++){
      const orbit=ordered[i];
      const {moves,parityEdge}=align(orbit,state,target,slots24);
      const complete=cube=>orbit.slots.every((pair,k)=>code(cube,pair)===target[k]);
      const previous=cube=>intact(cube)&&ordered.slice(0,i).every(o=>o.slots.every((pair,k)=>code(cube,pair)===target[k]));
      const exchanged=(cube,k)=>code(cube,orbit.slots[k])===target[(k>>1)===parityEdge?k^1:k];
      commit('wings-'+orbit.a,'Крылья · слой '+orbit.a,
        'Отсчитывайте слои от ближайшей внешней грани. Проверьте симметричные крылья на каждом ребре.'+
        (parityEdge!=null?' На одном ребре остался обмен двух крыльев.':''),
        moves,cube=>previous(cube)&&slots24.every(k=>exchanged(cube,k)));
      if(parityEdge!=null){
        const line=lines[parityEdge],setup=edgePrep(geo,line);
        commit('last-edge-'+orbit.a,'Паритет крыльев · слой '+orbit.a,
          'Поместите ребро '+line.faces.map(f=>FACE[f]).join('')+' в UF. Поменяйте местами два крыла указанной глубины и верните исходный хват.',
          [...setup,...parity(orbit.a),...reverse(setup,n)],cube=>previous(cube)&&complete(cube));
      }
    }
  }
  const has=(cube,type)=>extractVirtual3(cube,n).validation.errors.some(e=>e.code===type);
  if(!odd&&has(state,'EDGE_FLIP'))commit('oll-parity','Паритет OLL',
    'Переверните ребро UF целиком. Захватите все внутренние слои соответствующей половины куба.',
    parity('2-'+h+'@').map(t=>t.replace(/@([RL])/,'$1w')),s=>intact(s)&&!has(s,'EDGE_FLIP'));
  if(!odd&&has(state,'PARITY'))commit('pll-parity','Паритет PLL',
    'Обменяйте два верхних ребра, сохранив центры и целые полосы рёбер.',pllParityAlgorithm(n),s=>intact(s)&&extractVirtual3(s,n).readyFor3);
  if(!projection().readyFor3)throw Error('Проверьте центры и рёбра перед переходом к 3×3.');
  return stages;
}
