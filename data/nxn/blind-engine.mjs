// A centre orbit is the set of quarter-turns of (row,column) on each face.
// Using a square folded by reflection would merge two distinct oblique orbits.
import {applyAlg,parseAlg,formatAlg,invertAlg,faceletGeometry,FACE_NAMES,isSolved} from '../puzzles/core.mjs';
import {analyze as plan4} from '../four/blind-engine.mjs';
import {analyze as plan5,dataset as labels5,recipe as cycle5} from '../five/blind-engine.mjs';
export {checkAnswer} from '../five/blind-engine.mjs';

const join=(...parts)=>parts.filter(Boolean).join(' ');
const depthList=n=>Array.from({length:Math.floor(n/2)-1},(_,i)=>i+1);
const parityWing="U 2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2 U'";
const liftDepth=(s,d,e)=>s.replace(/\b([23])(?=[URFDLB])/g,(_,slot)=>String(1+(slot==='2'?d:e)));
const roles={x:'x',plus:'plus',oblique:'x',wing:'wing',edge:'edge',corner:'corner'};
export const address=(n,index)=>{
  const {face,row,column}=faceletGeometry(n,index);
  return face+' · '+(row+1)+','+(column+1);
};
function locals(n,type,d=0,e=d){
  const m=n-1,k=m-d,c=m/2;
  if(type==='wing'||type==='edge')return [k,k*n+m,m*n+d,d*n];
  if(type==='plus')return [d*n+c,c*n+k,k*n+c,c*n+d];
  return [d*n+e,e*n+k,(m-e)*n+d,k*n+(m-e)];
}
export function orbits(n){
  if(!Number.isInteger(n)||n<6||n>50)throw Error('Выберите размер от 6×6 до 50×50.');
  const groups=[],depths=depthList(n);
  function add(type,title,d=0,e=d){
    groups.push({type,title,d,e,kind:[type,d,e].join('-'),positions:locals(n,type,d,e)});
  }
  for(const d of depths)add('x','X-центры · '+d,d);
  if(n%2)for(const d of depths)add('plus','Т-центры · '+d,d);
  for(const d of depths)for(const e of depths)if(d!==e)add('oblique','Косые · '+d+' / '+e,d,e);
  for(const d of depths)add('wing','Винги · '+d,d);
  if(n%2)add('edge','Средние рёбра',(n-1)/2);
  add('corner','Углы');
  return groups;
}
export function mask(n,group){
  const a=n*n,slots=new Set(group.positions);
  if(group.type==='wing')for(const i of locals(n,'wing',n-1-group.d))slots.add(i);
  return Uint8Array.from({length:6*a},(_,i)=>Number(slots.has(i%a)||n%2&&i%a===(a-1)/2));
}
export function dataset(n,az){
  const scheme=labels5(az),area=n*n,neighbors=new Map();
  for(let i=0;i<6*area;i++){
    const r=Math.floor(i/n)%n,c=i%n;
    if(r&&r<n-1&&c&&c<n-1)continue;
    const key=faceletGeometry(n,i).position.join();
    if(!neighbors.has(key))neighbors.set(key,[]);
    neighbors.get(key).push(i);
  }
  const edges=new Map();
  for(const piece of neighbors.values())for(const i of piece)edges.set(i,piece);
  return orbits(n).map(group=>{
    const role=roles[group.type];
    const slots=locals(5,role,role==='edge'?2:role==='corner'?0:1);
    const labels=scheme[role].map(({i:source,letter,primary,buffer})=>{
      const i=Math.floor(source/25)*area+group.positions[slots.indexOf(source%25)];
      return {i,letter,primary,buffer,source,group:edges.get(i)||[i],address:address(n,i)};
    }).sort((a,b)=>a.i-b.i);
    return {...group,labels,buffer:labels.find(l=>l.primary).i};
  });
}

