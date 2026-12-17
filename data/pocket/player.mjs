import {parseAlg,getPermutation,validateState} from '../puzzles/core.mjs';
import {COLORS,createScene} from './player-scene.mjs';

const identity=Uint8Array.from({length:24},(_,i)=>i);
const safe=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
const clip=(x,min,max)=>Math.max(min,Math.min(max,x));
const marks=value=>new Set((Array.isArray(value)?value:[value]).filter(i=>Number.isInteger(i)&&i>=0&&i<24));
const visibleColors=(state,mask)=>Array.from(state,(v,i)=>mask&&!mask[i]?6:v);
const color=(state,i)=>COLORS[state[i]]||COLORS[6];

function square(i,x,y,w,h,fill,label,highlight){
  const r=Math.min(w,h)*.135,cx=x+w/2,cy=y+h/2;
  const border=highlight?' stroke="#122136" stroke-width="1.7"':'';
  return `<rect data-sticker="${i}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${border}/>`+
    (highlight?`<rect x="${x+1.6}" y="${y+1.6}" width="${w-3.2}" height="${h-3.2}" rx="${r*.7}" stroke="#fff" stroke-width="1.2" fill="none"/>`:'')+
    (label?`<text x="${cx}" y="${cy}" font-size="${Math.min(w,h)*.55}" fill="${[COLORS[1],COLORS[5]].includes(fill)?'#fff':'#102035'}" text-anchor="middle" dominant-baseline="central" font-weight="700">${safe(label)}</text>`:'');
}

