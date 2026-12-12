import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { generate } from '../tools/build-f2l-lessons.mjs';
import { applyAlg, invertAlg, SOLVED, isCross, solvedSlots, isF2L, analyze } from '../data/solver/core.mjs';
import { compileCatalog, matchF2L, costScore, pairKey } from '../data/solver/catalog.mjs';
import { diagram, preparation, lessonPlans, indexPairs } from '../data/lessons/oll.mjs';
import { regripExample, pairPattern } from '../data/lessons/f2l.mjs';
import { startingViews, checkPersonal } from '../data/lessons/personal.mjs';
import { storageKey } from '../data/lessons/practice.mjs';
import { mount } from '../data/lessons/snowflake.mjs';
const read=name=>JSON.parse(readFileSync(new URL('../data/'+name,import.meta.url)));
const data=read('lessons/f2l.json'),catalog=read('catalog.json');
const source=read('solver/algorithm-data.json');
const original=catalog.phases.find(p=>p.id==='MAIN_F2L').items.map(({id,index})=>[id,index]);
indexPairs(catalog,data);
const lessons=catalog.phases.find(p=>p.id==='F2L_CASES').items.map(x=>x.lesson);

test('All 41 F2L keys are reproducible, three original courses keep their ids and indices',()=>{
  assert.deepEqual(generate(source),data);
  const links=catalog.phases.find(p=>p.id==='MAIN_F2L').items;
  assert.equal(links[0].target_phase,'F2L_CASES');
  assert.deepEqual(links.slice(1).map(({id,index})=>[id,index]),original);
  assert.deepEqual([0,1,2,3].map(g=>lessons.filter(l=>l.pattern.group===g).length),[24,6,6,5]);
  assert.equal(new Set(lessons.map(l=>diagram(l.pattern))).size,41);
});

test('123 solutions, 492 grips, one repeatable setup per case, speed leads the solver ranking',()=>{
  const lib=compileCatalog({records:source.records.filter(r=>r.family==='F2L')},{setActive:false});
  const keys=new Set();
  for(const l of lessons){
    const setup=preparation(l),s=setup.frames.at(-1),plans=lessonPlans(l,setup);
    const views=startingViews(setup);
    assert.ok(isCross(s));
    assert.deepEqual(solvedSlots(s),['FL','BL','BR']);
    assert.equal(pairKey(analyze(s),0).slice(2),l.signature);
    keys.add(['','U','U2',"U'"].map(u=>pairKey(analyze(applyAlg(s,u)),0)).sort()[0]);
    assert.deepEqual(plans.map(p=>p.key),['speed','balance','memory']);
    assert.equal(new Set(plans.map(p=>p.moves.join(' '))).size,3);
    const speed=costScore(plans[0].moves);
    const candidates=matchF2L(s,{catalog:lib,lookahead:false});
    assert.ok(candidates.length);
    assert.ok(candidates.every(c=>costScore(c.moves)>=speed),'ranking F2L '+l.number);
    for(const plan of plans){
      assert.ok(costScore(plan.moves)>=speed);
      assert.equal(plan.groups.reduce((a,b)=>a+b,0),plan.moves.length);
      assert.deepEqual(plan.frames[0],s);
      assert.ok(isF2L(plan.frames.at(-1)));
      const repeat=applyAlg(plan.frames.at(-1),setup.moves);
      assert.deepEqual(pairPattern(repeat),l.pattern);
      assert.ok(isF2L(applyAlg(repeat,plan.moves)));
      for(const grip of views){
        const moves=regripExample(plan.moves,grip.rotation);
        const result=checkPersonal(views,moves.join(' '),grip.rotation);
        assert.ok(result.plan,result.error);
        assert.ok(isF2L(result.plan.frames.at(-1)));
      }
    }
    assert.ok(!checkPersonal(views,'U','').plan);
    assert.ok(!checkPersonal(views,plans[0].moves.join(' ')+' D','').plan);
    assert.deepEqual(applyAlg(s,invertAlg(setup.moves)),applyAlg(SOLVED,'x2'));
  }
  assert.equal(keys.size,41);
});

test('F2L default choice, measurements, personal grip and reset stay independent of OLL',async t=>{
  const dom=new JSDOM('<main></main>',{url:'https://rg2.local/',pretendToBeVisual:true});
  const w=dom.window,d=w.document,$=s=>d.querySelector(s),click=s=>$(s).click();
  let controller;
  const lesson=lessons[19];
  const saved=()=>JSON.parse(w.localStorage.getItem(storageKey(20,'F2L')));
  const oll=JSON.stringify({preferred:'one',results:{}});
  w.localStorage.setItem(storageKey(20),oll);
  const render=async()=>{
    controller?.abort();
    controller=new w.AbortController();
    $('main').innerHTML='<div class="snowflake-preview"><div class="article-heading"><div></div></div><button class="oll-practice"></button><article></article></div>';
    await mount($('article'),{lesson,signal:controller.signal,icon:()=>'',renderCube(target){
      target.append(d.createElement('canvas'));
      return {setEditable(){},resetCamera(){},setState(){},dispose(){}};
    }});
    $('dialog').showModal=function(){this.open=true;};
    $('dialog').close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  };
  t.after(()=>{controller.abort();w.close();});
  await render();
  assert.ok($('[data-plan=speed][aria-pressed=true]'));
  const setup=$('.oll-setup-formula').textContent;
  click('.oll-practice');click('.lab-edit');
  click('input[name=grip][value="1"]');
  const input=$('.personal-entry textarea');
  input.value=input.placeholder.replace('Например, ','');
  click('#personal-form [type=submit]');
  assert.equal(saved().personal.rotation,'y');
  assert.ok($('[data-plan=personal][aria-pressed=true]'));
  click('.oll-practice');
  $('.lab-manual input').value='1,275';
  click('.lab-manual [type=submit]');
  click('[data-rating="4"]');click('[data-lab=choose]');
  assert.deepEqual(saved().results[saved().preferred].times,[1275]);
  assert.equal(saved().results[saved().preferred].rating,4);
  await render();
  assert.ok($('[data-plan=personal][aria-pressed=true]'));
  assert.equal($('.oll-setup-formula').textContent,setup);
  click('.oll-practice');click('[data-lab=choose]');
  assert.ok($('[data-plan=speed][aria-pressed=true]'));
  assert.equal(w.localStorage.getItem(storageKey(20)),oll);
});
