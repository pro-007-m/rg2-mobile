// The 5BLD lab uses independent X / + / wing cycles. Midges and corners
// use the existing 3BLD lettering and priorities on five-layer coordinates.
// Orbit names: https://cubingpro.com/5bld/u2r2.html
import {listStickers,solveBlind} from '../blind/core.mjs';
import {FACE_NAMES,faceletGeometry,applyAlg,parseAlg,invertAlg,formatAlg,isSolved} from '../puzzles/core.mjs';

export const LABELS={x:'X-центры',plus:'Т-центры',wing:'Винги',edge:'Средние рёбра',corner:'Углы'};
const BLUEPRINT={
  x:{A:'2R',B:"U 2L' U'"},
  plus:{A:'2R',B:"U M U'"},
  wing:{A:'2R',B:"U R U'"},
};
const WING_SWAP="2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2";
const WING_PARITY="U "+WING_SWAP+" U'";
const INDEX={x:[6,8,16,18],plus:[7,13,17,11],wing:[3,19,21,5],edge:[2,14,22,10],corner:[0,4,20,24]};
const HOME=Uint32Array.from({length:150},(_,i)=>i);
const face=i=>Math.floor(i/25);
const roleFor=kind=>kind==='corner'||kind==='x'?'corner':'edge';
const position=(kind,i)=>25*Math.floor(i/9)+INDEX[kind][(roleFor(kind)==='edge'?[1,5,7,3]:[0,2,6,8]).indexOf(i%9)];
const reverse=s=>formatAlg(invertAlg(s,5),5);
const join=(...tokens)=>tokens.filter(Boolean).join(' ');
const offices=new Map();
for(const i of HOME){
  const key=faceletGeometry(5,i).position.join();
  if(!offices.has(key))offices.set(key,[]);
  offices.get(key).push(i);
}
const siblings=new Map();
for(const group of offices.values())for(const i of group)siblings.set(i,group);
export function address(i){
  const g=faceletGeometry(5,i);
  return g.face+' · '+(g.row+1)+','+(g.column+1);
}
export function alphabet(azbuka,kind){
  const role=roleFor(kind);
  const map=listStickers(azbuka,role).map(entry=>{
    const i=position(kind,entry.target);
    return {i,letter:entry.letter,primary:entry.primary,buffer:kind==='corner'||kind==='edge'?entry.buffer:entry.primary,
            group:siblings.get(i),address:address(i)};
  });
  return map.sort((a,b)=>a.i-b.i);
}
export function dataset(azbuka){
  return Object.fromEntries(Object.keys(LABELS).map(kind=>[kind,alphabet(azbuka,kind)]));
}

// A conjugate moves a base cycle to three requested positions. Search the
// orbit of the ordered triple once, not the enormous state space of the cube.
const tables=new Map();
const code=(a,b,c)=>(a*24+b)*24+c;
function buildTable(kind){
  const indices=Array.from(HOME).filter(i=>INDEX[kind].includes(i%25));
  const compressed=new Int16Array(150).fill(-1);
  indices.forEach((v,n)=>compressed[v]=n);
  const generators=[];
  for(const depth of ['','2'])for(const face of FACE_NAMES)for(const suffix of ['',"'",'2']){
    const token=depth+face+suffix;
    const effect=applyAlg(HOME,5,token);
    const dst=new Uint8Array(24);
    indices.forEach((v,n)=>{dst[compressed[effect[v]]]=n;});
    generators.push({token,dst});
  }
  const {A,B}=BLUEPRINT[kind];
  const bases=[[A,B],[B,A]].map(([a,b])=>({a,b,text:join(a,b,reverse(a),reverse(b))}));
  const size=24**3,queue=new Uint16Array(size),link=new Int16Array(size).fill(-1),edge=new Int8Array(size);
  let length=0;
  bases.forEach(({text},base)=>{
    const effect=applyAlg(HOME,5,text);
    for(const a of indices){
      const c=effect[a],b=effect[c];
      if(c===a)continue;
      if(effect[b]!==a)throw Error('Неверный базовый цикл 5BLD.');
      const seed=code(compressed[a],compressed[b],compressed[c]);
      link[seed]=seed;edge[seed]=base;queue[length++]=seed;
    }
  });
  for(let front=0;front<length;front++){
    const at=queue[front],x=Math.floor(at/576),y=Math.floor(at/24)%24,z=at%24;
    for(let k=0;k<generators.length;k++){
      const map=generators[k].dst,next=code(map[x],map[y],map[z]);
      if(link[next]!==-1)continue;
      link[next]=at;edge[next]=k;queue[length++]=next;
    }
  }
  if(length!==24*23*22)throw Error('Не найдены все установки 5BLD.');
  const result={link,edge,compressed,generators,bases};
  tables.set(kind,result);
  return result;
}
export function recipe(kind,buffer,first,second){
  if(!(kind in BLUEPRINT))throw Error('Выберите группу центров или винги.');
  const {link,edge,compressed,generators,bases}=tables.get(kind)||buildTable(kind);
  const triple=[buffer,first,second].map(i=>compressed[i]);
  if(triple.some(i=>!(i>=0))||new Set(triple).size!==3)throw Error('Для цикла нужны три разные позиции.');
  let key=code(...triple);
  const path=[];
  while(key!==link[key]){
    path.unshift(generators[edge[key]].token);
    key=link[key];
  }
  const {a,b,text:base}=bases[edge[key]],undo=path.join(' '),setup=reverse(undo);
  return {setup,base,undo,comm:[a,b],algorithm:join(setup,base,undo)};
}
function trace(perm,labels,buf){
  const pending=new Map(perm),events=[];
  let start=null;
  while(events.length<=48){
    const held=pending.get(buf);
    let target=held,opening=false;
    if(target===buf){
      target=labels.find(x=>pending.get(x.i)!==x.i)?.i;
      if(target===undefined)return events;
      opening=true;start=target;
    }
    const closing=!opening&&start===target;
    events.push({target,opening,closing});
    pending.set(buf,pending.get(target));pending.set(target,held);
    if(closing)start=null;
  }
  throw Error('Цикл не замкнулся.');
}

