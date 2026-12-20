import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {JSDOM} from 'jsdom';
import {checkNx,planNx} from '../data/nxn/solver-engine.mjs';
import {mount} from '../data/nxn/solver.mjs';
import {player} from '../data/large/player.mjs';
import {solvedState,isSolved,applyAlg} from '../data/puzzles/core.mjs';
import {extractVirtual3,pllParityAlgorithm} from '../data/puzzles/solver-nxn.mjs';
import {scrambleState} from '../data/puzzles/scramble.mjs';

const alg="Rw U2 F' 2R 2B Lw R' U F2 2L' B2 Rw2 F2 U' 2R2 Fw2 B' Dw Rw' 2F2 U2 L'";

function replay(input,n,steps){
  let state=input;
  for(const step of steps){
    state=applyAlg(state,n,step.moves);
    assert.deepEqual(Uint8Array.from(state),step.state,step.id);
    assert(checkNx(state,n).valid,step.id);
  }
  return state;
}
function swapped(n,i,j){
  const state=solvedState(n);
  [state[i],state[j]]=[state[j],state[i]];
  return state;
}
test('6–50 · геометрия обоих семейств, зеркальные центры и ориентации',async()=>{
  for(const size of [6,7,8,9,12,17,49,50]){
    const home=solvedState(size),area=size*size;
    assert(checkNx(home,size).valid);
    assert(checkNx(applyAlg(home,size,alg+' x y2 3R 3L'),size).valid);
    assert.match(checkNx(swapped(size,size+2,area+2*size+1),size).message,/косых/);
    assert.match(checkNx(swapped(size,size+1,area+size+2),size).message,/диагональных/);
    assert.match(checkNx(swapped(size,area-size+1,2*area+1),size).message,/крыла/);
    if(size%2){
      const mid=area>>1;
      assert.match(checkNx(swapped(size,mid,area+mid),size).message,/центров/);
      assert(!checkNx(swapped(size,area-size+(size>>1),2*area+(size>>1)),size).valid);
    }
    const twist=home.slice(),i=area-1,j=area,k=2*area+size-1;
    [twist[i],twist[j],twist[k]]=[twist[j],twist[k],twist[i]];
    assert(!checkNx(twist,size).valid);
    assert.deepEqual(await planNx(home,size),[]);
  }
  await assert.rejects(planNx(solvedState(6),6,{method:'no'}),/метод/);
  await assert.rejects(planNx(solvedState(6),6,{crossColor:6}),/цвет/);
  assert.throws(()=>checkNx([],51),/50/);
});
test('6–11 · редукция, Яу, Hoya, крест всех цветов и резервный метод',async()=>{
  let seed=4973;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const size of [6,7,8,9,10,11]){
    const area=size*size;
    for(const method of ['reduction','yau','hoya']){
      for(let crossColor=0;crossColor<6;crossColor++){
        const input=scrambleState(size,{length:80,rng}).state;
        const plan=await planNx(input,size,{method,crossColor});
        const final=replay(input,size,plan);
        assert(extractVirtual3(final,size).readyFor3);
        assert.equal(final[3*area+size+1],crossColor);
        if(method!=='reduction'){
          const step=plan.find(s=>s.id===(method==='yau'?'yau-three':'hoya-cross'));
          assert.ok(step);
          for(const f of method==='yau'?[3,0]:[3,4,1,5]){
            for(let r=1;r<size-1;r++)for(let c=1;c<size-1;c++)assert.equal(step.state[f*area+r*size+c],final[f*area+size+1]);
          }
          for(let k=1;k<size-1;k++){
            for(const i of [k*size,k*size+size-1,area-size+k])assert.equal(step.state[3*area+i],crossColor);
            if(method==='hoya')assert.equal(step.state[3*area+k],crossColor);
          }
        }
      }
    }
    const input=scrambleState(size,{length:60,rng}).state;
    assert(isSolved(replay(input,size,await planNx(input,size,{method:'constructive'})),size));
  }
});
test('6–9 · одиночный срез, отдельный паритет крыла и два паритета редуцированного куба',async()=>{
  for(const size of [6,7,8,9]){
    const home=solvedState(size);
    const single=applyAlg(home,size,"U R U' R' 3L");
    assert.deepEqual((await planNx(single,size,{crossColor:3})).map(s=>s.id),['slice']);
    const flip="2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2";
    const input=applyAlg(home,size,flip+" x' U");
    const steps=await planNx(input,size,{crossColor:3});
    assert(steps.some(s=>s.id==='last-edge-2'));
    assert(extractVirtual3(replay(input,size,steps),size).readyFor3);
    if(size%2)continue;
    const block=flip.replace(/2([RL])/g,'2-'+(size>>1)+'$1w');
    for(const [alg,id] of [[block,'oll-parity'],[pllParityAlgorithm(size),'pll-parity']]){
      const state=applyAlg(home,size,alg);
      const plan=await planNx(state,size,{crossColor:3});
      assert(plan.some(s=>s.id===id));
      assert(extractVirtual3(replay(state,size,plan),size).readyFor3);
    }
  }
});
test('6×6 и 7×7 · ввод и правка, план Яу, выбор CFOP до полной сборки',async t=>{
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
  await import('../data/nxn/solver-worker.mjs');
  const reduction=self.onmessage;
  await import('../data/solver/worker.mjs');
  const cfop=self.onmessage;
  expose('Worker',class{
    constructor(url){this.handler=url.pathname.endsWith('/nxn/solver-worker.mjs')?reduction:cfop;}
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
  for(const size of [6,7]){
  const HOME=Uint8Array.from(solvedState(size)),scrambled=applyAlg(HOME,size,alg);
  let view,virtualSetup,virtualState;
  const cleanup=await mount(tool,{size,method:'yau',scramble:alg,virtual:(setup,state)=>{virtualSetup=setup;virtualState=state;},player:(host,opts)=>view=player(size,host,opts)});
  assert.deepEqual(view.getState(),Uint8Array.from(scrambled));
  button('paint').click();
  assert(button('solve').disabled);
  assert.equal(tool.querySelectorAll('[data-cell]').length,6*size*size);
  assert.equal(tool.querySelectorAll('[data-cell]:disabled').length,size%2?6:0);
  if(size===7)assert(query('[data-cell="24"]').disabled);
  button('transfer').click();
  button('practice').click();
  assert.deepEqual(applyAlg(HOME,size,virtualSetup),scrambled);
  button('home').click();
  button('practice').click();await wait();
  assert.deepEqual(virtualState,HOME);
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
  button('finish').click();assert(isSolved(view.getState(),size));
  button('edit').click();
  assert.deepEqual(view.getState(),Uint8Array.from(scrambled));
  button('scramble').click();
  const field=query('textarea');
  field.value='Rw 8R';
  field.dispatchEvent(new window.Event('input'));
  assert(button('solve').disabled);
  button('random').click();
  assert(!button('solve').disabled);
  assert.deepEqual(view.getState(),Uint8Array.from(applyAlg(HOME,size,field.value)));
  cleanup();
  }
});
