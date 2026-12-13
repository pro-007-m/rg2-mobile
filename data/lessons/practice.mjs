import { diagram, marks } from './oll.mjs';
import { checkPersonal, planKey, startingViews } from './personal.mjs';
import { personalEditor } from './personal-editor.mjs';

export const storageKey = (number,family='OLL') => 'rg2.'+family.toLowerCase()+'.v1.'+number;
export const defaultChoice = (lesson,plans) => (lesson.family??'OLL')==='OLL'?plans[1]:plans[0];
const seconds = ms => (ms/1000).toFixed(3).replace('.',',');
export function stats(times) {
  const values=times.slice().sort((a,b)=>a-b),n=values.length;
  return n ? { best:values[0],median:(values[(n-1)>>1]+values[n>>1])/2 } : {};
}
export function timeInput(value) {
  const text=value.trim().replace(',','.');
  if(!/^\d{1,4}(\.\d{1,3})?$/.test(text))return null;
  const ms=Math.round(Number(text)*1000);
  return ms>0 && ms<3600000 ? ms : null;
}

function read(win,number,family){
  try {
    const raw=win.localStorage.getItem(storageKey(number,family));
    const value=JSON.parse(raw??(family==='OLL'?win.localStorage.getItem('twistforge.oll.v1.'+number):null));
    if(value && value.results && typeof value.results==='object')return value;
  }catch{}
  return {preferred:null,results:{}};
}

