import {demoCases,firstScramble} from './illustrations.mjs';
import {mountExamples} from './beginner.mjs';
import {mountPlayer,diagram} from './player.mjs';
import {home,turn,grips,maskFor,tokens,inverse,normalize,solved,checkGoal} from './engine.mjs';
import {guide,ordered,methodNames,methodFor,drills} from './syllabus.mjs';
import {readPersonal,mountPersonal} from './personal.mjs';
import {plan2,scramble} from './plan.mjs';
import {mountSolution} from './solution.mjs';
import {lessonKeys} from '../lessons/keys.mjs';

let library;
async function load(){
  const [advanced,basics]=await Promise.all(['advanced','basics'].map(async name=>{
    const response=await fetch(new URL('./'+name+'.json',import.meta.url));
    if(!response.ok)throw Error('Не найдены локальные упражнения.');
    return response.json();
  }));
  const records=[...advanced,...basics];
  return {advanced,records,byId:new Map(records.map(row=>[row.id,row]))};
}
const modeNames=['Быстрый','Удобный','Баланс','Личный','Базовый'];
const task={
  layer:'Снизу белая сторона. В каждом нижнем боковом ряду совпадают оба цвета.',
  face:'Все четыре белые наклейки снизу. Боковые пары пока не важны.',
  oll:'Жёлтый сверху, первый слой остался собранным.',
  orient:'Верх полностью жёлтый, низ полностью белый. Порядок углов пока не важен.',
  solved:'Каждая из шести граней одноцветна.'
};
const help={
  'MAIN_2X2-5':'01', 'MAIN_2X2-0':'02', 'MAIN_2X2-1':'03','MAIN_2X2-2':'04','MAIN_2X2-3':'05','MAIN_2X2-6':'06','MAIN_2X2-4':'07','MAIN_2X2-7':'08'
};
const tags={P2_BASE:'3 урока',BEGIN_2X2:'3 этапа',ADVANCED_2X2:'7 OLL · 2 PLL',ORTEGA:'7 OLL · 8 PBL',CLL:'42 случая',P2_EG:'86 случаев','MAIN_2X2-4':'4 режима',P2_PRACTICE:'4 режима'};
const numbered=n=>String(n).padStart(2,'0');
const key='rg2.pocket.course.v1';
function progress(){try{return JSON.parse(localStorage.getItem(key))||{};}catch{return {};}}
function remember(id,done){
  const before=progress(),marked=new Set(Array.isArray(before.marked)?before.marked:[]);
  if(done!==undefined){if(done)marked.add(id);else marked.delete(id);}
  try{localStorage.setItem(key,JSON.stringify({last:id,marked:[...marked]}));}catch{}
}
const filters=new Map();
const lower=r=>r.family==='PBL'||r.group?.startsWith('EG')||r.goal==='layer'||r.goal==='face';
function preview(row){
  const state=turn(home,row.setup);
  return diagram(state,{mask:maskFor(state,row.goal),lower:lower(row),alt:row.title});
}
function cover(subject,esc){
  const art=window.TwistForgeArt;
  const src=typeof subject==='string'?art?.cover(subject):art?.tile(subject);
  return src?'<img alt="" src="'+esc(src)+'">':diagram(home);
}
function keys(host,ctx,items,variant=()=>{},step=()=>{}){
  const {item,signal,openItem}=ctx;
  const i=items.findIndex(v=>v.id===item.id);
  if(i<0)return;
  function go(dir){if(items[i+dir])openItem(items[i+dir].id);}
  lessonKeys(host.ownerDocument,{signal,navigate:go,step,variant});
  let start;
  host.addEventListener('touchstart',e=>{
    start=e.touches.length===1&&!e.target.closest('button,input,textarea,select,canvas,.p2-stage,.p2-player,details')?e.touches[0]:null;
  },{signal,passive:true});
  host.addEventListener('touchend',e=>{
    const end=e.changedTouches[0];if(!start||!end)return;
    const dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
    if(Math.abs(dx)>68&&Math.abs(dx)>Math.abs(dy)*2)go(dx<0?1:-1);
    start=null;
  },{signal,passive:true});
}
export async function mount(host,ctx){
  const {phase,item,signal,esc,icon,favorites,openItem,navigate,trainerData,toast,copy,phases}=ctx;
  library??=load().catch(error=>{library=null;throw error;});
  const data=await library;
  if(signal.aborted)return;
  const {byId,records,advanced}=data;
  const $=sel=>host.querySelector(sel);
  const html=(selector,s)=>{$(selector).innerHTML=s;};
  const action=(id,label,cls='')=>`<button class="pk-btn ${cls}" data-open-item="${esc(id)}">${esc(label)}</button>`;
  const link=(id,label,cls='')=>`<button class="pk-btn ${cls}" data-route="${esc(JSON.stringify({type:'phase',id}))}">${esc(label)}</button>`;
  const favorite=id=>`<button class="card-favorite pk-star" aria-label="Избранное" data-favorite="${esc(id)}" aria-pressed="${favorites.has(id)}">${icon('star')}</button>`;
  const cube=(setup='',method='ortega')=>navigate({type:'tool',id:'virtual-puzzles',kind:'cube',size:2,scramble:setup,source:'pocket-'+method});
  const list=ordered(phase);
  const parent=Array.from(phases.values()).find(p=>p.pocket&&p.items.some(v=>v.target_phase===phase.id));
  const destination=item?phase:parent;
  const marked=new Set(Array.isArray(progress().marked)?progress().marked:[]);
  const last=window.RG2App.items.get(progress().last);
  const row=byId.get(item?.id),main=phase.id==='MAIN_2X2'&&!item;
  host.className='pk-course';
  if(item)remember(item.id);
  const title=item?.title||phase.title;
  const card=(entry,i)=>{
    const {id,target_phase,title,summary}=entry;
    const art=cover(entry,esc);
    const tag=tags[target_phase||id];
    return `<article class="pk-card${marked.has(id)?' pk-done':''}"><button type="button" class="pk-enter" data-open-item="${esc(id)}">
      <span class="pk-picture">${art}</span><span class="pk-copy"><small>${marked.has(id)?'✓ ':''}${help[id]||numbered(i+1)}${tag?' &nbsp; / &nbsp; '+tag:''}</small>
      <strong>${esc(title)}</strong><span>${esc(summary)}</span></span></button>${favorite(id)}</article>`;
  };
  host.innerHTML=`${destination?link(destination.id,'← '+destination.title,'pk-back'):''}
    <header class="pk-heading ${main?'pk-home':''}"><div>
      <div class="pk-brow">${main?'Школа TwistForge':item?'2×2 &nbsp; / &nbsp; '+esc(phase.title):'Кубик 2×2'}</div>
      <h1>${esc(title)}</h1>${!item?'<p>'+esc(phase.description)+'</p>':''}
      ${main?`<div class="pk-bar">${last?.pocket?action(last.id,'Продолжить · '+last.title,'pk-primary'):action('P2_BASE-0','Начать обучение','pk-primary')}${action('P2_BASE-2','Разобрать скрамбл')}<button class="pk-btn" data-virtual>Виртуальный 2×2</button></div>`:''}
    </div>${main?'<div class="pk-cover">'+cover('MAIN_2X2',esc)+'</div>':item?favorite(item.id):''}</header><div class="pk-body"></div>`;
  $('[data-virtual]')?.addEventListener('click',()=>cube());
  const body=$('.pk-body');
  if(!item){
    const cases=list.filter(i=>byId.has(i.id));
    const grid=cases.length>=6||phase.id==='P2_LBL_PLL';
    const intro=grid?list.filter(i=>!byId.has(i.id)):list;
    const groups=[...new Set(cases.map(i=>byId.get(i.id).family))];
    const filter=filters.get(phase.id)||'Все';
    const extra=phase.id==='P2_EG'?link('CLL','Все четыре пары → CLL'):'';
    const nav=({BEGIN_2X2:'beginner',ADVANCED_2X2:'lbl',ORTEGA:'ortega',P2_EG:'eg',EG1:'eg',EG2:'eg',CLL:'cll'})[phase.id];
    const helpText={
      P2_EG:'Соберите белую сторону и сосчитайте одноцветные пары в нижних боковых рядах. Четыре пары означают CLL, одна — EG-1, ни одной — EG-2.',
      BEGIN_2X2:'Для первого слоя ставьте по одному углу. Затем повторяйте Sune до жёлтой стороны, а для перестановки используйте один и тот же обмен соседей. «Пошаговая сборка» подберёт повороты U.',
      ORTEGA:'Сторона и слой различаются. Для стороны достаточно четырёх белых наклеек снизу, для слоя также нужны одноцветные пары на всех боковых гранях.'
    }[phase.id];
    body.innerHTML=`${helpText?'<p class="pk-note">'+helpText+'</p>':''}
      ${nav?`<div class="pk-bar pk-method">${extra}<button class="pk-btn" data-walk>Пошаговая сборка</button><button class="pk-btn" data-practice>Попробовать на кубе</button></div>`:''}
      ${intro.length?'<div class="pk-grid">'+intro.map(card).join('')+'</div>':''}
      ${grid?`<div class="pk-group"><h2>${cases.length} · Ситуации</h2><span data-counter></span></div>
        ${groups.length>1?`<div class="pk-bar pk-filters">${['Все',...groups].map(g=>`<button class="pk-btn" data-family="${esc(g)}" aria-pressed="${g===filter}">${esc(g)}</button>`).join('')}</div>`:''}
        <div class="pk-tiles">${cases.map((entry,i)=>{
          const r=byId.get(entry.id);
          return `<article class="pk-tile" data-type="${esc(r.family)}"><button data-open-item="${entry.id}"><small>${marked.has(entry.id)?'✓ ':''}${numbered(i+1)}${readPersonal(r).mine?' · Личный':''}</small>${preview(r)}<strong>${esc(r.title)}</strong></button>${favorite(entry.id)}</article>`;
        }).join('')}</div>`:''}`;
    $('[data-walk]')?.addEventListener('click',()=>navigate({type:'item',id:'P2_BASE-2',source:nav}));
    $('[data-practice]')?.addEventListener('click',()=>cube('',nav));
    function select(g){
      filters.set(phase.id,g);let count=0;
      for(const tile of host.querySelectorAll('.pk-tile')){tile.hidden=g!=='Все'&&g!==tile.dataset.type;if(!tile.hidden)count++;}
      for(const btn of host.querySelectorAll('[data-family]'))btn.setAttribute('aria-pressed',String(g===btn.dataset.family));
      $('[data-counter]').textContent='Показано '+count+' из '+cases.length;
    }
    if(grid){
      select(filter);
      host.querySelectorAll('[data-family]').forEach(btn=>btn.onclick=()=>select(btn.dataset.family));
    }
    return;
  }
  const tabs=phase.id==='P2_PRACTICE';
  if(tabs)body.insertAdjacentHTML('beforebegin','<div class="pk-bar pk-tabs">'+list.map(x=>action(x.id,x.title,x.id===item.id?'pk-primary':'')).join('')+'</div>');
  if(item.id==='MAIN_2X2-4'||(tabs&&item.index===3)){
    const {mountBlind}=await import('./blind.mjs');
    if(!signal.aborted){
      const dispose=mountBlind(body,{signal,trainerData,tab:tabs?'recall':undefined,copy,toast});
      if(dispose)signal.addEventListener('abort',dispose,{once:true});
    }
    return;
  }
  if(tabs){
    const {mountTraining}=await import('./training.mjs');
    if(!signal.aborted){
      const dispose=mountTraining(body,{...ctx,records,tab:drills[item.index]});
      if(dispose)signal.addEventListener('abort',dispose,{once:true});
    }
    return;
  }
  const family=filters.get(phase.id);
  const sequence=family&&family!=='Все'&&row?.family===family?list.filter(r=>byId.get(r.id)?.family===family):list;
  const pos=sequence.findIndex(x=>x.id===item.id);
  const mark=()=>marked.has(item.id)?'✓ Пройдено':'Отметить пройденным';
  const after={P2_LBL_OLL:'ADVANCED_2X2-3',P2_ORT_OLL:'ORTEGA-2',P2_BASE:'MAIN_2X2-0',P2_LBL_PLL:'ADVANCED_2X2-4'}[phase.id];
  host.insertAdjacentHTML('beforeend',`<nav class="pk-foot">
    ${pos>0?action(sequence[pos-1].id,'← Назад'):link(phase.id,'К разделу')}
    <button class="pk-btn" data-mark aria-pressed="${marked.has(item.id)}">${mark()}</button>
    ${sequence[pos+1]?action(sequence[pos+1].id,'Далее →','pk-primary'):after?action(after,'Следующий этап →','pk-primary'):link(phase.id,'К списку →')}</nav>`);
  $('[data-mark]').onclick=e=>{
    if(marked.has(item.id))marked.delete(item.id);else marked.add(item.id);
    remember(item.id,marked.has(item.id));e.currentTarget.textContent=mark();e.currentTarget.setAttribute('aria-pressed',String(marked.has(item.id)));
  };
  if(row)return showCase(body,row,{...ctx,cube,sequence,records});
  if(item.id==='P2_BASE-2')return walk(body,{...ctx,cube,advanced,sequence});
  const paragraphs=guide[item.id].slice(1),notation=item.id==='P2_BASE-1';
  const ref=byId.get(demoCases[item.id]);
  body.innerHTML=`<div class="pk-layout"><div class="pk-panel" data-demo></div><div class="pk-panel pk-prose">
    ${paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')}
    ${notation?`<div class="pk-bar">${[...'RUFLDBxyz'].map(c=>`<button class="pk-btn" data-face="${c}">${c}</button>`).join('')}</div>
    <div class="pk-bar">${['Прямой','Обратный','Двойной'].map((t,i)=>`<button class="pk-btn" data-power="${i}">${t}</button>`).join('')}</div><output></output>`:
    '<button class="pk-btn" data-try>Повторить на виртуальном кубе</button>'}</div></div>`;
  let player,face='R',power=0;
  function redraw(){
    player?.destroy();
    const m=face+['',"'",'2'][power];
    player=mountPlayer($('[data-demo]'),{state:ref?turn(home,ref.setup):home,moves:ref?ref.algorithms[0]:notation?m+' '+inverse(m):"y y y y",signal});
    if(notation){
      for(const b of host.querySelectorAll('[data-face]'))b.setAttribute('aria-pressed',String(b.dataset.face===face));
      for(const b of host.querySelectorAll('[data-power]'))b.setAttribute('aria-pressed',String(+b.dataset.power===power));
      $('output').textContent=({R:'Правая',L:'Левая',U:'Верхняя',D:'Нижняя',F:'Передняя',B:'Задняя',x:'Весь куб по R',y:'Весь куб по U',z:'Весь куб по F'})[face]+' · '+m+' и возврат '+inverse(m);
    }
  }
  redraw();keys(host,ctx,sequence,undefined,dir=>player.seek(player.index+dir));
  if(notation)host.querySelectorAll('[data-face],[data-power]').forEach(b=>b.onclick=()=>{
    if(b.dataset.face)face=b.dataset.face;else power=+b.dataset.power;
    redraw();player.play();
  });
  else $('[data-try]').onclick=()=>cube(ref?.setup||'',ref?methodFor(ref.id):'beginner');
}

