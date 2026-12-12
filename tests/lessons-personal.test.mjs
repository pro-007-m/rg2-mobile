import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { applyAlg, invertAlg, isOLL } from '../data/solver/core.mjs';
import { preparation } from '../data/lessons/oll.mjs';
import { startingViews, checkPersonal, planKey } from '../data/lessons/personal.mjs';
import { mount } from '../data/lessons/snowflake.mjs';
import { storageKey } from '../data/lessons/practice.mjs';

const lessons=JSON.parse(readFileSync(new URL('../data/lessons/oll.json',import.meta.url)));
test('The personal validator accepts all 171 lessons, also using each of four starting grips',()=>{
  for(const lesson of lessons) {
    const setup=preparation(lesson), views=startingViews(setup);
    assert.deepEqual(views.map(v=>v.front),['синий','красный','зелёный','оранжевый']);
    assert.equal(views[0].pattern,lesson.pattern);
    for(const choice of lesson.choices)for(const view of views){
      const offset=invertAlg(view.rotation.replace('y','U')).join(' ');
      const raw=(offset+' '+choice.formula).trim();
      const {plan,error}=checkPersonal(views,raw,view.rotation);
      assert.ok(plan,lesson.number+' '+raw+' '+error);
      assert.equal(plan.key,'personal');
      assert.deepEqual(plan.frames[0],applyAlg(setup.frames.at(-1),view.rotation));
      assert.ok(isOLL(plan.frames.at(-1)));
      assert.equal(plan.moves.length+1,plan.frames.length);
      assert.equal(plan.groups.reduce((n,x)=>x+n,0),plan.moves.length);
    }
  }
});

test('Reject malformed or incorrect moves, suggest the right grip and support repeats, rotations and alternate primes',()=>{
  const example=lessons[3],views=startingViews(preparation(example));
  const alg=example.choices[0].formula;
  for(const raw of ['','()','Zebra','R','(R U','R U R\' U\'','U','x y z','<img>','(R U)999','(R U)999999999999']){
    assert.ok(checkPersonal(views,raw,'').error,raw);
  }
  assert.equal(checkPersonal(views,alg,'y').matches[0].rotation,'');
  assert.match(checkPersonal(views,'U','').error,/жёлтая сторона/);
  assert.match(checkPersonal(views,'R','').error,/первые два слоя/);
  const turned=checkPersonal(views,alg+" x",'').plan;
  assert.ok(isOLL(applyAlg(turned.frames.at(-1),turned.restore)));
  const snow=startingViews(preparation(lessons[19]));
  assert.equal(checkPersonal(snow,'(M′ U) × 4 (M U) × 4','').plan.moves.length,16);
  assert.equal(checkPersonal(views,alg.replaceAll('Rw','r'),'').plan.moves.join(' '),alg);
});

test('Add, practise, prefer, replace and remove a personal formula without mixing results or changing the setup',async t=>{
  const dom=new JSDOM('<main></main>',{url:'https://rg2.local/',pretendToBeVisual:true});
  const w=dom.window,d=w.document;
  let controller,state;
  const $=s=>d.querySelector(s),click=s=>$(s).click();
  const saved=()=>JSON.parse(w.localStorage.getItem(storageKey(4)));
  const openEditor=()=>{ if(!$('dialog').open)click('.oll-practice');click('.lab-edit'); };
  const submit=raw=>{
    $('.personal-entry textarea').value=raw;
    $('#personal-form [type=submit]').click();
  };
  async function render(number=4){
    controller?.abort();
    controller=new w.AbortController();
    $('main').innerHTML='<div class="snowflake-preview"><div class="article-heading"><div></div></div><button class="oll-practice"></button><article></article></div>';
    await mount($('article'),{lesson:{...lessons[number-1],name:'Test'},signal:controller.signal,icon:()=>'',renderCube(target){
      target.append(d.createElement('canvas'));
      return {setEditable(){},resetCamera(){},setState(s){state=s;},dispose(){}};
    }});
    $('dialog').showModal=function(){this.open=true;};
    $('dialog').close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  }
  t.after(()=>{controller.abort();w.close();});
  const lesson=lessons[3],raw=lesson.choices[0].formula,rotated="U' "+raw;
  const views=startingViews(preparation(lesson));
  const key=planKey(checkPersonal(views,rotated,'y').plan);
  await render();
  const prep=$('.oll-setup-formula').textContent;
  openEditor();
  assert.equal(d.querySelectorAll('.personal-grips input').length,4);
  assert.equal($('.personal-entry textarea').placeholder,'Например, '+raw);
  click('input[name=grip][value="1"]');
  assert.equal($('.personal-entry textarea').placeholder,'Например, '+rotated);
  click('input[name=grip][value="0"]');
  $('.personal-entry textarea').dispatchEvent(new w.KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true}));
  assert.ok(!$('dialog').classList.contains('timing'));
  submit('R <bad>');
  assert.ok($('.personal-verdict[data-state=error]'));
  assert.ok(!$('[data-plan=personal]'));
  submit(rotated);
  assert.ok(!$('[data-plan=personal]'));
  click('[data-grip="1"]');
  assert.ok($('.personal-verdict[data-state=ok]'));
  submit(rotated);
  assert.equal($('dialog').open,false);
  assert.deepEqual(saved().personal,{raw:rotated,rotation:'y'});
  assert.equal($('.sf-choice[aria-pressed=true]').dataset.plan,'personal');
  assert.deepEqual(state,views[1].state);
  assert.match($('.sf-recognition').textContent,/красный центр/);
  assert.equal($('.sf-copy').dataset.copyAlgorithm,rotated);
  assert.equal($('.oll-setup-formula').textContent,prep);
  click('.oll-practice');
  assert.match($('.lab-personal-start').textContent,/красный центр/);
  $('.lab-manual input').value='2,4';
  $('.lab-manual').dispatchEvent(new w.Event('submit',{cancelable:true}));
  click('[data-rating="5"]');
  click('[data-lab=choose]');
  assert.equal(saved().preferred,key);
  assert.deepEqual(saved().results[key].times,[2400]);
  await render(5);
  assert.ok(!$('[data-plan=personal]'));
  await render();
  assert.equal($('.sf-choice[aria-pressed=true]').dataset.plan,'personal');
  openEditor();
  assert.equal($('.personal-entry textarea').value,rotated);
  assert.equal($('input[name=grip]:checked').value,'1');
  submit('U');
  assert.equal(saved().personal.raw,rotated);
  click('input[name=grip][value="0"]');
  submit(raw);
  assert.equal(saved().personal.raw,raw);
  assert.equal(d.querySelectorAll('[data-plan=personal]').length,1);
  assert.notEqual(saved().preferred,raw);
  assert.deepEqual(state,views[0].state);
  click('.oll-practice');
  assert.equal($('.lab-total').textContent,'0');
  openEditor();
  click('[data-edit=remove]');click('[data-edit=remove]');
  assert.equal(saved().preferred,null);
  assert.equal(saved().personal,null);
  assert.equal(saved().results[key].rating,5);
  assert.ok(!$('[data-plan=personal]'));
  await render();
  assert.ok(!$('[data-plan=personal]'));
});
