import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import {Vector3} from '../data/solver/vendor/three.module.js';
import {parseAlg,faceletGeometry,applyAlg,solvedState} from '../data/puzzles/core.mjs';
import {diagram,mountPlayer,timeline} from '../data/pocket/player.mjs';
import {cornerPoses} from '../data/pocket/player-scene.mjs';

test('Pocket player keeps all sticker poses consistent with the NxN solver, in both directions',()=>{
  const moves=parseAlg("R U' F2 x L D B2 y2 z' (R' U F)4",2);
  const frames=timeline(moves);
  const check=(q,ids)=>{
    ids.forEach((source,slot)=>{
      const {normal,position}=faceletGeometry(2,source),b=faceletGeometry(2,slot);
      const rotation=q[position[0]*4+position[1]*2+position[2]];
      const target=new Vector3(...normal).applyQuaternion(rotation);
      assert.ok(target.distanceTo(new Vector3(...b.normal))<1e-8);
      const center=new Vector3(...position).addScalar(-.5).applyQuaternion(rotation).addScalar(.5);
      assert.ok(center.distanceTo(new Vector3(...b.position))<1e-8);
    });
  };
  frames.forEach((ids,i)=>{
    check(cornerPoses(ids),ids);
    if(i>0)check(cornerPoses(ids,moves[i-1],-1),frames[i-1]);
    if(i<moves.length)check(cornerPoses(ids,moves[i],1),frames[i+1]);
  });
});

test('Top view has the correct adjacent and outer rows and safely framed text',()=>{
  const labels=Array(24).fill('</text><script>alert()</script>');
  const dom=new JSDOM(diagram(solvedState(2),{lower:true,labels}));
  const cells=Array.from(dom.window.document.querySelectorAll('rect[data-sticker]'));
  assert.equal(cells.length,20);
  assert.equal(dom.window.document.querySelector('script'),null);
  const tile=(x,y)=>Number(cells.find(c=>+c.getAttribute('x')===x&&+c.getAttribute('y')===y).dataset.sticker);
  assert.deepEqual([tile(24,13),tile(56,13),tile(88,24),tile(88,56),tile(24,88),tile(56,88),tile(13,24),tile(13,56)],[21,20,5,4,8,9,16,17]);
  assert.deepEqual([tile(24,3),tile(98,24),tile(24,98),tile(3,24)],[23,7,10,18]);
  dom.window.close();
});

test('Playback, pause, masks, direct seeks and cancellation survive a WebGL fallback',()=>{
  const {window}=new JSDOM('<div></div>'),host=window.document.querySelector('div');
  const lifetime=new AbortController(),steps=[];
  let time=0,id=0;
  const queue=new Map();
  window.requestAnimationFrame=fn=>{queue.set(++id,fn);return id;};
  window.cancelAnimationFrame=key=>queue.delete(key);
  function frames(n){for(let i=0;i<n;i++){
    time+=100;
    const callbacks=[...queue.values()];queue.clear();
    callbacks.forEach(fn=>fn(time));
  }}
  const state=solvedState(2);
  const p=mountPlayer(host,{state,signal:lifetime.signal,moves:"R U F2",mask:Array.from(state,x=>x===1),highlight:2,onStep:i=>steps.push(i)});
  assert.equal(host.querySelectorAll('[fill="#919AA6"]').length,20);
  host.querySelector('[data-p2=colors]').click();
  assert.equal(host.querySelectorAll('[fill="#919AA6"]').length,0);
  p.play();frames(3);p.pause();frames(30);assert.equal(p.index,0);
  p.play();frames(40);assert.deepEqual(steps,[1,2,3]);assert.equal(p.playing,false);
  assert.deepEqual(p.state,applyAlg(state,2,'R U F2'));
  host.querySelector('[data-p2=back]').click();frames(12);assert.equal(p.index,2);
  host.querySelector('[data-index="1"]').click();p.setHighlight(1);
  assert.deepEqual(p.state,applyAlg(state,2,'R'));
  assert.equal(steps.at(-1),1);
  p.play();lifetime.abort();frames(30);
  assert.equal(host.childElementCount,0);assert.equal(queue.size,0);
  const next=mountPlayer(host,{state});
  assert.equal(host.querySelector('[data-p2=play]'),null);
  next.destroy();window.close();
});