function showCase(host,row,ctx){
  const {esc,cube,signal,sequence,item}=ctx;
  let mode='learn',selection,player,editor,personal;
  const $=q=>host.querySelector(q);
  const start=turn(home,row.setup);
  const bottom=row.group==='EG1'?'Оставьте совпадающую нижнюю пару сзади. ':row.group==='EG2'?'Снизу нет совпадающих боковых пар. ':'';
  const next=({layer:'Следом ориентируйте жёлтые углы.',face:'Переходите к ориентации жёлтой стороны.',oll:'Осталось проверить перестановку верхних углов.',orient:'Осталось проверить оба слоя.'})[row.goal];
  const gripInfo='На собранном кубе белый снизу, синий спереди, красный справа.';
  host.innerHTML=`<section class="pk-case">
    <div class="pk-start">
      <div><small>Установка из собранного куба</small><code>${esc(row.setup)}</code>
      <span>${gripInfo}</span><strong data-grip></strong></div>
      <div class="pk-bar"><button class="pk-btn" data-setup>Посмотреть</button><button class="pk-btn" data-copy-algorithm="${esc(row.setup)}">Копировать</button></div>
    </div>
    <div class="pk-layout"><div class="pk-left">
      <div class="pk-panel"><div data-player></div><div class="pk-bar pk-under"><button class="pk-btn" data-send>Собрать самому на 2×2</button><button class="pk-btn" data-replay>К решению</button></div></div>
      <div class="pk-note" data-done role="status"></div>
    </div>
    <div class="pk-right">
      <div class="pk-panel pk-identify"><div data-picture></div><div><h2>Как узнать</h2><p>${esc(bottom+row.hint)}</p></div></div>
      <div class="pk-panel pk-stack"><div class="pk-bar"><button class="pk-btn" data-tab="learn">Алгоритмы</button><button class="pk-btn" data-tab="test">Мои замеры</button></div>
      <div class="pk-choices"></div>
      <div data-feedback></div><div data-personal></div></div>
    </div></div>
    <p class="pk-keyhelp">← → &nbsp; Ситуации &nbsp; · &nbsp; ↑ ↓ &nbsp; Варианты &nbsp; · &nbsp; Shift + ← → &nbsp; По ходам</p></section>`;
  let choices=[],grip='';
  function disposeEditor(){editor?.abort();editor=null;}
  const selected=()=>choices.find(x=>x.index===selection);
  function mountDemo(setup=false){
    player?.destroy();
    const state=setup?home:turn(start,grip);
    const moves=setup?row.setup:selected().formula;
    const mask=setup?undefined:maskFor(state,row.goal);
    const n=tokens(moves).length;
    $('[data-grip]').textContent=grip?'После установки поверните весь куб '+grip+' для личного алгоритма.':'';
    const picture=turn(start,grip);
    $('[data-picture]').innerHTML=diagram(picture,{mask:maskFor(picture,row.goal),lower:lower(row)});
    $('[data-replay]').hidden=!setup;
    const text=setup?'Показ установки. В конце получится исходная позиция урока.':task[row.goal||'solved'];
    $('[data-done]').textContent=text;
    player=mountPlayer($('[data-player]'),{state,moves,mask,signal,onStep(i,actual){
      if(i===n&&setup){$('[data-done]').textContent='Позиция готова. Нажмите «К решению», чтобы начать алгоритм.';return;}
      $('[data-done]').textContent=i===n&&checkGoal(actual,row.goal)?'✓ '+task[row.goal||'solved']+(next?' '+next:''):text;
    }});
    if(setup)player.play();
  }
  function select(index){
    disposeEditor();
    personal=readPersonal(row);
    choices=[...row.algorithms.map((formula,i)=>({formula,index:i}))];
    if(personal.mine)choices.push({...personal.mine,index:3});
    if(row.basic&& !row.algorithms.includes(row.basic))choices.push({formula:row.basic,index:4});
    selection=choices.some(v=>v.index===index)?index:choices.find(v=>v.index===personal.preferred)?.index??0;
    grip=selected().grip||'';
    for(const n of host.querySelectorAll('[data-tab]'))n.setAttribute('aria-pressed',String(n.dataset.tab===mode));
    $('.pk-choices').innerHTML=choices.map(({formula,index,grip})=>`
      <div class="pk-choice"><button data-choice="${index}" aria-pressed="${index===selection}">
      <span><b>${modeNames[index]}${index===personal.preferred?' · основной':''}</b><small>${tokens(formula).length} ход.</small></span>
      <code>${grip?esc('('+grip+') '):''}${esc(formula)}</code></button>
      <button class="pk-clip" data-copy-algorithm="${esc([grip,formula].filter(Boolean).join(' '))}" aria-label="Копировать · ${modeNames[index]}">${ctx.icon('copy')}</button></div>`).join('');
    for(const b of host.querySelectorAll('[data-choice]'))b.onclick=()=>select(+b.dataset.choice);
    $('[data-feedback]').innerHTML=mode==='learn'?'<p class="pk-explain">Скорость оценена по движениям. Сравните варианты на своём кубе и добавьте собственный в «Моих замерах».</p>':'';
    $('[data-personal]').replaceChildren();
    mountDemo();
    if(mode==='test'){
      editor=new AbortController();
      const dispose=mountPersonal($('[data-personal]'),{...ctx,record:row,signal:editor.signal,selected:selection,onChange:select});
      if(typeof dispose==='function')editor.signal.addEventListener('abort',dispose,{once:true});
    }
  }
  $('[data-send]').onclick=()=>cube([row.setup,grip].filter(Boolean).join(' '),methodFor(item.id));
  $('[data-setup]').onclick=()=>mountDemo(true);
  $('[data-replay]').onclick=()=>mountDemo();
  host.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{mode=b.dataset.tab;select(selection);});
  signal.addEventListener('abort',disposeEditor,{once:true});
  if(item.id.startsWith('BEGIN_2X2-')){
    const examples=['Как вставить угол · 3 положения белой наклейки','Как переставить углы · 2 случая','Как собрать верх · 7 рисунков'];
    $('.pk-case').insertAdjacentHTML('afterbegin','<details class="pk-panel pk-extra"><summary>'+examples[item.index]+'</summary><div class="pk-ex-content"></div></details>');
    let dispose;
    const details=$('.pk-extra'),slot=$('.pk-ex-content');
    details.ontoggle=()=>{
      dispose?.();slot.replaceChildren();dispose=null;
      if(details.open&&!signal.aborted){
        player?.pause();
        dispose=mountExamples(slot,{id:item.id,records:ctx.records,esc,signal});
      }
    };
  }
  select();
  keys(host,ctx,sequence,dir=>{
    const i=choices.findIndex(v=>v.index===selection);
    select(choices[(i+dir+choices.length)%choices.length].index);
  },dir=>player.seek(player.index+dir));
}

