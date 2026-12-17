import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {mountTraining,optionLabel,optionsFor} from '../data/pocket/training.mjs';
import {home,turn,maskFor} from '../data/pocket/engine.mjs';
import {diagram} from '../data/pocket/player.mjs';

const records=['basics','advanced'].flatMap(file=>JSON.parse(readFileSync(new URL('../data/pocket/'+file+'.json',import.meta.url))));
function mount(tab){
  const {window}=new JSDOM('<main></main>',{url:'https://rg2.local/',pretendToBeVisual:true});
  const host=window.document.querySelector('main');
  const signal=new AbortController(),opened=[];
  const attach=()=>mountTraining(host,{signal:signal.signal,tab,records,openItem:id=>opened.push(id)});
  const dispose=attach();
  const field=s=>host.querySelector(`[data-pt="${s}"]`);
  const change=(name,value)=>{
    const el=field(name);el.value=value;
    el.dispatchEvent(new window.Event('change',{bubbles:true}));
  };
  const key=(key,code)=>window.dispatchEvent(new window.KeyboardEvent('keydown',{key,code}));
  const close=()=>{signal.abort();assert.equal(host.childElementCount,0);window.close();};
  return {window,host,field,change,close,opened,key,attach,dispose};
}

test('Every training deck has unique names and diagrams including both PBL layers',()=>{
  let total=0;
  for(const name of ['CLL','EG1','EG2','P2_PBL','P2_LBL_OLL','P2_ORT_OLL','P2_LBL_PLL']){
    const items=records.filter(r=>r.id.startsWith(name+'-'));
    total+=items.length;
    const pictures=items.map(r=>{
      const s=turn(home,r.setup);return diagram(s,{mask:maskFor(s,r.goal),lower:name==='P2_PBL'||name.startsWith('EG')});
    });
    assert.equal(new Set(pictures).size,items.length,name);
    assert.equal(new Set(items.map(optionLabel)).size,items.length,name);
    for(const item of items){
      const choices=optionsFor(item,items);
      assert.equal(new Set(choices).size,Math.min(4,items.length));
      assert.ok(choices.includes(item));
    }
  }
  assert.equal(total,24+records.filter(r=>r.group).length);
  assert.ok(total>=147);
});

test('Recognition quiz advances, links to the right lesson and can focus on one EG family',()=>{
  const {host,field,change,key,opened,close}=mount('recognition');
  change('topic','EG1');change('family','PLL');
  assert.equal(host.querySelectorAll('[data-choice]').length,records.filter(r=>r.group==='EG1'&&r.family==='PLL').length);
  assert.equal(host.querySelectorAll('[data-sticker]').length,20);
  key('1','Digit1');
  const correct=host.querySelector('.p2t-feedback h3').textContent;
  field('lesson').click();
  assert.equal(opened[0],records.find(r=>r.title===correct).id);
  field('next').click();
  assert.ok(field('guess'));close();
});

test('Memory validates the goal from the actual grip and stores failed cases across visits',()=>{
  const {host,field,change,attach,dispose,close}=mount('memory');
  change('topic','CLL');
  const title=host.querySelector('h3').textContent;
  const item=records.find(r=>r.title===title);
  field('formula').value='###';field('submit').click();
  assert.ok(host.querySelector('.p2t-error').textContent);
  field('formula').value='U';field('submit').click();
  assert.ok(host.querySelector('[data-correct=false]'));
  dispose();attach();field('missed').click();
  assert.equal(host.querySelector('h3').textContent,title);
  change('grip','y');
  field('formula').value="y' "+item.algorithms[1];
  field('submit').click();
  assert.ok(host.querySelector('[data-correct=true]'));
  field('next').click();
  assert.ok(host.textContent.includes('Ошибок для повтора нет'));close();
});

test('Physical timer handles cancellation, keyboard and unsolved attempts',()=>{
  const {host,field,change,key,close}=mount('timer');
  change('topic','P2_PBL');
  field('start').click();field('cancel').click();
  assert.ok(host.textContent.includes('0 / 0'));
  key(' ','Space');assert.ok(field('stop'));
  key(' ','Space');assert.ok(host.querySelector('[data-correct=true]'));
  field('retry').click();field('start').click();field('dnf').click();
  assert.ok(host.textContent.includes('1 / 2'));
  assert.ok(host.querySelector('[data-correct=false]'));
  close();
});