// On six layers [2R, U 3L' U'] cycles three oblique centres. Any pair of
// distinct depths in a larger cube carries the same 24-position action.
// A single compact table suffices, including the reflected (e,d) group.
const code=(a,b,c)=>576*a+24*b+c;
let oblique;
function obliqueTable(){
  if(oblique)return oblique;
  const ids=Uint32Array.from({length:216},(_,i)=>i);
  const perm=token=>{
    const effect=applyAlg(ids,6,token),dst=new Uint16Array(216);
    effect.forEach((from,to)=>dst[from]=to);
    return dst;
  };
  const slots=locals(6,'oblique',2,1);
  const set=Array.from({length:24},(_,i)=>Math.floor(i/4)*36+slots[i%4]);
  const gens=[];
  for(const prefix of ['','2','3'])for(const face of FACE_NAMES)for(const power of ['',"'",'2']){
    const token=prefix+face+power,delta=perm(token);
    gens.push({token,to:set.map(i=>set.indexOf(delta[i]))});
  }
  const base="2R U 3L' U' 2R' U 3L U'",cycle=perm(base);
  const bases=[base,formatAlg(invertAlg(base,6),6)];
  const parent=new Int16Array(24**3).fill(-1),via=new Uint8Array(24**3),queue=[];
  for(const i of set)if(cycle[i]!==i){
    const a=set.indexOf(i),b=set.indexOf(cycle[i]),c=set.indexOf(cycle[cycle[i]]);
    if(b<0||c<0)throw Error('Проверьте орбиту косых центров.');
    for(const [which,id] of [code(a,b,c),code(a,c,b)].entries()){
      parent[id]=id;via[id]=which;queue.push(id);
    }
  }
  for(let p=0;p<queue.length;p++){
    const key=queue[p],a=Math.floor(key/576),b=Math.floor(key/24)%24,c=key%24;
    for(let j=0;j<gens.length;j++){
      const {to}=gens[j],next=code(to[a],to[b],to[c]);
      if(parent[next]!==-1)continue;
      parent[next]=key;via[next]=j;queue.push(next);
    }
  }
  if(queue.length!==24*23*22)throw Error('Неполная таблица косых центров.');
  return oblique={parent,via,gens,bases};
}
function obliqueCycle(a,b,c){
  const {parent,via,gens,bases}=obliqueTable();
  let at=code(a,b,c);
  const seq=[];
  while(parent[at]!==at){seq.unshift(gens[via[at]].token);at=parent[at];}
  const undo=seq.join(' '),setup=formatAlg(invertAlg(undo,6),6),base=bases[via[at]];
  return {setup,base,undo};
}
export function recipe(group,first,second){
  const {labels,buffer,type,d,e}=group;
  const targets=[buffer,first,second].map(i=>labels.find(l=>l.i===i));
  if(targets.includes(undefined)||new Set(targets).size!==3)throw Error('Цикл требует три разные позиции одной орбиты.');
  const diagonal=type==='oblique';
  const raw=diagonal?obliqueCycle(...targets.map(l=>4*Math.floor(l.source/25)+[6,8,16,18].indexOf(l.source%25))):
    cycle5(type,...targets.map(l=>l.source));
  const scale=t=>diagonal?liftDepth(t,e,d):liftDepth(t,d);
  const setup=scale(raw.setup),base=scale(raw.base),undo=scale(raw.undo);
  return {setup,base,undo,algorithm:join(setup,base,undo)};
}
function trace(mapping,buffer){
  const remaining=new Map(mapping),events=[];
  let start;
  while(events.length<48){
    const held=remaining.get(buffer),opening=held===buffer;
    const target=opening?[...remaining].find(([a,b])=>a!==b)?.[0]:held;
    if(target===undefined)return events;
    if(opening)start=target;
    const closing=!opening&&start===target;
    events.push({target,opening,closing});
    remaining.set(buffer,remaining.get(target));
    remaining.set(target,held);
    if(closing)start=undefined;
  }
  throw Error('Проверьте замыкание цикла.');
}
function assignCenters(group,colors,face){
  const {labels,buffer}=group;
  const mapping=new Map(),free=new Set();
  for(const {i} of labels){
    mapping.set(i,i);
    if(colors[i]!==face(i))free.add(i);
  }
  while(free.size){
    const first=free.has(buffer)?buffer:free.values().next().value;
    let current=first;
    for(;;){
      free.delete(current);
      if(colors[current]===face(first)){mapping.set(current,first);break;}
      const next=[...free].find(i=>face(i)===colors[current]);
      if(next===undefined)throw Error('Не найдено место для центра.');
      mapping.set(current,next);current=next;
    }
  }
  const events=trace(mapping,buffer);
  if(!(events.length%2))return {events};
  let best,score=Infinity;
  for(const {i} of labels)for(const {i:j} of labels){
    if(i>=j||colors[i]!==colors[j])continue;
    const swap=new Map(mapping);
    swap.set(i,mapping.get(j));swap.set(j,mapping.get(i));
    const alt=trace(swap,buffer);
    const cost=alt.length*10+Number(mapping.get(i)===i)+Number(mapping.get(j)===j);
    if(cost<score){best={events:alt,exchanged:[i,j]};score=cost;}
  }
  if(!best||best.events.length%2)throw Error('Не удалось замкнуть пары центров.');
  return best;
}
export function parseScramble(n,text){
  if(typeof text!=='string'||text.length>2000)throw Error('Допустимо до 2 000 знаков.');
  const moves=parseAlg(text,n);
  if(moves.length>200)throw Error('Для тренировки введите до 200 ходов.');
  return formatAlg(moves,n);
}
// The extremal layers (and true middle on odd cubes) project exactly onto
// the corner/edge blocks of 4BLD/5BLD. Expand inner-wide moves and restore
// each independent pair of wings before undoing the midge setup.
function projection(n,scramble,az){
  const k=n%2?5:4,coords=n%2?[0,1,(n-1)/2,n-2,n-1]:[0,1,n-2,n-1];
  const reduced=[];
  for(const {axis,layers,turns} of parseAlg(scramble,n)){
    const chosen=coords.filter(i=>layers.includes(i)).map(i=>coords.indexOf(i));
    if(chosen.length)reduced.push({axis,layers:chosen,turns});
  }
  const plan=(n%2?plan5:plan4)(formatAlg(reduced,k),az);
  const project=i=>Math.floor(i/(k*k))*n*n+n*coords[Math.floor(i/k)%k]+coords[i%k];
  return {grip:plan.grip||'',blocks:plan.blocks,project,k};
}
function tails(n,step){
  const lift=(alg='')=>alg.replace(/2-4Lw/g,'2-'+(n-1)+'Lw').replace(/\b4Dw/g,(n-1)+'Dw');
  const {name,special}=step;
  const setup=lift(step.setup),undo=lift(step.undo);
  const base=special==='cornerParity'?step.base.replace(/\b2R2/g,'2-'+(n/2)+'Rw2').replace(/\bUw2/g,(n/2)+'Uw2'):lift(step.base);
  const correction=step.correction?depthList(n).map(d=>liftDepth(step.correction,d)).join(' '):'';
  return {setup,base,undo,correction,name,special,algorithm:join(setup,base,correction,undo)};
}

