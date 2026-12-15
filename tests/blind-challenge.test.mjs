import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { solveBlind } from '../data/blind/core.mjs';
import { readChain, staticSource, mountChallenge } from '../data/blind/challenge.mjs';

const {azbuka}=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url),'utf8'));
const solve=(raw,options)=>solveBlind(raw,azbuka,options);
const letters=steps=>steps.map(step=>step.letter).join('');

function setup(t,options={}){
  const dom=new JSDOM('<div id="host"></div>',{url:'https://rg2.local/'});
  const win=dom.window,doc=win.document,controller=new win.AbortController();
  const results=[],spoken=[];
  t.after(()=>{controller.abort();win.close();});
  const $=selector=>doc.querySelector(selector);
  mountChallenge($('#host'),{
    azbuka,signal:controller.signal,solve,complete:r=>results.push(r),speak:text=>spoken.push(text),
    createRenderer:()=>{throw Error('Use net');},...options
  });
  const click=name=>$(`[data-do="${name}"]`).click();
  const field=name=>$(`[name="${name}"]`);
  const set=(name,value)=>{
    const node=field(name);node.value=value;
    node.dispatchEvent(new win.Event(node.tagName==='INPUT'?'input':'change',{bubbles:true}));
  };
  const key=(code,settings={})=>doc.dispatchEvent(new win.KeyboardEvent('keydown',{code,bubbles:true,cancelable:true,...settings}));
  return {win,doc,$,click,set,field,key,spoken,results,controller};
}

test('static hints match the sticker currently read by the blind solver',()=>{
  for(const raw of ['U','F','D','R2',"U' L2 B2 R F' B2 L' R U2 D2"]){
    const r=solve(raw);
    for(const [index,step] of r.steps.entries()){
      const source=staticSource(r,index);
      if(step.action==='parity')assert.equal(source,null);
      else assert.equal(r.initial[source],step.before[step.buffer]);
    }
  }
});

test('both blocks accept other legal cycle starts and reject invalid letters',()=>{
  const base=solve('D');
  const corner=base.steps.indexOf(base.corners[0]);
  const alt=solve('D',{breaks:{0:base.edges[0].options.at(-1).letter,[corner]:base.corners[0].options.at(-1).letter}});
  const answers={edges:letters(alt.edges),corners:letters(alt.corners)};
  const read=readChain('D',answers,solve);
  assert.equal(read.error,null);
  for(const key of ['edges','corners']){
    assert.notEqual(letters(base[key]),answers[key]);
    assert.equal(letters(read.result[key]),answers[key]);
  }
  assert.deepEqual(readChain('D',{...answers,corners:'?Я'},solve).error,{key:'corners',index:0});
});

test('hidden hints, wrong edges, parity correction, block order and retry',t=>{
  const {click,set,$,results,field}=setup(t,{settings:{order:'corners'}});
  set('support','off');click('start');
  assert.equal($('.bch-chain input').name,'cornersText');
  assert.equal($('[data-part="trace"]').hidden,true);
  set('cornersText','гв б');set('edgesText','А Б В');click('check');
  assert.match($('[data-part="verdict"]').textContent,/позиция 2/);
  set('edgesText','А·Г·В');click('check');
  assert.match($('[data-part="verdict"]').textContent,/экватора/);
  assert.equal(results.length,0);
  field('equator').click();click('check');
  assert.equal(results.length,1);
  assert.equal(results[0].attempts,3);
  assert.equal(results[0].correct,true);
  assert.equal(results[0].assisted,false);
  click('restart');
  assert.equal(field('equator').checked,false);
  assert.equal(field('edgesText').value,'');
});

test('guide exposes legal alternate starts and can complete an edge-only case',t=>{
  const {click,set,$,results,field}=setup(t,{initialScramble:'D'});
  click('start');
  const alternative=$('[data-part="alternatives"] button:last-child');
  const letter=alternative.dataset.letter;alternative.click();
  assert.equal(field('edgesText').value,letter);
  click('stop');set('preset','first');click('start');
  for(const l of 'ГВ')$(`[data-letter="${l}"]`).click();
  click('check');
  assert.equal(results[0].correct,true);assert.equal(results[0].corners,0);
  assert.equal(results[0].assisted,true);
});

test('virtual timeline hides colors and checks actual moves, including keyboard inversion',t=>{
  const {click,$,key,results,doc,controller}=setup(t,{mode:'virtual'});
  const colors=()=>new Set([...doc.querySelectorAll('.bch-net span')].map(e=>e.style.backgroundColor));
  click('start');assert.equal(colors().size,6);
  click('remember');assert.equal(colors().size,1);
  click('wide');$('[data-face="R"]').click();click('undo');
  assert.equal(key('KeyU',{ctrlKey:true}),false);
  assert.equal(colors().size,1);
  click('finish');
  assert.equal(results[0].correct,true);
  assert.equal(results[0].ms,results[0].memoMs+results[0].executionMs);
  assert.equal(colors().size,6);
  click('prev');assert.equal($('[data-part="review"]').textContent,'Начало');
  click('forward');assert.match($('[data-part="review"]').textContent,/U′/);
  click('restart');click('remember');click('finish');
  assert.equal(results[1].correct,false);
  click('restart');click('remember');controller.abort();
  assert.equal(key('KeyU',{ctrlKey:true}),true);
});

test('physical timer stops on space and waits for manual review; stories and audio are independent',t=>{
  const {click,key,$,results,spoken}=setup(t,{
    mode:'physical',settings:{stories:true,voice:false},images:()=>['Образ'],story:()=>'История'
  });
  click('start');click('help');
  assert.match($('[data-part="memo"]').textContent,/История/);
  assert.equal($('[data-do="speak"]').hidden,true);
  assert.equal(spoken.length,0);click('remember');
  assert.equal($('[data-part="memo"]'),null);
  key('Space');assert.equal(results.length,0);click('fail');
  assert.equal(results[0].correct,false);
  assert.equal(results[0].mode,'physical');
});

