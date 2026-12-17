import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyAlg, isSolved, solvedState} from '../data/puzzles/core.mjs';
import {validate2} from '../data/puzzles/solver-two.mjs';
import {recognize2} from '../data/pocket/recognize.mjs';

const records=JSON.parse(readFileSync(new URL('../data/pocket/advanced.json',import.meta.url),'utf8'));
const home=applyAlg(solvedState(2),2,'x2');
const run=(state,alg)=>applyAlg(state,2,alg);
const bounds={CLL:42,EG1:43,EG2:43};
const ring=[[3,4,9],[2,8,17],[0,16,21],[1,20,5]];
const shapes={'0222':'Sune','0111':'Anti-Sune','0102':'L','0021':'U','0012':'T','1122':'Pi','1212':'H','0000':'PLL'};
function family(s){
  const twists=ring.map(c=>c.findIndex(i=>s[i]===3)).join('');
  return shapes[[0,1,2,3].map(i=>twists.slice(i)+twists.slice(0,i)).sort()[0]];
}
function squares(s,top){
  return [4,8,16,20].filter(i=>s[top?i:i+2]===s[top?i+1:i+3]);
}
test('128 complete, correctly classified cases and 384 distinct formulas for one setup per case',()=>{
  const keys=new Set();
  for(const [group,count] of Object.entries(bounds)){
    const cases=records.filter(r=>r.group===group);
    assert.equal(cases.length,count);
    let current=null, number=0;
    for(const [i,row] of cases.entries()) {
      assert.equal(row.id,group+'-'+(i+1));
      const s=run(home,row.setup);
      assert.ok(validate2(s).valid,row.id);
      assert.ok(s.slice(12,16).every(c=>c===0));
      assert.deepEqual(squares(s,false),{CLL:[4,8,16,20],EG1:[20],EG2:[]}[group]);
      assert.equal(row.family,family(s));
      if(current!==row.family){current=row.family;number=0;}
      assert.equal(row.number,++number);
      if(row.family==='PLL')assert.equal(squares(s,true).length,[0,1,4][row.number-1]);
      assert.ok(row.hint && row.title);
      assert.equal(row.algorithms.length,3);
      assert.equal(row.setupHTM,row.setup.split(' ').length);
      assert.equal(row.setupHTM,row.algorithms[0].split(' ').length);
      assert.ok(row.setupHTM>=3 && row.setupHTM<=11);
      assert.ok(!row.algorithms[0].startsWith('U'));
      for(const solution of row.algorithms){
        assert.match(solution,/^[RUF][2']?(?: [RUF][2']?)*$/);
        assert.equal(keys.has(solution),false);
        keys.add(solution);
        assert.deepEqual(run(s,solution),home);
      }
      const hit=recognize2(s,records);
      assert.equal(hit.record.id,row.id);
      assert.equal(hit.prefix,'');
      assert.equal(hit.suffix,'');
      assert.deepEqual(hit.algorithms,row.algorithms);
    }
  }
  assert.equal(records.length,128);
  assert.equal(keys.size,384);
});

// Independent enumeration. After choosing the reference DBL corner there are
// six permutations of the remaining lower pieces. Upper pieces permit any of
// the 24 permutations and all 27 twist combinations with sum zero.
const lower=[[13,11,6],[12,19,10],[15,7,22]];
const permutations=a=>a.length===0?[[]]:a.flatMap((v,i)=>permutations(a.filter((_,k)=>k!==i)).map(p=>[v,...p]));
function* legalStates(){
  for(const b of permutations(lower))for(const t of permutations(ring))for(let code=0;code<27;code++){
    const s=home.slice();
    const twists=[code%3,Math.floor(code/3)%3,Math.floor(code/9)];
    twists.push((6-twists[0]-twists[1]-twists[2])%3);
    b.forEach((c,j)=>c.forEach((v,k)=>{s[lower[j][k]]=home[v];}));
    t.forEach((c,j)=>c.forEach((v,k)=>{s[ring[j][(k+twists[j])%3]]=home[v];}));
    yield s;
  }
}
test('Exhaustive EG recognition covers every legal completed face, including AUF and skips',()=>{
  const counts={}, seen=new Set();
  for(const s of legalStates()){
    const hit=recognize2(s,records);
    if(isSolved(s,2)){assert.equal(hit,null);continue;}
    const group=({4:'CLL',1:'EG1',0:'EG2'})[squares(s,false).length];
    assert.ok(hit,s.join(''));
    if(hit.record){
      assert.equal(hit.record.group,group);
      assert.equal(hit.record.family,family(s));
      seen.add(hit.record.id);
      assert.equal(hit.algorithms.length,3);
      assert.equal(new Set(hit.algorithms).size,3);
    }else{
      assert.equal(group,'CLL');
      assert.equal(hit.algorithms.length,1);
      assert.match(hit.algorithms[0],/^U[2']?$/);
    }
    const label=hit.record?.group||'AUF';
    counts[label]=(counts[label]||0)+1;
    for(const alg of hit.algorithms)assert.ok(isSolved(run(s,alg),2));
  }
  assert.deepEqual(counts,{CLL:644,EG1:2592,EG2:648,AUF:3});
  assert.equal(seen.size,128);
});
test('Any bottom color, U/D alignments and y rotations preserve IDs and all three solutions',()=>{
  const holds=['','x','x2',"x'",'z',"z'"], align=['','U','U2',"U'"], yaw=['','y','y2',"y'"];
  for(const [i,row] of records.entries())for(const [j,g] of holds.entries()){
    const setup=[g,row.setup,yaw[(i+j)%4],align[(i+2*j)%4],align[(i+3*j)%4].replace('U','D')].join(' ');
    const s=run(home,setup);
    const hit=recognize2(s,records);
    assert.equal(hit?.record?.id,row.id);
    for(const alg of hit.algorithms)assert.ok(isSolved(run(s,alg),2));
  }
});
test('Solved, invalid, unfinished or unknown states do not return a fabricated case',()=>{
  for(const s of [undefined,[],home,run(home,'R'),new Uint32Array(24)])assert.equal(recognize2(s,records),null);
  const illegal=home.slice();
  [illegal[0],illegal[16],illegal[21]]=[illegal[16],illegal[21],illegal[0]];
  assert.equal(recognize2(illegal,records),null);
  assert.equal(recognize2(run(home,records[0].setup),[]),null);
});
