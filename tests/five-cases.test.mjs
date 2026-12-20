import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lessons,caseSetup,checkCase} from '../data/five/cases.mjs';
import {scramble,solution,stages} from '../data/five/example.mjs';
import {applyAlg,parseAlg,replay,isSolved} from '../data/puzzles/core.mjs';

const cases=lessons.flatMap(l=>l.cases);
const get=id=>lessons.find(l=>l.id===id);
const expected=replay(5,'z2');
const offsets=[0,25,50,75,100,125];
const core=[6,7,8,11,12,13,16,17,18];
const strips=[[1,2,3],[5,10,15],[9,14,19],[21,22,23]];
const paired=s=>offsets.every(f=>strips.every(row=>row.every(i=>s[f+i]===s[f+row[0]])));
const monochrome=s=>offsets.every(f=>core.every(i=>s[f+i]===s[f+12]));
const bottomCross=s=>[...strips.flat().map(i=>75+i),...[25,50,100,125].flatMap(f=>[21,22,23].map(i=>i+f))].every(i=>s[i]===expected[i]);
const setup=c=>replay(5,caseSetup(c));
const solved=(c,alg)=>applyAlg(setup(c),5,alg);

test('5×5 · All nine original lesson links and every course section remain usable',()=>{
  assert.equal(lessons.length,22);
  assert.equal(new Set(lessons.map(l=>l.id)).size,lessons.length);
  assert.deepEqual(new Set(lessons.map(l=>l.group)),new Set(['basics','beginner','centers','edges','parity','yau','hoya']));
  for(let i=0;i<9;i++)assert.equal(get('BEGIN_5X5-'+i).group,i===5?'edges':i===6||i===7?'parity':'centers');
  for(const l of lessons){
    assert.ok(l.cases.length>0&&l.steps.length>=3,l.id);
    for(const text of [l.title,l.summary,l.goal,...l.steps,l.check,l.tip])assert.ok(text?.trim(),l.id);
  }
  assert.equal(cases.length,62);
  assert.equal(new Set(cases.map(c=>c.title)).size,cases.length);
  assert.equal(new Set(cases.map(c=>setup(c).join(''))).size,cases.length);
});

test('5×5 · All options solve their own challenge from the same setup',()=>{
  assert.equal(cases.flatMap(c=>c.algorithms).length,145);
  for(const c of cases){
    assert.ok(c.title&&c.recognize&&c.setup);
    assert.ok(!isSolved(setup(c),5),c.title);
    for(const invalid of ['',null,'R Q',"U U'",'6R'])assert.equal(checkCase(c,c.setup,invalid),false,c.title);
    assert.ok(c.algorithms.length&&c.algorithms.length<=3);
    assert.equal(new Set(c.algorithms).size,c.algorithms.length);
    const goal=replay(5,c.frame);
    for(const alg of c.algorithms){
      assert.ok(parseAlg(alg,5).length);
      assert.ok(checkCase(c,c.setup,alg),c.title+' / '+alg);
      const end=solved(c,alg);
      for(const face of c.centers){
        const offset='URFDLB'.indexOf(face)*25;
        assert.ok(core.every(i=>end[offset+i]===goal[offset+i]),c.title);
      }
      if(c.finish)assert.deepEqual(end,goal);
      if(c.paired)assert.ok(paired(end),c.title);
      if(c.cross.length===4)assert.ok(bottomCross(end),c.title);
      if(c.cross.length===3){
        for(const i of [105,110,115,109,114,119,121,122,123,55,60,65,134,139,144,80,85,90])assert.equal(end[i],goal[i],c.title);
      }
    }
  }
});

test('5×5 · Exactly 23 nontrivial permutations of UF/UB wings with canonical midges',()=>{
  const questions=cases.filter(c=>c.pattern);
  assert.equal(questions.length,23);
  const seen=new Set(),allowed=[1,3,21,23,51,53,128,126];
  for(const c of questions){
    const s=setup(c);
    assert.ok(s.every((v,i)=>allowed.includes(i)||v===expected[i]),c.title);
    assert.ok(!paired(s),c.title);
    const read=(a,b)=>({'32':'A','23':'a','35':'B','53':'b'})[String(s[a])+s[b]];
    const key=read(21,51)+read(23,53)+read(1,128)+read(3,126);
    assert.equal(key,c.pattern);
    assert.notEqual(key,'AABB');
    // Number the two physical wings of each colour pair using their handedness.
    const slots=[{A:0,a:1,B:3,b:2},{A:1,a:0,B:2,b:3},{A:1,a:0,B:2,b:3},{A:0,a:1,B:3,b:2}];
    const p=[...key].map((symbol,i)=>slots[i][symbol]);
    assert.equal(new Set(p).size,4,key);
    seen.add(p.join(''));
    assert.equal(c.algorithms.length,3);
    for(const a of c.algorithms){
      assert.ok(monochrome(solved(c,a)));
      assert.ok(paired(solved(c,a)));
    }
  }
  assert.equal(seen.size,23);
});

test('5×5 · Personal alternatives respect the milestone and preserve completed work',()=>{
  const first=get('BEGIN_5X5-0').cases[0];
  const last=get('BEGIN_5X5-4').cases.at(-1);
  const hoya=get('FIVE_HOYA_END').cases[0];
  const edge=get('BEGIN_5X5-5').cases[0];
  assert.ok(checkCase(first,first.setup,first.algorithms[0]+' B'));
  assert.ok(checkCase(edge,edge.setup,edge.algorithms[0]+' U'));
  assert.ok(!checkCase(edge,edge.setup,edge.algorithms[0]+' 2U'));
  assert.ok(checkCase(last,last.setup,last.algorithms[1]));
  assert.ok(!checkCase(hoya,hoya.setup,last.algorithms[1]));
  assert.ok(!checkCase(hoya,hoya.setup,hoya.algorithms[0]+' D'));
  assert.ok(!checkCase(hoya,'???',hoya.algorithms[0]));
});

test('5×5 · Six continuous stages end with every sticker solved',()=>{
  assert.equal(stages.length,6);
  assert.equal(stages.map(s=>s[1]).join(' '),solution);
  let s=replay(5,scramble);
  assert.ok(!monochrome(s));
  for(let i=0;i<6;i++){
    s=applyAlg(s,5,stages[i][1]);
    assert.ok(monochrome(s));
    assert.equal(paired(s),i>=1);
    assert.equal(bottomCross(s),i>=2);
    assert.equal([25,50,100,125].every(f=>s.slice(f+5,f+25).every(v=>v===expected[f])),i>=3);
    assert.equal(s.slice(0,25).every(v=>v===3),i>=4);
    assert.equal(isSolved(s,5),i===5);
  }
  assert.deepEqual(s,expected);
});