test('voice without stories, generator constraints and invalid scramble handling',t=>{
  const {click,set,field,$,spoken}=setup(t,{
    mode:'virtual',settings:{voice:true,stories:false},images:()=>['Образ'],story:()=>'История'
  });
  set('preset','input');set('raw','R Q');click('start');
  assert.match($('.bch-message').textContent,/Неизвестный ход/);
  set('preset','custom');set('edges',2);set('corners',0);set('parity','even');click('generate');
  const generated=solve(field('raw').value);
  assert.equal(generated.edges.length,2);assert.equal(generated.corners.length,0);
  click('start');click('help');click('speak');
  assert.match(spoken[0],/Образ/);assert.doesNotMatch(spoken[0],/История/);
  click('remember');click('inverse');$('[data-face="U"]').click();click('finish');
  assert.equal($('[data-part="log"]').textContent,'U′');
});

test('memory hides every cue, scores the first answer and distinguishes wrong letters from odd parity',t=>{
  const {click,$,results,set,field}=setup(t,{mode:'recall',settings:{order:'corners',stories:true},story:()=>'История'});
  set('support','guide');click('start');
  assert.match($('[data-part=memo]').textContent,/История/);
  click('remember');
  assert.ok($('.bch-scene').hidden);
  assert.equal($('[data-part=memo]'),null);
  assert.equal($('input[name=cornersText]'),$('.bch-chain input'));
  assert.ok($('[data-do=next]').hidden);
  assert.ok($('[data-part=trace]').hidden);
  assert.equal($('[data-face]'),null);
  set('cornersText','гв б');set('edgesText','А Ж В');
  assert.ok($('[data-part=trace]').hidden);
  click('check');
  assert.equal(results.length,1);assert.equal(results[0].mode,'recall');
  assert.equal(results[0].correct,false);
  assert.match($('.bch-task').textContent,/Рёбра · 2-я буква/);
  assert.match($('.bch-task').textContent,/Ошибка в чётности/);
  assert.equal($('.bch-check mark').textContent,'Ж');
  click('restart');click('remember');
  assert.equal(field('cornersText').value,'');
  set('edgesText','А · Г В');set('cornersText','ГВБ');
  field('equator').click();click('check');
  assert.equal(results[1].correct,true);
  assert.equal(results[1].ms,results[1].memoMs+results[1].executionMs);
  assert.equal(results[1].assisted,true);
});
test('alternate breaks and real setup, base, undo combinations work for a whole odd scramble',t=>{
  const {click,$,results,set,field}=setup(t,{mode:'recall',initialScramble:'D'});
  const first=solve('D');
  const chosen=solve('D',{breaks:{0:first.edges[0].options.at(-1).letter,
    [first.steps.indexOf(first.corners[0])]:first.corners[0].options.at(-1).letter}});
  click('start');click('remember');
  set('edgesText',letters(chosen.edges));set('cornersText',letters(chosen.corners));
  field('equator').click();click('check');
  assert.equal(results[0].correct,true);click('drill');
  function turn(token){
    if(token.endsWith("'"))click('inverse');
    if(token.endsWith('2'))click('double');
    if(token.includes('w'))click('wide');
    $('[data-face="'+token[0]+'"]').click();
  }
  for(const step of chosen.steps){
    if(step.letter)assert.ok($('[data-part=target]').textContent.includes(step.letter));
    step.setup.forEach(turn);
    $('[data-base="'+step.key+'"]').click();
    step.undo.forEach(turn);
    click('verify');
  }
  assert.equal(results.length,2);
  assert.equal(results[1].mode,'drill');assert.equal(results[1].correct,true);
  assert.equal(field('review').max,String(chosen.steps.flatMap(step=>step.moves).length));
  click('restart');click('remember');assert.ok(field('edgesText'));
});
test('setup drill diagnoses the failed part and treats a base as one undo unit',t=>{
  const {click,$,set,results,key}=setup(t,{mode:'recall'});
  set('preset','first');click('start');click('remember');
  for(const l of 'ГВ')$('[data-letter="'+l+'"]').click();
  click('check');click('drill');
  const feedback=()=>$('[data-part=step-feedback]').textContent;
  key('Digit2');click('verify');assert.match(feedback(),/выбор/);
  click('undo');assert.ok($('[data-do=undo]').disabled);
  key('KeyR');key('Digit1');click('verify');assert.match(feedback(),/установку/);
  click('clear-step');key('Digit1');key('KeyL');click('verify');assert.match(feedback(),/возврат/);
  click('undo');click('verify');assert.equal(results.length,1);
  assert.ok($('[data-do=undo]').disabled);
  key('Digit2');click('verify');assert.equal(results[1].correct,true);
  assert.equal(results[1].assisted,true);
});
test('virtual cube executes personal named algorithms, restores the whole previous state, replays every move',t=>{
  const west="U U' "+solve('U').edges[0].algorithm.join(' ');
  const {click,$,results,key,field,set}=setup(t,{mode:'virtual',overrides:{west}});
  set('preset','first');
  click('start');click('remember');
  key('Digit4');click('undo');
  $('[data-base=west]').click();assert.match($('[data-part=actions]').textContent,/Запад/);
  key('Digit2');click('finish');
  assert.ok(results[0].correct);
  assert.match($('[data-part=log]').textContent,/^U U′ R/);
  assert.equal(field('review').value,'30');
  assert.match($('[data-part=review]').textContent,/Юг/);
});
