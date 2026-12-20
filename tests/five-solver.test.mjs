import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {JSDOM} from 'jsdom';
import {HOME,checkFive,planFive} from '../data/five/solver-engine.mjs';
import {mount} from '../data/five/solver.mjs';
import {player} from '../data/five/player.mjs';
import {isSolved,applyAlg} from '../data/puzzles/core.mjs';
import {extractVirtual3} from '../data/puzzles/solver-nxn.mjs';
import {scrambleState} from '../data/puzzles/scramble.mjs';

const alg="Rw U2 F' 2R 2B Lw R' U F2 2L' B2 Rw2 F2 U' 2R2 Fw2 B' Dw Rw' 2F2 U2 L'";
const scrambled=applyAlg(HOME,5,alg);
const center=(state,face)=>[6,7,8,11,12,13,16,17,18].map(i=>state[25*face+i]);
function replay(input,steps){
  let state=input;
  for(const step of steps){
    state=applyAlg(state,5,step.moves);
    assert.deepEqual(Uint8Array.from(state),step.state,step.id);
    assert(checkFive(state).valid,step.id);
  }
  return state;
}
const swap=(a,b)=>{const copy=HOME.slice();[copy[a],copy[b]]=[copy[b],copy[a]];return copy;};

test('5×5 · ввод проверяет неподвижные центры, оба типа подвижных центров, винги, миджи и углы',async()=>{
  for(const state of [HOME,scrambled,applyAlg(scrambled,5,"3R z 4Uw x2 y'")])assert(checkFive(state).valid);
  assert(!checkFive(Array(149).fill(0)).valid);
  assert(!checkFive(Array(150).fill(6)).valid);
  assert.match(checkFive(swap(12,37)).message,/неподвижных/);
  assert.match(checkFive(swap(6,32)).message,/X-центра/);
  assert.match(checkFive(swap(7,26)).message,/Т-центра/);
  assert.match(checkFive(swap(21,51)).message,/винга/);
  assert.match(checkFive(swap(22,52)).message,/средн/);
  assert.match(checkFive(swap(27,52)).message,/Чётности/);
  const twist=HOME.slice();
  [twist[24],twist[25],twist[54]]=[twist[25],twist[54],twist[24]];
  await assert.rejects(planFive(twist),/разворотов/);
  assert.deepEqual(await planFive(HOME),[]);
  await assert.rejects(planFive(scrambled,{method:'bad'}),/метод/);
  await assert.rejects(planFive(scrambled,{crossColor:6}),/цвет/);
});

test('5×5 · случайные позиции с любым цветом креста, проверка метода, пропуск готовых этапов',async()=>{
  let seed=127;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const method of ['reduction','hoya','yau']){
    for(let crossColor=0;crossColor<6;crossColor++){
      const input=scrambleState(5,{length:60,rng}).state;
      const steps=await planFive(input,{method,crossColor}),state=replay(input,steps);
      assert.equal(state[87],crossColor);
      assert(extractVirtual3(state,5).readyFor3);
      if(method==='yau'||method==='hoya'){
        const step=steps.find(s=>s.id===(method==='yau'?'yau-three':'hoya-cross'));
        assert.ok(step);
        for(const face of method==='yau'?[3,0]:[3,4,1,5])assert.equal(new Set(center(step.state,face)).size,1);
        for(const offset of method==='yau'?[5,9,10,14,15,19,21,22,23]:[1,2,3,5,9,10,14,15,19,21,22,23]){
          assert.equal(step.state[75+offset],crossColor);
        }
        for(const f of method==='yau'?[1,4,5]:[1,4,5,2]){
          for(const j of [21,22,23])assert.equal(step.state[f*25+j],state[f*25+12]);
        }
      }
    }
  }
  assert(isSolved(replay(scrambled,await planFive(scrambled,{method:'constructive'})),5));
  const project=applyAlg(HOME,5,"U R U' R'");
  assert.deepEqual(await planFive(project,{crossColor:3}),[]);
  const slice=applyAlg(project,5,"2R");
  assert.deepEqual((await planFive(slice,{crossColor:3})).map(s=>s.id),['slice']);
});

