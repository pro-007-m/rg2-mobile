import {applyAlg, parseAlg, solvedState, formatAlg, isSolved, FACE_NAMES} from '../puzzles/core.mjs';
import {scrambleState} from '../puzzles/scramble.mjs';
import {suggest, STAGE_NAMES} from '../puzzles/solver-client.mjs';
import {COLORS, checkNx, planNx} from './solver-engine.mjs';
import {colors} from '../large/art.mjs';

function methods(n){
  return {
  reduction:['Редукция','Соберите шесть центров '+(n-2)+'×'+(n-2)+'. '+(n%2?'Подберите пары крыльев к средней детали каждого ребра.':'Соберите рёбра из симметричных пар крыльев.')+' После проверки паритетов переходите к CFOP.'],
  yau:['Метод Яу','После двух противоположных центров соберите три ребра креста. Затем закончите центры и добавьте четвёртое ребро.'],
  hoya:['Hoya','Соберите четыре центра, затем весь крест. Закончите верхний и передний центры.'],
  constructive:['Конструктивный','Резервный метод. Центры, углы и рёбра собираются по отдельности. На большом кубе это может занять тысячи ходов.']
  };
}
const directions=['B','U','U','F','U','U'];
const faceNames=['верх','справа','спереди','низ','слева','сзади'];
const faceOptions=FACE_NAMES.map((f,i)=>'<option value="'+i+'">'+f+' · '+faceNames[i]+'</option>').join('');
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const palette=[...COLORS,'ластик'];
function button(action,name,cls=''){
  return '<button type="button" class="four-sol-button '+cls+'" data-sol="'+action+'">'+name+'</button>';
}
function compute(input,size,method,crossColor,signal,progress){
  if(typeof Worker==='undefined')return planNx(input,size,{method,crossColor,signal,onProgress:progress});
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./solver-worker.mjs',import.meta.url),{type:'module'});
    function done(error,result){
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      if(error)reject(error);else resolve(result);
    }
    const cancel=()=>done(new DOMException('Расчёт отменён','AbortError'));
    const timer=setTimeout(()=>done(Error('Время расчёта истекло. Попробуйте резервный метод.')),160000);
    if(signal.aborted)return cancel();
    signal.addEventListener('abort',cancel,{once:true});
    worker.onmessage=({data})=>data.progress?progress(data.progress):done(data.error?Error(data.error):null,data.stages);
    worker.onerror=e=>{e.preventDefault();done(Error(e.message||'Не удалось запустить расчёт.'));};
    worker.postMessage({input,size,method,crossColor});
  });
}