// Match only by observed centre colour. Pieces already on their own faces
// stay put unless an odd assignment requires exchanging two equal colours.
function centerAssignment(colors,labels,buf){
  const perm=new Map();
  const free=new Set();
  for(const {i} of labels){
    if(colors[i]===face(i))perm.set(i,i);
    else free.add(i);
  }
  while(free.size){
    const first=free.has(buf)?buf:free.values().next().value;
    let at=first;
    while(true){
      free.delete(at);
      if(colors[at]===face(first)){perm.set(at,first);break;}
      const next=[...free].find(i=>face(i)===colors[at]);
      if(next===undefined)throw Error('Нет подходящего места для центра.');
      perm.set(at,next);
      at=next;
    }
  }
  const events=trace(perm,labels,buf);
  if(events.length%2===0)return {events};
  let best=null,penalty=Infinity;
  for(const {i} of labels)for(const {i:j} of labels){
    if(i>=j||colors[i]!==colors[j])continue;
    const swap=new Map(perm);
    swap.set(i,perm.get(j));swap.set(j,perm.get(i));
    const option=trace(swap,labels,buf);
    const cost=option.length*10+Number(i===perm.get(i))+Number(j===perm.get(j));
    if(cost<penalty){best={events:option,exchanged:[i,j]};penalty=cost;}
  }
  if(!best||best.events.length%2)throw Error('Нельзя подобрать чётное распределение центров.');
  return best;
}

export function parseScramble(raw){
  if(typeof raw!=='string'||raw.length>2000)throw Error('Введите скрамбл длиной до 2 000 знаков.');
  const moves=parseAlg(raw,5);
  if(moves.length>200)throw Error('Для тренировки выберите скрамбл до 200 ходов.');
  return formatAlg(moves,5);
}
export function normalizeAnswer(text){
  return String(text??'').toUpperCase().replace(/[\s·,.\-/|]+/g,'');
}
export function checkAnswer(expected,text){
  const entered=normalizeAnswer(text),memo=normalizeAnswer(expected);
  let matched=0;
  while(matched<Math.min(memo.length,entered.length)&&entered[matched]===memo[matched])matched++;
  return {correct:entered===memo,matched,total:memo.length,missing:entered.length===matched,extra:matched===memo.length&&entered.length>matched};
}
// Ignore slices which do not meet a corner, midge or fixed centre. The
// three surviving coordinates (0, 2, 4) form exactly a 3×3 facelet model.
function projection(scramble,azbuka){
  const mapped=[];
  for(const {axis,turns,layers} of parseAlg(scramble,5)){
    const selected=layers.filter(n=>n%2===0).map(n=>n/2);
    if(selected.length)mapped.push({axis,turns,layers:selected});
  }
  return solveBlind(formatAlg(mapped,3)||"U U'",azbuka);
}