test('5×5 · паритет вингов последнего ребра исправляется до CFOP, без PLL-паритета 4×4',async()=>{
  const flip="2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2";
  for(const turn of ['','B','U','F','F2','L','D2','F2 D','x y','z2']){
    const input=applyAlg(HOME,5,flip+' '+turn);
    const plan=await planFive(input,{crossColor:3});
    assert.equal(plan.at(-1).id,'last-edge');
    assert(extractVirtual3(replay(input,plan),5).readyFor3);
  }
});

test('5×5 · ввод и правка, план Яу, выбор CFOP до полной сборки',async t=>{
  const dom=new JSDOM('<div id="tool"></div>');
  const globals={};
  function expose(name,val){
    globals[name]=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value:val,configurable:true,writable:true});
  }
  t.after(()=>{
    dom.window.close();
    for(const [name,value] of Object.entries(globals)){
      if(value)Object.defineProperty(globalThis,name,value);
      else delete globalThis[name];
    }
  });
  const window=dom.window,{document}=window;
  for(const name of ['window','document','AbortController'])expose(name,window[name]);
  window.HTMLCanvasElement.prototype.getContext=()=>null;
  const report=console.error;
  t.mock.method(console,'error',(...args)=>{
    if(!args.join(' ').includes('THREE.WebGLRenderer: Error creating WebGL context.'))report(...args);
  });
  expose('fetch',async url=>new Response(await readFile(url)));
  // Run the two actual worker entry points serially in this test's JS realm.
  expose('self',{});
  await import('../data/five/solver-worker.mjs');
  const reduction=self.onmessage;
  await import('../data/solver/worker.mjs');
  const cfop=self.onmessage;
  expose('Worker',class{
    constructor(url){this.handler=url.pathname.endsWith('/five/solver-worker.mjs')?reduction:cfop;}
    postMessage(data){
      self.postMessage=result=>this.onmessage?.({data:result});
      Promise.resolve().then(()=>this.handler({data})).catch(e=>this.onerror?.({message:e.message,preventDefault(){}}));
    }
    terminate(){}
  });
  const tool=document.getElementById('tool'),query=s=>tool.querySelector(s),button=k=>query('[data-sol="'+k+'"]');
  const wait=async()=>{
    for(let i=0;i<120&&!button('cancel').hidden;i++)await delay(5);
    assert(button('cancel').hidden);
    assert(!query('.four-sol-status.four-sol-error'),query('.four-sol-status').textContent);
  };
  let view,virtualSetup;
  const cleanup=await mount(tool,{method:'yau',scramble:alg,virtual:setup=>virtualSetup=setup,player:(host,opts)=>view=player(host,opts)});
  assert.deepEqual(view.getState(),Uint8Array.from(scrambled));
  button('paint').click();
  assert(button('solve').disabled);
  assert.equal(tool.querySelectorAll('[data-cell]').length,150);
  assert.equal(tool.querySelectorAll('[data-cell]:disabled').length,6);
  assert(query('[data-cell="12"]').disabled);
  button('transfer').click();
  button('practice').click();
  assert.deepEqual(applyAlg(HOME,5,virtualSetup),scrambled);
  button('home').click();
  button('practice').click();await wait();
  assert.deepEqual(Uint8Array.from(applyAlg(HOME,5,virtualSetup)),HOME);
  button('undo').click();
  assert(!button('solve').disabled);
  query('[data-color="6"]').click();query('[data-cell="14"]').click();
  assert(button('solve').disabled);
  button('undo').click();
  assert(!button('solve').disabled);
  button('solve').click();
  await wait();
  assert(query('[data-stage]'));
  let solved=false;
  for(let n=0;n<10;n++){
    if(button('finish')){solved=true;break;}
    button('cfop').click();await wait();
    assert(query('[data-choice="0"]'));
    query('[data-choice="0"]').click();
    if(n===0){
      button('replace').click();
      assert(query('[data-choice]'));
      button('close-choices').click();
      assert(button('replace'));
    }
  }
  assert(solved);
  button('finish').click();assert(isSolved(view.getState(),5));
  button('edit').click();
  assert.deepEqual(view.getState(),Uint8Array.from(scrambled));
  button('scramble').click();
  const field=query('textarea');
  field.value='Rw 6R';
  field.dispatchEvent(new window.Event('input'));
  assert(button('solve').disabled);
  button('random').click();
  assert(!button('solve').disabled);
  assert.deepEqual(view.getState(),Uint8Array.from(applyAlg(HOME,5,field.value)));
  cleanup();
});
