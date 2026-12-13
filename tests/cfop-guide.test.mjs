import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import * as lessons from '../data/lessons/oll.mjs';

const read=file=>readFileSync(new URL('../data/'+file,import.meta.url),'utf8');

test('3×3 course navigates from the real category, keeps bookmarks, articles and links',async t=>{
  const dom=new JSDOM(read('index.html'),{url:'https://rg2.local/',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,d=w.document,$=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)];
  t.after(()=>w.close());
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.fetch=async f=>({ok:true,json:async()=>JSON.parse(read(f))});
  w.ui=lessons;
  w.eval(read('algorithms.js'));
  for(const s of all('script[src^="lessons/"]'))w.eval(read(s.getAttribute('src')).replace("import('./oll.mjs')","Promise.resolve(window.ui)"));
  w.eval(read('app.js').replace("import('./lessons/snowflake.mjs')","Promise.resolve({mount(){}})"));
  const app=w.RG2App;
  assert.equal(await app.ready,true,String(app.state.bootError));
  const ids=()=>all('#content [data-open-item]').map(b=>b.dataset.openItem);
  const click=id=>$('#content [data-open-item="'+id+'"]').click();
  const home=()=>$('#category-nav [data-route*="MAIN3X3"]').click();
  const original=JSON.parse(read('catalog.json')).phases;
  const phase=id=>app.catalog.phases.find(p=>p.id===id);
  home();
  assert.deepEqual(ids(),['MAIN3X3-3','MAIN3X3-4']);
  assert.deepEqual(phase('BLIND'),original.find(p=>p.id==='BLIND'));
  click('MAIN3X3-4');assert.equal(ids().length,39);
  const order=['G2F-2','G2F-3','G2F-5','G2F-4','G2F-6','G2F-7'];
  const expected=['CROSS','F2L_CASES','OLL','PLL','COLL_CASES','ROUX'];
  for(const [index,id] of order.entries()){
    home();click('MAIN3X3-3');
    assert.deepEqual(ids(),order);
    const card=all('.cfop-stage')[index];
    assert.ok(card.querySelectorAll('li').length>=3);
    assert.ok(card.querySelector('.cfop-check').textContent.length>50);
    assert.doesNotMatch($('#content').textContent,/ACCEL|Максимкин|долгожданн|CFOP-щиков|ТЕСТОВАЯ/iu);
    card.querySelector('summary').click();assert.ok(card.querySelector('details').open);
    click(id);assert.equal(app.state.route.id,expected[index]);
    assert.equal(ids().length,[3,41,57,21,40,5][index]);
  }
  for(const id of ['OLL','PLL']){
    for(const entry of original.find(p=>p.id===id).items){
      app.openItem(entry.id);
      assert.equal(all('.lesson-links a').length,(entry.html.match(/<a\s+href=/gi)||[]).length+(entry.videoId?1:0));
    }
  }
  for(const id of ['CROSS','ROUX']){
    for(const entry of original.find(p=>p.id===id).items){
      const updated=app.items.get(entry.id);
      assert.notEqual(updated.html,entry.html);
      assert.equal(entry.videoId,updated.videoId);
      const urls=s=>[...s.matchAll(/href="([^"]+)"/g)].map(m=>m[1]).sort();
      assert.deepEqual(urls(updated.html),urls(entry.html));
    }
  }
  for(const id of ['PLL','COLL_CASES']){
    const entry=phase(id).items[0];
    app.navigate({type:'search',q:entry.lesson.choices[0].formula.replaceAll("'","′")});
    assert.ok(ids().includes(entry.id));
  }
  app.handleRG2Link('rg2://pager?phase=G2F&item=0');assert.equal(app.state.route.id,'G2F');
  app.handleRG2Link('rg2://pager?phase=G2F&item=4');assert.equal(app.state.route.id,'PLL');
  app.handleRG2Link('rg2://pager?phase=MAIN3X3&item=0');assert.equal(app.state.route.id,'MAIN3X3-0');
  app.navigate({type:'tools'});$('#content [data-route*="COLL_CASES"]').click();
  assert.equal(app.state.route.source,'tools');assert.equal(ids().length,40);
});
