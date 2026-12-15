import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { mountLetters } from '../data/blind/letters.mjs';
import { getMnemonic,CHECHNEV_LETTERS } from '../data/blind/words.mjs';
import { listStickers } from '../data/blind/course-engine.mjs';
import { SOLVED } from '../data/solver/core.mjs';

const {azbuka}=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url)));
const word=key=>key.length===1?key+'ист':getMnemonic(key).word;
const alpha=kind=>listStickers(azbuka,kind);
function setup(t,mode='alphabet',options={}){
  const dom=new JSDOM('<main></main>',{url:'https://rg2.local/'});
  const w=dom.window,d=w.document,$=sel=>d.querySelector(sel),all=sel=>[...d.querySelectorAll(sel)];
  const click=a=>$('[data-blt="'+a+'"]').click(),cell=i=>$('[data-sticker-id="'+i+'"]');
  const controller=new w.AbortController(),calls=[],audio=[];
  t.after(()=>{controller.abort();w.close();});
  const ctx={azbuka,letters:CHECHNEV_LETTERS,word,settings:{voice:false,stories:false},
    signal:controller.signal,complete:r=>calls.push(r),speak:s=>audio.push(s),
    story:words=>words.join(' рядом с '),...options};
  mountLetters($('main'),ctx,mode);
  return {w,$,all,click,cell,calls,audio,ctx,controller,
    send(v){if(v!==undefined)$('[data-answer]').value=v;$('[type=submit]').click();}};
}
test('Interactive alphabet uses all 48 original stickers and both orders of one edge',t=>{
  const {w,$,all,click,cell}=setup(t);
  const items=[...alpha('edge'),...alpha('corner')];
  assert.equal(all('[data-sticker-id]').length,48);
  for(const item of items)assert.equal(cell(item.target).textContent,item.letter);
  click('kind-edge');
  assert.equal(all('[data-sticker-id]').filter(n=>n.textContent).length,24);
  const select=$('[data-face]');select.value=0;select.dispatchEvent(new w.Event('change',{bubbles:true}));
  assert.equal(all('[data-sticker-id]').filter(n=>n.textContent).length,4);
  cell(3).click();
  assert.match($('.blt-card h3').textContent,/Г · UL/);
  assert.equal(all('.blt-color-6').length,46);
  click('inspect-37');
  assert.match($('.blt-card h3').textContent,/LU/);
  click('flat');click('toggle');
  assert.ok($('.blt-flat'));
  assert.ok(!all('[data-sticker-id]').some(el=>CHECHNEV_LETTERS.includes(el.textContent)));
});
test('Identification, reverse quiz, buffer orientation, error history and speed round',t=>{
  const {w,$,all,click,cell,calls}=setup(t);
  click('kind-edge');click('mode-recognize');
  const index=Number($('.blt-selected').dataset.stickerId);
  const answer=alpha('edge').find(x=>x.target===index);
  click('key-'+CHECHNEV_LETTERS.find(l=>l!==answer.letter));
  assert.equal(calls.at(-1).correct,false);
  assert.equal(JSON.parse(w.localStorage.getItem('rg2.blind.letters.v1')).counts[index][1],1);
  click('mode-locate');
  const dest=alpha('edge').find(x=>$('.blt-card h3').textContent.includes(' '+x.letter+'?'));
  cell(dest.target).click();assert.ok(calls.at(-1).correct);
  for(const kind of ['edge','corner']){
    click('kind-'+kind);click('mode-buffer');
    const slots=alpha(kind);
    const origin=slots.find(x=>x.primary);
    assert.ok(cell(origin.target).classList.contains('blt-selected'));
    const colors=all('.blt-colors i').map(n=>Number(n.className.at(-1)));
    assert.equal(colors.length,origin.group.length);
    const x=slots.find(x=>SOLVED[x.target]===colors[0]&&x.group.every(i=>colors.includes(SOLVED[i])));
    assert.ok(!x.buffer);
    click('key-'+x.letter);
    assert.ok(calls.at(-1).correct);
  }
  click('mode-speed');click('start');
  assert.ok($('.blt-time'));click('key-А');click('end');
  assert.equal(calls.at(-1).exercise,'speed');
  assert.equal(calls.at(-1).right+calls.at(-1).missed,1);
});
test('Mnemonic practice respects personalized words, setting gates and exact order',t=>{
  const {w,$,all,click,calls,send,audio,ctx}=setup(t,'memory',{word:k=>k+'имя'});
  send($('.blt-prompt').textContent+'имя');assert.ok(calls.at(-1).correct);
  click('mode-word');send($('.blt-prompt').textContent.slice(0,2));assert.ok(calls.at(-1).correct);
  click('mode-single');click('key-'+$('.blt-prompt').textContent[0]);send();assert.ok(calls.at(-1).correct);
  click('mode-sequence');
  $('[name=single]').checked=true;$('[name=distract]').checked=true;
  $('[name=seconds]').value=0;
  send();assert.equal(audio.length,0);assert.ok(!$('.blt-story'));
  const entered=all('.blt-images span').map(x=>x.lastChild.textContent.replace('имя','')).join('');
  assert.equal(entered.length,7);
  click('remember');assert.equal($('.blt-images'),null);
  const math=$('.blt-field').textContent.match(/\d+/g).map(Number);
  send(math[0]+math[1]);send(entered);
  assert.ok(calls.at(-1).correct);
  ctx.settings.stories=true;ctx.settings.voice=true;click('mode-recall');
  $('[name=distract]').checked=false;
  send();assert.equal(audio.length,1);assert.ok($('.blt-story'));
  click('remember');
  for(const i of [1,0,2,3])click('word-'+i);
  send();assert.equal(calls.at(-1).correct,false);
  assert.equal(JSON.parse(w.localStorage.getItem('rg2.blind.letters.v1')).n,4);
});
