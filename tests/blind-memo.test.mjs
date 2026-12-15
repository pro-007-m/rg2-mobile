import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { mount } from '../data/blind/tool.mjs';
import { BLIND_ALGORITHMS } from '../data/blind/core.mjs';
import { COURSE, DICT, FORMULAS, SINGLE, makeStory } from '../data/blind/memo.mjs';

const trainerData=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url)));
const west=BLIND_ALGORITHMS.west.join(' ');
function solver(t,settings={},formulas={}){
  const dom=new JSDOM('<main></main>',{url:'https://twistforge.test'});
  const w=dom.window,host=w.document.querySelector('main');
  const speech=[],notifications=[],copies=[],visits=[];
  const storage={[COURSE]:{settings},[DICT]:{ВБ:'вброс'},[SINGLE]:{Г:'глобус',В:'вишня'},[FORMULAS]:formulas};
  for(const [key,val] of Object.entries(storage))w.localStorage.setItem(key,JSON.stringify(val));
  w.RG2NativePort={postMessage:s=>speech.push(JSON.parse(s))};
  Object.defineProperty(w.navigator,'clipboard',{value:{async writeText(text){copies.push(text);}}});
  const dispose=mount(host,{trainerData,initialScramble:west,
    createRenderer:()=>{throw new Error('test the flat net');},
    toast:msg=>notifications.push(msg),openCourse:()=>visits.push('course')});
  t.after(()=>{if(host.blindTool)dispose();w.close();});
  const $=s=>host.querySelector(s),click=action=>$('[data-action="'+action+'"]').click();
  $('[data-tab=images]').click();
  return {w,$,host,click,speech,notifications,copies,visits,dispose};
}

test('Personal pairs, single images and formulas transfer from the course to solver and clipboard',t=>{
  const {host,$,click,copies,visits}=solver(t,{},{west:"R R' "+west});
  assert.deepEqual(host.blindTool.debug().result.edges[0].algorithm.slice(0,2),['R',"R'"]);
  assert.equal($('[data-image=Г]').textContent,'глобус');
  $('[data-image=В]').click();
  assert.equal($('.blind-image-detail strong').textContent,'В — вишня');
  assert.equal($('[data-image=ВБ]').textContent,'вброс');
  click('copy-result');
  assert.equal(copies[0],'глобус · экватор · вброс · вишня');
  assert.equal($('[data-action=read-images]'),null);
  assert.equal($('[data-part=story]'),null);
  click('course');assert.deepEqual(visits,['course']);
});
test('Story order follows memory settings while playback stays edges-first and broken overrides are ignored',t=>{
  const {host,$,click,copies}=solver(t,{order:'corners',stories:true},{west:'F'});
  const words=['вброс','вишня','экватор','глобус'];
  assert.equal($('[data-part=story] p').textContent,makeStory(words));
  assert.equal($('[data-kind]').dataset.kind,'corner');
  assert.equal($('[data-action=read-images]'),null);
  click('copy-result');assert.equal(copies[0],words.join(' · '));
  assert.deepEqual(host.blindTool.debug().result.steps[0].algorithm,BLIND_ALGORITHMS.west);
});
test('Voice can play without stories and stops on pause, leaving the tab or unmount',t=>{
  const {w,$,click,speech,notifications,dispose}=solver(t,{voice:true});
  assert.equal($('[data-part=story]'),null);
  click('read-images');
  assert.deepEqual(speech.at(-1),{type:'blind-speak',text:'глобус, экватор, вброс, вишня'});
  w.dispatchEvent(new w.Event('rg2:voice-unavailable'));
  assert.equal(notifications.length,1);
  w.dispatchEvent(new w.Event('rg2:pause'));assert.equal(speech.at(-1).text,'');
  click('read-images');$('[data-tab=letters]').click();assert.equal(speech.at(-1).text,'');
  $('[data-tab=images]').click();click('read-images');
  dispose();assert.equal(speech.at(-1).text,'');
  w.dispatchEvent(new w.Event('rg2:voice-unavailable'));
  assert.equal(notifications.length,1);
});
test('Concealing the answer removes narration and stories even when both were enabled',t=>{
  const {w,$,click,speech}=solver(t,{stories:true,voice:true});
  const expected=$('[data-part=story] p').textContent;
  click('read-images');assert.equal(speech.at(-1).text,expected);
  $('[data-field=training]').click();
  assert.equal(speech.at(-1).text,'');
  click('reveal-one');
  assert.equal($('[data-image]'),null);assert.equal($('[data-part=story]'),null);
  click('reveal-all');$('[data-tab=images]').click();
  assert.equal($('[data-action=read-images]'),null);assert.equal($('[data-part=story]'),null);
  $('[data-field=training]').click();click('read-images');
  $('[data-field=scramble]').value='invalid';
  $('[data-form=scramble]').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  assert.equal(speech.at(-1).text,'');
  assert.equal($('[data-part=story]'),null);
});
