// Generate the pocket cube course from mathematics alone.
// Run with node tools/generate-pocket-advanced.mjs [--check].
// No solver table is needed by the app. Only the resulting short formulas ship.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {applyAlg, getPermutation, invertAlg, solvedState} from '../data/puzzles/core.mjs';
import {validate2} from '../data/puzzles/solver-two.mjs';

const home = solvedState(2).map(c => [3,1,5,0,4,2][c]);
const slots = [[3,4,9],[2,8,17],[0,16,21],[1,20,5],[13,11,6],[12,19,10],[15,7,22],[14,23,18]];
// UFR UFL UBL UBR DFR DFL DBR DBL. DBL is the reference corner.
// The bottom row patterns are a full layer, a front swap and a diagonal swap.
const bases = {CLL:[4,5,6,7], EG1:[5,4,6,7], EG2:[4,6,5,7]};
const face = (code, changes) => [code,[...changes].map(c => +c)];
const families = [
  face('Sune','0222'), face('Anti-Sune','0111'), face('L','0102'),
  face('U','0021'), face('T','0012'), face('Pi','1122'), face('H','1212'),
  face('PLL','0000'),
];
// Stable lesson numbers. A code is the circular order of the four upper
// pieces when the twist pattern is held as above and UFR has label 0.
// All solved-top permutations reduce to three possibilities under AUF.
const orders = {
  Sune:       ['0123','0321','0312','0213','0132','0231'],
  'Anti-Sune':['0123','0321','0231','0132','0213','0312'],
  L:          ['0123','0321','0132','0213','0231','0312'],
  U:          ['0231','0213','0123','0312','0132','0321'],
  T:          ['0213','0231','0123','0312','0132','0321'],
  Pi:         ['0123','0321','0132','0312','0231','0213'],
  H:          ['0213','0132','0123','0321'],
  PLL:        ['0321','0132','0123'],
};
const moves = ['R','U','F'].flatMap(f => [f,f+"'",f+'2']);
const inverse = formula => invertAlg(formula,2).map(m => m.token).join(' ');
const range = n => Array.from({length:n}, (_,i) => i);

function stickers(perm, twist) {
  const state = new Uint32Array(24);
  slots.forEach((s,i) => s.forEach((index,k) => {
    state[index] = home[slots[perm[i]][(k+3-twist[i])%3]];
  }));
  return state;
}
function permutations(p) {
  if (!p.length) return [[]];
  return p.flatMap((v,i) => permutations(p.filter((_,k) => i !== k)).map(r => [v,...r]));
}
const twists = x => {
  const first = range(6).map(i => Math.floor(x/3**i)%3);
  return [...first, (3-first.reduce((a,b) => a+b,0)%3)%3];
};
const encodeTwist = t => t.slice(0,6).reduceRight((code,x) => code*3+x,0);
const perms = permutations(range(7));
const rank = new Map(perms.map((p,i) => [p.join(''),i]));
const twistsCount = 3**6;
const total = perms.length * twistsCount;
const encode = (p,t) => rank.get(p.slice(0,7).join(''))*twistsCount + encodeTwist(t);

// Read the exact corner transitions from the same facelet geometry as the
// simulator. Only 5040 permutation rows and 729 twist rows are stored.
const turns = moves.map(m => {
  const from = getPermutation(2,m);
  const position = slots.map(([i]) => slots.findIndex(s => s.includes(from[i])));
  const delta = slots.map((s,i) => s.findIndex(k => from[k] === slots[position[i]][0]));
  assert.equal(position[7],7);
  assert.equal(delta[7],0);
  return {position:position.slice(0,7),delta};
});
const pm = new Uint32Array(perms.length*9);
const tm = new Uint16Array(twistsCount*9);
for (let i=0;i<perms.length;i++) {
  for (const [j,{position}] of turns.entries()) {
    pm[i*9+j] = rank.get(position.map(s => perms[i][s]).join(''))*twistsCount;
  }
}
for (let i=0;i<twistsCount;i++) {
  const t = twists(i);
  for (const [j,{position,delta}] of turns.entries()) {
    tm[i*9+j] = encodeTwist(position.map((s,k) => (t[s]+delta[k])%3));
  }
}
function next(id, j) {
  return pm[Math.floor(id/twistsCount)*9+j]+tm[(id%twistsCount)*9+j];
}
function buildDistances() {
  // 7! × 3^6 states modulo whole-cube rotations. The reference corner is
  // fixed by R/U/F. On a 2×2 every turn of the opposing layer is equivalent
  // to a turn here followed by a change of reference frame.
  const queue = new Uint32Array(total), distance = new Uint8Array(total).fill(255);
  let length=1, maxDepth=0;
  distance[0]=0;
  for (let head=0;head<length;head++) {
    const id=queue[head], depth=distance[id]+1;
    for (let j=0;j<9;j++) {
      const after=next(id,j);
      if (distance[after]!==255) continue;
      distance[after]=maxDepth=depth;
      queue[length++]=after;
    }
  }
  assert.equal(length,3674160);
  assert.equal(maxDepth,11);
  return distance;
}
const distance = buildDistances();

