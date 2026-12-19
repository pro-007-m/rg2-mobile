import {lessons,caseSetup} from './cases.mjs';
import {player} from './player.mjs';
import {cubeArt,start} from './art.mjs';

export const topics=[
  ['basics','Основы','Как устроен 4×4, где проходит срез и что означает Rw.'],
  ['beginner','Первая сборка','Пройдите редукцию от перемешанного куба до последнего слоя.'],
  ['centers','Центры','Составьте полоски 1×2 и соберите шесть квадратов 2×2.'],
  ['edges','Сборка рёбер','Соедините 24 половинки в 12 пар, сохранив центры.'],
  ['parity','Паритеты','Научитесь различать OLL и PLL и исправлять их по отдельности.'],
  ['yau','Метод Яу','Подготовьте три ребра креста после двух центров.'],
  ['hoya','Метод Hoya','Соберите крест после четырёх центров.'],
  ['blind','Вслепую · 4BLD','Центры, винги и углы. Запоминание и проверка по буквам.'],
  ['practice','Тренировки','Узнавайте паритеты, повторяйте формулы и замеряйте время.']
];
const phaseId='BEGIN_4X4';
const byGroup=group=>lessons.filter(l=>l.group===group);
const artwork=(lesson,n=0)=>{
  const item=lesson?.cases[n];
  return cubeArt(start(item?caseSetup(item):''),item?.mask);
};
export async function mount(host,options){
  const {phase,item,signal,navigate,openItem,esc,icon,favorites,source}=options;
  const group=phase.id==='YAU_4X4'?'yau':phase.id==='BLIND_4X4'?'blind':source?.replace(/^four-/,'');
  const hub=()=>navigate({type:'phase',id:phaseId});
  function topic(id){
    if(id==='blind'||id==='yau')navigate({type:'phase',id:id.toUpperCase()+'_4X4'});
    else navigate({type:'phase',id:phaseId,source:'four-'+id});
  }
  const virtual=(scramble='')=>navigate({type:'tool',id:'virtual-puzzles',kind:'cube',size:4,source:'four',scramble});
  const solve=(method='reduction',scramble='')=>navigate({type:'tool',id:'solver',size:4,source:method,scramble});
  const star=id=>`<button class="card-favorite" data-favorite="${esc(id)}" aria-pressed="${favorites.has(id)}" aria-label="Избранное">${icon('star')}</button>`;
  const ctx={...options,player,virtual,solve,topic,star,hub,topics,artwork};
  if(group==='blind'){
    const blind=await import('./blind.mjs');
    if(signal.aborted)return;
    const cleanup=await blind.mount(host,{...ctx,index:item?item.index:-1,back:hub,open:i=>i<0?topic('blind'):openItem('BLIND_4X4-'+i)});
    if(typeof cleanup==='function'){if(signal.aborted)cleanup();else signal.addEventListener('abort',cleanup,{once:true});}
    return;
  }
  host.className='four-course';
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
    if(!signal.aborted)practice(host,ctx);return;
  }
  const current=topics.find(t=>t[0]===group);
  const items=current?byGroup(group):topics;
  const last=lessons.find(l=>l.id===localStorage.getItem('twistforge.four.last'));
  const [id,title,description]=current||['main','Кубик 4×4','Соберите центры и рёбра, затем решайте куб как 3×3. Начните с первой сборки или выберите отдельный приём.'];
  const first=current?items[0]:last||byGroup('beginner')[0]||lessons[0];
  const method=['yau','hoya'].includes(id)?id:'reduction';
  host.innerHTML=`<div class="fc-top"><button class="back-link" data-up>${icon('back')} ${current?'Кубик 4×4':'Большие кубы'}</button>${current?'':star('BIG_MAIN-0')}</div>
    <header class="fc-hero"><div><div class="eyebrow">${current?'Кубик 4×4':'Школа TwistForge'}</div>
    <h1>${esc(title)}</h1><p>${esc(description)}</p>
    <div class="fc-actions"><button class="fc-primary" data-open-item="${first.id}">${!current&&last?'Продолжить · '+esc(last.title):current?'Начать раздел':'Первая сборка'}</button>
    ${id==='beginner'?'<button data-topic="example">Пример за 6 этапов</button>':''}
    <button data-solve>Пошаговое решение</button><button data-virtual>Виртуальный 4×4</button></div></div>
    ${current?artwork(first):cubeArt(start('Rw U2 Rw\' U2'))}</header>
    <div class="fc-grid">${items.map((entry,i)=>{
      const [key,name,text]=current?[entry.id,entry.title,entry.summary]:entry;
      const list=current?[]:byGroup(key);
      const picture=current?artwork(entry):key==='blind'?`<img src="${esc(window.TwistForgeArt.cover('BLIND_4X4'))}" alt="">`:
        key==='practice'?artwork(byGroup('parity').at(-1)):artwork(list[0]);
      const count=key==='blind'?6:list.length;
      return `<article class="fc-tile"><button ${current?'data-open-item':'data-topic'}="${key}">
        ${picture}<span><small>${String(i+1).padStart(2,'0')}${count?' · '+count+([' уроков',' урок',' урока',' урока',' урока'][count]||' уроков'):''}</small>
        <b>${esc(name)}</b><span>${esc(text)}</span></span></button>${current?star(key):key==='yau'?star('BIG_MAIN-1'):key==='blind'?star('BIG_MAIN-4'):''}</article>`;
    }).join('')}</div>
    ${current?`<div class="fc-actions fc-end"><button data-topic="practice">Перейти к тренировке</button>
    <button data-topic="${topics[topics.indexOf(current)+1][0]}">Дальше · ${topics[topics.indexOf(current)+1][1]} →</button></div>`:''}`;
  host.querySelector('[data-up]').onclick=current?hub:()=>navigate({type:'phase',id:'BIG_MAIN'});
  host.querySelector('[data-solve]').onclick=()=>solve(method);
  host.querySelector('[data-virtual]').onclick=()=>virtual();
  for(const b of host.querySelectorAll('[data-topic]'))b.onclick=()=>topic(b.dataset.topic);
}
