import {home,turn,normalize} from './engine.mjs';
import {plan2,scramble,setupForPlan} from './plan.mjs';
import {mountSolution} from './solution.mjs';
import {methodNames} from './syllabus.mjs';
import {firstScramble} from './illustrations.mjs';
import {COLORS} from './player-scene.mjs';
import {diagram} from './player.mjs';
import {openScanner} from '../solver/scanner.mjs';
import {validate2} from '../puzzles/solver-two.mjs';

const names=['Белый','Красный','Зелёный','Жёлтый','Оранжевый','Синий'];
const faces=['Верх','Правая','Перед','Низ','Левая','Задняя'];
const key='rg2.pocket.solver.v1';
const empty=()=>Array(24).fill(-1);
function restore(){
  let data;
  try{data=JSON.parse(localStorage.getItem(key));}catch{}
  const colors=data?.colors;
  return {
    colors:Array.isArray(colors)&&colors.length===24&&colors.every(n=>Number.isInteger(n)&&n>=-1&&n<6)?colors:empty(),
    mode:data?.mode==='scramble'?'scramble':'colors',
    scramble:typeof data?.scramble==='string'?data.scramble.slice(0,480):'',
    method:Object.hasOwn(methodNames,data?.method)?data.method:'ortega'
  };
}
const methodHints={
  beginner:'Собери первый слой, затем повторяй две базовые формулы для верха.',
  lbl:'Первый слой, ориентация и перестановка верхних углов.',
  ortega:'Сначала две противоположные стороны, затем перестановка обоих слоёв.',
  cll:'Первый слой и одна формула для всего верхнего слоя.',
  eg:'После первой стороны решатель определит, какой случай нужен — CLL, EG-1 или EG-2.'
};