// During setups, moving the three inner layers together prevents a face
// rotation inside the base algorithm from splitting a solved centre.
// West/South would exchange two pairs of wings. Follow each by a pair
// of isolated three-cycles restoring those wings before undoing the setup.
const lift=tokens=>tokens.map(t=>t.replace(/^M/,'2-4Lw').replace(/^Dw/,'4Dw')).join(' ');
const repairs=new Map();
function repair(base){
  if(repairs.has(base))return repairs.get(base);
  const effect=applyAlg(HOME,5,base),pairs=[];
  for(const i of HOME)if(INDEX.wing.includes(i%25)&&i<effect[i])pairs.push([i,effect[i]]);
  if(pairs.length!==2)throw Error('Не удалось определить побочный обмен вингов.');
  const [[a,b],[c,d]]=pairs;
  const correction=join(recipe('wing',a,b,c).algorithm,recipe('wing',a,d,c).algorithm);
  const restored=applyAlg(effect,5,correction);
  if(HOME.some(i=>INDEX.wing.includes(i%25)&&restored[i]!==i))throw Error('Винги не восстановлены.');
  repairs.set(base,correction);
  return correction;
}
export function analyze(raw,azbuka){
  const scramble=parseScramble(raw),start=applyAlg(HOME,5,scramble),colors=Uint8Array.from(start,face);
  const schemes=dataset(azbuka),blocks=[];
  const plan=projection(scramble,azbuka);
  const grip=plan.reorientation.join(' ');
  let state=start;
  for(const [kind,labels] of Object.entries(schemes)){
    const index=new Map(labels.map(l=>[l.i,l]));
    const buffer=labels.find(l=>l.primary).i;
    const steps=[],block={kind,labels,buffer,steps,initial:Uint8Array.from(state,face)};
    const execute=(part,targets=[],special='')=>{
      const shots=targets.map(t=>({...t,...index.get(t.target)}));
      const algorithm=part.algorithm;
      const before=Uint8Array.from(state,face);
      const events=shots.map(t=>t.letter);
      state=applyAlg(state,5,algorithm);
      steps.push({...part,algorithm,before,after:Uint8Array.from(state,face),targets:shots,letters:events.join(''),special});
    };
    if(kind==='x'&&grip)execute({base:grip,algorithm:grip},[],'grip');
    if(kind==='edge'||kind==='corner'){
      for(const shot of (kind==='edge'?plan.edges:plan.corners)){
        const setup=lift(shot.setup),base=lift(shot.algorithm),undo=lift(shot.undo);
        const correction=kind==='edge'?repair(base):'';
        const target=position(kind,shot.target);
        execute({setup,base,correction,undo,name:shot.name,algorithm:join(setup,base,correction,undo)},
          [{target,opening:shot.action==='break',closing:shot.closesCycle}]);
      }
      // Equator and each Australia swap the same two middle edges and
      // wing pairs. The even combined number of swaps restores them all.
      if(kind==='edge'&&plan.parity){
        const base=lift(plan.parity.algorithm);
        execute({base,algorithm:base,name:'Экватор'},[],'equator');
      }
    }else{
      const events=kind!=='wing'
        ? centerAssignment(Uint8Array.from(state,face),labels,buffer)
        : {events:trace(new Map(labels.map(l=>[l.i,state[l.i]])),labels,buffer)};
      if(events.exchanged)block.exchanged=events.exchanged;
      for(let n=0;n<events.events.length;n+=2){
        const [first,second]=events.events.slice(n,n+2);
        if(second){
          execute(recipe(kind,buffer,first.target,second.target),[first,second]);
        }else{
          if(kind!=='wing')throw Error('Для центров осталась одиночная буква.');
          const twin=28;
          const part=first.target===twin?null:recipe(kind,buffer,first.target,twin);
          execute({...part,parity:WING_PARITY,bridge:part?twin:null,algorithm:join(part?.algorithm,WING_PARITY)},[first],'wingParity');
        }
      }
    }
    block.memo=steps.map(s=>s.letters).join('');
    block.final=Uint8Array.from(state,face);
    const settled=kind==='edge'&&plan.parity?steps.at(-1).before:block.final;
    if(labels.some(l=>face(l.i)!==settled[l.i]))throw Error('Не удалось проверить этап «'+LABELS[kind]+'».');
    blocks.push(block);
  }
  const solved=Uint8Array.from(state,face);
  if(!isSolved(solved,5,{rotationAgnostic:false}))throw Error('Сборка не прошла проверку всех 150 наклеек.');
  return {scramble,grip,colors,blocks,solved,algorithm:blocks.flatMap(b=>b.steps.map(s=>s.algorithm)).join(' ')};
}
