import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {createBlindEngine} from '../data/pocket/blind-engine.mjs';
import {mountBlind} from '../data/pocket/blind.mjs';
import {applyAlg, isSolved, solvedState} from '../data/puzzles/core.mjs';
import {scrambleState} from '../data/puzzles/scramble.mjs';

const trainerData=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url),'utf8'));
const e=createBlindEngine(trainerData.azbuka);
const home=solvedState(2);

test('Pocket blindfold • Chechnev alphabet, upper back-left buffer and exact swaps',()=>{
  assert.equal(new Set(e.labels.map(s=>s.letter)).size,24);
  assert.deepEqual(e.labels.filter(s=>s.buffer).map(s=>s.letter),['А','О','И']);
  assert.deepEqual(e.buffer.group,[0,16,21]);
  assert.equal(e.recipes.size,21);
  const ids=Uint32Array.from({length:24},(_,i)=>i);
  for(const [letter,recipe] of e.recipes){
    const perm=applyAlg(ids,2,recipe.moves);
    assert.deepEqual(perm,recipe.permutation);
    assert.deepEqual(applyAlg(perm,2,recipe.moves),ids);
    assert.equal(perm[0],recipe.slot.index);
    assert.equal(perm.filter((x,i)=>x!==i).length,6);
    assert.equal(e.solve(recipe.moves.join(' ')).letters,letter);
    assert.equal(e.solve(recipe.moves.join(' '),letter).correct,true);
  }
  assert.deepEqual(e.recipes.get('В').setup,[]);
});

test('Pocket blindfold • odd chain has no edge work, equator or phantom letters',()=>{
  const plan=e.solve('U','гВ   б');
  assert.equal(plan.correct,true);
  assert.equal(plan.letters,'ГВБ');
  assert.deepEqual(plan.steps.map(s=>s.offset),[0,23,40]);
  assert.ok(plan.steps.every(s=>s.recipe.algorithm===e.recipes.get('В').algorithm));
  assert.deepEqual(plan.final,home);
  assert.equal(e.solve('U','ГВ').error.kind,'missing');
  assert.equal(e.solve('U','ГВА').error.index,2);
  assert.equal(e.solve('U','ГВБ экватор').error.kind,'extra');
  assert.equal(e.solve('U','ГВБА').error.index,3);
  assert.equal(e.solve('U U\'').steps.length,0);
  assert.equal(e.solve('x2').steps.length,0);
  for(const bad of ['','R M','BAD','R '.repeat(151)])assert.throws(()=>e.solve(bad));
});

test('Pocket blindfold • all valid cycle breaks, twists and distinction between Е and Ё',()=>{
  const plan=e.solve('R');
  assert.equal(plan.steps[0].isBreak,true);
  assert.equal(plan.steps[0].options.length,12);
  for(const letter of plan.steps[0].options){
    const alt=e.solve('R',undefined,letter);
    assert.equal(alt.letters[0],letter);
    assert.equal(e.solve('R',alt.letters).correct,true);
    assert.deepEqual(applyAlg(alt.start,2,alt.moves),home);
  }
  assert.equal(e.solve('R','КВЖЭК').correct,true);
  assert.equal(e.solve('R','А').error.kind,'break');
  const twists=e.solve("(R U R' U')2");
  assert.equal(twists.steps.filter(s=>s.twisted).length,3);
  assert.equal(twists.letters,'ВЁЮХБК');
  assert.equal(e.solve(twists.scramble,'вЕ\u0308-юх-бк').correct,true);
  assert.equal(e.solve(twists.scramble,'ВЕ ЮХ БК').error.index,1);
});

test('Pocket blindfold • 192 deterministic full scrambles are solved on all 24 stickers',()=>{
  let seed=13;
  for(let i=0;i<192;i++){
    const {alg,state}=scrambleState(2,{length:15,rng:()=>((seed=seed*16807%2147483647)/2147483647)});
    const plan=e.solve(alg);
    assert.deepEqual(plan.start,state);
    assert.ok(isSolved(applyAlg(state,2,plan.moves),2));
    assert.equal(e.solve(alg,plan.letters).correct,true);
    for(const step of plan.steps){
      assert.deepEqual(applyAlg(step.before,2,step.recipe.moves),step.after);
      assert.equal(step.before[0],step.after[step.slot.index]);
    }
  }
});

