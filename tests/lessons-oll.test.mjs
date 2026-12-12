import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { buildLessons } from '../tools/build-oll-lessons.mjs';
import { SOLVED, applyAlg, invertAlg, isF2L, isOLL, validate, CORNER_FACELETS, EDGE_FACELETS } from '../data/solver/core.mjs';
import { moveMetrics } from '../data/solver/catalog.mjs';
import { indexLessons, lessonPlans, diagram, preparation } from '../data/lessons/oll.mjs';
import { lessonKeys, gridKeys } from '../data/lessons/keys.mjs';
import { mount } from '../data/lessons/snowflake.mjs';
import { stats, timeInput, storageKey } from '../data/lessons/practice.mjs';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const lessons=read('lessons/oll.json');
const solved=applyAlg(SOLVED,'x2');
test('Desktop arrow navigation respects the lesson grid, steps, notes, timer, modifiers and teardown',t=>{
  const dom=new JSDOM('<main><div class="grid"></div><button id="outside"></button><textarea></textarea><input><select></select><dialog></dialog></main>');
  const w=dom.window,d=w.document;
  t.after(()=>w.close());
  function key(key,target=d.body,options={}){
    const e=new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...options});
    target.dispatchEvent(e);
    return e.defaultPrevented;
  }
  const grid=d.querySelector('.grid');
  grid.innerHTML='<div><button class="oll-open"></button></div>'.repeat(6);
  const tiles=[...d.querySelectorAll('.oll-open')];
  tiles.forEach((b,i)=>{
    Object.defineProperty(b.parentElement,'offsetTop',{value:Math.floor(i/3)*102});
    b.scrollIntoView=()=>{};
  });
  let ctrl=new w.AbortController();
  gridKeys(grid,ctrl.signal);
  key('ArrowRight');
  assert.equal(d.activeElement,tiles[0]);
  key('ArrowDown',d.activeElement);
  assert.equal(d.activeElement,tiles[3]);
  key('ArrowRight',d.activeElement);
  assert.equal(d.activeElement,tiles[4]);
  key('ArrowUp',d.activeElement);
  assert.equal(d.activeElement,tiles[1]);
  ctrl.abort();
  ctrl=new w.AbortController();
  const actions=[];
  lessonKeys(d,{signal:ctrl.signal,navigate:i=>actions.push('page'+i),step:i=>actions.push('step'+i),variant:i=>actions.push('choice'+i)});
  key('ArrowLeft');key('ArrowRight');key('ArrowUp');key('ArrowDown');
  key('ArrowLeft',d.body,{shiftKey:true});key('ArrowRight',d.body,{shiftKey:true});
  for(const field of d.querySelectorAll('textarea,input,select'))assert.equal(key('ArrowLeft',field),false);
  for(const option of ['altKey','ctrlKey','metaKey','isComposing'])assert.equal(key('ArrowRight',d.body,{[option]:true}),false);
  d.querySelector('dialog').open=true;
  assert.equal(key('ArrowDown'),false);
  d.querySelector('dialog').open=false;
  ctrl.abort();
  assert.equal(key('ArrowLeft'),false);
  assert.deepEqual(actions,['page-1','page1','choice-1','choice1','step-1','step1']);
});
const mask=s=>[...s.slice(0,9),...s.slice(9,12),...s.slice(18,21),...s.slice(36,39),...s.slice(45,48)].map(c=>+(c===3)).join('');
function permutations(xs){
  return xs.length?xs.flatMap(x=>permutations(xs.filter(v=>v!==x)).map(rest=>[x,...rest])):[[]];
}
const perms=permutations([0,1,2,3]);