export function attachPractice(host,{lesson,plans,setup,signal,select,current,pause,installPersonal,toast}) {
  const doc=host.ownerDocument,win=doc.defaultView;
  const opener=host.closest('.snowflake-preview').querySelector('.oll-practice');
  const family=lesson.family??'OLL';
  const repeat=lesson.goal?'Для каждой попытки заново выполните подготовку на собранном кубе.':{
    COLL:'Перед повтором совмести углы с центрами. Жёлтая грань и первые два слоя должны быть собраны. Переставлять рёбра не нужно.',
    PLL:'Начни с полностью собранного куба. Последний доворот верхней грани входит в замер.',
    F2L:'Для повтора достаточно двух собранных слоёв. Верх может быть любым.',
    OLL:'Для повтора хватит жёлтого верха и двух собранных слоёв. PLL можно пропустить.'
  }[family];
  const data=read(win,lesson.number,family);
  const views=startingViews(setup);
  if(data.personal){
    const restored=checkPersonal(views,data.personal.raw,data.personal.rotation);
    if(restored.plan)installPersonal(restored.plan);
    else toast?.('Личная формула не прошла повторную проверку. Открой «Мои замеры».');
  }
  const dialog=doc.createElement('dialog');
  dialog.className='oll-panel';
  dialog.setAttribute('aria-labelledby','oll-lab-title');
  dialog.innerHTML=`<header><div><div class="eyebrow">${family} ${lesson.number} · Мои замеры</div><h2 id="oll-lab-title"></h2></div>
    <button class="icon-button" data-lab="close" aria-label="Закрыть замеры">×</button></header>
    <div class="lab-choices"></div>
    <div class="lab-body">
      <section>
        <div class="lab-setup">${diagram(lesson.pattern)}
          <div><strong>Общая подготовка</strong>
          <p>Жёлтый сверху, синий спереди. Выполни до старта. ${repeat}</p>
          <button class="lab-formula" data-copy-algorithm="" title="Копировать подготовку"></button></div>
        </div>
        <div class="lab-test">
          <div class="lab-personal-start" hidden></div>
          <div class="lab-hint">Выполни на время</div><div class="lab-solve"></div>
          <output class="lab-clock" aria-label="Время, секунды">0,000</output>
          <button class="action-button lab-start" data-lab="time">Старт</button>
          <p class="lab-help"></p>
        </div>
        <form class="lab-manual"><label>Свой замер, с <input type="text" inputmode="decimal" maxlength="8" placeholder="1,850" required></label>
          <button type="submit" class="action-button">Добавить</button></form>
      </section>
      <section class="lab-notes">
        <h3>Попытки <span class="lab-total"></span></h3>
        <div class="lab-log"></div>
        <h3>Насколько удобно?</h3>
        <div class="lab-rating" role="group" aria-label="Удобство от 1 до 5">${[1,2,3,4,5].map(i=>`<button data-rating="${i}">${i}</button>`).join('')}</div>
        <div class="lab-scale"><span>Неудобно</span><span>Легко</span></div>
        <label>Мои заметки<textarea rows="3" maxlength="600" placeholder="Каким пальцем начать, где теряю время…"></textarea></label>
        <button class="action-button lab-primary" data-lab="choose"></button>
        <p class="lab-status" role="status"></p>
      </section>
    </div>`;
  host.append(dialog);
  const $=s=>dialog.querySelector(s);
  $('#oll-lab-title').textContent=lesson.name;
  $('.lab-formula').dataset.copyAlgorithm=setup.moves.join(' ');
  $('.lab-formula').textContent=setup.moves.map(marks).join(' ');
  const clock=$('.lab-clock'),manual=$('input'),note=$('textarea'),help=$('.lab-help');
  let active,started=null,armed=false,frame=0;
  const record=plan=>data.results[planKey(plan)]??={times:[],rating:0,note:''};
  const save=()=>{
    try {
      win.localStorage.setItem(storageKey(lesson.number,family),JSON.stringify(data));
      $('.lab-status').textContent='Сохранено на этом устройстве';
      return true;
    } catch {
      $('.lab-status').textContent='Не удалось сохранить данные на диске';
      return false;
    }
  };
  function updateChoice(){
    for(const plan of plans) {
      host.querySelector(`[data-plan="${plan.key}"]`).classList.toggle('is-preferred',data.preferred===planKey(plan));
    }
    const selected=data.preferred===planKey(active);
    $('[data-lab=choose]').textContent=selected?'Вернуть стандартный выбор':'Сделать основным';
    $('[data-lab=choose]').setAttribute('aria-pressed',String(selected));
  }
  function compare(){
    $('.lab-choices').innerHTML=plans.map(plan=>{
      const {times,rating}=record(plan),{median,best}=stats(times);
      return `<button data-measure="${plan.key}" aria-pressed="${plan===active}">
        <strong>${plan.title}${data.preferred===planKey(plan)?' · ✓':''}</strong>
        <span>${times.length?'Медиана '+seconds(median)+' с':'Нет замеров'}</span>
        <small>${times.length?'Лучшее '+seconds(best)+' · ':''}${rating?'Удобство '+rating+'/5':'Без оценки'}</small></button>`;
    }).join('');
    const {times,rating}=record(active);
    $('.lab-total').textContent=times.length;
    $('.lab-log').innerHTML=times.length?times.map((ms,i)=>`<button data-remove="${i}" title="Удалить попытку ${i+1}">${seconds(ms)} <span>×</span></button>`).reverse().join(''):'Сделай 3–5 попыток для сравнения.';
    for(const b of dialog.querySelectorAll('[data-rating]'))b.setAttribute('aria-pressed',String(+b.dataset.rating===rating));
    updateChoice();
  }
  function reset(){
    win.cancelAnimationFrame(frame);started=null;armed=false;
    dialog.classList.remove('timing');
    $('.lab-edit').disabled=false;
    $('.lab-start').textContent='Старт';
    help.textContent=win.RG2Mobile?'Нажмите «Старт», затем «Стоп», когда закончите сборку.':'Зажми и отпусти пробел для старта. Нажми ещё раз для остановки. Esc отменяет попытку.';
    for(const c of dialog.querySelectorAll('[data-measure], [data-rating], [data-remove], input, textarea, [type=submit], [data-lab=choose]'))c.disabled=false;
  }
  function show(plan){
    active=plan;
    $('.lab-status').textContent='';
    reset();
    manual.value='';manual.setCustomValidity('');
    note.value=record(active).note;
    const grip=$('.lab-personal-start');
    grip.hidden=!plan.view;
    grip.innerHTML=plan.view?diagram(plan.view.pattern)+`<span>${plan.view.instruction}</span>`:'';
    $('.lab-solve').textContent=plan.moves.map(marks).join(' ');
    clock.textContent=seconds(record(active).times.at(-1)??0);
    compare();
  }
  function draw(){
    clock.textContent=seconds(Math.max(0,win.performance.now()-started));
    frame=win.requestAnimationFrame(draw);
  }
  function start(){
    armed=false;
    started=win.performance.now();
    dialog.classList.add('timing');
    $('.lab-edit').disabled=true;
    $('.lab-start').textContent='Стоп';
    help.textContent=win.RG2Mobile?'Нажмите «Стоп», чтобы сохранить время.':'Пробел — стоп. Esc — отменить.';
    for(const c of dialog.querySelectorAll('[data-measure], [data-rating], [data-remove], input, textarea, [type=submit], [data-lab=choose]'))c.disabled=true;
    draw();
  }
  function add(ms){
    reset();
    if(ms<=0 || ms>=3600000){help.textContent='Проверь время и повтори замер.';return;}
    clock.textContent=seconds(ms);
    record(active).times.push(ms);
    save();compare();
  }
  function stop(){add(Math.round(win.performance.now()-started));}
  function cancel(){
    reset();
    clock.textContent=seconds(record(active).times.at(-1)??0);
    help.textContent=win.RG2Mobile?'Попытка отменена. Для повтора нажмите «Старт».':'Попытка отменена. Чтобы начать снова, зажми и отпусти пробел.';
  }
  const opts={signal};
  const getPersonal=()=>plans.find(p=>p.key==='personal');
  const editor=personalEditor(dialog,{views,signal,getPersonal,example:plans[0].moves,commit:plan=>{
    const old=getPersonal(),previous=data.personal,preferred=data.preferred;
    data.personal=plan?.source??null;
    if(old && preferred===planKey(old))data.preferred=plan?planKey(plan):null;
    if(!save()){data.personal=previous;data.preferred=preferred;return false;}
    installPersonal(plan);
    const next=plan??plans.find(p=>planKey(p)===data.preferred)??defaultChoice(lesson,plans);
    select(next);show(next);
    if(plan)toast?.('Личный алгоритм сохранён');
    return true;
  }});
  opener.addEventListener('click',()=>{
    pause();show(current());dialog.showModal();$('.lab-start').focus();
  },opts);
  dialog.addEventListener('close',reset,opts);
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    const {lab,measure,rating,remove}=button.dataset;
    if(lab==='close'){reset();dialog.close();return;}
    if(lab==='time'){started===null?start():stop();return;}
    if(started!==null)return;
    if(measure)show(plans.find(p=>p.key===measure));
    if(rating){
      const value=record(active);
      value.rating=value.rating===+rating?0:+rating;save();compare();
    }
    if(remove!==undefined){
      record(active).times.splice(+remove,1);save();show(active);
    }
    if(lab==='choose'){
      const old=data.preferred;
      data.preferred=old===planKey(active)?null:planKey(active);
      if(!save()){data.preferred=old;return;}
      select(data.preferred?active:defaultChoice(lesson,plans));
      compare();
      $('.lab-status').textContent=data.preferred?'Урок будет открываться с выбранной формулой.':`При открытии снова выбран вариант «${defaultChoice(lesson,plans).title}».`;
    }
  },opts);
  note.addEventListener('input',()=>{record(active).note=note.value;save();},opts);
  manual.addEventListener('input',()=>manual.setCustomValidity(''),opts);
  $('.lab-manual').addEventListener('submit',event=>{
    event.preventDefault();
    if(started!==null)return;
    const ms=timeInput(manual.value);
    if(!ms){manual.setCustomValidity('Введи секунды, например 1,850.');manual.reportValidity();return;}
    add(ms);manual.value='';$('.lab-start').focus();
  },opts);
  win.addEventListener('keydown',event=>{
    if(!dialog.open)return;
    event.stopPropagation();
    if(event.key==='Escape'){
      event.preventDefault();
      if(editor.editing())editor.close();
      else if(started!==null || armed)cancel();else dialog.close();
      return;
    }
    if(editor.editing())return;
    if(event.code!=='Space'||event.altKey||event.ctrlKey||event.metaKey)return;
    if(started===null && /INPUT|TEXTAREA/.test(event.target.tagName))return;
    event.preventDefault();
    if(event.repeat)return;
    if(started!==null){stop();return;}
    armed=true;
    help.textContent='Готово. Отпусти пробел, чтобы начать.';
    clock.textContent='0,000';
  },{signal,capture:true});
  win.addEventListener('keyup',event=>{
    if(!dialog.open || editor.editing() || event.code!=='Space' || !armed)return;
    event.preventDefault();event.stopPropagation();start();
  },{signal,capture:true});
  win.addEventListener('blur',()=>{if(started!==null || armed)cancel();},opts);
  signal.addEventListener('abort',()=>{reset();dialog.remove();},{once:true});
  active=plans[0];updateChoice();
  return data;
}