export function mountSolver(host,ctx){
  const {esc,signal,navigate}=ctx;
  const draft=restore(),history=[];
  const $=sel=>host.querySelector(sel);
  const all=sel=>Array.from(host.querySelectorAll(sel));
  let selected=0,revision=0,player;
  host.className='pk-course tf-pocket';
  host.innerHTML=`
    <div class="tf-solve-title"><div><div class="pk-brow">Решатель</div><h1>Кубик 2×2</h1></div>
      <div class="tf-tabs" role="group" aria-label="Способ ввода">
        <button data-mode="colors">По цветам</button><button data-mode="scramble">По скрамблу</button>
      </div>
    </div>
    <div data-input-panel>
      <section class="pk-panel tf-paint" data-color-panel>
        <div class="tf-instructions">
          <button type="button" class="pk-btn pk-primary tf-camera" data-action="scan"><span class="scan-icon" aria-hidden="true"></span>Сканировать куб</button>
          <h2>Или раскрась вручную</h2>
          <p>Выбери цвет и нажми на соответствующие наклейки. Повторное нажатие тем же цветом стирает его.</p>
          <div class="tf-palette" role="group" aria-label="Цвет кисти">
          ${names.map((name,i)=>`<button data-paint="${i}" aria-label="${name}"><i style="background:${COLORS[i]}"></i><span>${name}</span><b></b></button>`).join('')}
          </div>
          <div class="tf-progress"><span data-progress></span><progress max="24" value="0" aria-label="Заполненных наклеек"></progress></div>
          <div class="pk-bar"><button class="pk-btn" data-undo>Отменить ход</button><button class="pk-btn" data-clear>Очистить</button></div>
        </div>
        <div class="tf-map-block">
          <div class="tf-net" aria-label="Развёртка кубика 2×2">
          ${faces.map((name,f)=>`<div class="tf-face" data-side="${'URFDLB'[f]}">
            <b>${name}</b><div>${[0,1,2,3].map(j=>`<button type="button" data-cell="${4*f+j}"></button>`).join('')}</div>
          </div>`).join('')}
          </div>
          <details><summary>Как держать кубик?</summary>
            <p>Выбери переднюю грань и запомни, какая сторона сверху. Перенеси боковые грани, сохраняя верх. Для задней поверни куб вокруг вертикальной оси на пол-оборота.</p>
            <p>Вернись к передней грани. Наклони верх к себе, чтобы увидеть его целиком. Его ближний край — нижний ряд на схеме. Для нижней грани наклони куб от себя. Её ближний край — верхний ряд.</p>
          </details>
        </div>
      </section>
      <section class="pk-panel tf-scramble" data-moves-panel hidden>
        <div class="tf-instructions">
          <button type="button" class="pk-btn tf-camera" data-camera-shortcut><span class="scan-icon" aria-hidden="true"></span>Сканировать куб</button>
          <h2><label for="tf-scramble-input">Введи скрамбл</label></h2>
          <p>Начни с собранного кубика. Белый снизу, синий перед тобой, красный справа.</p>
          <textarea id="tf-scramble-input" data-scramble rows="3" maxlength="480" autocapitalize="characters" spellcheck="false" autocomplete="off" placeholder="Например, R U F2 U′ R2"></textarea>
          <div class="pk-bar"><button class="pk-btn" data-random>Новый скрамбл</button><button class="pk-btn" data-sample>Пример</button><button class="pk-btn" data-copy>Копировать</button></div>
        </div>
        <div class="tf-preview" data-preview></div>
      </section>
      <section class="pk-panel tf-method">
        <label>Метод сборки<select data-method>${Object.entries(methodNames).map(([m,label])=>`<option value="${m}">${label}</option>`).join('')}</select></label>
        <p data-hint></p><button class="pk-btn pk-primary" data-run>Найти решение</button>
        <output role="status" aria-live="polite" data-info></output>
      </section>
    </div>
    <section data-output-panel hidden>
      <div class="tf-result-head"><h2 data-result-title tabindex="-1"></h2>
        <div class="pk-bar"><button class="pk-btn" data-edit>Изменить ввод</button><button class="pk-btn" data-self>Собрать самому на 2×2</button></div></div>
      <div data-solution></div>
    </section>`;
  const input=$('[data-scramble]'),method=$('[data-method]'),run=$('[data-run]'),info=$('[data-info]');
  input.value=draft.scramble;method.value=draft.method;
  function save(){
    try{localStorage.setItem(key,JSON.stringify(draft));}catch{}
  }
  function status(text,error=false){
    info.textContent=text;info.classList.toggle('tf-error',error);
  }
  function renderColors(){
    const counts=names.map((_,c)=>draft.colors.filter(x=>x===c).length);
    const total=counts.reduce((sum,n)=>sum+n,0);
    all('[data-paint]').forEach((btn,i)=>{
      btn.setAttribute('aria-pressed',String(i===selected));
      btn.querySelector('b').textContent=counts[i]+'/4';
    });
    all('[data-cell]').forEach((btn,i)=>{
      const c=draft.colors[i];
      btn.style.background=c<0?'':COLORS[c];
      btn.setAttribute('aria-label',faces[Math.floor(i/4)]+' '+(1+i%4)+' · '+(names[c]||'пусто'));
      btn.classList.toggle('tf-empty',c<0);
    });
    $('progress').value=total;
    $('[data-progress]').textContent=total+' из 24';
    $('[data-undo]').disabled=!history.length;
    $('[data-clear]').disabled=!total;
    run.disabled=total!==24;
    if(total!==24){status('');return;}
    const report=validate2(draft.colors);
    if(!report.valid){
      run.disabled=true;
      status([...new Set(report.errors)].join(' ')+' Проверь, где верх и передняя грань.',true);
    }else status('Раскраска верна. Можно приступать к сборке.');
  }
  function renderScramble(){
    const preview=$('[data-preview]');
    let state,invalid=false;
    try{
      if(draft.scramble.trim())state=turn(home,normalize(draft.scramble));
    }catch{invalid=true;}
    run.disabled=!state;$('[data-copy]').disabled=!state;
    status(invalid?'Проверь запись ходов. Разделяй их пробелами, например R U R′ U′.':'',invalid);
    preview.innerHTML=state?diagram(state,{lower:true,alt:'Положение после скрамбла'})+'<small>После скрамбла · вид сверху</small>':
      '<img alt="Жёлтый сверху, синий спереди, красный справа" src="'+esc(window.TwistForgeArt.tile(window.RG2App.items.get('P2_BASE-0')))+'"><small>Исходный хват</small>';
  }
  function refresh(){
    revision++;
    const paint=draft.mode==='colors';
    for(const b of all('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===draft.mode));
    $('[data-color-panel]').hidden=!paint;$('[data-moves-panel]').hidden=paint;
    $('[data-hint]').textContent=methodHints[draft.method];
    if(paint)renderColors();else renderScramble();
  }
  function changed(){save();refresh();}
  function remember(){history.push(draft.colors.slice());if(history.length>60)history.shift();}
  for(const b of all('[data-mode]'))b.onclick=()=>{
    if(!inputPanel.hidden){draft.mode=b.dataset.mode;changed();}else edit(b.dataset.mode);
  };
  for(const b of all('[data-paint]'))b.onclick=()=>{selected=Number(b.dataset.paint);renderColors();};
  for(const b of all('[data-cell]'))b.onclick=()=>{
    const i=Number(b.dataset.cell);
    const v=draft.colors[i]===selected?-1:selected;
    if(v>=0&&draft.colors.filter(c=>c===v).length===4){
      status('Все четыре наклейки этого цвета уже стоят. Выбери другой цвет или сначала сотри лишнюю наклейку.',true);return;
    }
    remember();draft.colors[i]=v;changed();
  };
  let closeScanner;
  $('[data-camera-shortcut]').onclick=()=>$('[data-action="scan"]').click();
  $('[data-action="scan"]').onclick=()=>{
    if(closeScanner||signal.aborted)return;
    closeScanner=openScanner(COLORS,(colors,solve)=>{
      if(signal.aborted)return;
      remember();
      draft.mode='colors';
      draft.colors=colors;
      changed();
      if(solve)run.click();
    },()=>{closeScanner=null;},validate2);
  };
  signal.addEventListener('abort',()=>closeScanner?.(),{once:true});
  $('[data-undo]').onclick=()=>{if(history.length){draft.colors=history.pop();changed();}};
  $('[data-clear]').onclick=()=>{remember();draft.colors=empty();changed();};
  function updateMoves(v){input.value=v;draft.scramble=v;changed();}
  input.oninput=()=>{draft.scramble=input.value;changed();};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();run.click();}};
  method.onchange=()=>{draft.method=method.value;changed();};
  $('[data-random]').onclick=()=>updateMoves(scramble());
  $('[data-sample]').onclick=()=>updateMoves(firstScramble);
  $('[data-copy]').onclick=()=>ctx.copy(normalize(input.value));
  const inputPanel=$('[data-input-panel]'),outputPanel=$('[data-output-panel]');
  function edit(mode=draft.mode){
    player?.destroy();player=null;
    $('[data-solution]').replaceChildren();inputPanel.hidden=false;outputPanel.hidden=true;
    draft.mode=mode;changed();
    if(mode==='scramble')input.focus({preventScroll:true});
  }
  $('[data-edit]').onclick=()=>edit();
  run.onclick=async()=>{
    if(run.disabled)return;
    const current=++revision;
    run.disabled=true;status('Проверяю этапы…');
    try{
      const typed=draft.mode==='scramble';
      const state=typed?turn(home,normalize(input.value)):Uint32Array.from(draft.colors);
      await new Promise(resolve=>requestAnimationFrame(resolve));
      if(signal.aborted||current!==revision)return;
      const plan=await plan2(state,{method:draft.method,signal});
      if(signal.aborted||current!==revision)return;
      if(!plan.rows.length){status('Куб уже собран.');return;}
      const setup=typed?normalize(input.value):setupForPlan(plan);
      $('[data-self]').onclick=()=>navigate({type:'tool',id:'virtual-puzzles',kind:'cube',size:2,scramble:setup,source:'pocket-'+draft.method});
      const heading=$('[data-result-title]');
      heading.textContent=methodNames[draft.method]+' · '+plan.moves.length+' ход.';
      inputPanel.hidden=true;outputPanel.hidden=false;
      player=mountSolution($('[data-solution]'),plan,ctx);
      heading.focus({preventScroll:true});
      host.closest('#workspace')?.scrollTo(0,0);
    }catch(e){
      if(!signal.aborted&&current===revision){
        inputPanel.hidden=false;outputPanel.hidden=true;status(e.message,true);
      }
    }finally{if(!signal.aborted&&current===revision)run.disabled=false;}
  };
  host.ownerDocument.addEventListener('keydown',e=>{
    if(!player||e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented||!['ArrowRight','ArrowLeft'].includes(e.key))return;
    if(e.target.closest?.('input,textarea,select,dialog,[contenteditable="true"]'))return;
    e.preventDefault();player.seek(player.index+(e.key==='ArrowRight'?1:-1));
  },{signal});
  refresh();
}
