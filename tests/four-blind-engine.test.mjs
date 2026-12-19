import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {applyAlg,solvedState,invertAlg,formatAlg} from '../data/puzzles/core.mjs';
import {scrambleState} from '../data/puzzles/scramble.mjs';
import {analyze,dataset,recipe,checkAnswer,normalizeAnswer} from '../data/four/blind-engine.mjs';
import {mount,topics} from '../data/four/blind.mjs';

const trainerData=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url),'utf8'));
const az=trainerData.azbuka;
const schemes=dataset(az);
const home=Uint32Array.from({length:96},(_,i)=>i);
const solved=Array.from(solvedState(4));
const sample=s=>analyze(s,az);

test('4BLD · 24 labels per group cover all 56 pieces and 96 stickers exactly once',()=>{
  const seen=new Set();
  for(const [kind,labels] of Object.entries(schemes)){
    assert.equal(new Set(labels.map(l=>l.letter)).size,24);
    assert.equal(new Set(labels.map(l=>l.i)).size,24);
    assert.equal(labels.filter(l=>l.primary).length,1);
    assert.equal(labels.find(l=>l.primary).i,{corner:0,wing:11,center:5}[kind]);
    const groups=new Set(labels.map(l=>l.group));
    assert.equal(groups.size,kind==='corner'?8:24);
    for(const g of groups)for(const i of g){
      assert(!seen.has(i));seen.add(i);
    }
  }
  assert.equal(seen.size,96);
});

for(const kind of ['center','wing'])test('4BLD · every ordered '+kind+' pair has an exact three-piece cycle',()=>{
  const labels=schemes[kind],buffer=labels.find(l=>l.primary).i;
  const target=labels.filter(l=>!l.primary);
  let count=0;
  for(const a of target)for(const b of target){
    if(a===b)continue;
    const r=recipe(kind,buffer,a.i,b.i);
    assert.equal(r.undo,formatAlg(invertAlg(r.setup,4),4));
    const delta=applyAlg(home,4,r.algorithm);
    assert.equal(delta[a.i],buffer);
    assert.equal(delta[b.i],a.i);
    assert.equal(delta[buffer],b.i);
    assert.equal(delta.filter((x,i)=>x!==i).length,kind==='wing'?6:3);
    count++;
  }
  assert.equal(count,506);
  assert.throws(()=>recipe(kind,buffer,buffer,target[0].i));
});

test('4BLD · replay 100 deterministic scrambles and check intermediate states after each algorithm',()=>{
  let seed=66;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const text of ['','R','2R',"x y z Rw","Rw2 2U2 D B' 2L",...topics.map(t=>t.sample),
    ...Array.from({length:100},()=>scrambleState(4,{length:35,rng}).alg)]){
    const out=sample(text);
    let cursor=applyAlg(solvedState(4),4,text);
    assert.deepEqual([...cursor],[...out.colors]);
    for(const b of out.blocks){
      assert.deepEqual([...cursor],[...b.initial]);
      assert.equal(b.memo,b.steps.flatMap(step=>step.targets.map(t=>t.letter)).join(''));
      assert(!b.steps.some(s=>s.targets.some(t=>t.buffer)));
      if(b.kind==='center')assert.equal(b.memo.length%2,0);
      if(b.kind==='wing')assert.equal(b.steps.at(-1)?.special==='wingParity',Boolean(b.memo.length%2));
      if(b.kind==='corner')assert.equal(b.steps.at(-1)?.special==='cornerParity',Boolean(b.memo.length%2));
      for(const s of b.steps){
        assert.deepEqual([...cursor],[...s.before]);
        cursor=applyAlg(cursor,4,s.algorithm);
        assert.deepEqual([...cursor],[...s.after]);
      }
      assert.deepEqual([...cursor],[...b.final]);
    }
    assert.deepEqual([...cursor],solved);
    assert.deepEqual([...applyAlg(out.colors,4,out.algorithm)],solved);
  }
});

