import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { SOLVED, applyAlg, isSolved, isOLL } from '../data/solver/core.mjs';
import * as lessons from '../data/lessons/oll.mjs';
import { regripExample } from '../data/lessons/f2l.mjs';
import { checkPersonal, startingViews } from '../data/lessons/personal.mjs';
import { mount } from '../data/lessons/snowflake.mjs';
import { storageKey, defaultChoice } from '../data/lessons/practice.mjs';

const read=file=>readFileSync(new URL('../data/'+file,import.meta.url),'utf8');
const json=file=>JSON.parse(read(file));
const library=json('catalog.json');
const original=library.phases.find(p=>p.id==='PLL').items;
lessons.indexPLL(library,json('lessons/pll.json'));
const items=library.phases.find(p=>p.id==='PLL').items;

test('All 21 PLL lessons use the same setup across variants and solve at all four grips',()=>{
  assert.equal(items.length,21);
  assert.deepEqual(items.map(i=>[i.id,i.index]),original.map(i=>[i.id,i.index]));
  for(const {lesson} of items){
    const setup=lessons.preparation(lesson),plans=lessons.lessonPlans(lesson);
    assert.deepEqual(setup.frames[0],applyAlg(SOLVED,'x2'));
    assert.ok(isOLL(setup.frames.at(-1))&&!isSolved(setup.frames.at(-1)));
    assert.ok(lessons.recognition(lesson).length>4);
    assert.match(lessons.diagram(lesson.pattern),/pll-diagram/);
    assert.equal(defaultChoice(lesson,plans).key,'speed');
    assert.equal(plans.length,3);
    const views=startingViews(setup);
    assert.deepEqual(views[0].pattern,lesson.pattern);
    for(const plan of plans){
      assert.deepEqual(plan.frames[0],setup.frames.at(-1));
      assert.ok(isSolved(plan.frames.at(-1)));
      assert.equal(plan.groups.reduce((a,b)=>a+b),plan.moves.length);
      for(const grip of views){
        const moves=regripExample(plan.moves,grip.rotation);
        const checked=checkPersonal(views,moves.join(' '),grip.rotation);
        assert.ok(checked.plan,lesson.code+' '+grip.rotation+' '+checked.error);
        assert.ok(isSolved(checked.plan.frames.at(-1)));
      }
    }
    assert.ok(!checkPersonal(views,'R','').plan);
    assert.ok(!checkPersonal(views,'F OOPS','').plan);
    for(const tail of ['U','U2',"U'","U x","U' z2","U2 y"]){
      const raw=plans[0].moves.join(' ')+' '+tail;
      const result=checkPersonal(views,raw,'');
      assert.ok(!result.plan);
      assert.ok(result.finish?.length,'Missing AUF for '+lesson.code+' '+tail);
      assert.ok(checkPersonal(views,raw+' '+result.finish.join(' '),'').plan);
    }
  }
});

test('PLL catalogue, player, personal AUF confirmation, timer, favourites, search and keyboard stay connected',async t=>{
  const dom=new JSDOM(read('index.html'),{url:'https://rg2.local/#view=phase&id=PLL',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,d=w.document,$=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)];
  const click=s=>$(s).click(),flush=()=>new Promise(resolve=>setImmediate(resolve));
  const key=(key,shiftKey=false)=>d.body.dispatchEvent(new w.KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true}));
  t.after(()=>w.close());
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.fetch=async file=>({ok:true,json:async()=>json(file)});
  let state;
  function renderCube(target){
    target.append(d.createElement('canvas'));
    return {setEditable(){},resetCamera(){},setState(s){state=s;},dispose(){},async animateMove(){}};
  }
  // jsdom cannot link ES modules in eval. Supply the actual imported modules
  // with only the hardware renderer replaced by the state spy above.
  w.injectedLessons=lessons;
  w.injectedPlayer={mount:(host,options)=>mount(host,{...options,renderCube})};
  w.eval(read('algorithms.js'));
  w.eval(read('lessons/boot.js').replace("import('./oll.mjs')","Promise.resolve(window.injectedLessons)"));
  w.eval(read('app.js').replace("import('./lessons/snowflake.mjs')","Promise.resolve(window.injectedPlayer)"));
  const app=w.RG2App;
  assert.equal(await app.ready,true);
  assert.equal(all('.pll-collection .oll-open').length,21);
  assert.equal(all('.pll-collection .pll-diagram').length,21);
  click('.oll-tile .card-favorite');
  assert.ok(app.state.favorites.includes(items[0].id));
  click('.oll-open');await flush();
  const active=()=>$('.sf-choice[aria-pressed=true]').dataset.plan;
  assert.equal(active(),'speed');
  const formula=()=>$('.sf-copy').dataset.copyAlgorithm;
  const setup=()=>$('.oll-setup [data-copy-algorithm]').dataset.copyAlgorithm;
  assert.equal(setup(),items[0].lesson.setup);
  assert.equal(formula(),items[0].lesson.choices[0].formula);
  key('ArrowDown');assert.equal(active(),'balance');
  key('ArrowRight',true);await flush();
  assert.equal($('progress').value,1/formula().split(' ').length);
  click('.oll-demo');await flush();
  assert.deepEqual(state,lessons.preparation(items[0].lesson).frames.at(-1));
  assert.equal(formula(),setup());
  click('.oll-demo');
  click('[data-action=play]');await flush();
  assert.ok(isSolved(state));
  assert.match($('.sf-cue').textContent,/Куб собран/);
  key('ArrowRight');await flush();
  assert.equal(app.state.route.id,items[1].id);
  key('ArrowLeft');await flush();
  assert.equal(active(),'speed');
  click('.oll-practice');click('.lab-edit');
  click('input[name=grip][value="1"]');
  const input=$('.personal-entry textarea'),save=()=>click('#personal-form [type=submit]');
  input.value=input.placeholder.replace('Например, ','')+' U';
  save();
  assert.equal($('.personal-verdict').dataset.state,'error');
  assert.ok(!$('[data-plan=personal]'));
  click('[data-finish]');
  assert.equal($('.personal-verdict').dataset.state,'ok');
  save();
  assert.equal(active(),'personal');
  click('.oll-practice');
  $('.lab-manual input').value='1,752';
  click('.lab-manual button');
  click('[data-rating="4"]');
  click('[data-lab=choose]');
  click('[data-lab=close]');
  const saved=JSON.parse(w.localStorage.getItem(storageKey(1,'PLL')));
  assert.equal(saved.personal.rotation,'y');
  assert.deepEqual(saved.results[saved.preferred].times,[1752]);
  assert.equal(saved.results[saved.preferred].rating,4);
  for(const family of ['OLL','F2L'])assert.equal(w.localStorage.getItem(storageKey(1,family)),null);
  app.navigate({type:'favorites'});
  assert.ok($('.menu-image .pll-diagram'));
  app.navigate({type:'search',q:items[0].lesson.code+'-Perm'});
  assert.ok($('.result-icon .pll-diagram'));
  app.openItem(items[0].id);await flush();
  assert.equal(active(),'personal');
  assert.equal(setup(),items[0].lesson.setup);
  click('.oll-practice');click('[data-lab=choose]');click('[data-lab=close]');
  assert.equal(active(),'speed');
  for(const [id,count] of [['F2L_CASES',41],['OLL',57],['PLL',21]]){
    app.navigate({type:'phase',id});
    assert.equal(all('.oll-open').length,count);
  }
});