function walk(host,ctx){
  const {signal,cube,advanced,esc}=ctx;
  const $=q=>host.querySelector(q);
  const initial=window.RG2App.state.route.source;
  host.innerHTML=`<section class="pk-panel pk-walk">
    <p>Начните с собранного куба. Белая сторона снизу, синяя спереди, красная справа. Выполните скрамбл, затем пройдите этапы по порядку.</p>
    <label>Метод<select data-method>${Object.entries(methodNames).map(([v,k])=>`<option value="${v}" ${initial===v?'selected':''}>${k}</option>`).join('')}</select></label>
    <label>Скрамбл<input autocomplete="off" spellcheck="false" maxlength="480" value="${esc(firstScramble)}" data-scramble></label>
    <div class="pk-bar"><button class="pk-btn pk-primary" data-run>Разобрать</button><button class="pk-btn" data-random>Другой скрамбл</button>
    <button class="pk-btn" data-copy>Копировать</button><button class="pk-btn" data-self>Собрать самому</button></div>
    <output role="status" data-info></output>
  </section><div data-solution></div>`;
  let player,revision=0;
  function read(){return normalize($('[data-scramble]').value);}
  function error(e){$('[data-info]').textContent=e.message;}
  function invalidate(){
    revision++;player?.destroy();player=null;
    $('[data-solution]').replaceChildren();$('[data-info]').textContent='';
  }
  async function run(){
    invalidate();
    const current=revision;
    const method=$('[data-method]').value;
    try{
      const scramble=read();
      const state=turn(home,scramble);
      if(solved(state)){$('[data-info]').textContent='Куб уже собран. Попробуйте другой скрамбл.';return;}
      $('[data-info]').textContent='Проверяю этапы…';
      await new Promise(resolve=>requestAnimationFrame(resolve));
      if(signal.aborted||revision!==current)return;
      const plan=await plan2(state,{method,signal,records:advanced});
      if(signal.aborted||revision!==current)return;
      $('[data-info]').textContent='Проверено на модели · '+plan.moves.length+' ход. Этапы, которые уже выполнены, пропущены.';
      player=mountSolution($('[data-solution]'),plan,{signal,esc});
    }catch(e){if(!signal.aborted&&revision===current)error(e);}
  }
  $('[data-random]').onclick=()=>{$('[data-scramble]').value=scramble();run();};
  $('[data-scramble]').oninput=invalidate;
  $('[data-scramble]').onkeydown=e=>{if(e.key==='Enter')run();};
  $('[data-method]').onchange=run;
  $('[data-run]').onclick=run;
  $('[data-copy]').onclick=()=>{try{ctx.copy(read());}catch(e){error(e);}};
  $('[data-self]').onclick=()=>{try{cube(read(),$('[data-method]').value);}catch(e){error(e);}};
  keys(host,ctx,ctx.sequence,undefined,dir=>player?.seek(player.index+dir));
  run();
}