// Store sparse colour changes. Even a 50×50 has 601 blocks and thousands
// of steps, so retaining full before/after arrays for each would be costly.
export function before(model,blockIndex,stepIndex){
  const state=model.colors.slice();
  for(let i=0;i<=blockIndex;i++){
    const steps=model.blocks[i].steps;
    const stop=i===blockIndex?stepIndex:steps.length;
    for(let j=0;j<stop;j++){
      const patch=steps[j].patch;
      for(let p=0;p<patch.length;p+=2)state[patch[p]]=patch[p+1];
    }
  }
  return state;
}
export function analyze(n,raw,az){
  const groups=dataset(n,az),scramble=parseScramble(n,raw),face=i=>Math.floor(i/(n*n));
  const original=applyAlg(Uint32Array.from({length:n*n*6},(_,i)=>i),n,scramble);
  const colors=Uint8Array.from(original,face),state=colors.slice(),blocks=[];
  const {grip,project,blocks:tail,k}=projection(n,scramble,az);
  const aligned=grip?applyAlg(original,n,grip):original;
  for(const group of groups){
    const {type,labels,buffer,d}=group,map=new Map(labels.map(l=>[l.i,l]));
    const steps=[],block={...group,steps};
    function add(part,targets,changes){
      const patch=[];
      for(const [i,c] of changes)if(state[i]!==c){
        state[i]=c;patch.push(i,c);
      }
      const shots=targets.map(t=>({...map.get(t.target),...t}));
      steps.push({...part,patch,targets:shots,letters:shots.map(t=>t.letter).join('')});
    }
    if(!blocks.length&&grip)add({algorithm:grip,base:grip,special:'grip'},[],Uint8Array.from(aligned,face).entries());
    if(type==='corner'||type==='edge'){
      const source=tail.find(b=>b.kind===type);
      for(const step of source.steps){
        const changes=[];
        for(let i=0;i<step.after.length;i++){
          if(step.before[i]===step.after[i])continue;
          const r=Math.floor(i/k)%k,c=i%k;
          if([r,c].some(v=>v===1||v===k-2)){
            // The projected wing pairs follow the same outer permutation
            // at every depth during Equator, Australia and corner parity.
            for(const j of depthList(n)){
              const expand=t=>t===1?j:t===k-2?n-j-1:t===0?0:t===k-1?n-1:(n-1)/2;
              changes.push([Math.floor(i/(k*k))*n*n+expand(r)*n+expand(c),step.after[i]]);
            }
          }else changes.push([project(i),step.after[i]]);
        }
        add(tails(n,step),step.targets.map(t=>({target:project(t.target),opening:t.opening,closing:t.closing})),changes);
      }
    }else{
      const wing=type==='wing',assignment=wing?
        {events:trace(new Map(labels.map(({i})=>[i,aligned[i]])),buffer)}:assignCenters(group,state,face);
      block.exchanged=assignment.exchanged;
      for(let j=0;j<assignment.events.length;j+=2){
        const pair=assignment.events.slice(j,j+2),first=pair[0].target;
        let part;
        if(pair.length===2)part=recipe(group,first,pair[1].target);
        else{
          if(!wing)throw Error('Для центра осталась одиночная буква.');
          const twin=n*n+n-1-d;
          const via=first===twin?null:recipe(group,first,twin);
          const parity=liftDepth(parityWing,d);
          part={...via,bridge:via?twin:null,special:'wingParity',parity,algorithm:join(via?.algorithm,parity)};
        }
        const cycle=[buffer,...pair.map(t=>t.target)],changes=[];
        for(let p=0;p<cycle.length;p++){
          const src=cycle[p],dst=cycle[(p+1)%cycle.length];
          changes.push([dst,state[src]]);
          if(wing){
            const mate=pos=>map.get(pos).group.find(i=>i!==pos);
            changes.push([mate(dst),state[mate(src)]]);
          }
        }
        add(part,pair,changes);
      }
    }
    block.memo=steps.map(s=>s.letters).join('');
    if(type!=='edge'&&labels.some(l=>state[l.i]!==face(l.i)))throw Error('Не завершена группа «'+group.title+'».');
    blocks.push(block);
  }
  if(!isSolved(state,n,{rotationAgnostic:false}))throw Error('Не все цвета совпали после выполнения.');
  return {size:n,scramble,colors,grip,blocks,algorithm:blocks.flatMap(b=>b.steps.map(s=>s.algorithm)).join(' ')};
}
