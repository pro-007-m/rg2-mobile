import {makeCases} from './cases.mjs';
import {start,masked,cubeArt} from '../large/art.mjs';
import {player} from '../large/player.mjs';
import {studyFor} from '../large/study.mjs';

export function sections(n){
  const c=n-2,odd=n%2;
  return [
    ['basics','Основы',odd?'Найдите шесть неподвижных центров и середину каждого ребра.':'Задайте цветовую схему без неподвижных центров. Освойте внутренние срезы.'],
    ['beginner','Первая сборка','Пройдите одну позицию от центров до PLL за шесть этапов.'],
    ['centers','Центры',`Соберите полосы 1×${c}, соедините их в квадраты ${c}×${c} и закройте последние два центра.`],
    ['edges','Сборка рёбер',`Соберите крылья попарно${odd?' вокруг средней детали':''}. Разберите первые восемь и последние четыре ребра.`],
    ['parity','Последние рёбра и паритет',odd?'Сравните крылья с серединой ребра. Исправьте перевёрнутые пары до перехода к 3×3.':'Найдите проблемную пару крыльев. Отличите переворот одного ребра от обмена двух рёбер.'],
    ['yau','Метод Яу','Начните крест после двух противоположных центров. Сохраните его рёбра при сборке полос.'],
    ['hoya','Метод Hoya','Соберите четыре центра, подготовьте крест и закончите оставшиеся центры.'],
    ['blind',`Вслепую · ${n}BLD`,'Разделите детали по орбитам. Потренируйте запоминание и проверьте последовательность букв.'],
    ['practice','Тренировки','Узнайте случай по модели или сравните время выполнения на реальном кубе.']
  ];
}
const countText=n=>n+' '+(n%100>=11&&n%100<=14?'уроков':n%10===1?'урок':n%10>1&&n%10<5?'урока':'уроков');
export function courseKit(n){
  const storage='twistforge.nxn.'+n;
  const picker=(lesson,current,esc)=>{
    if(lesson.cases.length<=6)return '';
    const options=lesson.cases.map((c,i)=>`<option value="${i}" ${i===current?'selected':''}>${esc(c.title)}</option>`).join('');
    return `<div class="fc-actions nx-picker">
      <button data-case="${current-1}" ${current?'':'disabled'} aria-label="Предыдущий случай">←</button>
      <select aria-label="Случай · ${current+1} из ${lesson.cases.length}" data-case-select>${options}</select>
      <button data-case="${current+1}" ${current+1===lesson.cases.length?'disabled':''} aria-label="Следующий случай">→</button>
      <small>${current+1} / ${lesson.cases.length}</small></div>`;
  };
  return {size:n,storage,picker,...makeCases(n),start:setup=>start(n,setup),masked:(state,mask)=>masked(n,state,mask),
    ...studyFor(storage+'.study.')};
}
export async function mount(host,options){
  const {phase,item,phases,size:n,signal,esc,icon,favorites,source}=options;
  const dim=`${n}×${n}`,name='Кубик '+dim,topics=sections(n);
  const group=phase.id==='BLIND_NXN'?'blind':source?.replace(/^nxn-/,'');
  const navigate=dest=>options.navigate({...dest,size:n});
  const openItem=id=>navigate({type:'item',id});
  const hub=()=>navigate({type:'phase',id:'BIG_CUBES'});
  const topic=id=>navigate(id==='blind'?{type:'phase',id:'BLIND_NXN'}:{type:'phase',id:'BIG_CUBES',source:'nxn-'+id});
  const virtual=(scramble='')=>navigate({type:'tool',id:'virtual-puzzles',kind:'cube',source:'nxn',scramble});
  const solve=(method='reduction',scramble='')=>navigate({type:'tool',id:'solver',source:method,scramble});
  function star(id){
    const key=n===6?id:`nxn:${n}:${id}`;
    return `<button class="card-favorite" data-favorite="${esc(key)}" aria-pressed="${favorites.has(key)}" aria-label="Избранное">${icon('star')}</button>`;
  }
  const ctx={...options,player:(el,o)=>player(n,el,o),navigate,openItem,virtual,solve,hub,topic,star,topics};
  host.className='four-course nx-course';
  if(group==='blind'){
    const blind=await import('./blind.mjs');
    if(signal.aborted)return;
    const cleanup=await blind.mount(host,{...ctx,index:item?item.index:-1,back:hub,open:i=>i<0?topic('blind'):openItem('BLIND_NXN-'+i)});
    if(typeof cleanup==='function'){if(signal.aborted)cleanup();else signal.addEventListener('abort',cleanup,{once:true});}
    return;
  }
  if(group==='example'||group==='layers'){
    const {example,layers}=await import('./walk.mjs');
    if(!signal.aborted)(group==='example'?example:layers)(host,ctx);
    return;
  }
  const kit=courseKit(n),{lessons,caseSetup}=kit;
  const artwork=(l,i=0)=>{
    const c=l.cases[i];
    return cubeArt(n,kit.start(caseSetup(c)),c.mask,esc(c.title));
  };
  const record=lessons.find(l=>l.id===item?.id);
  if(record){
    const {lessonPage}=await import('../large/lesson.mjs');
    if(!signal.aborted)lessonPage(kit,host,{...ctx,artwork},record);
    return;
  }
  if(group==='practice'){
    const {practice}=await import('../large/practice.mjs');
    if(!signal.aborted)practice(kit,host,{...ctx,artwork});
    return;
  }
  const list=g=>lessons.filter(l=>l.group===g);
  const current=topics.find(t=>t[0]===group);
  const last=lessons.find(l=>l.id===localStorage.getItem(kit.storage+'.last'));
  const [id,title,description]=current||['main',name,n%2?
    `Начните с неподвижных центров. Соберите ${n-2}×${n-2} вокруг каждого из них, затем присоедините крылья к средним рёбрам.`:
    `Выберите первый цвет и соберите шесть центров ${n-2}×${n-2}. Соедините крылья попарно, затем переходите к этапам 3×3.`];
  const entries=current?list(id):topics;
  const first=current?entries[0]:last||list('beginner')[0];
  const next=topics[topics.indexOf(current)+1];
  const family=n%2?'Все нечётные':'Все чётные';
  const orbits=Math.floor(n/2)-1;
  const totals=lessons.reduce((sum,l)=>sum+l.cases.length,0);
  const blindCount=phases.get('BLIND_NXN').items.length;
  host.innerHTML=`<div class="fc-top"><button class="back-link" data-up>${icon('back')} ${current?name:'Большие кубы'}</button>
    ${current?'':star('BIG_MAIN-3')}</div>
    <header class="fc-hero"><div><div class="eyebrow">${current?name:'Школа TwistForge'}</div>
    <h1>${esc(title)}</h1>
    ${current?'':`<div class="nx-meta"><b class="big-family ${n%2?'odd':'even'}">${family}</b><span>${countText(lessons.length+blindCount)} · ${totals} упр.</span></div>`}
    <p>${esc(description)}</p>
    <div class="fc-actions"><button class="fc-primary" data-open-item="${first.id}">${current?'Начать раздел':last?'Продолжить · '+esc(last.title):'Первая сборка'}</button>
    ${id==='beginner'?'<button data-walk>Пример за 6 этапов</button>':''}
    <button data-solve>Пошаговое решение</button><button data-virtual>Виртуальный ${dim}</button></div></div>
    ${current?artwork(first):cubeArt(n,kit.start("2R U2 2R' U2"))}</header>
    ${!current||id==='basics'||id==='edges'?`<button class="nx-map" data-map><span class="nx-layers">${Array.from({length:Math.min(n,10)},(_,i)=>`<i class="${i===1||i===Math.min(n,10)-2?'lit':''}"></i>`).join('')}</span>
    <span><b>Карта срезов</b><span>Орбит крыльев · ${orbits} ${n%2?'· С серединой':'· Без середины'}</span></span>${icon('arrow')}</button>`:''}
    <div class="fc-grid">${entries.map((entry,i)=>{
      const [key,label,copy]=current?[entry.id,entry.title,entry.summary]:entry;
      const rows=current?[]:list(key);
      const picture=current?artwork(entry):key==='blind'?`<div class="nx-covered">${cubeArt(n,kit.start(''))}<span>${n}BLD</span></div>`:
        key==='practice'?artwork(list('parity').at(-1)):artwork(rows[0]);
      const count=key==='blind'?blindCount:rows.length;
      return `<article class="fc-tile"><button ${current?'data-open-item':'data-topic'}="${key}">
        ${picture}<span><small>${String(i+1).padStart(2,'0')}${count?' · '+countText(count):''}</small>
        <b>${esc(label)}</b><span>${esc(copy)}</span></span></button>${current?star(key):key==='blind'?star('NX_BLIND'):''}</article>`;
    }).join('')}</div>
    ${current?`<div class="fc-actions fc-end"><button data-topic="practice">Перейти к тренировке</button><button data-topic="${next[0]}">Дальше · ${esc(next[1])} →</button></div>`:''}`;
  const $=q=>host.querySelector(q);
  $('[data-up]').onclick=current?hub:()=>options.navigate({type:'phase',id:'BIG_MAIN'});
  $('[data-solve]').onclick=()=>solve(['yau','hoya'].includes(id)?id:'reduction');
  $('[data-virtual]').onclick=()=>virtual();
  if($('[data-walk]'))$('[data-walk]').onclick=()=>topic('example');
  if($('[data-map]'))$('[data-map]').onclick=()=>topic('layers');
  for(const b of host.querySelectorAll('[data-topic]'))b.onclick=()=>topic(b.dataset.topic);
}
