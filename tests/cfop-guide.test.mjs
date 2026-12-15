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
  w.blindUI=await import('../data/blind/course.mjs');
  w.eval(read('app.js').replace("import('./blind/course.mjs')","Promise.resolve(window.blindUI)").replace("import('./lessons/snowflake.mjs')","Promise.resolve({mount(){}})"));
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
  assert.doesNotMatch($('#content').textContent,/RG2/);
  assert.ok(all('#content img').length>=3);
  assert.ok(all('#content img').every(i=>i.src.startsWith('data:image/svg+xml')));
  click('MAIN3X3-4');await new Promise(r=>setTimeout(r,25));assert.equal(ids().length,39);assert.equal(all('.bc-chapter').length,10);
  const order=['G2F-2','G2F-3','G2F-5','G2F-4','G2F-6','G2F-7'];
  const expected=['CROSS','F2L_CASES','OLL','PLL','COLL_CASES','ROUX'];
  for(const [index,id] of order.entries()){
    home();click('MAIN3X3-3');
    assert.deepEqual(ids(),order);
    const art=all('.tf-objective img').map(i=>i.src);
    assert.equal(new Set(art).size,6);
    assert.ok(art.every(url=>url.startsWith('data:image/svg+xml')));
    assert.match($('.cfop-author').textContent,/Павел/);
    const card=all('.cfop-stage')[index];
    assert.ok(card.querySelectorAll('li').length>=3);
    assert.ok(card.querySelector('.cfop-check').textContent.length>50);
    assert.doesNotMatch($('#content').textContent,/ACCEL|Максимкин|долгожданн|CFOP-щиков|ТЕСТОВАЯ/iu);
    card.querySelector('summary').click();assert.ok(card.querySelector('details').open);
    click(id);assert.equal(app.state.route.id,expected[index]);
    assert.equal(ids().length,[3,41,57,21,40,5][index]);
  }
  for(const id of expected){
    for(const entry of phase(id).items){
      assert.ok(entry.lesson||entry.oll,entry.id);
      app.openItem(entry.id);
      assert.equal(all('.lesson-links a, .article-video').length,0);
      assert.doesNotMatch($('#content').textContent,/RG2/);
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

import {startingViews,checkPersonal} from '../data/lessons/personal.mjs';
import {regripExample} from '../data/lessons/f2l.mjs';
import {reaches} from '../data/lessons/workshop.mjs';

test('Cross and Roux use verified stages, with every algorithm accepted in four grips',()=>{
  const catalog=JSON.parse(read('catalog.json'));
  lessons.indexWorkshop(catalog);
  for(const [family,count] of [['CROSS',3],['ROUX',5]]){
    const rows=catalog.phases.find(p=>p.id===family).items;
    assert.equal(rows.length,count);
    for(const {lesson,id} of rows){
      const setup=lessons.preparation(lesson), views=startingViews(setup);
      const plans=lessons.lessonPlans(lesson,setup);
      assert.equal(new Set(plans.map(p=>p.explanation)).size,3);
      assert.equal(new Set(plans.map(p=>p.moves.join(' '))).size,3);
      assert.equal(reaches(setup.frames.at(-1),lesson.goal),false,id);
      assert.ok(!checkPersonal(views,'U U U U','').plan);
      for(const plan of plans){
        assert.ok(reaches(plan.frames.at(-1),lesson.goal),id);
        if(id==='ROUX-4'){
          for(const [at,goal] of [[3,'left'],[6,'blocks'],[13,'corners']])
            assert.ok(reaches(plan.frames[at],goal),id+' / '+goal);
        }
        for(const view of views){
          const moves=regripExample(plan.moves,view.rotation).join(' ');
          const checked=checkPersonal(views,moves,view.rotation);
          assert.ok(checked.plan,id+' / '+moves+' / '+checked.error);
        }
      }
    }
  }
});

import {lessonViewState, NEUTRAL} from '../data/lessons/focus.mjs';
import {applyMove, CENTER_INDICES, CORNER_FACELETS, EDGE_FACELETS} from '../data/solver/core.mjs';

test('Cross and F2L illustrations track pieces through every setup, solution and regrip',()=>{
  const catalog=JSON.parse(read('catalog.json'));
  lessons.indexWorkshop(catalog);
  lessons.indexPairs(catalog,JSON.parse(read('lessons/f2l.json')));
  const rows=catalog.phases.filter(p=>['CROSS','F2L_CASES'].includes(p.id)).flatMap(p=>p.items);
  assert.equal(rows.length,44);
  for(const {lesson,id} of rows){
    const setup=lessons.preparation(lesson);
    const enabled=lesson.family==='F2L'?[CORNER_FACELETS[4],EDGE_FACELETS[8]]:
      lesson.goal==='cross'?EDGE_FACELETS.slice(4,8):lesson.goal==='edge'?[EDGE_FACELETS[5]]:[EDGE_FACELETS[5],EDGE_FACELETS[4]];
    const selected=new Set([...CENTER_INDICES,...enabled.flat()]);
    const expected=setup.frames[0].map((c,i)=>selected.has(i)?c:NEUTRAL);
    function check(plan,mask){
      for(const [i,state] of plan.frames.entries()){
        if(i)mask=applyMove(mask,plan.moves[i-1]);
        assert.deepEqual(lessonViewState(state,lesson),mask,id+' frame '+i);
        assert.ok(state.every(c=>c<6),'mask leaked into the solver');
      }
      return mask;
    }
    const start=check(setup,expected);
    const plans=lessons.lessonPlans(lesson,setup);
    for(const plan of plans)check(plan,start);
    const views=startingViews(setup);
    for(const view of views){
      const rotated=view.rotation?applyMove(start,view.rotation):start;
      if(lesson.family==='CROSS'){
        assert.deepEqual(view.pattern.state,Array.from(rotated));
        if(!view.rotation)assert.deepEqual(lesson.pattern.state,view.pattern.state);
      }else{
        assert.deepEqual(view.pattern.tiles,Array.from(rotated,(v,i)=>v===NEUTRAL||CENTER_INDICES.includes(i)?-1:v));
        assert.match(lessons.diagram(view.pattern),/#747e8a/);
      }
      const raw=regripExample(plans[0].moves,view.rotation).join(' ');
      check(checkPersonal(views,raw,view.rotation).plan,rotated);
    }
    assert.equal(lessonViewState(setup.frames[0],{family:'ROUX'}),setup.frames[0]);
  }
});