// Top view. Looking down, the left edge of B is at the right of the page.
// The optional outer strips expose the PBL / EG permutation of the lower layer.
export function diagram(state,{mask,highlight,labels,lower=false,alt='Куб 2×2, вид сверху'}={}){
  const paint=visibleColors(state,mask),hot=marks(highlight);
  const cell=(id,x,y,w,h)=>square(id,x,y,w,h,color(paint,id),labels?.[id],hot.has(id));
  let tiles='';
  for(let i=0;i<4;i++)tiles+=cell(i,24+32*(i%2),24+32*Math.floor(i/2),30,30);
  for(let side=0;side<2;side++)for(let row=0;row<(lower?2:1);row++){
    const offset=24+32*side,nearest=13-10*row,far=88+10*row;
    tiles+=cell(21-side+row*2,offset,nearest,30,9);
    tiles+=cell(8+side+row*2,offset,far,30,9);
    tiles+=cell(16+side+row*2,nearest,offset,9,30);
    tiles+=cell(5-side+row*2,far,offset,9,30);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" class="p2-diagram" role="img" aria-label="${safe(alt)}" stroke="none" viewBox="${lower?'0 0 110 110':'10 10 90 90'}">${tiles}</svg>`;
}

function flatNet(ids,colors,labels,hot){
  const coord=[[1,0],[2,1],[1,1],[1,2],[0,1],[3,1]];
  return `<svg viewBox="0 0 276 208" role="img" aria-label="Развёртка куба 2×2" stroke="none">${Array.from(ids,(id,i)=>{
    const [x,y]=coord[Math.floor(i/4)];
    return square(i,4+x*68+i%2*32,4+y*68+Math.floor(i%4/2)*32,30,30,color(colors,id),labels?.[id],hot.has(id));
  }).join('')}</svg>`;
}

export function timeline(moves){
  const frames=[identity.slice()];
  for(const move of moves){
    const previous=frames.at(-1),order=getPermutation(2,move);
    frames.push(Uint8Array.from(order,from=>previous[from]));
  }
  return frames;
}

const button=(key,title,label)=>`<button type="button" class="p2-btn" data-p2="${key}" title="${title}" aria-label="${title}">${label}</button>`;

export function mountPlayer(host,{state,moves='',signal,mask,highlight,labels,onStep,speed=1,showMoves=true}={}){
  validateState(state,2);
  if(mask&&mask.length!==24)throw new TypeError('Для подсветки нужны 24 наклейки.');
  if(signal?.aborted)return null;
  const sequence=parseAlg(moves,2),count=sequence.length;
  const initial=Uint32Array.from(state),frames=timeline(sequence);
  const doc=host.ownerDocument,win=doc.defaultView;
  const lifetime=new win.AbortController();
  const request=win.requestAnimationFrame?.bind(win)??(fn=>win.setTimeout(()=>fn(win.performance.now()),16));
  const cancel=win.cancelAnimationFrame?.bind(win)??win.clearTimeout.bind(win);
  const reduced=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const on=(el,event,handler)=>el?.addEventListener(event,handler,{signal:lifetime.signal});
  const player=doc.createElement('div');player.className='p2-player';
  const $=name=>player.querySelector('[data-p2="'+name+'"]');
  const hasMask=mask&&Array.from(mask).some(v=>!v);
  const showSequence=count&&showMoves;
  const speedOptions=[.25,.5,.75,1,1.5,2,3,4];
  let selectedSpeed=clip(Number(speed)||1,.25,4);
  if(!speedOptions.includes(selectedSpeed))speedOptions.push(selectedSpeed);
  player.innerHTML=`
    ${showSequence?`<div class="p2-moves" data-p2="moves" role="group" aria-label="Ходы, нажмите для перехода">${sequence.map((m,i)=>`<button class="p2-token" type="button" data-index="${i+1}" aria-label="Перейти к ходу ${i+1}, ${safe(m.token)}">${safe(m.token)}</button>`).join('')}</div>`:''}
    <div data-p2="cube" class="p2-stage"></div>
    ${count?`
      <div class="p2-progress">
        <input data-p2="seek" type="range" min="0" max="${count}" value="0" step="1" aria-label="Положение в алгоритме">
        <output data-p2="position"></output>
      </div>
      <div class="p2-controls">
        ${button('start','Начало алгоритма','↤')}
        ${button('back','Предыдущий ход','←')}
        ${button('play','Пуск','Пуск')}
        ${button('next','Следующий ход','→')}
        <select data-p2="speed" class="p2-btn" title="Скорость воспроизведения" aria-label="Скорость воспроизведения">
          ${speedOptions.sort((a,b)=>a-b).map(n=>`<option value="${n}"${n===selectedSpeed?' selected':''}>${String(n).replace('.',',')}×</option>`).join('')}
        </select>
      </div>`:''}
    <div class="p2-extras">
      ${button('view','Вернуть вид','Вернуть вид')}
      ${hasMask?button('colors','Все цвета','Все цвета'):''}
    </div>`;
  host.replaceChildren(player);
  let index=0,scene=null,animated=null,raf=0,playing=false,disposed=false,masked=Boolean(hasMask);
  let hot=marks(highlight),colors=visibleColors(initial,masked?mask:null);
  const actual=()=>Uint32Array.from(frames[index],i=>initial[i]);
  const stage=$('cube');
  function flat(){
    scene?.destroy();scene=null;
    $('view').hidden=true;
    stage.innerHTML=flatNet(frames[index],colors,labels,hot);
  }
  scene=createScene(stage,{ids:frames[0],colors,labels,marked:hot,signal:lifetime.signal,onUnavailable:flat});
  if(!scene)flat();
  const tokens=$('moves')?.children;
  let currentToken=null;
  function paintToken(active){
    if(!tokens)return;
    const token=tokens[active-1]||null;
    if(currentToken===token)return;
    currentToken?.removeAttribute('aria-current');
    currentToken=token;
    if(!token)return;
    token.setAttribute('aria-current','step');
    const strip=$('moves');
    const scroll=token.offsetLeft;
    if(scroll<strip.scrollLeft||scroll+token.offsetWidth>strip.scrollLeft+strip.clientWidth)
      strip.scrollLeft=scroll-(strip.clientWidth-token.offsetWidth)/2;
  }
  function changeLabel(name,text){
    const el=$(name);
    el.textContent=text;el.title=text;el.setAttribute('aria-label',text);
  }
  function updateControls(){
    if(!count)return;
    const at=animated?Math.max(index,animated.to):index;
    paintToken(at);
    changeLabel('play',playing?'Пауза':index===count&&!animated?'Повтор':'Пуск');
    $('back').disabled=index===0&&!animated;
    $('start').disabled=index===0&&!animated;
    $('next').disabled=index===count&&!animated;
    $('seek').value=String(index);
    $('position').textContent=`${at} / ${count}${at?' · '+sequence[at-1].token:''}`;
    $('seek').setAttribute('aria-valuetext',`${index} из ${count}`);
  }
  function paint(){
    if(scene)scene.pose(frames[index]);else flat();
    updateControls();
  }
  function pause(){
    if(disposed)return;
    cancel(raf);raf=0;playing=false;
    if(animated)animated.last=null;
    updateControls();
  }
  function seek(target){
    if(disposed||!Number.isFinite(target))return;
    pause();animated=null;index=clip(Math.round(target),0,count);
    paint();onStep?.(index,actual());
  }
  function startMotion(to){
    const direction=Math.sign(to-index);
    if(!direction||to<0||to>count)return;
    const move=sequence[Math.min(index,to)];
    const duration=reduced?.matches?300:Math.abs(move.turns)===2?780:540;
    animated={move,duration,to,direction,last:null,progress:0};
    updateControls();
    raf=request(tick);
  }
  function tick(now){
    raf=0;
    if(disposed||!animated)return;
    const a=animated;
    if(a.last!==null)a.progress+=Math.min(now-a.last,100)*selectedSpeed/a.duration;
    a.last=now;
    if(a.progress<1){
      const t=a.progress;
      const ease=t*t*(3-2*t);
      if(scene&&!reduced?.matches)scene.pose(frames[index],a.move,a.direction*ease);
      raf=request(tick);
      return;
    }
    index=a.to;animated=null;
    if(index===count)playing=false;
    paint();onStep?.(index,actual());
    if(!disposed&&playing&&!animated&&index<count)startMotion(index+1);
  }
  function play(){
    if(!count||disposed||playing)return;
    cancel(raf);raf=0;
    if(!animated&&index===count)seek(0);
    if(disposed)return;
    playing=true;
    if(animated){
      animated.last=null;updateControls();raf=request(tick);
    }else startMotion(index+1);
  }
  function step(direction){
    if(disposed)return;
    pause();
    if(animated){
      if(direction===animated.direction){raf=request(tick);return;}
      animated=null;paint();return;
    }
    startMotion(index+direction);
  }
  function resetView(){scene?.resetView();}
  function setHighlight(value){
    if(disposed)return;
    hot=new Set([...marks(value)].map(i=>frames[index][i]));
    if(scene)scene.update(colors,hot);else flat();
  }
  function setMask(value){
    if(!hasMask||disposed)return;
    masked=Boolean(value);
    colors=visibleColors(initial,masked?mask:null);
    if(scene)scene.update(colors,hot);else flat();
    changeLabel('colors',masked?'Все цвета':'Только нужные');
  }
  function destroy(){
    if(disposed)return;
    disposed=true;cancel(raf);animated=null;playing=false;
    lifetime.abort();signal?.removeEventListener('abort',destroy);
    scene?.destroy();scene=null;player.remove();
  }
  on($('play'),'click',()=>playing?pause():play());
  on($('start'),'click',()=>seek(0));
  on($('next'),'click',()=>step(1));
  on($('back'),'click',()=>step(-1));
  on($('view'),'click',resetView);
  on($('seek'),'input',e=>seek(Number(e.target.value)));
  on($('speed'),'change',e=>{selectedSpeed=Number(e.target.value);});
  on($('colors'),'click',()=>setMask(!masked));
  on($('moves'),'click',e=>{
    const token=e.target.closest('[data-index]');
    if(token)seek(Number(token.dataset.index));
  });
  on(doc,'visibilitychange',()=>{if(doc.hidden)pause();});
  signal?.addEventListener('abort',destroy,{once:true});
  updateControls();
  return {destroy,play,pause,seek,resetView,setHighlight,setMask,
    get state(){return actual();},get index(){return index;},get playing(){return playing;}};
}
