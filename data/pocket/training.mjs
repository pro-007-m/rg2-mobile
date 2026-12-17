import {home,turn,grips,maskFor,checkPersonal,normalize} from './engine.mjs';
import {diagram,mountPlayer} from './player.mjs';

const TOPICS=[
  ['P2_ORT_OLL','Ortega · OLL'],['P2_PBL','Ortega · PBL'],
  ['P2_LBL_OLL','LBL · OLL'],['P2_LBL_PLL','LBL · PLL'],
  ['CLL','CLL'],['EG1','EG-1'],['EG2','EG-2']
];
const STORAGE='rg2.pocket.training.v1.';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const seconds=t=>(t/1000).toFixed(2).replace('.',',')+' с';
const initial=r=>turn(home,r.setup);
const lower=r=>r.id.startsWith('P2_PBL-')||r.group?.startsWith('EG');
const topicOf=r=>r.group||r.id.split('-')[0];
const activeSet=records=>new Set(records.map(r=>r.id));
const button=(key,text,options='')=>`<button type="button" class="p2t-btn" data-pt="${key}" ${options}>${text}</button>`;

function shuffle(values){
  const a=[...values];
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}

// Show the distinguishing feature on both layers, rather than only the PBL number.
export function optionLabel(record){
  if(topicOf(record)!=='P2_PBL')return record.title;
  const s=initial(record);
  const kind=offset=>({0:'диагональ',1:'соседние',4:'собран'})[
    [4,8,16,20].filter(i=>s[i+offset]===s[i+offset+1]).length];
  return kind(0)+' / '+kind(2);
}

export function optionsFor(item,items){
  const rest=shuffle(items.filter(r=>r.id!==item.id));
  // Focus the quiz on distinguishing cases within the same orientation family.
  rest.sort((a,b)=>Number(b.family===item.family)-Number(a.family===item.family));
  return shuffle([item,...rest.slice(0,3)]);
}

function load(win,key){
  try{
    const value=JSON.parse(win.localStorage.getItem(key));
    if(value&&typeof value==='object'&&value.entries&&typeof value.entries==='object'&&!Array.isArray(value.entries))return value;
  }catch{}
  return {entries:{}};
}
const blank=()=>({count:0,correct:0,total:0,best:null,missed:false});
function entry(store,id){
  const x=store.entries[id];
  return x&&Number.isInteger(x.count)&&Number.isInteger(x.correct)&&x.correct>=0&&x.count>=x.correct&&
    Number.isFinite(x.total)&&x.total>=0&&(x.best===null||Number.isFinite(x.best))?x:blank();
}
function stats(store,items){
  const total=blank();let missed=0;
  for(const record of items){
    const val=entry(store,record.id);
    for(const k of ['count','correct','total'])total[k]+=val[k];
    if(val.best!==null)total.best=Math.min(total.best??Infinity,val.best);
    if(val.missed)missed++;
  }
  return {...total,missed};
}