// Rank near-shortest solutions by reproducible ergonomic heuristics.
// These are estimates, not measured execution times. R/U triggers are easy
// to rehearse, front turns and awkward changes of axis cost more.
function score(path) {
  const steps=path.map(j => moves[j]);
  const faces=new Set(steps.map(t => t[0])).size;
  const front=steps.filter(t => t[0]==='F').length;
  const doubles=steps.filter(t => t.endsWith('2')).length;
  const sequence=path.join('');
  const repeat=new Set();
  for(let i=0;i<path.length-2;i++){
    const block=sequence.slice(i,i+3);
    if(sequence.indexOf(block,i+3)>=0) repeat.add(block);
  }
  let awkward=0;
  for(let i=1;i<steps.length;i++){
    if(steps[i][0]!=='U' && steps[i-1][0]!=='U') awkward++;
  }
  const speed=100*steps.length+front*23+doubles*14+awkward*16;
  const comfort=steps.length*29+faces*105+front*34+doubles*8+awkward*28-repeat.size*42;
  return {alg:steps.join(' '),length:steps.length,speed,comfort,balanced:speed+comfort};
}
function options(start, limit) {
  const path=[], choices=[];
  function walk(id,left,previous) {
    if(id===0){choices.push(score(path));return;}
    if(!left)return;
    for(let j=0;j<9;j++){
      const side=Math.floor(j/3);
      if(previous===side)continue;
      const after=next(id,j);
      if(distance[after]>=left)continue;
      path.push(j);
      walk(after,left-1,side);
      path.pop();
    }
  }
  walk(start,limit,-1);
  return choices;
}
function choose(input) {
  let pool=input.slice();
  function take(compare) {
    const best=pool.reduce((a,b)=>compare(a,b)<=0?a:b);
    pool=pool.filter(x=>x!==best);
    return best;
  }
  const fast=take((a,b)=>a.length-b.length || a.speed-b.speed || a.comfort-b.comfort);
  const easy=take((a,b)=>a.comfort-b.comfort || a.speed-b.speed);
  const middle=take((a,b)=>a.balanced-b.balanced || a.length-b.length);
  return [fast,easy,middle];
}
const rotate = (array,n) => [...array.slice(n),...array.slice(0,n)];
function positions(group,pattern,order) {
  const result=new Map();
  for(let u=0;u<4;u++){
    for(let color=0;color<4;color++){
      const top=rotate([...order].map(v=>(+v+color)%4),u);
      const perm=[...top,...bases[group]];
      const twist=[...rotate(pattern,u),0,0,0,0];
      const id=encode(perm,twist);
      if (!result.has(id)) result.set(id,{id,perm,twist,d:distance[id]});
    }
  }
  return [...result.values()];
}