test('4BLD · interchangeable centres, cycle breaks, corner twists, wing exchange and collateral parity',()=>{
  const centers=sample(topics[5].sample).blocks[0];
  const [a,b]=centers.exchanged;
  assert.equal(centers.initial[a],centers.initial[b]);
  assert.equal(centers.memo.length,2);
  assert.equal(sample('U').blocks[0].memo,'');
  const wings=sample(topics[2].sample).blocks[1];
  assert.equal(wings.memo,'АЕЁА');
  assert(wings.steps[0].targets[0].opening);
  assert(wings.steps.at(-1).targets.at(-1).closing);
  const twist=sample("R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'").blocks[2];
  const shots=twist.steps.flatMap(s=>s.targets);
  assert(shots.some(t=>t.opening&&shots.some(other=>other.closing&&other.group===t.group&&t.i!==other.i)));
  const shot=sample('2R').blocks[1].steps.at(-1);
  assert(shot.bridge&&shot.parity&&shot.letters.length===1);
  const pure=sample(shot.parity).blocks[1].steps;
  assert.equal(pure.length,1);
  assert.equal(pure[0].letters,'У');
  assert.equal(pure[0].bridge,null);
  assert.equal(sample('U').blocks[2].steps.at(-1).letters,'');
});

test('4BLD · validation preserves Ё and rejects invalid moves',()=>{
  assert.equal(normalizeAnswer('а Е / ё · Я'),'АЕЁЯ');
  assert(checkAnswer('АЕЁЯ','ае ёя').correct);
  assert.equal(checkAnswer('АЕЁЯ','ае ея').matched,2);
  assert(checkAnswer('АЕЁЯ','ае').missing);
  assert(checkAnswer('АЕЁЯ','ае ёя у').extra);
  assert.throws(()=>sample('5Rw'));
  assert.throws(()=>sample('U '.repeat(201)));
});

test('4BLD · all lesson routes, favorites, letter recall, input errors, player lifetime',async()=>{
  const dom=new JSDOM('<main></main>');
  const host=dom.window.document.querySelector('main');
  const $=s=>host.querySelector(s),all=s=>[...host.querySelectorAll(s)];
  const click=k=>$('[data-b="'+k+'"]').click();
  let active=0,opened=null,virtual=null,copy=null,game=null;
  for(let n=-1;n<6;n++){
    const controller=new AbortController();
    const dispose=await mount(host,{index:n,trainerData,signal:controller.signal,icon:()=>'',favorites:new Set(['BLIND_4X4-0']),
      open:i=>opened=i,virtual:t=>virtual=t,copy:t=>copy=t,
      player(el,options){game=options;assert.equal(game.state.length,96);assert(game.algorithm);active++;return {destroy(){active--;}};}});
    assert.equal(active,1);
    if(n===-1){
      assert.equal(all('[data-b="open"]').length,6);
      assert.equal($('[data-favorite="BLIND_4X4-0"]').getAttribute('aria-pressed'),'true');
      click('open');assert.equal(opened,0);
    }else{
      assert.equal($('h1').textContent,topics[n].title);
      click('menu');assert.equal(opened,-1);
    }
    assert.equal(all('[data-b="cell"]').length,24);
    assert.equal(all('.four-bface').length,6);
    click('home');click('cell');click('current');
    click('copy-all');click('virtual');
    assert.deepEqual([...applyAlg(applyAlg(solvedState(4),4,virtual),4,copy)],solved);
    const kind=$('[data-b=block][aria-pressed=true]').dataset.kind;
    const target=schemes[kind].find(t=>t.primary);
    game.onSticker(target.i);
    assert.match($('.four-bread').textContent,/Буфер/);
    game.onChange({state:Uint8Array.from(applyAlg(game.state,4,game.algorithm))});
    assert.equal($('[data-b=cell][aria-pressed=true]').dataset.id,String(target.i));
    const expected=sample(virtual).blocks.find(b=>b.kind===kind).memo;
    click('recall');assert.equal(active,0);
    assert($('textarea').closest('[hidden]'));
    assert(!$('[data-b=step]'));
    assert(!$('[data-b-board]'));
    for(const letter of expected)$('[data-letter="'+letter+'"]').click();
    click('check');assert.match($('[data-b-result]').textContent,/Верно/);
    click('erase');click('check');assert.match($('[data-b-result]').textContent,/Продолжите/);
    click('return');assert.equal(active,1);
    assert(!$('textarea').closest('[hidden]'));
    $('textarea').value='5Rw';click('analyze');
    assert($('[data-b-error]').textContent);
    $('textarea').value='';click('analyze');assert.equal(active,0);
    click('reset');assert.equal(active,1);
    controller.abort();dispose();assert.equal(active,0);
  }
  dom.window.close();
});
