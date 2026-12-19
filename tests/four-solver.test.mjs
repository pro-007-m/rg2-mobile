import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {JSDOM} from 'jsdom';
import {HOME,checkFour,planFour} from '../data/four/solver-engine.mjs';
import {mount} from '../data/four/solver.mjs';
import {player} from '../data/four/player.mjs';
import {isSolved,applyAlg} from '../data/puzzles/core.mjs';
import {extractVirtual3,pllParityAlgorithm} from '../data/puzzles/solver-nxn.mjs';
import {scrambleState} from '../data/puzzles/scramble.mjs';

const alg="Rw U2 F' 2R 2B Lw R' U F2 2L' B2 Rw2 F2 U' 2R2 Fw2 B' Dw Rw' 2F2 U2 L'";
const scrambled=applyAlg(HOME,4,alg);
const centers=(state,face)=>[5,6,9,10].map(i=>state[16*face+i]);
const ready=(state,faces)=>faces.every(f=>new Set(centers(state,f)).size===1);
const replay=(input,steps)=>{
  let state=input;
  for(const step of steps){
    state=applyAlg(state,4,step.moves);
    assert.deepEqual(Uint8Array.from(state),step.state,step.id);
    assert(checkFour(state).valid,step.id);
  }
  return state;
};

test('4×4 · ручной ввод проверяет все наклейки, центры, хиральность крыльев и поворот угла',async()=>{
  for(const state of [HOME,scrambled,applyAlg(scrambled,4,"z x2 y'")])assert(checkFour(state).valid);
  assert(!checkFour(Array(95).fill(0)).valid);
  assert(!checkFour(Array(96).fill(6)).valid);
  const twist=HOME.slice();
  [twist[15],twist[16],twist[35]]=[twist[16],twist[35],twist[15]];
  await assert.rejects(planFour(twist),/разворотов/);
  const mirror=HOME.slice();
  [mirror[13],mirror[33]]=[mirror[33],mirror[13]];
  assert.match(checkFour(mirror).message,/половинки/);
  assert.equal(checkFour(mirror).indices.length,4);
  const wrongCenter=HOME.slice();
  [wrongCenter[6],wrongCenter[33]]=[wrongCenter[33],wrongCenter[6]];
  assert.match(checkFour(wrongCenter).message,/центральных/);
  assert.deepEqual(await planFour(HOME),[]);
  await assert.rejects(planFour(scrambled,{method:'bad'}),/метод/);
});

test('4×4 · редукция, Яу и Hoya сохраняют реальные контрольные состояния по каждому цвету креста',async()=>{
  let seed=127;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const method of ['reduction','hoya','yau']){
    for(let crossColor=0;crossColor<6;crossColor++){
      const input=scrambleState(4,{length:40,rng}).state;
      const steps=await planFour(input,{method,crossColor}),state=replay(input,steps);
      assert.equal(state[53],crossColor);
      assert(extractVirtual3(state,4).readyFor3);
      if(method==='yau'||method==='hoya'){
        const step=steps.find(s=>s.id===(method==='yau'?'yau-three':'hoya-cross'));
        assert.ok(step);
        assert(ready(step.state,method==='yau'?[3,0]:[3,4,1,5]));
        for(const offset of method==='yau'?[4,7,8,11,13,14]:[1,2,4,7,8,11,13,14]){
          assert.equal(step.state[48+offset],crossColor);
        }
        for(const f of method==='yau'?[1,4,5]:[1,4,5,2]){
          for(const j of [13,14])assert.equal(step.state[f*16+j],state[f*16+5]);
        }
      }
    }
  }
  const plan=await planFour(scrambled,{method:'constructive'});
  assert(isSolved(replay(scrambled,plan),4));
});

test('4×4 · одиночный и двойной паритеты допустимы, исправляются перед CFOP',async()=>{
  const oll="2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2";
  const pll=pllParityAlgorithm(4).join(' ');
  for(const [moves,expected] of [[oll,['oll-parity']],[pll,['pll-parity']],[oll+' '+pll,['oll-parity','pll-parity']]]){
    const input=applyAlg(HOME,4,moves);
    assert(checkFour(input).valid);
    const plan=await planFour(input,{crossColor:3});
    assert.deepEqual(plan.map(s=>s.id),expected);
    assert(extractVirtual3(replay(input,plan),4).readyFor3);
  }
});

test('4×4 · ввод и правка, план Яу, выбор CFOP до полной сборки',async t=>{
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
  await import('../data/four/solver-worker.mjs');
  const reduction=self.onmessage;
  await import('../data/solver/worker.mjs');
  const cfop=self.onmessage;
  expose('Worker',class{
    constructor(url){this.handler=url.pathname.endsWith('/four/solver-worker.mjs')?reduction:cfop;}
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
  let view;
  const cleanup=await mount(tool,{method:'yau',scramble:alg,player:(host,opts)=>view=player(host,opts)});
  assert.deepEqual(view.getState(),Uint8Array.from(scrambled));
  button('paint').click();
  assert(button('solve').disabled);
  button('transfer').click();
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
  button('finish').click();assert(isSolved(view.getState(),4));
  button('edit').click();
  assert.deepEqual(view.getState(),Uint8Array.from(scrambled));
  button('scramble').click();
  const field=query('textarea');
  field.value='Rw 5R';
  field.dispatchEvent(new window.Event('input'));
  assert(button('solve').disabled);
  button('random').click();
  assert(!button('solve').disabled);
  assert.deepEqual(view.getState(),Uint8Array.from(applyAlg(HOME,4,field.value)));
  cleanup();
});