function bestPosition(group,pattern,order) {
  const all=positions(group,pattern,order);
  const shortest=Math.min(...all.map(x=>x.d));
  let best=null;
  for(const item of all){
    if(item.d!==shortest)continue;
    let pool=[];
    for(let extra=2;extra<=7;extra++) {
      pool=options(item.id,shortest+extra);
      if(pool.length>=3)break;
    }
    assert.ok(pool.length>=3);
    const plans=choose(pool);
    const cost=plans[0].speed*3+plans[1].comfort+plans[2].balanced;
    if(!best||cost<best.cost) best={...item,plans,cost};
  }
  return best;
}
// Construct case-specific cues from the actual displayed colors. Find one or
// two useful comparisons which distinguish this pattern from its neighbours.
// Prefer the photographed sides U/F/R. A partial relation depends only on
// same/opposite/adjacent colors and therefore works with any cross color.
const opposed=[3,4,5,0,1,2];
const relation=(a,b)=>a===b ? 0 : opposed[a]===b ? 1 : 2;
const labels=['совпадают','противоположны','разные и не противоположны'];
const nick={
  0:'U сзади слева',1:'U сзади справа',2:'U спереди слева',3:'U спереди справа',
  4:'R у переднего края',5:'R у заднего края',8:'F слева',9:'F справа',
  16:'L у заднего края',17:'L у переднего края',20:'B у правого края',21:'B у левого края',
};
const pairNames={
  '0,1':'На U у заднего края', '2,3':'На U у переднего края',
  '0,2':'На U слева', '1,3':'На U справа', '0,3':'На U по диагонали ↘',
  '1,2':'На U по диагонали ↙', '4,5':'В верхнем ряду справа',
  '8,9':'В верхнем ряду спереди', '16,17':'В верхнем ряду слева',
  '20,21':'В верхнем ряду сзади',
};
function hintFor(state,group,family,pattern,order) {
  if(family==='PLL') return ({
    '0123':'Все четыре верхних боковых ряда одноцветные. Требуется исправить только нижнюю перестановку.',
    '0321':'Верх одноцветный. Ни в одном верхнем боковом ряду нет одинаковой пары. Обмен верхних углов диагональный.',
    '0132':'Верх одноцветный. В верхних боковых рядах ровно одна одинаковая пара. Обмен верхних углов смежный.',
  })[order];
  const indexes=Object.keys(nick).map(Number);
  const rivals=[];
  for(const other of orders[family]) {
    if(other===order)continue;
    for(const item of positions(group,pattern,other)) {
      if(item.perm[0]!==0)continue;
      const rival=stickers(item.perm,item.twist);
      if(indexes.every(i=>(state[i]===3)===(rival[i]===3)))rivals.push(rival);
    }
  }
  assert.ok(rivals.length && rivals.length<24);
  const target=(1<<rivals.length)-1;
  const possible=[];
  for(const i of indexes)for(const j of indexes) {
    if(i>=j || state[i]===3 || state[j]===3)continue;
    const r=relation(state[i],state[j]), name=pairNames[[i,j].join(',')];
    const phrase=name ? name+' цвета '+labels[r]+'.' : 'Цвета '+nick[i]+' и '+nick[j]+' '+labels[r]+'.';
    const mask=rivals.reduce((m,s,k)=>m | (relation(s[i],s[j])!==r ? 1<<k : 0),0);
    if(!mask)continue;
    const cost=100+phrase.length+(i>=16||j>=16 ? 170 : 0)+(r===2 ? 18 : 0);
    possible.push({phrase,cost,mask});
  }
  const dp=new Map([[0,{cost:0,phrases:[]}]]);
  for(const {phrase,cost,mask} of possible) {
    for(const [covered,prev] of [...dp]){
      const key=covered|mask;
      if(dp.has(key) && dp.get(key).cost<=prev.cost+cost)continue;
      dp.set(key,{phrases:[...prev.phrases,phrase],cost:prev.cost+cost});
    }
  }
  assert.ok(dp.has(target));
  return dp.get(target).phrases.join(' ');
}

const records=[];
for(const group of Object.keys(bases)) {
  let index=0;
  for(const [family,pattern] of families) {
    for(const [n,order] of orders[family].entries()){
      if(group==='CLL' && family==='PLL' && order==='0123')continue;
      const id=group+'-'+(++index);
      const best=bestPosition(group,pattern,order);
      const algorithms=best.plans.map(item=>item.alg);
      const setup=inverse(algorithms[0]);
      const state=stickers(best.perm,best.twist);
      assert.ok(validate2(state).valid,id);
      assert.deepEqual(applyAlg(home,2,setup),state,id);
      for(const alg of algorithms)assert.deepEqual(applyAlg(state,2,alg),home,id+' '+alg);
      const hint=hintFor(state,group,family,pattern,order);
      const prefix=group.replace(/^EG/,'EG-');
      const title=prefix+' · '+family+' '+(n+1);
      records.push({id,group,family,number:n+1,title,hint,setup,setupHTM:best.d,algorithms});
    }
  }
}
assert.equal(records.length,128);
const data=JSON.stringify(records,null,2)+'\n';
const file=new URL('../data/pocket/advanced.json',import.meta.url);
if(process.argv.includes('--check'))assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),data);
else writeFileSync(file,data);
console.log('Verified '+records.length+' cases, '+(3*records.length)+' solutions, '+total+' positions in the distance table.');
