import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCases} from '../data/nxn/cases.mjs';
import {applyAlg, isSolved, replay} from '../data/puzzles/core.mjs';
import {masked} from '../data/large/art.mjs';
import {validatePersonal} from '../data/large/lesson.mjs';

const sizes=Array.from({length:45},(_,i)=>6+i);
const find=(kit,id)=>kit.lessons.find(l=>l.id===id);
const all=kit=>kit.lessons.flatMap(l=>l.cases);

test('6–50 · stable lesson routes, parity-specific instructions and every wing depth',()=>{
  const ids=makeCases(6).lessons.map(l=>l.id);
  assert.equal(new Set(ids).size,24);
  for(const legacy of ['BIG_CUBES-0','BIG_CUBES-2','BIG_CUBES-3','BIG_CUBES-4','NX_REDUCTION'])assert.ok(ids.includes(legacy));
  assert.ok(!ids.includes('BIG_CUBES-1'));
  for(const n of sizes){
    const kit=makeCases(n),h=Math.floor(n/2);
    assert.deepEqual(kit.lessons.map(l=>l.id),ids);
    assert.deepEqual([...new Set(kit.lessons.map(l=>l.group))],['basics','beginner','centers','edges','parity','yau','hoya']);
    assert.ok(find(kit,'NX_STRUCTURE').summary.includes(String((n-2)**2)));
    assert.equal(find(kit,'NX_PARITY_END').title,n%2?'Проверка перед PLL':'PLL-паритет');
    for(const l of kit.lessons)assert.ok(l.title&&l.summary&&l.goal&&l.check&&l.steps.length>=3&&l.cases.length,l.id);
    const singles=[...find(kit,'NX_PARITY_OUTER').cases.slice(0,-1),find(kit,'BIG_CUBES-4').cases[0]];
    assert.equal(singles.length,h-1);
    singles.forEach((item,j)=>{
      const depth=j+2;
      assert.equal(item.algorithms[0].split(' ')[0],depth+'R2');
      const expected=replay(n,'z2');
      for(const col of [depth-1,n-depth]){
        const u=n*n-n+col, f=2*n*n+col;
        [expected[u],expected[f]]=[expected[f],expected[u]];
      }
      assert.deepEqual(replay(n,kit.caseSetup(item)),expected);
    });
  }
  for(const n of [5,6.5,51,'7',NaN])assert.throws(()=>makeCases(n),RangeError);
});

test('6–50 · check every variant, distinct visible setups, unresolved starting positions',()=>{
  for(const n of sizes){
    const kit=makeCases(n),pictures=new Set(),titles=new Set();
    for(const c of all(kit)){
      const context=n+' '+c.title,setup=kit.caseSetup(c),state=replay(n,setup);
      assert.ok(c.title&&c.recognize&&c.algorithms.length,context);
      assert.ok(!titles.has(c.title),context);
      titles.add(c.title);
      assert.equal(new Set(c.algorithms).size,c.algorithms.length,context);
      const image=masked(n,state,c.mask).slice(0,3*n*n).join('');
      assert.ok(!pictures.has(image),context);
      pictures.add(image);
      assert.equal(kit.checkCase(c,setup,"R R'"),false,context);
      for(const a of c.algorithms){
        assert.equal(kit.checkCase(c,setup,a),true,context+' '+a);
        if(c.finish)assert.ok(isSolved(applyAlg(state,n,a),n),context);
      }
    }
    assert.equal(pictures.size,64+Math.floor(n/2)-3);
  }
});

test('6–50 · all wings and only wings flip on UF, odd midges stay in place',()=>{
  for(const n of sizes){
    const kit=makeCases(n), c=find(kit,'NX_PARITY_GROUP').cases[0];
    const expected=replay(n,'z2');
    for(let col=1;col<n-1;col++){
      if(col===(n-1)/2)continue;
      const u=n*n-n+col, f=2*n*n+col;
      [expected[u],expected[f]]=[expected[f],expected[u]];
    }
    assert.deepEqual(replay(n,kit.caseSetup(c)),expected);
  }
});

test('Even cubes · PLL swaps exactly UF/UB or UF/UR, retaining all corners and centres',()=>{
  for(const n of sizes.filter(n=>!(n%2))){
    const kit=makeCases(n);
    find(kit,'NX_PARITY_END').cases.forEach((item,k)=>{
      const expected=replay(n,'z2');
      for(let col=1;col<n-1;col++){
        const a=2*n*n+col,b=(k===0?5:1)*n*n+col;
        [expected[a],expected[b]]=[expected[b],expected[a]];
      }
      assert.deepEqual(replay(n,kit.caseSetup(item)),expected);
    });
  }
});

test('Large cubes · reject lost centres or cross, accept a different solution and grip',()=>{
  for(const n of [6,7,11,50]){
    const kit=makeCases(n);
    for(const c of all(kit)){
      const setup=kit.caseSetup(c);
      assert.equal(kit.checkCase(c,setup,c.algorithms[0]+(c.centers==='LR'?' 2U':' 2R')),false,c.title);
      if(c.cross?.length)assert.equal(kit.checkCase(c,setup,c.algorithms[0]+(c.cross.includes('DF')?' D':' L')),false,c.title);
    }
    const c=find(kit,'NX_STRUCTURE').cases[0];
    assert.equal(validatePersonal({...kit,size:n},c,'z','D'),'D');
    assert.throws(()=>validatePersonal({...kit,size:n},c,'z','R'));
    assert.equal(kit.checkCase(c,c.setup,(n+1)+'R'),false);
    assert.equal(kit.checkCase(c,c.setup,''),false);
    const edges=find(kit,'BIG_CUBES-2').cases[0];
    assert.ok(kit.checkCase(edges,edges.setup,edges.algorithms[0]+' U'));
  }
});