export function mountTraining(host,{signal,records,tab='recognition',openItem,toast,copy,esc=escape}={}){
  if(signal?.aborted)return ()=>{};
  const win=host.ownerDocument.defaultView;
  const timer=tab==='timer',memory=tab==='memory';
  const key=STORAGE+tab,store=load(win,key);
  const topics=TOPICS.filter(([id])=>records.some(r=>topicOf(r)===id));
  if(!topics.length)throw new Error('В курсе нет упражнений 2×2.');
  let topic=topics.some(([id])=>id===store.topic)?store.topic:topics[0][0];
  let family='',mistakes=false,deck=[],item,choices=[],grip='',result=null;
  let start=0,running=false,frame=0,demo=null,disposed=false,saved=true;
  const lifetime=new win.AbortController();
  const on=(el,name,fn)=>el.addEventListener(name,fn,{signal:lifetime.signal});
  const now=()=>win.performance.now();
  const view=host.ownerDocument.createElement('section');view.className='p2-training';
  const $=s=>view.querySelector(s),field=s=>$('[data-pt="'+s+'"]');
  host.replaceChildren(view);
  const group=()=>records.filter(r=>topicOf(r)===topic);
  const pool=()=>group().filter(r=>!family||r.family===family);
  const save=()=>{
    store.topic=topic;
    try{win.localStorage.setItem(key,JSON.stringify(store));}
    catch{if(saved)toast?.('Запись недоступна. Результаты останутся до выхода из тренировки.');saved=false;}
  };
  function reset(){
    win.cancelAnimationFrame(frame);running=false;start=0;
    demo?.destroy();demo=null;
  }
  function next(retry=false){
    reset();grip='';result=null;
    const all=pool(),available=all.filter(r=>!mistakes||entry(store,r.id).missed);
    if(!retry){
      if(!deck.length){
        deck=shuffle(available);
        if(deck.length>1&&deck.at(-1)===item)deck.unshift(deck.pop());
      }
      item=deck.pop();
    }
    choices=item&&!memory&&!timer?optionsFor(item,all):[];
    render();
    if(!timer)start=now();
  }
  function filters(){
    const families=[...new Set(group().map(r=>r.family).filter(Boolean))];
    const dropdown=(name,label,options,selected)=>`<label>${label}<select data-pt="${name}">${options.map(([id,text])=>`<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
    const score=stats(store,pool());
    const figures=[
      [timer?'Собрано':'Верно',score.correct+' / '+score.count],
      [timer?'Лучшее':'Точность',timer?(score.best===null?'—':seconds(score.best)):(score.count?Math.round(100*score.correct/score.count)+' %':'—')],
      ['Среднее время',score.correct?seconds(score.total/score.correct):'—']
    ];
    return `<div class="p2t-filters">
      ${dropdown('topic','Раздел',topics,topic)}
      ${families.length>1?dropdown('family','Группа',[['','Все случаи'],...families.map(x=>[x,x])],family):''}
      ${button('missed','Ошибки · '+score.missed,`aria-pressed="${mistakes}" ${!mistakes&&!score.missed?'disabled':''}`)}
    </div>
    <div class="p2t-stats">${figures.map(([name,value])=>`<div><span>${name}</span><strong>${value}</strong></div>`).join('')}</div>`;
  }
  function situation(){
    const state=turn(initial(item),grip);
    const percept=maskFor(state,item.goal);
    return diagram(state,{mask:percept,lower:lower(item)});
  }
  function memoryInput(){
    const keys=['R','U','F','L','D','B','x','y','z',"'",'2','⌫'];
    return `<label class="p2t-field">Начальный хват
      <select data-pt="grip">${grips.map(x=>`<option value="${esc(x)}">${x?esc(x):'Как на схеме'}</option>`).join('')}</select>
    </label>
    <label class="p2t-field">Формула по памяти
      <input type="text" data-pt="formula" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="480" placeholder="Введите ходы или нажмите кнопки">
    </label>
    <div class="p2t-pad">${keys.map(k=>button('key',esc(k),`data-move="${esc(k)}"`)).join('')}</div>
    <div class="p2t-error" role="alert"></div>
    <div class="p2t-row">${button('submit','Проверить','data-main')}${button('answer','Показать ответ')}</div>`;
  }
  function task(){
    if(result){
      const verdict=result.correct?(timer?'Сборка завершена':memory?'Цель достигнута':'Верно'):(timer?'Не собрано':result.skip?'Повторите этот случай':memory?'Цель не достигнута':'Другой случай');
      return `<div class="p2t-feedback" role="status" data-correct="${result.correct}">
        <strong>${verdict}${result.correct?' · '+seconds(result.elapsed):''}</strong>
        <h3>${esc(item.title)}</h3>
        ${topic==='P2_PBL'?`<p>Верх / низ · ${esc(optionLabel(item))}</p>`:''}
        ${result.choice&&!result.correct?`<p>Ваш выбор · ${esc(optionLabel(result.choice))}</p>`:''}
        ${result.formula?`<p>Ваша формула${grip?' из хвата '+esc(grip):''}</p><code>${esc(result.formula)}</code>`:''}
        <p>${esc(item.hint||'')}</p>
        <p>Решение из исходного хвата</p><code>${esc(item.algorithms[0])}</code>
      </div>
      <div class="p2t-row">${button('next','Дальше','data-main')}${button('retry','Повторить')}${button('lesson','К уроку')}</div>`;
    }
    if(timer)return `<h3>${esc(item.title)}</h3>
      <p>Возьмите собранный куб белой стороной вниз, синей к себе. Выполните установку.</p>
      <div class="p2t-row"><code>${esc(item.setup)}</code>${button('copy','Копировать')}</div>
      <p>После подготовки запустите отсчёт. Когда закончите этап, остановите таймер. На клавиатуре используйте пробел.</p>
      ${button('start','Начать замер','data-main')}`;
    if(memory)return `<h3>${esc(item.title)}</h3><p>${({oll:'Разверните верхние углы и сохраните нижний слой.',orient:'Получите две одноцветные противоположные стороны.'})[item.goal]||'Соберите куб.'} Подойдёт любая верная формула.</p>${memoryInput()}`;
    return `<h3>Какой случай показан?</h3>
      <p>${topic==='P2_PBL'?'Выберите перестановки верхнего и нижнего слоёв в этом порядке.':'Выберите один вариант. На клавиатуре можно нажать номер ответа.'}</p>
      <div class="p2t-options">${choices.map((r,i)=>button('guess',`<span>${i+1}</span>${esc(optionLabel(r))}`,`data-choice="${i}"`)).join('')}</div>`;
  }
  function render(){
    demo?.destroy();demo=null;
    if(running){
      view.innerHTML=`<div class="p2t-clock"><h3>${esc(item.title)}</h3><output>0,00 с</output>
        ${button('stop','Остановить','data-main')}<div class="p2t-row">${button('dnf','Не собрано')}${button('cancel','Отменить замер')}</div></div>`;
      return;
    }
    const note=lower(item||{id:''})?'Внутренние полоски показывают верхний слой, внешние — нижний.':'Вид сверху. Передняя грань внизу схемы.';
    view.innerHTML=filters()+(item?`<div class="p2t-layout">
      <div class="p2t-visual">${result?'':`<div class="p2t-diagram">${situation()}</div><p>${note}</p>`}</div>
      <div class="p2t-task">${task()}</div>
    </div>`:`<div class="p2t-task"><h3>Ошибок для повтора нет</h3>${button('missed','Ко всем случаям','data-main')}</div>`);
    if(result&&item){
      const state=initial(item);
      demo=mountPlayer($('.p2t-visual'),{state,moves:item.algorithms[0],mask:maskFor(state,item.goal),signal:lifetime.signal});
    }
  }
  function finish(correct,extra={}){
    const elapsed=Math.max(1,Math.round(now()-start));
    reset();
    const e={...entry(store,item.id)};
    e.count++;e.missed=!correct;
    if(correct){e.correct++;e.total+=elapsed;e.best=Math.min(elapsed,e.best??Infinity);}
    store.entries[item.id]=e;save();result={correct,elapsed,...extra};render();
  }
  function run(){
    running=true;render();start=now();
    const output=$('output');
    const tick=()=>{if(!running||disposed)return;output.textContent=seconds(now()-start);frame=win.requestAnimationFrame(tick);};
    tick();
  }
  function check(){
    let formula;
    try{formula=normalize(field('formula').value);}
    catch(error){$('.p2t-error').textContent=error.message;return;}
    let correct=false;
    try{checkPersonal(item,formula,grip);correct=true;}catch{}
    finish(correct,{formula});
  }
  function addMove(key){
    const input=field('formula');
    let text=input.value.trim();
    if(key==='⌫')text=text.slice(0,-1).trimEnd();
    else if(key==="'"||key==='2'){
      if(!/[URFLDBxyz]['2]?$/.test(text))return;
      text=text.endsWith(key)?text.slice(0,-1):text.replace(/['2]$/,'')+key;
    }else text+=(text?' ':'')+key;
    if(text.length<=480)input.value=text;
  }
  function act(btn){
    if(!btn||btn.disabled||disposed||!view.contains(btn))return;
    switch(btn.dataset.pt){
      case 'missed':mistakes=!mistakes;deck=[];next();break;
      case 'guess':{
        const choice=choices[Number(btn.dataset.choice)];
        finish(choice===item,{choice});break;
      }
      case 'submit':check();break;
      case 'answer':finish(false,{skip:true});break;
      case 'key':addMove(btn.dataset.move);break;
      case 'copy':copy?.(item.setup);break;
      case 'start':run();break;
      case 'stop':finish(true);break;
      case 'dnf':finish(false);break;
      case 'cancel':reset();render();break;
      case 'retry':next(true);break;
      case 'next':next();break;
      case 'lesson':openItem?.(item.id);break;
    }
  }
  on(view,'click',e=>act(e.target.closest('[data-pt]')));
  on(view,'change',e=>{
    if(e.target===field('grip')){grip=e.target.value;$('.p2t-diagram').innerHTML=situation();return;}
    if(e.target===field('topic')){topic=e.target.value;family='';}
    else if(e.target===field('family'))family=e.target.value;
    else return;
    mistakes=false;deck=[];save();next();
  });
  on(win,'keydown',e=>{
    if(!view.isConnected||!item||e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey||e.repeat||e.isComposing)return;
    if(memory&&e.target===field('formula')&&e.key==='Enter'){e.preventDefault();check();return;}
    if(e.target.closest?.('input,textarea,select,button,[contenteditable=true],canvas,dialog'))return;
    let cmd;
    if(result&&e.key==='Enter')cmd=field('next');
    else if(!result&&timer&&e.code==='Space')cmd=field(running?'stop':'start');
    else if(!result&&!timer&&!memory&&/^[1-4]$/.test(e.key))cmd=$('[data-choice="'+(Number(e.key)-1)+'"]');
    if(cmd){e.preventDefault();act(cmd);}
  });
  on(host.ownerDocument,'visibilitychange',()=>{
    if(host.ownerDocument.hidden&&running){reset();render();toast?.('Замер отменён при сворачивании приложения.');}
  });
  function dispose(){
    if(disposed)return;
    disposed=true;reset();lifetime.abort();signal?.removeEventListener('abort',dispose);
    view.remove();
  }
  signal?.addEventListener('abort',dispose,{once:true});
  next();
  return dispose;
}
