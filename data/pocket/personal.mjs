import {checkPersonal,grips,home,turn,maskFor,normalize} from './engine.mjs';
import {diagram} from './player.mjs';

const names=['Быстрый','Удобный','Баланс','Личный','Базовый'];
const storageKey=record=>'rg2.pocket.personal.v1.'+record.id;
const validTime=ms=>Number.isSafeInteger(ms)&&ms>0&&ms<3600000;
const display=ms=>ms==null?'—':(ms/1000).toFixed(3).replace('.',',');
const gripLabel=g=>g||'Исходный';
const empty=()=>({times:[],rating:0,note:''});
const blank=()=>({mine:null,preferred:0,results:{}});
function plan(record,mine,i){
  if(i===3)return mine;
  if(i===4 && (!record.basic||record.algorithms.includes(record.basic)))return null;
  return {grip:'',formula:i===4?record.basic:record.algorithms[i]};
}
// A formula has its own history even after a personal algorithm is replaced.
// Restoring the same grip and formula restores the previous measurements.
const key=p=>JSON.stringify([p.grip,normalize(p.formula)]);

export function readPersonal(record,win=globalThis.window??globalThis){
  const data=blank();
  try{
    const raw=JSON.parse(win.localStorage.getItem(storageKey(record)));
    if(!raw||typeof raw!=='object')return data;
    if(raw.mine && typeof raw.mine.grip==='string'){
      try{data.mine=checkPersonal(record,raw.mine.formula,raw.mine.grip);}catch{}
    }
    const i=raw.preferred;
    if(Number.isInteger(i)&&i>=0&&i<names.length&&plan(record,data.mine,i)?.formula)data.preferred=i;
    for(const [id,value] of Object.entries(raw.results||{})){
      if(!id.startsWith('[')||!Array.isArray(value?.times))continue;
      data.results[id]={
        times:value.times.filter(validTime),
        note:typeof value.note==='string'?value.note.slice(0,600):'',
        rating:[1,2,3,4,5].includes(value.rating)?value.rating:0,
      };
    }
  }catch{}
  return data;
}

function stats(times){
  const t=times.slice().sort((a,b)=>a-b),n=t.length;
  return {count:n,best:t[0],median:n?(t[(n-1)>>1]+t[n>>1])/2:null};
}
function fromText(raw){
  const text=raw.trim().replace(',','.');
  if(!/^\d{1,4}(?:\.\d{1,3})?$/.test(text))return null;
  const ms=Math.round(Number(text)*1000);
  return validTime(ms)?ms:null;
}

