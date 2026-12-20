import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {applyAlg,solvedState,invertAlg,formatAlg} from '../data/puzzles/core.mjs';
import {scrambleState} from '../data/puzzles/scramble.mjs';
import {analyze,dataset,recipe,checkAnswer,normalizeAnswer} from '../data/five/blind-engine.mjs';
import {mount,topics} from '../data/five/blind.mjs';

const trainerData=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url),'utf8'));
const az=trainerData.azbuka;
const schemes=dataset(az);
const home=Uint32Array.from({length:150},(_,i)=>i);
const solved=Array.from(solvedState(5));
const sample=s=>analyze(s,az);

test('5BLD · 24 labels per group cover all 92 movable pieces and 144 non-fixed stickers exactly once',()=>{
  const seen=new Set();
  for(const [kind,labels] of Object.entries(schemes)){
    assert.equal(new Set(labels.map(l=>l.letter)).size,24);
    assert.equal(new Set(labels.map(l=>l.i)).size,24);
    assert.equal(labels.filter(l=>l.primary).length,1);
    assert.equal(labels.find(l=>l.primary).i,{corner:0,wing:19,x:6,plus:13,edge:14}[kind]);
    const groups=new Set(labels.map(l=>l.group));
    assert.equal(groups.size,kind==='corner'?8:kind==='edge'?12:24);
    for(const g of groups)for(const i of g){
      assert(!seen.has(i));seen.add(i);
    }
  }
  assert.equal(seen.size,144);
  for(const i of home)assert.equal(seen.has(i),i%25!==12);
});

for(const kind of ['x','plus','wing'])test('5BLD · every ordered '+kind+' pair has an exact three-piece cycle',()=>{
  const labels=schemes[kind],buffer=labels.find(l=>l.primary).i;
  const target=labels.filter(l=>!l.primary);
  let count=0;
  for(const a of target)for(const b of target){
    if(a===b)continue;
    const r=recipe(kind,buffer,a.i,b.i);
    assert.equal(r.undo,formatAlg(invertAlg(r.setup,5),5));
    const delta=applyAlg(home,5,r.algorithm);
    assert.equal(delta[a.i],buffer);
    assert.equal(delta[b.i],a.i);
    assert.equal(delta[buffer],b.i);
    assert.equal(delta.filter((x,i)=>x!==i).length,kind==='wing'?6:3);
    count++;
  }
  assert.equal(count,506);
  assert.throws(()=>recipe(kind,buffer,buffer,target[0].i));
});

test('5BLD · replay 100 deterministic scrambles and check intermediate states after each algorithm',()=>{
  let seed=66;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const text of ['','R','2R',"x y z Rw","Rw2 2U2 D B' 2L","M E S 3Dw 4Bw 2-4Lw' x y'",'U E2 x2',...topics.map(t=>t.sample),
    ...Array.from({length:100},()=>scrambleState(5,{length:50,rng}).alg)]){
    const out=sample(text);
    let cursor=applyAlg(solvedState(5),5,text);
    assert.deepEqual([...cursor],[...out.colors]);
    for(const b of out.blocks){
      assert.deepEqual([...cursor],[...b.initial]);
      assert.equal(b.memo,b.steps.flatMap(step=>step.targets.map(t=>t.letter)).join(''));
      assert(!b.steps.some(s=>s.targets.some(t=>t.buffer)));
      if(['x','plus'].includes(b.kind))assert.equal(b.memo.length%2,0);
      if(b.kind==='wing')assert.equal(b.steps.at(-1)?.special==='wingParity',Boolean(b.memo.length%2));
      if(b.kind==='edge'){
        assert.equal(b.steps.at(-1)?.special==='equator',Boolean(b.memo.length%2));
        assert.equal(b.memo.length%2,out.blocks[4].memo.length%2);
      }
      for(const s of b.steps){
        assert.deepEqual([...cursor],[...s.before]);
        cursor=applyAlg(cursor,5,s.algorithm);
        assert.deepEqual([...cursor],[...s.after]);
      }
      assert.deepEqual([...cursor],[...b.final]);
    }
    assert.deepEqual([...cursor],solved);
    assert.deepEqual([...applyAlg(out.colors,5,out.algorithm)],solved);
  }
});

