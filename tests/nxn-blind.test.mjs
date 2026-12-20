import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {applyAlg,solvedState,isSolved,formatAlg} from '../data/puzzles/core.mjs';
import {generateScramble} from '../data/puzzles/scramble.mjs';
import {analyze,before,checkAnswer,dataset,mask,orbits,recipe} from '../data/nxn/blind-engine.mjs';
import {makeTopics,mount} from '../data/nxn/blind.mjs';

const trainerData=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url),'utf8'));
const az=trainerData.azbuka;
const plan=(n,text)=>analyze(n,text,az);
const run=(n,text)=>{
  const model=plan(n,text);
  let cursor=applyAlg(solvedState(n),n,text);
  for(const [i,b] of model.blocks.entries()){
    assert.equal(b.memo,b.steps.flatMap(s=>s.targets.map(t=>t.letter)).join(''));
    if(['x','plus','oblique'].includes(b.type))assert.equal(b.memo.length%2,0);
    if(b.type==='wing')assert.equal(b.steps.some(s=>s.special==='wingParity'),b.memo.length%2===1);
    if(b.type==='edge')assert.equal(b.steps.some(s=>s.special==='equator'),b.memo.length%2===1);
    if(b.type==='corner')assert.equal(b.steps.some(s=>s.special==='cornerParity'),n%2===0&&b.memo.length%2===1);
    for(const [j,s] of b.steps.entries()){
      cursor=applyAlg(cursor,n,s.algorithm);
      assert.deepEqual(Uint8Array.from(cursor),before(model,i,j+1),n+' · '+b.kind+' · '+j+' · '+text);
    }
  }
  assert.ok(isSolved(cursor,n,{rotationAgnostic:false}));
  return model;
};

test('NxBLD · complete orbit partition and unique letters, including reflected centres',()=>{
  for(const n of [6,7,8,9,12,13,24,49,50]){
    const groups=dataset(n,az),seen=new Set(),fixed=(n*n-1)/2;
    assert.equal(groups.length,(n-2)**2/4-(n%2?0.25:0)+Math.floor(n/2)-1+(n%2)+1);
    for(const g of groups){
      const ids=new Set(g.labels.flatMap(l=>l.group));
      assert.equal(new Set(g.labels.map(l=>l.letter)).size,24);
      assert.equal(g.labels.filter(l=>l.primary).length,1);
      for(const i of ids){assert(!seen.has(i));seen.add(i);}
      if(n<=9){
        const active=mask(n,g);
        for(let i=0;i<active.length;i++)assert.equal(Boolean(active[i]),ids.has(i)||i%(n*n)===fixed);
      }
    }
    assert.equal(seen.size,6*n*n-(n%2?6:0));
    if(n%2)for(let f=0;f<6;f++)assert(!seen.has(f*n*n+fixed));
  }
});
test('NxBLD · 506 ordered triples on each of the two reflected oblique orbits affect exactly three stickers',()=>{
  const n=6,home=Uint32Array.from({length:216},(_,i)=>i);
  for(const group of dataset(n,az).filter(g=>g.type==='oblique')){
    const choices=group.labels.filter(l=>!l.primary);
    for(const a of choices)for(const b of choices)if(a!==b){
      const p=applyAlg(home,n,recipe(group,a.i,b.i).algorithm);
      assert.equal(p[a.i],group.buffer);
      assert.equal(p[b.i],a.i);
      assert.equal(p[group.buffer],b.i);
      assert.equal(p.filter((v,i)=>i!==v).length,3);
    }
  }
});
test('NxBLD · every lesson focuses on a nonempty orbit and every step replays to the exact expected cube',()=>{
  for(const n of [6,7,8,9]){
    const topics=makeTopics(n);
    assert.equal(topics.length,9);
    for(const lesson of topics){
      const result=run(n,lesson.sample);
      assert.ok(result.blocks.find(b=>b.kind===lesson.kind)?.memo,lesson.title);
    }
  }
});
test('NxBLD · deterministic scrambles include grips, parity by depth, odd middle slices and larger sizes',()=>{
  let seed=42;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const n of [6,7,8,9,10,11,12,13]){
    run(n,'');run(n,'x y z2 Rw2 U 2-4Fw B 3D2'+(n%2?" M E2 S'":''));
    for(let i=0;i<(n<=7?12:2);i++)run(n,formatAlg(generateScramble(n,{length:55,rng}),n));
  }
});
test('NxBLD · large models retain sparse changes and replay the chosen deepest oblique pair',()=>{
  for(const n of [49,50]){
    const result=plan(n,"23R U 24L' U' 23R' U 24L U'");
    const initial=applyAlg(solvedState(n),n,result.scramble);
    assert.equal(result.blocks.length,orbits(n).length);
    assert.ok(isSolved(applyAlg(initial,n,result.algorithm),n,{rotationAgnostic:false}));
    assert.ok(result.blocks.some(b=>b.type==='oblique'&&b.memo.length));
    for(const b of result.blocks)for(const s of b.steps)assert.ok(s.patch.length<=6);
  }
});
test('NxBLD · valid notation only, letter answers distinguish Ё and ignore separators',()=>{
  assert.throws(()=>plan(6,'M'));
  assert.throws(()=>plan(7,'8R'));
  assert.throws(()=>plan(8,'U '.repeat(201)));
  assert.ok(checkAnswer('АЁБ','а · ё / б').correct);
  assert.equal(checkAnswer('АЁБ','АЕБ').matched,1);
});
test('NxBLD · route, 3D state, orbit selection, masked memory drill, validation and teardown',async()=>{
  for(const n of [6,7,8]){
    const dom=new JSDOM('<main></main>'),host=dom.window.document.querySelector('main');
    const $=s=>host.querySelector(s),click=id=>$('[data-b="'+id+'"]').click();
    let alive=0,opened=null,lastPlayer,stars=[];
    const ac=new AbortController();
    const stop=await mount(host,{size:n,index:-1,signal:ac.signal,trainerData,star:id=>{stars.push(id);return '';},open:i=>opened=i,
      player(node,props){alive++;lastPlayer=props;return {destroy(){alive--;}};}});
    assert.equal(stars.length,9);click('open');assert.equal(opened,0);
    assert.equal(lastPlayer.state.length,n*n*6);
    assert.equal(lastPlayer.mask.length,n*n*6);
    assert.equal(alive,1);
    $('textarea').value='Q';click('analyze');assert.ok($('[data-b-error]').textContent);click('reset');
    if(n<=7)click('block');
    else{
      const picker=$('[data-b-groups]');
      picker.value='1';picker.dispatchEvent(new dom.window.Event('change',{bubbles:true}));
      click('prev-group');
    }
    const src=plan(n,$('textarea').value);
    click('all');
    assert.equal(alive,0);assert.equal($('[data-b-player]'),null);
    assert.ok($('textarea').parentElement.hidden);
    const nonempty=src.blocks.filter(b=>b.memo);
    for(const [i,b] of nonempty.entries()){
      click('letter');click('erase');click('check');
      assert.match($('[data-b-result]').textContent,/Продолжите/);
      $('[data-b-answer]').value=b.memo;
      click('check');
      assert.match($('[data-b-result]').textContent,/Верно/);
      if(i+1<nonempty.length)click('check');
    }
    click('return');assert.equal(alive,1);click('recall');assert.equal(alive,0);
    click('return');ac.abort();stop();assert.equal(alive,0);
    dom.window.close();
  }
});
