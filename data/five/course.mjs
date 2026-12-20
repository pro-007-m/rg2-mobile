import {lessons,caseSetup} from './cases.mjs';
import {player} from './player.mjs';
import {cubeArt,start} from './art.mjs';

export const topics=[
  ['basics','Основы','Найдите неподвижные центры и сравните ходы R, 2R и Rw.'],
  ['beginner','Первая сборка','Пройдите шесть этапов на одном кубе, от первых полос до PLL.'],
  ['centers','Центры','Составьте полосы 1×3 вокруг центральной наклейки и соедините их в квадрат 3×3.'],
  ['edges','Сборка рёбер','Подберите к каждому среднему ребру два крыла того же цвета.'],
  ['parity','Последние рёбра и паритет','Сравните крылья со средними деталями. После полной редукции 5×5 паритета PLL нет.'],
  ['yau','Метод Яу 5','Подготовьте рёбра креста во время сборки центров.'],
  ['hoya','Метод Hoya','Соберите крест, пока два центра ещё допускают свободные срезы.'],
  ['blind','Вслепую · 5BLD','Разберите два вида центров, винги, средние рёбра и углы. Проверьте буквы по памяти.'],
  ['practice','Тренировки','Распознайте случай на 3D-модели или измерьте время на своём кубе.']
];
const phaseId='BEGIN_5X5';
const byGroup=group=>lessons.filter(l=>l.group===group);
const artwork=(lesson,n=0)=>{
  const item=lesson?.cases[n];
  return cubeArt(start(item?caseSetup(item):''),item?.mask);
};
const lessonCount=n=>n+' '+(n%100>=11&&n%100<=14?'уроков':n%10===1?'урок':n%10>1&&n%10<5?'урока':'уроков');

export async function mount(host,options){
  const {phase,item,signal,navigate,openItem,esc,icon,favorites,source,phases}=options;
  const group=phase.id==='BLIND_5X5'?'blind':source?.replace(/^five-/,'');
  const hub=()=>navigate({type:'phase',id:phaseId});
  function topic(id){
    if(id==='blind')navigate({type:'phase',id:'BLIND_5X5'});
    else navigate({type:'phase',id:phaseId,source:'five-'+id});
  }
  const virtual=(scramble='')=>navigate({type:'tool',id:'virtual-puzzles',kind:'cube',size:5,source:'five',scramble});
  const solve=(method='reduction',scramble='')=>navigate({type:'tool',id:'solver',size:5,source:method,scramble});
  const star=id=>`<button class="card-favorite" data-favorite="${esc(id)}" aria-pressed="${favorites.has(id)}" aria-label="Избранное">${icon('star')}</button>`;
  const ctx={...options,player,virtual,solve,topic,star,hub,topics,artwork};
  if(group==='blind'){
    const blind=await import('./blind.mjs');
    if(signal.aborted)return;
    const cleanup=await blind.mount(host,{...ctx,index:item?item.index:-1,back:hub,open:i=>i<0?topic('blind'):openItem('BLIND_5X5-'+i)});
    if(typeof cleanup==='function'){if(signal.aborted)cleanup();else signal.addEventListener('abort',cleanup,{once:true});}
    return;
  }
  host.className='four-course five-course';
  const record=lessons.find(l=>l.id===item?.id);
  if(record){
    const {lessonPage}=await import('./lesson.mjs');
    if(!signal.aborted)lessonPage(host,ctx,record);
    return;
  }
  if(group==='example'){
    const {example}=await import('./example.mjs');
    if(!signal.aborted)example(host,ctx);
    return;
  }
  if(group==='practice'){
    const {practice}=await import('./practice.mjs');
    if(!signal.aborted)practice(host,ctx);
    return;
  }
  const current=topics.find(t=>t[0]===group);
  const items=current?byGroup(group):topics;
  const last=lessons.find(l=>l.id===localStorage.getItem('twistforge.five.last'));
  const [id,title,description]=current||['main','Кубик 5×5','Соберите шесть центров 3×3. Соедините каждое ребро из трёх деталей, затем завершите сборку как на 3×3.'];
  const first=current?items[0]:last||byGroup('beginner')[0];
  const method=['yau','hoya'].includes(id)?id:'reduction';
  const next=topics[topics.indexOf(current)+1];
  host.innerHTML=`<div class="fc-top"><button class="back-link" data-up>${icon('back')} ${current?'Кубик 5×5':'Большие кубы'}</button>${current?'':star('BIG_MAIN-2')}</div>
    <header class="fc-hero"><div><div class="eyebrow">${current?'Кубик 5×5':'Школа TwistForge'}</div>
    <h1>${esc(title)}</h1><p>${esc(description)}</p>
    <div class="fc-actions"><button class="fc-primary" data-open-item="${first.id}">${!current&&last?'Продолжить · '+esc(last.title):current?'Начать раздел':'Первая сборка'}</button>
    ${id==='beginner'?'<button data-topic="example">Пример за 6 этапов</button>':''}
    <button data-solve>Пошаговое решение</button><button data-virtual>Виртуальный 5×5</button></div></div>
    ${current?artwork(first):cubeArt(start("Rw U2 Rw' U2"))}</header>
    <div class="fc-grid">${items.map((entry,i)=>{
      const [key,name,text]=current?[entry.id,entry.title,entry.summary]:entry;
      const list=current?[]:byGroup(key);
      const picture=current?artwork(entry):key==='blind'?`<img src="${esc(window.TwistForgeArt.cover('BLIND_5X5'))}" alt="">`:
        key==='practice'?artwork(byGroup('parity').at(-1)):artwork(list[0]);
      const count=key==='blind'?phases.get('BLIND_5X5').items.length:list.length;
      return `<article class="fc-tile"><button ${current?'data-open-item':'data-topic'}="${key}">
        ${picture}<span><small>${String(i+1).padStart(2,'0')}${count?' · '+lessonCount(count):''}</small>
        <b>${esc(name)}</b><span>${esc(text)}</span></span></button>${current?star(key):key==='blind'?star('FIVE_BLIND'):''}</article>`;
    }).join('')}</div>
    ${current?`<div class="fc-actions fc-end"><button data-topic="practice">Перейти к тренировке</button>
    <button data-topic="${next[0]}">Дальше · ${esc(next[1])} →</button></div>`:''}`;
  host.querySelector('[data-up]').onclick=current?hub:()=>navigate({type:'phase',id:'BIG_MAIN'});
  host.querySelector('[data-solve]').onclick=()=>solve(method);
  host.querySelector('[data-virtual]').onclick=()=>virtual();
  for(const b of host.querySelectorAll('[data-topic]'))b.onclick=()=>topic(b.dataset.topic);
}
