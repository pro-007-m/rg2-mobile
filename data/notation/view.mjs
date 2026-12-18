import {cubeScene} from './cube.mjs';
import {polyScene} from './poly.mjs';
import {shapeScene} from './shapes.mjs';
import {camera,paintModel} from './draw.mjs';

export function sceneFor(id,move) {
  if(/^BASIC_[345]X/.test(id))return cubeScene(id,move);
  if(id.startsWith('BASIC_PYRAMINX')||id==='BASIC_SQUARE')return polyScene(id,move);
  return shapeScene(id,move);
}
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
const smooth=t=>t*t*(3-2*t);
const count=n=>String(n).padStart(2,'0');
const expand='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>';

export function mount(host,{group,title,esc,icon,copyText,image}) {
  const events=new AbortController(),on=(target,event,fn,opts={})=>target.addEventListener(event,fn,{...opts,signal:events.signal});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const items=group.items.map(({move,description})=>{
    const scene=sceneFor(group.id,move);
    return {scene,move,description:scene.description||description,copy:scene.token||move};
  });
  const grid=host.querySelector('.notation-grid');
  grid.innerHTML=items.map(({move,description,copy},i)=>`
    <article class="notation-card">
      <button type="button" class="nt-open" aria-label="${esc(move+' · '+description)}" aria-haspopup="dialog">
        <span class="notation-diagram">
          <span class="notation-number">${count(i+1)}</span>${expand}
          <canvas width="1" height="1" aria-hidden="true"></canvas>
        </span>
        <span class="nt-caption"><code>${esc(move)}</code><span>${esc(description)}</span></span>
      </button>
      <button type="button" class="icon-button nt-copy" data-copy-algorithm="${esc(copy)}" data-copy-label="Обозначение скопировано" aria-label="Копировать ${esc(copy)}" title="Копировать обозначение">${icon('copy')}</button>
    </article>`).join('');
  const cards=[...grid.querySelectorAll('.nt-open')];
  let preview=null,modal=null,disposed=false;
  const painters=new Map();
  function previewPaint(i,progress=0) {
    if(!painters.has(i))painters.set(i,paintModel(cards[i].querySelector('canvas'),items[i].scene,image,true));
    painters.get(i)(progress,undefined,progress===0);
  }
  function stopPreview(i) {
    if(!preview || (i!==undefined&&i!==preview.i))return;
    cancelAnimationFrame(preview.raf);
    const old=preview.i;preview=null;
    cards[old].removeAttribute('data-playing');
    if(!disposed)previewPaint(old);
  }
  function startPreview(i) {
    if(preview?.i===i||modal||document.hidden||reduced.matches)return;
    stopPreview();
    const run=preview={i,start:performance.now()};
    cards[i].dataset.playing='true';
    function tick(now){
      if(preview!==run)return;
      const t=(now-run.start)%1850;
      previewPaint(i,smooth(clamp((t-110)/1020,0,1)));
      run.raf=requestAnimationFrame(tick);
    }
    run.raf=requestAnimationFrame(tick);
  }
  const visible=new Set();
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const i=+entry.target.dataset.preview;
      if(entry.isIntersecting){visible.add(i);if(preview?.i!==i)previewPaint(i);}
      else{
        visible.delete(i);stopPreview(i);
        // Release off-screen bitmaps on phones, especially in the 57-tile group.
        if(painters.delete(i)){
          const bitmap=cards[i].querySelector('canvas');
          bitmap.width=bitmap.height=1;
        }
      }
    }
  },{rootMargin:'140px'});
  const resize=new ResizeObserver(()=>{for(const i of visible)if(preview?.i!==i)previewPaint(i);});
  resize.observe(grid);
  cards.forEach((card,i)=>{
    card.dataset.preview=i;observer.observe(card);
    on(card,'pointerenter',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')startPreview(i);});
    on(card,'pointerleave',()=>stopPreview(i));
    on(card,'focus',()=>{if(card.matches(':focus-visible'))startPreview(i);});
    on(card,'blur',()=>stopPreview(i));
    on(card,'click',()=>open(i));
  });
  on(document,'visibilitychange',()=>{if(document.hidden){stopPreview();modal?.pause();}});
  on(window,'blur',()=>stopPreview());
  on(reduced,'change',()=>{if(reduced.matches){stopPreview();modal?.pause();}});

  function open(first) {
    stopPreview();
    if(modal)return;
    const dialog=document.createElement('dialog');
    dialog.className='nt-dialog';dialog.setAttribute('aria-labelledby','nt-title');
    dialog.innerHTML=`
      <header><span class="nt-context">${esc(title)}</span><span class="nt-index"></span>
        <button type="button" class="nt-x icon-button" aria-label="Закрыть" title="Закрыть · Esc" autofocus>${icon('close')}</button>
      </header>
      <section class="nt-body">
        <div class="nt-heading" aria-live="polite">
          <h2 id="nt-title"></h2>
          <button type="button" class="nt-copy-main icon-button" aria-label="Копировать обозначение" title="Копировать обозначение">${icon('copy')}</button>
          <p></p>
        </div>
        <div class="nt-scene">
          <canvas width="1" height="1" tabindex="0" role="img" aria-label="Модель. Вращайте перетаскиванием, меняйте масштаб колесом или двумя пальцами."></canvas>
          <button class="nt-prev icon-button" title="Предыдущий ход · ←" aria-label="Предыдущий ход">${icon('back')}</button>
          <button class="nt-next icon-button" title="Следующий ход · →" aria-label="Следующий ход">${icon('forward')}</button>
        </div>
        <p class="nt-tip">${matchMedia('(pointer:coarse)').matches?'Вращайте одним пальцем, масштабируйте двумя':'Перетаскивайте модель для обзора · Колесо меняет масштаб'}</p>
      </section>
      <footer>
        <input type="range" min="0" max="1000" value="0" aria-label="Положение хода" class="nt-progress">
        <div class="nt-controls">
          <button type="button" class="nt-reset">К началу</button>
          <button type="button" class="nt-play">Пуск</button>
          <select class="nt-rate" aria-label="Скорость хода">
            <option value=".25">0,25×</option><option value=".5">0,5×</option>
            <option value="1" selected>1×</option><option value="2">2×</option>
          </select>
          <button type="button" class="nt-camera">Сбросить вид</button>
        </div>
      </footer>`;
    host.append(dialog);
    const $=s=>dialog.querySelector(s),canvas=$('canvas'),slider=$('.nt-progress'),play=$('.nt-play'),rate=$('.nt-rate');
    let index=first,view,paint,raf=null,position=0,last=0;
    const touch=new Map(),session=new AbortController();
    const bind=(el,type,fn,opts={})=>el.addEventListener(type,fn,{...opts,signal:session.signal});
    const draw=()=>{paint(position,view);slider.value=Math.round(position*1000);};
    const pause=()=>{
      if(raf!==null)cancelAnimationFrame(raf);
      raf=null;play.textContent=position>=1?'Повторить':position===0?'Пуск':'Продолжить';
    };
    function tick(now){
      position=clamp(position+(now-last)*Number(rate.value)/1350,0,1);last=now;
      draw();
      if(position>=1)pause();else raf=requestAnimationFrame(tick);
    }
    function toggle(){
      if(raf!==null){pause();return;}
      if(position>=1)position=0;
      last=performance.now();play.textContent='Пауза';raf=requestAnimationFrame(tick);
    }
    function select(i){
      index=(i+items.length)%items.length;
      const {move,description,scene}=items[index];
      position=0;pause();touch.clear();
      $('.nt-index').textContent=count(index+1)+' / '+count(items.length);
      $('.nt-copy-main').innerHTML=icon('copy');$('#nt-title').textContent=move;$('.nt-heading p').textContent=description;
      view=camera(scene);paint=paintModel(canvas,scene,image);draw();
      if(!reduced.matches)toggle();
    }
    const size=new ResizeObserver(()=>{if(dialog.open)draw();});
    function close(){
      if(!modal)return;
      pause();size.disconnect();session.abort();
      if(dialog.open)dialog.close();
      dialog.remove();modal=null;
      if(!disposed)cards[first].focus({preventScroll:true});
    }
    modal={close,pause};
    bind(dialog,'close',close);
    bind($('.nt-x'),'click',close);
    bind($('.nt-copy-main'),'click',async()=>{
      const current=index;
      const copied=await copyText(items[index].copy,'Обозначение скопировано');
      if(index===current) $('.nt-copy-main').innerHTML=icon(copied?'check':'copy');
    });
    bind($('.nt-prev'),'click',()=>select(index-1));
    bind($('.nt-next'),'click',()=>select(index+1));
    bind(play,'click',toggle);
    bind($('.nt-reset'),'click',()=>{position=0;pause();draw();});
    bind($('.nt-camera'),'click',()=>{view=camera(items[index].scene);draw();});
    bind(slider,'input',()=>{position=Number(slider.value)/1000;pause();draw();});
    const zoom=factor=>{view.zoom=clamp(view.zoom*factor,.48,2.4);draw();};
    const span=()=>{const [a,b]=touch.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));};
    bind(canvas,'pointerdown',e=>{
      if(e.button!==0||touch.size>=2)return;
      canvas.setPointerCapture(e.pointerId);touch.set(e.pointerId,{x:e.clientX,y:e.clientY});
    });
    bind(canvas,'pointermove',e=>{
      const prev=touch.get(e.pointerId);if(!prev)return;
      const distance=touch.size===2?span():0;
      touch.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(distance){zoom(span()/distance);return;}
      view.yaw-=(e.clientX-prev.x)*.011;
      view.pitch=clamp(view.pitch+(e.clientY-prev.y)*.011,-1.56,1.56);draw();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])bind(canvas,type,e=>touch.delete(e.pointerId));
    bind(canvas,'wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0012));},{passive:false});
    bind(document,'keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}
      if(e.altKey||e.ctrlKey||e.metaKey||e.target===rate||e.target===slider)return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();select(index+(e.key==='ArrowRight'?1:-1));}
      if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle();}
      if(e.key==='/')e.stopPropagation();
    },{capture:true});
    dialog.showModal();select(index);size.observe(canvas);
  }
  return ()=>{disposed=true;events.abort();observer.disconnect();resize.disconnect();stopPreview();modal?.close();painters.clear();};
}
