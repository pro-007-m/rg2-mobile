import {createPuzzleRenderer} from '../puzzles/renderer.mjs';
import {parseAlg,applyAlg,applyMove,invertAlg,invertMove,solvedState} from '../puzzles/core.mjs';
import {masked,colors} from './art.mjs';

export function player(n,host,options={}){
  const moves=parseAlg(options.algorithm||'',n),total=moves.length;
  const controller=new AbortController(),{signal}=controller;
  let initial=Uint8Array.from(options.state||solvedState(n)),state=initial.slice(),visible=masked(n,initial,options.mask);
  // Solver stages have already been replayed by the worker. Reuse their final
  // state for direct jumps, unless a mask must be followed sticker by sticker.
  let end=options.verifiedEnd?.length===initial.length&&(!options.mask||options.mask==='all')
    ?Uint8Array.from(options.verifiedEnd):null;
  let index=0,all=false,playing=false,task=null,renderer,down;
  const root=document.createElement('div');
  root.className='four-view';
  root.innerHTML=`<div class="fv-moves" ${!total||options.hideMoves?'hidden':''}></div>
    <div class="fv-canvas"></div><div class="fv-controls">
    <button data-fv="camera" title="Вернуть исходный ракурс">Ракурс</button>
    ${options.mask&&options.mask!=='all'?'<button data-fv="colors" aria-pressed="false">Все цвета</button>':''}
    ${total?`<button data-fv="reset">Сначала</button>
    <div class="fv-group"><button data-fv="prev" aria-label="Ход назад">←</button><button data-fv="play">Пуск</button>
    <button data-fv="next" aria-label="Ход вперёд">→</button></div>
    <span class="fv-count"></span><select aria-label="Скорость ходов">${[.25,.5,.75,1,1.5,2,3].map(x=>`<option value="${x}" ${x===1?'selected':''}>${x}×</option>`).join('')}</select>`:''}</div>`;
  host.replaceChildren(root);
  const $=sel=>root.querySelector(sel),area=$('.fv-canvas'),strip=$('.fv-moves'),button=id=>$(`[data-fv="${id}"]`);
  try{
    renderer=createPuzzleRenderer(area,{size:n,orbitOnly:true});
  }catch(e){
    area.replaceChildren();area.classList.add('fv-flat');button('camera').hidden=true;
    const offsets=[[1,0],[2,1],[1,1],[1,2],[0,1],[3,1]];
    area.style.gridTemplateColumns=`repeat(${4*n},1fr)`;
    area.style.gridTemplateRows=`repeat(${3*n},1fr)`;
    for(let i=0;i<6*n*n;i++){
      const [x,y]=offsets[Math.floor(i/(n*n))],tile=document.createElement(options.onSticker?'button':'span');
      tile.style.gridArea=`${y*n+1+Math.floor(i/n)%n} / ${x*n+1+i%n}`;
      if(options.onSticker){tile.onclick=()=>options.onSticker(i);tile.setAttribute('aria-label','Наклейка '+(i+1));}
      area.append(tile);
    }
  }
  if(options.onSticker&&renderer){
    const c=renderer.canvas;
    c.addEventListener('pointerdown',e=>{down=e.isPrimary?[e.clientX,e.clientY]:null;},{signal});
    c.addEventListener('pointercancel',()=>down=null,{signal});
    c.addEventListener('pointerup',e=>{
      if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>7)return;
      const hit=renderer.hitTest(e);down=null;if(hit)options.onSticker(hit.index);
    },{signal});
  }
  function draw(){
    const view=all?state:visible;
    if(renderer)renderer.setState(view);
    else view.forEach((v,i)=>area.children[i].style.background=colors[v]||colors[6]);
  }
  function update(){
    if(!total||signal.aborted)return;
    button('prev').disabled=!index;
    button('next').disabled=index===total;
    button('play').textContent=playing?'Пауза':index===total?'Ещё раз':'Пуск';
    $('.fv-count').textContent=index+' / '+total;
    if(!options.hideMoves){
      const offset=Math.max(0,index-18);
      strip.replaceChildren(...moves.slice(offset,index+24).map((move,k)=>{
        const btn=document.createElement('button');btn.dataset.seek=offset+k+1;
        btn.textContent=move.token;btn.className=offset+k===index?'fv-current':offset+k<index?'fv-done':'';
        return btn;
      }));
      const current=$('.fv-current')||strip.lastElementChild;
      if(current)strip.scrollLeft=current.offsetLeft-strip.clientWidth*.4;
    }
  }
  function notify(){options.onChange?.({index,total,state:state.slice()});}
  function pause(){playing=false;task?.abort();task=null;update();}
  function advance(move,dir){
    state=Uint8Array.from(applyMove(state,n,move));
    visible=Uint8Array.from(applyMove(visible,n,move));index+=dir;
  }
  function seek(target){
    if(signal.aborted||!Number.isInteger(target))return;
    pause();target=Math.max(0,Math.min(target,total));
    if(target<Math.abs(target-index)){state=initial.slice();visible=masked(n,state,options.mask);index=0;}
    if(end&&total-target<Math.abs(target-index)){state=end.slice();visible=state;index=total;}
    if(target!==index){
      // Compose the entire interval once. The mask belongs to the original
      // stickers and must travel with them in both directions.
      const interval=target<index?invertAlg(moves.slice(target,index),n):moves.slice(index,target);
      if(!options.mask||options.mask==='all'){
        state=Uint8Array.from(applyAlg(state,n,interval));visible=state;
      }else{
        const labels=Uint32Array.from({length:state.length},(_,i)=>i);
        const perm=applyAlg(labels,n,interval);
        state=Uint8Array.from(perm,i=>state[i]);
        visible=Uint8Array.from(perm,i=>visible[i]);
      }
      index=target;
    }
    draw();update();notify();
  }
  async function step(dir=1,loop=false){
    if(signal.aborted||task||index+dir<0||index+dir>total)return;
    const move=dir===1?moves[index]:invertMove(moves[index-1],n),turn=new AbortController();
    task=turn;const duration=540/Number($('select').value);
    try{
      if(renderer)await renderer.playMove(move,{duration,signal:turn.signal});
      else await new Promise(resolve=>setTimeout(resolve,duration));
    }catch(error){if(!turn.signal.aborted){pause();draw();}return;}
    if(turn.signal.aborted||signal.aborted)return;
    task=null;advance(move,dir);if(index===total)playing=false;
    draw();update();notify();if(loop&&playing)step(1,true);
  }
  function play(){if(!total||signal.aborted)return;if(index===total)seek(0);pause();playing=true;update();step(1,true);}
  const actions={camera:()=>renderer?.resetCamera(),colors:()=>{pause();all=!all;button('colors').setAttribute('aria-pressed',String(all));draw();},
    reset:()=>seek(0),prev:()=>{pause();step(-1);},next:()=>{pause();step(1);},play:()=>playing?pause():play()};
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.seek)seek(Number(b.dataset.seek));else actions[b.dataset.fv]?.();
  },{signal});
  function destroy(){
    if(signal.aborted)return;
    controller.abort();pause();renderer?.dispose();root.remove();
    options.signal?.removeEventListener('abort',destroy);
  }
  options.signal?.addEventListener('abort',destroy,{once:true});
  window.addEventListener('rg2:pause',pause,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();},{signal});
  draw();update();if(options.signal?.aborted)destroy();else if(options.autoplay)play();
  return {destroy,reset:()=>seek(0),pause,play,seek,getState:()=>state.slice(),
    setState(next){end=null;initial=Uint8Array.from(next);state=initial.slice();visible=masked(n,initial,options.mask);index=0;seek(0);}};
}