test('5BLD · examples teach disjoint orbits, cycle breaks, odd wings and Equator exactly once',()=>{
  const texts=topics.map(t=>t.sample);
  const x=sample(texts[1]).blocks[0];
  const [a,b]=x.exchanged;
  assert.equal(x.initial[a],x.initial[b]);
  assert.equal(x.memo,'ВЗ');
  assert.equal(sample(texts[2]).blocks[1].memo,'ЁИ');
  const wings=sample(texts[3]).blocks[2];
  assert.equal(wings.memo,'АЕЁА');
  assert(wings.steps[0].targets[0].opening);
  assert(wings.steps.at(-1).targets.at(-1).closing);
  const pair=sample(texts[4]).blocks[2];
  assert.equal(pair.memo,'АЕ');
  assert.equal(pair.steps[0].setup,"R'");
  const shot=sample(texts[5]).blocks[2].steps.at(-1);
  assert(shot.bridge&&shot.parity&&shot.letters.length===1);
  const pure=sample(shot.parity).blocks[2].steps;
  assert.equal(pure.length,1);
  assert.equal(pure[0].letters,'У');
  assert.equal(pure[0].bridge,null);
  assert.equal(sample(texts[6]).blocks[3].memo,'ЁА');
  const [,,,edge,corner]=sample(texts[7]).blocks;
  assert.equal(edge.memo,'АГВ');
  assert.equal(edge.steps.at(-1).special,'equator');
  assert.equal(corner.memo,'ГВБ');
  assert.equal(edge.steps.filter(s=>s.special==='equator').length,1);
});

test('5BLD · center and wing colors stay solved for each midge shot, and all 22 setups are exercised',()=>{
  const seen=new Set();
  for(let n=0;n<40;n++){
    let seed=n+13;
    const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const out=sample(scrambleState(5,{length:50,rng}).alg);
    for(const step of out.blocks[3].steps){
      if(step.special)continue;
      seen.add(step.letters);
      assert(step.correction);
      for(const kind of ['x','plus','wing'])for(const label of schemes[kind]){
        for(const i of label.group)assert.equal(step.after[i],solved[i]);
      }
    }
  }
  assert.equal(seen.size,22);
});

test('5BLD · orientation is explicit and the fixed centers return home before tracing',()=>{
  for(const grip of ['x',"y2 z'",'M','S E2 4Dw']){
    const out=sample(grip);
    const shot=out.blocks[0].steps[0];
    assert.equal(shot.special,'grip');
    assert.equal(shot.letters,'');
    assert.equal(out.grip,shot.algorithm);
    for(let i=12;i<150;i+=25)assert.equal(shot.after[i],solved[i]);
  }
});

test('5BLD · validation preserves Ё and rejects invalid moves',()=>{
  assert.equal(normalizeAnswer('а Е / ё · Я'),'АЕЁЯ');
  assert(checkAnswer('АЕЁЯ','ае ёя').correct);
  assert.equal(checkAnswer('АЕЁЯ','ае ея').matched,2);
  assert(checkAnswer('АЕЁЯ','ае').missing);
  assert(checkAnswer('АЕЁЯ','ае ёя у').extra);
  assert.throws(()=>sample('6Rw'));
  assert.throws(()=>sample('U '.repeat(201)));
});

test('5BLD · all lesson routes, favorites, letter recall, input errors, player lifetime',async()=>{
  const dom=new JSDOM('<main></main>');
  const host=dom.window.document.querySelector('main');
  const $=s=>host.querySelector(s),all=s=>[...host.querySelectorAll(s)];
  const click=k=>$('[data-b="'+k+'"]').click();
  let active=0,opened=null,virtual=null,copy=null,game=null;
  for(let n=-1;n<topics.length;n++){
    const controller=new AbortController();
    const dispose=await mount(host,{index:n,trainerData,signal:controller.signal,icon:()=>'',favorites:new Set(['BLIND_5X5-0']),
      open:i=>opened=i,virtual:t=>virtual=t,copy:t=>copy=t,
      player(el,options){game=options;assert.equal(game.state.length,150);assert(game.algorithm);active++;return {destroy(){active--;}};}});
    assert.equal(active,1);
    if(n===-1){
      assert.equal(all('[data-b="open"]').length,8);
      assert.equal($('[data-favorite="BLIND_5X5-0"]').getAttribute('aria-pressed'),'true');
      click('open');assert.equal(opened,0);
    }else{
      assert.equal($('h1').textContent,topics[n].title);
      click('menu');assert.equal(opened,-1);
    }
    assert.equal(all('[data-b="cell"]').length,24);
    assert.equal(all('.four-bface').length,6);
    assert.equal(all('.four-bface>*').length,150);
    assert.equal(all('[data-b=block]').length,5);
    if(n===7)assert.match($('.five-equator').textContent,/Экватор/);
    click('home');click('cell');click('current');
    click('copy-all');click('virtual');
    assert.deepEqual([...applyAlg(applyAlg(solvedState(5),5,virtual),5,copy)],solved);
    const kind=$('[data-b=block][aria-pressed=true]').dataset.kind;
    const target=schemes[kind].find(t=>t.primary);
    game.onSticker(target.i);
    assert.match($('.four-bread').textContent,/Буфер/);
    game.onChange({state:Uint8Array.from(applyAlg(game.state,5,game.algorithm))});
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
    $('textarea').value='6Rw';click('analyze');
    assert($('[data-b-error]').textContent);
    $('textarea').value='';click('analyze');assert.equal(active,0);
    click('reset');assert.equal(active,1);
    controller.abort();dispose();assert.equal(active,0);
  }
  dom.window.close();
});