test('Pocket blindfold • setup editor checks complete permutation and ignores stale overrides',()=>{
  assert.throws(()=>e.personal('Г','R'));
  assert.throws(()=>e.personal('А',''));
  assert.throws(()=>e.personal('В','U '.repeat(25)));
  const custom=createBlindEngine(trainerData.azbuka,{'Г':"U U' F' D R",'В':'R'});
  assert.equal(custom.recipes.get('Г').setup.length,5);
  assert.equal(custom.recipes.get('В').setup.length,0);
  assert.deepEqual(custom.solve('U').final,home);
});

function environment(t,tab){
  const w=new JSDOM('<main></main>',{url:'https://rg2.local/',pretendToBeVisual:true}).window;
  const controller=new w.AbortController();
  const host=w.document.querySelector('main');
  const errors=[];
  w.addEventListener('error',event=>errors.push(event.error));
  const copied=[];
  const mount=()=>mountBlind(host,{signal:controller.signal,trainerData,tab,copy:value=>copied.push(value)});
  const destroy=mount();
  t.after(()=>{
    controller.abort();destroy();w.close();
    assert.equal(host.childElementCount,0);
    assert.deepEqual(errors,[]);
  });
  const $=sel=>host.querySelector(sel);
  const click=name=>$('[data-pb="'+name+'"]').click();
  const select=(name,value)=>{
    const el=$('[data-pb-select="'+name+'"]');
    el.value=value;el.dispatchEvent(new w.Event('change',{bubbles:true}));
  };
  const submit=(form,name,value)=>{
    $('[name="'+name+'"]').value=value;
    $('[data-pb-form="'+form+'"] [type=submit]').click();
  };
  return {host,w,$,click,select,submit,copied,destroy,mount};
}

test('Pocket blindfold UI • alphabet, custom setup, exact jump, copy and persistence',t=>{
  const {host,$,click,select,submit,copied,destroy,mount}=environment(t);
  assert.equal(host.querySelectorAll('.pb-net button').length,24);
  $('[data-letter="Г"]').click();click('target');
  assert.equal($('[name=custom]').value,"F' D R");
  submit('override','custom','R');
  assert.ok($('.pb-problem').textContent);
  submit('override','custom',"U U' F' D R");
  assert.match($('.pb-panel h3').textContent,/личная/);
  click('copy-recipe');
  assert.equal(copied[0].split(' ').length,27);
  destroy();mount();$('[data-tab=setups]').click();select('target','Г');
  assert.equal($('[name=custom]').value,"U U' F' D R");
  click('remove');click('trace-recipe');
  assert.equal($('.pb-cues code').textContent,'Г');
  $('.pb-formula button:nth-child(2)').click();
  assert.equal($('[data-p2=seek]').value,'3');
  click('next');
  assert.match($('.pb-detail').textContent,/собран/);
  click('prev');
  assert.equal($('[data-p2=seek]').value,'0');
});

test('Pocket blindfold UI • answer hides cues, checks keyboard, jumps to first error, handles breaks',t=>{
  const {host,$,click,select,submit}=environment(t,'recall');
  click('remember');
  assert.equal($('.pb-player,.pb-cues,[name=scramble]'),null);
  assert.equal(host.querySelectorAll('.pb-keys button').length,21);
  for(const key of ['Г','В','К'])$('[data-key="'+key+'"]').click();
  click('erase');$('[data-key=Б]').click();
  assert.equal($('[name=letters]').value,'ГВБ');
  $('[type=submit]').click();
  assert.match(host.textContent,/Цепочка верна/);
  click('cancel');click('remember');submit('answer','letters','ГЖБ');
  assert.match(host.textContent,/Ошибка на позиции 2/);
  click('review');
  assert.equal($('[data-p2=seek]').value,'23');
  submit('scramble','scramble','M');
  assert.ok($('.pb-problem').textContent);
  submit('scramble','scramble','R');
  select('break','К');
  assert.equal($('.pb-cues code').textContent,'КВ ЖЭ К');
  click('practice');click('remember');submit('answer','letters','ВЖЭКВ');
  assert.match(host.textContent,/Цепочка верна/);
  click('new');
  assert.ok($('[name=scramble]').value.length>1);
  submit('scramble','scramble','x');
  assert.match(host.textContent,/Куб уже собран/);
  assert.equal($('[data-pb=remember]'),null);
});