test('OLL registry is reproducible and links retain the original lesson IDs and source indices',()=>{
  assert.deepEqual(buildLessons(read('solver/algorithm-data.json')),lessons);
  const catalog=read('catalog.json');
  const phase=catalog.phases.find(p=>p.id==='OLL');
  const before=new Map(phase.items.map(item=>[item.id,item.index]));
  indexLessons(catalog,lessons);
  assert.equal(phase.items.length,57);
  assert.equal(phase.items[19].title,'OLL 20 · Снежинка');
  assert.equal(phase.items[19].id,'OLL-0');
  for(const [i,item] of phase.items.entries()){
    assert.equal(item.index,before.get(item.id));
    assert.equal(item.oll.number,i+1);
    assert.ok(item.title.startsWith('OLL '+(i+1)+' · '));
    assert.equal((diagram(item.oll.pattern).match(/#ffe600/g)||[]).length,9);
  }
});

test('All 171 setups, grips, scores, frames and 49,248 solves on every legal LL permutation',()=>{
  const keys=new Set();
  for(const lesson of lessons){
    const choices=lessonPlans(lesson);
    const example=choices[0].frames[0];
    const setup=preparation(lesson);
    assert.deepEqual(applyAlg(solved,setup.moves),example);
    assert.equal(moveMetrics(setup.moves).score,setup.score);
    assert.equal(moveMetrics(setup.moves).rotations,0);
    assert.ok(validate(example).valid);
    assert.deepEqual([example[4],example[22],example[13]],[3,5,1]);
    assert.equal(mask(example),lesson.pattern);
    assert.ok(isF2L(example) && !isOLL(example));
    keys.add(['','U','U2',"U'"].map(t=>mask(applyAlg(example,t))).sort()[0]);
    assert.equal(new Set(choices.map(c=>c.moves.join(' '))).size,3);
    for(const choice of choices){
      const metric=moveMetrics(choice.moves);
      assert.equal(metric.rotations,0);
      assert.ok(metric.score>=moveMetrics(choices[0].moves).score);
      assert.equal(choice.groups.reduce((a,b)=>a+b),choice.moves.length);
      assert.deepEqual(choice.frames[0],example);
      assert.ok(isOLL(choice.frames.at(-1)));
      assert.ok(setup.score<=moveMetrics(invertAlg(choice.moves)).score);
      assert.equal(mask(applyAlg(choice.frames.at(-1),setup.moves)),lesson.pattern);
    }
    let valid=0;
    for(const cp of perms)for(const ep of perms){
      const cube=solved.slice();
      for(const [tiles,perm] of [[CORNER_FACELETS,cp],[EDGE_FACELETS,ep]]){
        for(let i=0;i<4;i++){
          const rotation=tiles[i].findIndex(x=>example[x]===3);
          tiles[i].forEach((_,j)=>cube[tiles[i][(j+rotation)%tiles[i].length]]=solved[tiles[perm[i]][j]]);
        }
      }
      if(!validate(cube).valid)continue;
      valid++;
      for(const choice of choices){
        const oriented=applyAlg(cube,choice.moves);
        assert.ok(isOLL(oriented),lesson.number+' '+choice.key);
        const again=applyAlg(oriented,setup.moves);
        assert.ok(isF2L(again));
        assert.equal(mask(again),lesson.pattern);
      }
    }
    assert.equal(valid,288);
  }
  assert.equal(keys.size,57);
});

test('Stopwatch, missed focus, manual time, preference and comfort persist per case and formula',async t=>{
  assert.deepEqual(stats([900,2000,1100,1000]),{best:900,median:1050});
  assert.equal(timeInput('2,045'),2045);
  assert.equal(timeInput('1.9'),1900);
  for(const bad of ['','-1','abc','0','0.0001','3600'])assert.equal(timeInput(bad),null);
  const dom=new JSDOM('<main></main>',{url:'https://rg2.local/',pretendToBeVisual:true});
  const w=dom.window,doc=w.document;
  let controller,now=0;
  t.mock.method(w.performance,'now',()=>now);
  const $=selector=>doc.querySelector(selector);
  const click=selector=>$(selector).click();
  const press=(type,code='Space',repeat=false)=>w.dispatchEvent(new w.KeyboardEvent(type,{code,key:code==='Space'?' ':code,repeat,cancelable:true}));
  async function open(number) {
    controller?.abort();
    controller=new w.AbortController();
    $('main').innerHTML='<div class="snowflake-preview"><div class="article-heading"><div></div></div><button class="oll-practice"></button><article></article></div>';
    await mount($('article'),{lesson:{...lessons[number-1],name:'Test'},signal:controller.signal,icon:()=>'',renderCube(target){
      target.append(doc.createElement('canvas'));
      return {setEditable(){},resetCamera(){},setState(){},dispose(){}};
    }});
    const dialog=$('dialog');
    dialog.showModal=()=>dialog.open=true;
    dialog.close=()=>{dialog.open=false;dialog.dispatchEvent(new w.Event('close'));};
    click('.oll-practice');
  }
  t.after(()=>{controller.abort();w.close();});
  await open(27);
  click('[data-measure="memory"]');
  const prep=preparation(lessons[26]).moves.join(' ');
  assert.equal($('.lab-formula').dataset.copyAlgorithm,prep);
  assert.equal($('.oll-setup [data-copy-algorithm]').dataset.copyAlgorithm,prep);
  click('[data-measure="speed"]');
  assert.equal($('.lab-formula').dataset.copyAlgorithm,prep);
  click('[data-measure="memory"]');
  press('keydown');now=500;press('keyup');now=1000;press('keydown','Space',true);
  now=2090;press('keydown');press('keyup');
  assert.equal($('.lab-clock').textContent,'1,590');
  click('.lab-start');now+=1200;click('.lab-start');
  click('.lab-start');w.dispatchEvent(new w.Event('blur'));
  press('keydown');press('keyup');press('keydown','Escape');
  assert.equal($('.lab-total').textContent,'2');
  $('input').value='2,005';$('.lab-manual').dispatchEvent(new w.Event('submit',{cancelable:true}));
  click('[data-rating="4"]');$('textarea').value='Без перехвата';$('textarea').dispatchEvent(new w.Event('input'));
  click('[data-lab="choose"]');
  const saved=JSON.parse(w.localStorage.getItem(storageKey(27)));
  assert.equal(saved.preferred,lessons[26].choices[2].formula);
  assert.deepEqual(saved.results[saved.preferred],{times:[1590,1200,2005],rating:4,note:'Без перехвата'});
  await open(1);
  assert.equal($('.lab-total').textContent,'0');
  assert.equal($('.sf-choice[aria-pressed=true]').dataset.plan,'balance');
  await open(27);
  assert.equal($('.sf-choice[aria-pressed=true]').dataset.plan,'memory');
  assert.equal($('textarea').value,'Без перехвата');
  assert.equal($('[data-rating="4"]').getAttribute('aria-pressed'),'true');
  click('[data-remove="2"]');
  assert.equal($('.lab-total').textContent,'2');
  click('[data-lab="choose"]');
  assert.equal($('.sf-choice[aria-pressed=true]').dataset.plan,'balance');
});
