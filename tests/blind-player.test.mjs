import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {SOLVED} from '../data/solver/core.mjs';
import {mountCourse} from '../data/blind/course.mjs';
import {demonstrate,framesFor} from '../data/blind/player.mjs';
import {order,lessons} from '../data/blind/syllabus.mjs';
import {listRecipes} from '../data/blind/core.mjs';
import {makeStory,COURSE,checkWord,narrator} from '../data/blind/memo.mjs';
const {azbuka}=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url)));
test('every exchange in the guide moves the marked stickers and preserves the grey mask',()=>{
  const examples=[...['west','south','australia','equator','intro'].map(mode=>[mode]),...listRecipes(azbuka).map(r=>[r.kind,r.letter])];
  for(const [mode,letter] of examples){
    const demo=demonstrate(mode,azbuka,letter,{});
    const frames=framesFor(demo,false);
    assert.deepEqual(frames.at(-1).state,SOLVED);
    if(mode!=='intro')assert.equal(frames.at(-1).ids[demo.target],demo.buffer);
    const limited=framesFor(demo,true);
    const gray=limited[0].state.filter(v=>v===6).length;
    assert.ok(gray>0);
    for(const frame of limited)assert.equal(frame.state.filter(v=>v===6).length,gray);
  }
});
function setup(t){
  const dom=new JSDOM('<main></main>',{url:'https://rg2.local',pretendToBeVisual:true});
  const w=dom.window,d=w.document,host=d.querySelector('main');
  let active,last;
  const mount=async id=>{
    active?.abort();
    active=new w.AbortController();
    await mountCourse(host,{signal:active.signal,azbuka,id,esc:String,icon:()=>'',toast:()=>{},navigate:()=>{},openItem:v=>last=v,favorites:new Set()});
  };
  t.after(()=>{active?.abort();w.close();});
  return {mount,w,find:s=>d.querySelector(s),last:()=>last};
}
test('all 39 articles mount and can be revisited with saved independent switches',async t=>{
  const {mount,w,find}=setup(t);
  await mount();
  assert.equal(find('[data-opt=voice]').checked,false);
  assert.equal(find('[data-opt=stories]').checked,false);
  find('[data-opt=stories]').click();
  assert.ok(find('.bc-demo button').hidden);
  assert.ok(find('.bc-demo span').textContent.includes('крапива'));
  for(const id of order){
    await mount(id);
    assert.equal(find('.bc-lesson h1').textContent,lessons[id][0]);
    assert.ok(find('.bc-stage,.blt,.bch-root'),String(id));
  }
  await mount();
  assert.equal(find('[data-opt=stories]').checked,true);
  find('[data-opt=voice]').click();
  find('[data-opt=stories]').click();
  assert.equal(find('.bc-demo button').hidden,false);
  assert.equal(find('.bc-demo span').textContent,'крапива · жёлудь');
  assert.equal(JSON.parse(w.localStorage.getItem(COURSE)).settings.voice,true);
  assert.equal(find('.bc-hero button').dataset.bc,'open-38');
});
test('a saved single, the reserved boundary, cue order and voice cancellation',t=>{
  assert.equal(checkWord('Э','экватор').valid,false);
  const words=['акула','груша','экватор','ёлка','фара'];
  const story=makeStory(words);
  assert.deepEqual(words.slice().sort((a,b)=>story.indexOf(a)-story.indexOf(b)),words);
  const {w}=setup(t),signals=[];
  const ctl=new w.AbortController();
  w.RG2NativePort={postMessage:s=>signals.push(JSON.parse(s).text)};
  const settings={voice:false,stories:true};
  const {speak}=narrator(w,settings,()=>{},ctl.signal);
  speak(story);assert.equal(signals.length,0);
  settings.voice=true;speak(story);ctl.abort();
  assert.deepEqual(signals,[story,'']);
});