export function mountPersonal(host,{signal,record,selected,onChange,toast}){
  if(signal?.aborted)return ()=>{};
  const doc=host.ownerDocument,win=doc.defaultView;
  const data=readPersonal(record,win);
  const plans=names.map((_,i)=>plan(record,data.mine,i));
  const index=plans[selected]?.formula?Number(selected):0;
  const current=key(plans[index]);
  const result=()=>data.results[current]??=empty();
  const controller=new win.AbortController();
  const on=(el,name,fn,capture=false)=>el.addEventListener(name,fn,{signal:controller.signal,capture});
  const initial=turn(home,record.setup);
  const views=grips.map((g,i)=>{
    const state=turn(initial,g);
    const picture=diagram(state,{mask:maskFor(state,record.goal),lower:true,alt:'Хват '+gripLabel(g)});
    return '<label><input type="radio" name="grip" value="'+i+'"><span>'+picture+'<b>'+gripLabel(g)+'</b></span></label>';
  }).join('');
  const button=(action,title,extra='')=>'<button type="button" data-pm="'+action+'" '+extra+'>'+title+'</button>';
  const root=doc.createElement('div');
  root.className='p2-personal';
  root.innerHTML=`
    <section class="pm-panel">
      <header><h3>Замер на кубе</h3>${button('prefer','')}</header>
      <form class="pm-watch">
        <div class="pm-readout">
          <output aria-label="Время в секундах" aria-live="off">0,000</output>
          ${button('timer','Старт')}${button('cancel','Отмена','hidden')}
        </div>
        <p data-pm="hint"></p>
        <div class="pm-manual">
          <label>Свой замер, с <input type="text" inputmode="decimal" maxlength="8" placeholder="1,850" autocomplete="off"></label>
          <button type="submit">Добавить</button>
        </div>
      </form>
      <p data-pm="status" role="status"></p>
    </section>
    <details class="pm-panel pm-editor">
      <summary>Свой алгоритм <small>${data.mine?'Изменить':'Добавить'}</small></summary>
      <form>
        <p>После общей подготовки выберите хват. Нижний край схемы смотрит на вас. Для смены хвата поверните весь куб вокруг вертикальной оси.</p>
        <div role="radiogroup" aria-label="Хват перед первым ходом" class="pm-grips">${views}</div>
        <label>Ходы после выбора хвата
          <textarea rows="2" maxlength="480" spellcheck="false" autocapitalize="off" placeholder="Введите свою формулу"></textarea>
        </label>
        <p data-pm="verdict" role="status"></p>
        <div class="pm-actions"><button type="submit">Проверить и сохранить</button>
          ${button('forget','Убрать из урока',data.mine?'':'hidden')}</div>
      </form>
    </details>
    <section class="pm-panel pm-stats">
      <h3>Сравнение вариантов</h3>
      <table>
        <thead><tr><th>Вариант</th><th aria-label="Попытки">Раз</th><th>Лучшее</th><th>Медиана</th></tr></thead>
        <tbody></tbody>
      </table>
      <p>Время в секундах. Сравнивайте медианы после нескольких попыток каждого варианта.</p>
      <details class="pm-history"><summary>Попытки · ${names[index]}</summary><div></div></details>
      <div class="pm-rating" role="group" aria-label="Удобство от 1 до 5">
        <span>Удобство</span>${[1,2,3,4,5].map(i=>button('rate',i,'data-score="'+i+'"')).join('')}
      </div>
      <label>Заметка о варианте<textarea maxlength="600" rows="2" placeholder="Где нужна пауза, каким пальцем удобнее начинать…"></textarea></label>
    </section>`;
  host.replaceChildren(root);
  const $=s=>root.querySelector(s);
  const el=key=>$('[data-pm='+key+']');
  const clock=$('output'),manual=$('.pm-manual input'),note=$('.pm-stats textarea');
  const editor=$('.pm-editor'),field=$('.pm-editor textarea');
  const radios=Array.from(root.querySelectorAll('.pm-grips input'));
  note.value=result().note;
  field.value=data.mine?.formula??'';
  radios[grips.indexOf(data.mine?.grip??'')].checked=true;
  const message=(node,text,bad=false)=>{
    node.textContent=text;
    node.classList.toggle('pm-error',bad);
  };
  const status=(text,bad=false)=>message(el('status'),text,bad);
  function save(changes){
    try{
      const updated={...data,...changes};
      win.localStorage.setItem(storageKey(record),JSON.stringify(updated));
      Object.assign(data,updated);
      status('Сохранено на этом устройстве.');
      return true;
    } catch {
      status('Не удалось сохранить данные на устройстве.',true);
      return false;
    }
  }
  function update(patch){
    return save({results:{...data.results,[current]:{...result(),...patch}}});
  }
  let visible=12;
  function refresh(){
    const active=result();
    const isPreferred=data.preferred===index;
    const prefer=el('prefer');
    prefer.textContent=isPreferred?(index===0?'Основной вариант':'Вернуть быстрый'):'Сделать основным';
    prefer.setAttribute('aria-pressed',String(isPreferred));
    prefer.disabled=isPreferred && index===0;
    clock.textContent=display(active.times.at(-1)??0);
    $('tbody').innerHTML=plans.map((p,i)=>{
      if(!p?.formula)return '';
      const row=data.results[key(p)]??empty();
      const {count,best,median}=stats(row.times);
      const mark=data.preferred===i?'<span aria-label="Основной вариант" title="Основной вариант"> ★</span>':'';
      const rating=row.rating?'<small>'+row.rating+'/5</small>':'';
      return '<tr class="'+(i===index?'pm-active':'')+'"><th scope="row">'+names[i]+mark+rating+
        '</th><td>'+count+'</td><td>'+display(best)+'</td><td>'+display(median)+'</td></tr>';
    }).join('');
    for(const b of root.querySelectorAll('[data-score]'))b.setAttribute('aria-pressed',String(+b.dataset.score===active.rating));
    const log=$('.pm-history div');
    log.innerHTML=active.times.length?'':'<p>Для этого варианта пока нет замеров.</p>';
    for(let i=active.times.length-1;i>=Math.max(0,active.times.length-visible);i--){
      const title='Убрать попытку '+(i+1);
      log.insertAdjacentHTML('beforeend','<span>'+display(active.times[i])+
        button('erase','×','data-row="'+i+'" aria-label="'+title+'"')+'</span>');
    }
    if(active.times.length>visible)log.insertAdjacentHTML('beforeend',button('more','Показать ещё'));
  }
  on(note,'input',()=>update({note:note.value}));
  on(el('prefer'),'click',()=>{
    const preferred=index===data.preferred?0:index;
    if(save({preferred}))onChange(preferred);
  });
  on($('.pm-stats'),'click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const i=+b.dataset.row,score=+b.dataset.score;
    if(b.dataset.pm==='rate')update({rating:result().rating===score?0:score});
    if(b.dataset.pm==='erase')update({times:result().times.filter((_,k)=>k!==i)});
    if(b.dataset.pm==='more')visible+=12;
    refresh();
  });
  // Personal formulas are checked against the real sticker state from the
  // selected grip. Offer an alternate grip or a final AUF only after replay.
  const selectedGrip=()=>grips[radios.findIndex(r=>r.checked)];
  let removing=false,pending=0;
  function verify(){
    win.clearTimeout(pending);
    const verdict=el('verdict'),grip=selectedGrip();
    try{
      const answer=checkPersonal(record,field.value,grip);
      message(verdict,'Цель урока достигнута. Можно сохранить.');
      return answer;
    } catch(error) {
      message(verdict,error.message,true);
    }
    const possible=(s,g)=>{try{return checkPersonal(record,s,g);}catch{return null;}};
    for(const g of grips){
      if(g===grip || !possible(field.value,g))continue;
      message(verdict,'Алгоритм работает при другом хвате.');
      const choose=doc.createElement('button');
      choose.type='button';
      choose.textContent='Выбрать хват «'+gripLabel(g)+'»';
      choose.onclick=()=>{radios[grips.indexOf(g)].checked=true;verify();};
      verdict.append(choose);
      return;
    }
    for(const u of ['U',"U'",'U2']){
      if(!possible(field.value+' '+u,grip))continue;
      message(verdict,'Остался последний доворот.');
      const finish=doc.createElement('button');
      finish.type='button';
      finish.textContent='Добавить '+u;
      finish.onclick=()=>{field.value=field.value.trim()+' '+u;verify();};
      verdict.append(finish);
      return;
    }
    return null;
  }
  function changed(){
    removing=false;
    el('forget').textContent='Убрать из урока';
    win.clearTimeout(pending);
    el('verdict').textContent='';
    if(field.value.trim())pending=win.setTimeout(verify,210);
  }
  on(field,'input',changed);
  on($('.pm-grips'),'change',changed);
  on($('.pm-editor form'),'submit',e=>{
    e.preventDefault();
    const mine=verify();
    if(!mine)return;
    if(!save({mine})){
      message(el('verdict'),'Не удалось сохранить формулу.',true);
      return;
    }
    toast?.('Личный алгоритм сохранён');
    onChange(3);
  });
  on(el('forget'),'click',()=>{
    if(!removing){
      removing=true;
      el('forget').textContent='Подтвердить удаление';
      message(el('verdict'),'Убрать личный вариант из урока? Его замеры сохранятся.');
      return;
    }
    const preferred=data.preferred===3?0:data.preferred;
    if(save({mine:null,preferred}))onChange(preferred);
  });

  // Space starts on release, stops on the next press. The button path also
  // works on touch devices. Changing the page never commits a partial solve.
  const hint=el('hint');
  const idle=win.RG2Mobile?'Выполните подготовку, затем нажмите «Старт».':
    'Выполните подготовку. Зажмите и отпустите пробел для старта. Нажмите ещё раз для остановки.';
  let started=null,armed=false,frame=0;
  function reset(){
    win.cancelAnimationFrame(frame);
    started=null;
    armed=false;
    root.classList.remove('pm-running');
    el('timer').textContent='Старт';
    el('cancel').hidden=true;
    for(const node of [editor,$('.pm-stats'),$('.pm-manual')])node.inert=false;
    el('prefer').disabled=index===0&&data.preferred===0;
    hint.textContent=idle;
  }
  function cancel(){
    if(!armed&&started===null)return;
    reset();
    clock.textContent=display(result().times.at(-1)??0);
    hint.textContent='Попытка отменена. '+idle;
  }
  function add(ms){
    reset();
    if(!validTime(ms)){status('Введите время в секундах от 0,001 до 3599,999.',true);return false;}
    clock.textContent=display(ms);
    if(!update({times:[...result().times,ms]}))return false;
    refresh();
    return true;
  }
  function draw(){
    const elapsed=win.performance.now()-started;
    if(elapsed>=3600000){cancel();return;}
    clock.textContent=display(Math.floor(elapsed));
    frame=win.requestAnimationFrame(draw);
  }
  function toggle(){
    if(started!==null){
      add(Math.round(win.performance.now()-started));
      return;
    }
    armed=false;
    started=win.performance.now();
    status('');
    root.classList.add('pm-running');
    el('cancel').hidden=false;
    el('timer').textContent='Стоп';
    el('prefer').disabled=true;
    for(const node of [editor,$('.pm-stats'),$('.pm-manual')])node.inert=true;
    hint.textContent=win.RG2Mobile?'Нажмите «Стоп», когда закончите.':'Пробел — остановить. Esc — отменить.';
    draw();
  }
  on(el('timer'),'click',toggle);
  on(el('cancel'),'click',cancel);
  on($('.pm-watch'),'submit',e=>{
    e.preventDefault();
    if(started!==null||armed)return;
    if(add(fromText(manual.value))){
      manual.value='';
      el('timer').focus({preventScroll:true});
    }
  });
  on(win,'keydown',e=>{
    if(e.defaultPrevented||!root.isConnected)return;
    if(e.key==='Escape'&&(armed||started!==null)){
      e.preventDefault();e.stopPropagation();cancel();return;
    }
    if(e.code!=='Space'||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(started===null&&e.target!==el('timer')&&e.target.closest?.('input,textarea,button,summary,select,[contenteditable=true],a,canvas,dialog'))return;
    e.preventDefault();e.stopPropagation();
    if(e.repeat||armed)return;
    if(started!==null){toggle();return;}
    armed=true;
    clock.textContent=display(0);
    hint.textContent='Отпустите пробел для старта.';
  },true);
  on(win,'keyup',e=>{
    if(e.code!=='Space'||!armed)return;
    e.preventDefault();e.stopPropagation();
    if(!root.isConnected){cancel();return;}
    toggle();
  },true);
  on(win,'blur',cancel);
  on(win,'pagehide',cancel);
  on(doc,'visibilitychange',()=>{if(doc.hidden)cancel();});
  function dispose(){
    if(controller.signal.aborted)return;
    signal?.removeEventListener('abort',dispose);
    controller.abort();
    win.clearTimeout(pending);
    reset();
    root.remove();
  }
  signal?.addEventListener('abort',dispose,{once:true});
  hint.textContent=idle;
  refresh();
  return dispose;
}