export async function mount(host,options={}){
  const n=Number(options.size);
  if(!Number.isInteger(n)||n<6||n>50)throw Error('Выберите целый размер от 6 до 50.');
  const METHODS=methods(n),HOME=Uint8Array.from(solvedState(n)),areaSize=n*n,total=areaSize*6;
  const fixed=i=>Boolean(n%2)&&i%areaSize===(areaSize-1)/2;
  const blank=()=>Uint8Array.from(HOME,(color,i)=>fixed(i)?color:6);
  const lifetime=new AbortController();
  const {signal}=lifetime;
  let task=null,player=null;
  function cleanup(){
    if(signal.aborted)return;
    lifetime.abort();
    task?.abort();
    player?.destroy();
    options.signal?.removeEventListener('abort',cleanup);
  }
  if(options.signal?.aborted)return cleanup;
  options.signal?.addEventListener('abort',cleanup,{once:true});
  host.innerHTML=`
    <section class="four-sol five-sol nx-sol" style="--nx-order:${n}">
      <div class="four-sol-line">${button('back','← Назад')}<h2>Решатель · ${n}×${n}</h2></div>
      <div class="four-sol-grid">
        <div class="four-sol-view">
          <div class="four-sol-current" hidden></div>
          <div class="four-sol-player"></div>
          <div class="four-sol-controls four-sol-line" hidden></div>
        </div>
        <div class="four-sol-panel">
          <div class="four-sol-data">
            <h3>Как задать куб?</h3>
            <div class="four-sol-tabs">${button('scramble','Скрамбл')}${button('paint','Раскраска')}</div>
            <div class="four-sol-scramble">
              <label>Введите ходы или создайте скрамбл
                <textarea spellcheck="false" rows="3" maxlength="32000" placeholder="Rw U2 F' 2R …"></textarea>
              </label>
              <p>Начните с белой гранью сверху и зелёной спереди. 3Rw поворачивает три слоя справа, 3R — только третий. ${n%2?'M — единственный средний слой.':'Для срезов указывайте номер слоя.'}</p>
              <div class="four-sol-line">${button('random','Перемешать','four-sol-primary')}${button('copy','Копировать')}${options.virtual?button('virtual','На виртуальный куб'):''}</div>
            </div>
            <div class="four-sol-paint" hidden>
              <p>Закрасьте наклейки на модели или схеме. ${n%2?'Центральная наклейка каждой грани закреплена.':'Фиксированных центров нет. Ориентируйтесь по углам.'} Держите грань перед собой и сверяйтесь с меткой сверху.</p>
              <div class="four-sol-palette">${palette.map((name,i)=>`<button type="button" data-color="${i}" aria-label="${name}" title="${name}"><i style="background:${colors[i]}"></i><span></span></button>`).join('')}</div>
              <div class="four-sol-line"><label>Вид <select data-sol-field="face">${n<=12?'<option value="-1">Развёртка</option>':''}${faceOptions}</select></label>${button('next-face','Другая грань →')}${button('undo','Отменить правку')}</div>
              <div class="five-progress" aria-live="polite"></div>
              <div class="nx-net-wrap"><div class="four-sol-net" aria-label="Раскраска ${n}×${n}"></div></div>
              <div class="four-sol-line">${button('clear','Очистить')}${button('home','Собранный куб')}${button('transfer','Из скрамбла')}${options.virtual?button('practice','На виртуальный куб'):''}</div>
            </div>
            <div class="four-sol-fields">
              <label>Метод<select data-sol-field="method">${Object.entries(METHODS).map(([key,[title]])=>'<option value="'+key+'">'+title+'</option>').join('')}</select></label>
              <label>Крест снизу<select data-sol-field="bottom">${COLORS.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select></label>
            </div>
            <p class="four-sol-method"></p>
            <p class="four-sol-check" role="status"></p>
            ${button('solve','Проверить и решить','four-sol-primary')}
          </div>
          <div class="four-sol-plan" hidden></div>
          <p class="four-sol-status" role="status" hidden></p>
          ${button('cancel','Отменить расчёт')}
        </div>
      </div>
    </section>`;
  const root=host.querySelector('.four-sol'),get=q=>root.querySelector(q);
  const el=name=>get('.four-sol-'+name), action=key=>get('[data-sol="'+key+'"]'), field=name=>get('[data-sol-field="'+name+'"]');
  const area=get('textarea'),method=field('method'),bottom=field('bottom'),face=field('face');
  const initialMethod=String(options.method||'').toLowerCase();
  method.value=Object.hasOwn(METHODS,initialMethod)?initialMethod:'reduction';
  bottom.value=COLORS[options.crossColor]?String(options.crossColor):'0';
  if(n>8||globalThis.matchMedia?.('(max-width: 700px)').matches)face.value='0';
  area.value=options.scramble||'';
  action('cancel').hidden=true;
  let painting=false,brush=0,painted=blank(),sample=HOME.slice(),validAlg=false;
  const history=[];
  let stages=[],cursor=-1,original,editing=true,choices=null,limit=6;
  function message(text='',error=false){
    el('status').hidden=!text;
    el('status').textContent=text;
    el('status').classList.toggle('four-sol-error',error);
  }
  function changeMethod(){
    const simple=method.value==='constructive';
    bottom.parentElement.hidden=simple;
    el('method').textContent=METHODS[method.value][1]+(simple?'':' Перенос деталей выполняется циклами по три. Для каждой глубины паритет крыльев проверяется отдельно.');
  }
  function drawNet(){
    const single=Number(face.value);
    action('next-face').hidden=single<0;
    el('net').classList.toggle('four-sol-single',single>=0);
    el('net').innerHTML=FACE_NAMES.map((label,f)=>{
      if(single>=0&&single!==f)return '';
      const cells=Array.from({length:areaSize},(_,i)=>'<button type="button" data-cell="'+(f*areaSize+i)+'"></button>').join('');
      return '<div class="four-sol-face" style="grid-area:'+label+'"><strong>'+label+
        (single>=0?' · сверху '+directions[f]:'')+'</strong><div>'+cells+'</div></div>';
    }).join('');
  }
  function setBrush(i){
    brush=i;
    root.querySelectorAll('[data-color]').forEach((btn,k)=>btn.setAttribute('aria-pressed',String(k===brush)));
  }
  function showPaint(){
    const check=checkNx(painted,n),empty=painted.includes(6),errors=new Set(empty?[]:check.indices);
    const counts=[0,0,0,0,0,0,0];
    for(const v of painted)counts[v]++;
    root.querySelectorAll('[data-cell]').forEach(btn=>{
      const i=Number(btn.dataset.cell),c=painted[i];
      btn.classList.toggle('four-sol-wrong',errors.has(i));
      if(btn.dataset.value===String(c))return;
      btn.dataset.value=String(c);
      btn.style.backgroundColor=colors[c];
      if(fixed(i)){
        btn.disabled=true;
        btn.textContent=FACE_NAMES[Math.floor(i/areaSize)];
        btn.classList.toggle('five-dark',c===5||c===1);
      }
      btn.setAttribute('aria-label',FACE_NAMES[Math.floor(i/areaSize)]+' '+(i%areaSize+1)+' · '+(c===6?'пусто':COLORS[c]));
    });
    root.querySelectorAll('[data-color]').forEach((btn,k)=>{
      const count=counts[k];
      btn.querySelector('span').textContent=k===6?'Ластик':count+'/'+areaSize;
      btn.classList.toggle('four-sol-error',k!==6&&count>areaSize);
    });
    const filled=total-counts[6];
    const f=Number(face.value);
    const count=f>=0?painted.slice(f*areaSize,(f+1)*areaSize).filter(c=>c!==6).length:0;
    get('.five-progress').textContent=(f>=0?FACE_NAMES[f]+' · '+count+' из '+areaSize+'  /  ':'')+'Всего · '+filled+' из '+total;
    if(options.virtual)action('practice').disabled=!check.valid;
    const solved=check.valid&&isSolved(painted,n);
    el('check').textContent=solved?'Куб уже собран.':check.message;
    el('check').classList.toggle('four-sol-error',!check.valid&&!empty);
    action('solve').disabled=!check.valid||solved;
    action('undo').disabled=!history.length;
    action('transfer').disabled=!validAlg;
    player?.setState(painted.slice());
  }
  function paint(next){
    if(!painting||!editing||task||next.every((v,i)=>painted[i]===v))return;
    history.push(painted);
    if(history.length>256)history.shift();
    painted=next;showPaint();
  }
  function mark(i){
    if(!Number.isInteger(i)||i<0||i>=total||fixed(i))return;
    if(face.value!=='-1'&&Number(face.value)!==Math.floor(i/areaSize)){face.value=String(Math.floor(i/areaSize));drawNet();}
    const updated=painted.slice();updated[i]=brush;
    paint(updated);
  }
  function showScramble(){
    const raw=area.value.trim();
    let note='';
    validAlg=false;
    try{
      const moves=parseAlg(raw,n);
      if(moves.length>4000)throw Error('Сократите скрамбл до 4000 ходов.');
      sample=Uint8Array.from(applyAlg(HOME,n,moves));
      validAlg=moves.length>0;
      if(validAlg)note=isSolved(sample,n)?'Куб уже собран.':'Ходов в скрамбле · '+moves.length;
    }catch(error){note=error.message;sample=HOME.slice();}
    el('check').textContent=note;
    el('check').classList.toggle('four-sol-error',Boolean(raw&&!validAlg));
    action('solve').disabled=!validAlg||isSolved(sample,n);
    action('copy').disabled=!validAlg;
    if(options.virtual)action('virtual').disabled=!validAlg;
    player?.setState(sample.slice());
  }
  function displayInput(usePaint){
    editing=true;
    painting=usePaint;
    choices=null;
    message();
    el('plan').hidden=el('current').hidden=el('controls').hidden=true;
    el('data').hidden=false;
    el('paint').hidden=!painting;
    el('scramble').hidden=painting;
    action('paint').setAttribute('aria-pressed',String(painting));
    action('scramble').setAttribute('aria-pressed',String(!painting));
    player?.destroy();
    player=options.player(el('player'),{state:(painting?painted:sample).slice(),signal,onSticker:painting?mark:undefined});
    if(painting){drawNet();showPaint();}else showScramble();
  }
  function focusView(){
    const view=el('view');
    if(view.getBoundingClientRect().top<0)view.scrollIntoView?.({block:'start'});
  }
  function displayStep(index,autoplay=false){
    editing=false;
    cursor=index;
    choices=null;
    const step=stages[index];
    message();
    el('data').hidden=true;
    el('plan').hidden=false;
    el('current').hidden=el('controls').hidden=!step;
    const before=index>0?stages[index-1].state:original;
    player?.destroy();
    player=options.player(el('player'),{state:before.slice(),algorithm:step?.moves||[],verifiedEnd:step?.state,signal,autoplay});
    const last=index===stages.length-1,done=isSolved(step?.state||original,n);
    if(step){
      el('current').innerHTML='<span>Этап '+(index+1)+' из '+stages.length+' · ходов '+step.moves.length+'</span><h3>'+escape(step.title)+'</h3><p>'+escape(step.note)+'</p>';
      el('controls').innerHTML=(index>0?button('prev','← Этап'):'')+button('copy-step','Копировать этап')+
        (step.options?button('replace','Сменить алгоритм'):'')+
        (!last?button('next','Следующий этап →','four-sol-primary'):
         done?button('finish','Показать итог','four-sol-primary'):button('cfop','Продолжить · CFOP','four-sol-primary'));
    }
    const count=stages.reduce((sum,s)=>sum+s.moves.length,0);
    const list=stages.map((s,i)=>`<button type="button" class="four-sol-stage" data-stage="${i}" aria-current="${cursor===i?'step':'false'}">
      <span>${String(i+1).padStart(2,'0')}</span><strong>${escape(s.title)}</strong><small>${s.moves.length}</small></button>`).join('');
    const complete=isSolved(stages.at(-1)?.state||original,n);
    el('plan').innerHTML=`
      <div class="four-sol-line"><h3>${METHODS[method.value][0]}</h3>${button('edit','Изменить ввод')}</div>
      <p>${complete?'Проверено до полной сборки':'План до выбора следующего алгоритма'} · ходов ${count}</p>
      <div class="four-sol-stages">${list}</div>
      <div class="four-sol-choices"></div>
      <div class="four-sol-line">${!complete?button('cfop','Выбрать этап CFOP →','four-sol-primary'):''}${count?button('copy-all',complete?'Копировать решение':'Копировать готовые этапы'):''}</div>`;
    focusView();
  }
  async function run(status,job){
    if(task||signal.aborted)return;
    const active=task=new AbortController();
    message(status);
    [el('data'),el('plan'),el('controls')].forEach(block=>block.inert=true);
    action('cancel').hidden=false;
    try{await job(active.signal);}
    catch(error){
      if(!signal.aborted)message(active.signal.aborted?'Расчёт отменён.':error.message,!active.signal.aborted);
    }finally{
      if(task===active){
        task=null;
        [el('data'),el('plan'),el('controls')].forEach(block=>block.inert=false);
        action('cancel').hidden=true;
      }
    }
  }
  async function solve(){
    if(action('solve').disabled)return;
    original=(painting?painted:sample).slice();
    await run('Проверяем детали и рассчитываем этапы…',async signal=>{
      const result=await compute(original,n,method.value,Number(bottom.value),signal,title=>message('Расчёт · '+title));
      if(signal.aborted)return;
      stages=result;
      displayStep(stages.length?0:-1);
    });
    if(!editing&&!stages.length&&!signal.aborted)await continueCFOP();
  }
  function renderChoices(){
    const {index,result}=choices;
    const position=el('list')?.scrollTop||0;
    const list=result.candidates.slice(0,limit).map((candidate,i)=>
      '<button class="four-sol-candidate" type="button" data-choice="'+i+'"><strong>'+
      (i===0?'Рекомендация · ':'')+escape(candidate.title)+'</strong><code>'+escape(candidate.moves.join(' '))+'</code></button>').join('');
    el('choices').innerHTML='<h3>'+escape(STAGE_NAMES[result.stage]||result.stage)+'</h3>'+
      '<p>Выберите алгоритм для этапа '+(index+1)+'.'+(index<stages.length?' Следующие этапы будут рассчитаны заново.':'')+'</p>'+
      '<div class="four-sol-list">'+list+'</div>'+
      (limit<result.candidates.length?button('more','Показать ещё · '+(result.candidates.length-limit)):'')+
      button('close-choices','Скрыть варианты');
    el('list').scrollTop=position;
    el('choices').scrollIntoView?.({block:'nearest'});
  }
  function askForChoice(index,result){
    if(!result.candidates.length)throw Error(result.coverage?.message||'Варианты для этого этапа не найдены.');
    const previous=cursor;
    displayStep(index-1);
    player.seek(index>0?stages[index-1].moves.length:0);
    choices={index,result,previous};
    for(const btn of root.querySelectorAll('[data-sol="cfop"]'))btn.hidden=true;
    limit=6;
    renderChoices();
  }
  async function continueCFOP(){
    const last=stages.at(-1),state=last?.state||original;
    if(task||isSolved(state,n))return;
    player.pause();
    await run('Ищем варианты для следующего этапа CFOP…',async signal=>{
      const found=await suggest({spec:{kind:'cube',size:n},state,initial:HOME},
        {method:'reduction',crossColor:Number(bottom.value),branch:last?.branch,signal});
      if(!signal.aborted)askForChoice(stages.length,found);
    });
  }
  function pick(i){
    const {index,result}=choices;
    const c=result.candidates[i],before=index?stages[index-1].state:original;
    const state=Uint8Array.from(applyAlg(before,n,c.moves));
    if(!c.moves.length||!state.every((color,j)=>color===c.state[j]))return message('Проверка алгоритма не пройдена.',true);
    const branch=c.family==='EOLL'?(c.route==='EOLL → PLL'?null:'COLL'):c.family==='COLL'?'EPLL':null;
    const title=STAGE_NAMES[result.stage]||c.title;
    stages.splice(index,Infinity,{id:result.stage,title,note:c.title||title,moves:c.moves.slice(),state,branch,options:result});
    displayStep(index,true);
  }
  async function copy(text){
    try{await navigator.clipboard.writeText(text);options.toast?.('Ходы скопированы');}
    catch{
      const box=document.createElement('textarea');
      box.readOnly=true;box.value=text;
      const panel=editing?el('scramble'):el('plan');
      panel.querySelector('[data-sol-copy]')?.remove();
      box.dataset.solCopy='';panel.append(box);box.select();
      message('Выделенные ходы можно скопировать вручную.');
    }
  }
  async function practice(){
    if(!options.virtual||!checkNx(painted,n).valid)return;
    if(validAlg&&sample.every((v,i)=>v===painted[i]))return options.virtual(formatAlg(area.value,n));
    options.virtual('',painted.slice());
  }
  const actions={
    practice,
    'next-face':()=>{
      const next=Number(face.value);
      let target=(next+1)%6;
      for(let offset=1;offset<6;offset++){
        const f=(next+offset)%6;
        if(painted.slice(f*areaSize,(f+1)*areaSize).includes(6)){target=f;break;}
      }
      face.value=String(target);drawNet();showPaint();
    },
    back:()=>options.back?.(),
    scramble:()=>displayInput(false),paint:()=>displayInput(true),
    random:()=>{area.value=scrambleState(n,{length:Math.min(4*n+56,180)}).alg;showScramble();},
    copy:()=>copy(formatAlg(area.value,n)),
    virtual:()=>options.virtual?.(formatAlg(area.value,n)),
    undo:()=>{if(history.length){painted=history.pop();showPaint();}},
    clear:()=>paint(blank()),home:()=>paint(HOME.slice()),transfer:()=>paint(sample.slice()),
    solve,cancel:()=>task?.abort(),edit:()=>displayInput(painting),
    prev:()=>displayStep(cursor-1),next:()=>displayStep(cursor+1),
    finish:()=>{player.seek(stages[cursor].moves.length);message('Куб собран. Все этапы проверены.');},
    cfop:continueCFOP,more:()=>{limit+=8;renderChoices();},
    replace:()=>askForChoice(cursor,stages[cursor].options),
    'close-choices':()=>displayStep(choices.previous),
    'copy-step':()=>copy(stages[cursor].moves.join(' ')),
    'copy-all':()=>copy(stages.flatMap(step=>step.moves).join(' '))
  };
  root.addEventListener('click',event=>{
    const btn=event.target.closest('button');
    if(!btn||btn.disabled||!root.contains(btn))return;
    const data=btn.dataset;
    if(task&&data.sol!=='cancel'&&data.sol!=='back')return;
    if(data.color!=null)setBrush(Number(data.color));
    if(data.cell!=null)mark(Number(data.cell));
    if(data.stage!=null)displayStep(Number(data.stage));
    if(data.choice!=null)pick(Number(data.choice));
    if(data.sol)actions[data.sol]?.();
  },{signal});
  area.addEventListener('input',showScramble,{signal});
  method.addEventListener('change',changeMethod,{signal});
  face.addEventListener('change',()=>{drawNet();showPaint();},{signal});
  setBrush(brush);
  changeMethod();
  displayInput(false);
  return cleanup;
}
