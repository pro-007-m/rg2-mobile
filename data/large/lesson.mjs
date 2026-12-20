import {formatAlg,parseAlg,invertAlg,applyAlg} from '../puzzles/core.mjs';

const names=['Быстрый','Удобный','Баланс'];
export const grips=['','y',"y'",'y2','x',"x'",'x2','z',"z'",'z2','x y','x y2',"x y'","x' y","x' y2","x' y'",'x2 y',"x2 y'",'z y',"z y'","z' y","z' y'",'z y2',"z' y2"];
const join=(...moves)=>moves.filter(Boolean).join(' ');
export function validatePersonal({size,checkCase,caseSetup},item,grip,input){
  const value=formatAlg(input.trim().replace(/[’′]/g,"'"),size);
  if(!value||parseAlg(value,size).length>150)throw Error('Введите от 1 до 150 ходов.');
  const aligned=join(grip,value,formatAlg(invertAlg(grip,size),size));
  if(!checkCase(item,caseSetup(item),aligned))throw Error('После этих ходов цель упражнения не достигнута. Проверьте хват и формулу.');
  return value;
}

export function lessonPage(kit,host,ctx,lesson){
  const {size,lessons,caseSetup,start,masked,bindTimer,readStudy,writeStudy,storage}=kit;
  const dimension=`${size}×${size}`;
  const {signal,player,esc,icon,copy,openItem,topic,virtual,solve,star,toast,topics}=ctx;
  const list=lessons.filter(l=>l.group===lesson.group),position=list.indexOf(lesson),group=topics.find(t=>t[0]===lesson.group);
  const initialCase=Number(ctx.source?.match(/^case-(\d+)$/)?.[1]);
  let current=lesson.cases[initialCase]?initialCase:0,mode='guide',chosen,view,timer;
  localStorage.setItem(storage+'.last',lesson.id);
  const $=sel=>host.querySelector(sel);
  const method=['hoya','yau'].includes(lesson.group)?lesson.group:'reduction';
  const after=topics[topics.indexOf(group)+1];
  function render(){
    timer?.destroy();view?.destroy();
    const item=lesson.cases[current],key=lesson.id+'-'+current,data=readStudy(key);
    const variants=item.algorithms.map((alg,i)=>({name:names[i]||'Вариант '+(i+1),alg,grip:''}));
    if(data.personal)variants.push({name:'Свой',...data.personal});
    const selected=chosen??data.choice??0,variant=variants[selected]||variants[0],setup=caseSetup(item);
    const first=start(setup),preview=join(setup,variant.grip);
    const formula=(label,alg,id)=>`<div class="fc-code"><div><small>${label}</small>
      <code>${esc(alg||'Собранный куб')}</code></div>${alg?`<button data-copy="${id}" aria-label="Скопировать · ${label}">${icon('copy')} Копировать</button>`:''}</div>`;
    host.innerHTML=`<div class="fc-top"><button class="back-link" data-up>${icon('back')} ${esc(group[1])}</button>
      <div class="fc-actions"><button data-prev ${position===0?'disabled':''} aria-label="Предыдущий урок">←</button>
        <span>${position+1} / ${list.length}</span><button data-next aria-label="Следующий урок">→</button>${star(lesson.id)}</div></div>
      <header class="fc-heading"><div class="eyebrow">${dimension} · ${esc(group[1])}</div><h1>${esc(lesson.title)}</h1><p>${esc(lesson.goal)}</p></header>
      ${kit.picker?.(lesson,current,esc)||(lesson.cases.length>1||lesson.group==='beginner'?`<div class="fc-actions fc-case">${lesson.group==='beginner'?'<button class="fc-primary" data-example>Вся сборка за 6 этапов</button>':''}${lesson.cases.length===1?'':lesson.cases.map((c,i)=>`<button data-case="${i}" aria-pressed="${i===current}">${esc(c.title)}</button>`).join('')}</div>`:'')}
      <div class="fc-pair">
        <section class="fc-page fc-media"><div data-player></div>
          <div class="fc-actions"><button data-virtual>Повторить на кубе</button><button data-solve>В решатель ${dimension}</button></div>
        </section>
        <div class="fc-column"><section class="fc-page">
        <div class="fc-actions fc-tabs"><button data-mode="guide" aria-pressed="${mode==='guide'}">Разбор</button><button data-mode="stats" aria-pressed="${mode==='stats'}">Мои замеры</button></div>
        <h2>${esc(item.title)}</h2>${kit.recognition?.(lesson,item)||''}<p>${esc(item.recognize)}</p>
        <div class="fc-actions fc-variants">${variants.map((v,i)=>`<button data-variant="${i}" aria-pressed="${v===variant}">${data.choice===i?'★ ':''}${esc(v.name)} <span>${parseAlg(v.alg,size).length}</span></button>`).join('')}</div>
        ${item.algorithms.length>1?'<small>Число рядом с вариантом показывает длину записи. Сравните скорость в «Моих замерах».</small>':''}
        ${formula('Смоделировать · белая сверху, зелёная спереди',setup,'setup')}
        ${variant.grip?formula('Повернуть куб перед выполнением',variant.grip,'grip'):''}
        ${formula('Выполнить · '+variant.name,variant.alg,'alg')}
        <div class="fc-actions"><button data-pin>${data.choice===selected?'Снять выбор':'★ Сделать основным'}</button>
          <button data-demo>Показать установку</button></div>
        </section>
        ${mode==='guide'?`<section class="fc-page"><h2>Порядок действий</h2><ol>${lesson.steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
        <p class="fc-callout"><strong>Проверка</strong> ${esc(lesson.check)}</p>${lesson.tip?`<p>${esc(lesson.tip)}</p>`:''}</section>`:`
        <section class="fc-page"><h2>Замеры · ${variant.name}</h2><div data-timer></div></section>
        <section class="fc-page"><h2>Свой алгоритм</h2><p>Выберите хват после установки. На модели будет видно, с какой стороны начинать.</p>
        <label>Начальный хват<select data-grip>${grips.map(g=>`<option value="${esc(g)}" ${(data.personal?.grip||'')===g?'selected':''}>${esc(g||'Как на схеме')}</option>`).join('')}</select></label>
        <label>Ходы<textarea data-alg rows="3" maxlength="1000" placeholder="Rw U2 Rw′ …" spellcheck="false">${esc(data.personal?.alg||'')}</textarea></label>
        <div class="fc-actions"><button data-check class="fc-primary">Проверить и сохранить</button>
        <button data-preview>Показать хват</button>${data.personal?'<button data-remove>Удалить свой</button>':''}</div>
        <p role="status" data-feedback></p></section>`}</div>
      </div><div class="fc-actions fc-end"><button data-next class="fc-primary">Дальше · ${esc(list[position+1]?.title||after[1])} →</button></div>`;
    function model(grip,algorithm,setupOnly=false){
      view?.destroy();
      const state=setupOnly?start(''):Uint8Array.from(applyAlg(first,size,grip));
      const mask=setupOnly||!item.mask||item.mask==='all'?undefined:
        Array.from(applyAlg(masked(first,item.mask),size,grip),v=>v!==6);
      view=player($('[data-player]'),{state,algorithm,mask,signal,autoplay:setupOnly});
    }
    model(variant.grip,variant.alg);
    $('[data-up]').onclick=()=>topic(lesson.group);
    if($('[data-example]'))$('[data-example]').onclick=()=>topic('example');
    $('[data-prev]').onclick=()=>openItem(list[position-1].id);
    for(const b of host.querySelectorAll('[data-next]'))b.onclick=()=>list[position+1]?openItem(list[position+1].id):topic(after[0]);
    const chooseCase=value=>{const i=Number(value);if(!lesson.cases[i])return;current=i;chosen=undefined;render();};
    for(const b of host.querySelectorAll('[data-case]'))b.onclick=()=>chooseCase(b.dataset.case);
    const select=$('[data-case-select]');
    if(select)select.onchange=()=>chooseCase(select.value);
    for(const b of host.querySelectorAll('[data-variant]'))b.onclick=()=>{chosen=Number(b.dataset.variant);render();};
    for(const b of host.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;render();};
    for(const b of host.querySelectorAll('[data-copy]'))b.onclick=()=>copy(({setup,...variant})[b.dataset.copy]);
    $('[data-virtual]').onclick=()=>virtual(preview);
    $('[data-solve]').onclick=()=>solve(method,preview);
    $('[data-pin]').onclick=()=>{const v=readStudy(key);v.choice=v.choice===selected?null:selected;writeStudy(key,v);chosen=selected;render();};
    let demo=false;
    $('[data-demo]').onclick=()=>{
      demo=!demo;model(demo?'':variant.grip,demo?setup:variant.alg,demo);
      $('[data-demo]').textContent=demo?'Вернуться к решению':'Показать установку';
    };
    if(mode==='stats'){
      timer=bindTimer($('[data-timer]'),key,variant,signal);
      const grip=$('[data-grip]'),alg=$('[data-alg]');
      function showGrip(){
        model(grip.value,'');demo=false;$('[data-demo]').textContent='Показать установку';
        $('[data-feedback]').textContent='Модель показывает стартовый хват. Для возврата нажмите на вариант решения.';
        if(host.clientWidth<780)$('[data-player]').scrollIntoView({block:'center'});
      }
      grip.onchange=showGrip;$('[data-preview]').onclick=showGrip;
      $('[data-check]').onclick=()=>{
        try{
          const value=validatePersonal(kit,item,grip.value,alg.value),v=readStudy(key);
          v.personal={grip:grip.value,alg:value};writeStudy(key,v);chosen=item.algorithms.length;
          mode='guide';render();toast(`Проверено на кубе ${dimension}. Свой вариант сохранён.`);
          $('.fc-heading').scrollIntoView({block:'start'});
        }catch(e){$('[data-feedback]').textContent=e.message;}
      };
      if($('[data-remove]'))$('[data-remove]').onclick=()=>{
        const v=readStudy(key);delete v.personal;if(v.choice===item.algorithms.length)v.choice=null;
        writeStudy(key,v);chosen=0;render();
      };
    }
  }
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.defaultPrevented||e.target.closest?.('input, textarea, select, [contenteditable]'))return;
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();$(e.key==='ArrowLeft'?'[data-prev]':'[data-next]').click();}
  },{signal});
  signal.addEventListener('abort',()=>{timer?.destroy();view?.destroy();},{once:true});
  render();
}
