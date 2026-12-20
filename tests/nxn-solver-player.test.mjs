import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {player} from '../data/large/player.mjs';
import {masked,colors} from '../data/large/art.mjs';
import {solvedState,applyAlg} from '../data/puzzles/core.mjs';

test('Плеер · длинный переход, обратный ход, маска и замена позиции',t=>{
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

  const tool=document.getElementById('tool');
  const n=7,home=solvedState(n),initial=applyAlg(home,n,"U 3L R' 2B");
  const moves=Array.from({length:1205},(_,i)=>['3R','U',"F'",'3Lw','2D','x2',"R2"][i%7]);
  const end=applyAlg(initial,n,moves);
  const mask='centers',start=masked(n,initial,mask);
  const display=player(n,tool,{state:initial,algorithm:moves,mask,verifiedEnd:end});
  const chip=document.createElement('span');
  const rgb=colors.map(hex=>{chip.style.background=hex;return chip.style.backgroundColor;});
  function check(index,showAll=false){
    const real=applyAlg(initial,n,moves.slice(0,index));
    const visible=showAll?real:applyAlg(start,n,moves.slice(0,index));
    assert.deepEqual(display.getState(),Uint8Array.from(real));
    assert.equal(tool.querySelector('.fv-count').textContent,index+' / '+moves.length);
    assert.deepEqual([...tool.querySelector('.fv-flat').children].map(t=>t.style.backgroundColor),Array.from(visible,i=>rgb[i]));
  }
  for(const index of [1205,1203,613,40,0,976]){display.seek(index);check(index);}
  const toggle=tool.querySelector('[data-fv=colors]');
  toggle.click();check(976,true);
  display.seek(807);check(807,true);
  toggle.click();check(807);
  display.reset();check(0);display.destroy();

  const simple=player(n,tool,{state:initial,algorithm:moves,verifiedEnd:end});
  for(const index of [1205,1195,37,1190,0,820]){
    simple.seek(index);
    assert.deepEqual(simple.getState(),Uint8Array.from(applyAlg(initial,n,moves.slice(0,index))));
  }
  simple.setState(home);simple.seek(moves.length);
  assert.deepEqual(simple.getState(),Uint8Array.from(applyAlg(home,n,moves)));
  simple.destroy();
});
