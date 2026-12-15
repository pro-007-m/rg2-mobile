import {applyAlg,applyMove,FACE_NAMES,isSolved} from '../solver/core.mjs';
import {generateScrambleMoves} from '../solver/scramble.mjs';
import {BLIND_ALGORITHMS} from './core.mjs';
import {CHECHNEV_LETTERS} from './words.mjs';
import {generateBlind} from './course-engine.mjs';
import {bases,shortcuts,compareBlock,checkExchange} from './practice.mjs';

const names={edges:'Рёбра',corners:'Углы'};
const swatches=['#f8f8f8','#f52a32','#00c853','#ffe600','#ff7a00','#1565e8','#747e8a'];
const hiddenState=new Uint8Array(54).fill(6);
const training=[...BLIND_ALGORITHMS.south,...BLIND_ALGORITHMS.west].join(' ');
const pair=s=>s.match(/.{1,2}/g)?.join(' · ')||'—';
const normalize=s=>s.normalize('NFC').toUpperCase().replace(/[\s,·.-]/g,'');
const letters=steps=>steps.map(s=>s.letter).join('');
const notation=t=>t.replaceAll("'",'′');
const format=ms=>{
  const n=Math.floor(ms/10);
  return [Math.floor(n/6000),Math.floor(n/100)%60,n%100].map(v=>String(v).padStart(2,'0')).join(' ').replace(' ',':').replace(' ','.');
};
const face=index=>FACE_NAMES[Math.floor(index/9)]+(index%9+1);
const taps='U R F D L B M E S x y z'.split(' ');
const identity=Uint8Array.from({length:54},(_,i)=>i);

// Identify the sticker to read on the original, stationary cube. Simulating
// earlier shots on sticker IDs also handles flipped pieces and repeated breaks.
export function staticSource(solution,index){
  if(solution.steps[index]?.buffer==null)return null;
  let map=identity;
  for(let i=0;i<index;i++)map=applyAlg(map,solution.steps[i].moves);
  return map[solution.steps[index].buffer];
}

export function readChain(raw,answers,solve,base=null){
  const breaks={};
  let result=base||solve(raw,{breaks}),error=null;
  for(const key of ['edges','corners']){
    const value=normalize(answers[key]);
    for(let i=0;i<value.length;i++){
      const step=result[key][i];
      if(step?.letter===value[i])continue;
      if(step?.action==='break'&&step.options.some(o=>o.letter===value[i])){
        breaks[result.steps.indexOf(step)]=value[i];
        result=solve(raw,{breaks});
      }else{
        error??={key,index:i};break;
      }
    }
  }
  return {result,error};
}

function keyMove(e){
  const code=e.code?.match(/^Key([URFDLBMESXYZ])$/)?.[1];
  if(!code||e.metaKey||e.isComposing)return null;
  const base='XYZ'.includes(code)?code.toLowerCase():code+(e.shiftKey&&'URFDLB'.includes(code)?'w':'');
  return base+(e.altKey?'2':e.ctrlKey?"'":'');
}

const modeNames={recall:'По памяти',chain:'По кубу',virtual:'Виртуальная сборка',physical:'Свой куб'};
const countOptions=n=>'<option value="">Любое</option>'+Array.from({length:n+1},(_,i)=>`<option value="${i}">${i}</option>`).join('');
const yesNo='<option value="any">Не важно</option><option value="yes">Есть</option><option value="no">Нет</option>';
const timeMarkup='<time class="bch-clock" data-time>00:00.00</time>';
const button=(key,text,primary=false)=>`<button type="button" data-do="${key}"${primary?' class="bch-primary"':''}>${text}</button>`;

export function mountChallenge(host,ctx){
  const {signal,azbuka,solve}=ctx;
  if(signal.aborted)return;
  const doc=host.ownerDocument,win=doc.defaultView;
  const settings=ctx.settings||{};
  const order=settings.order==='corners'?['corners','edges']:['edges','corners'];
  let mode=Object.hasOwn(modeNames,ctx.mode)?ctx.mode:'chain';
  let raw=ctx.initialScramble||'U',result=null,phase='setup',started=0,memoMs=0,executionMs=0,interval=0;
  let renderer=null,net=false,drawing=hiddenState,marks=[],animation=null;
  let active=order[0],entry={edges:'',corners:''},assisted=false,manualParity=false;
  let moves=[],state=null,frames=[],modifier='',wide=false;
  const algorithms=shortcuts(azbuka,ctx.overrides);
  let actions=[],practice=false,stepIndex=0,checkpoint=0;
  let attempts=0,feedback='',initialResult=null;
  host.innerHTML=`<section class="bch-root">
    <div data-panel="setup" class="bch-panel">
      <div class="bch-segment">${Object.entries(modeNames).map(([k,v])=>`<button type="button" data-mode="${k}">${v}</button>`).join('')}</div>
      <p data-part="intro"></p>
      <div class="bch-row bch-fields">
        <label>Задание<select name="preset">
          <option value="first">Первый цикл · два ребра</option>
          <option value="u">Один ход · U</option>
          <option value="random">Случайный скрамбл</option>
          <option value="custom">Свой уровень</option>
          <option value="input">Ввести скрамбл</option>
        </select></label>
        <label>Подсказки<select name="support">
          <option value="guide">Пошаговые</option>
          <option value="ask">По запросу</option>
          <option value="off">Без подсказок</option>
        </select></label>
      </div>
      <div class="bch-filters" data-part="filters" hidden>
        <label>Букв рёбер<select name="edges">${countOptions(22)}</select></label>
        <label>Букв углов<select name="corners">${countOptions(14)}</select></label>
        <label>Экватор<select name="parity"><option value="any">Не важно</option><option value="odd">Нужен</option><option value="even">Не нужен</option></select></label>
        <label>Переплавок всего<select name="breaks">${countOptions(18)}</select></label>
        <label>Рёбра перевёрнуты на месте<select name="flipped">${yesNo}</select></label>
        <label>Углы скручены на месте<select name="twisted">${yesNo}</select></label>
        <p>Оба блока должны быть одной чётности. Повороты на месте учитываются вне буфера.</p>
      </div>
      <div class="bch-row" data-part="generate">${button('generate','Сгенерировать')}</div>
      <label data-part="scramble">Скрамбл<textarea rows="2" name="raw" maxlength="2000" spellcheck="false"></textarea></label>
      <p data-part="ready"></p>
      <div class="bch-row">${button('start','Начать',true)}${button('copy','Копировать скрамбл')}</div>
    </div>
    <div class="bch-work" hidden>
      <div class="bch-status"><strong data-part="phase"></strong>${timeMarkup}</div>
      <div class="bch-columns">
        <div class="bch-panel bch-scene">
          <div class="bch-canvas" hidden></div><div class="bch-net"></div>
          <div class="bch-row" data-part="view">${button('camera','Исходный вид')}${button('net','Развёртка')}</div>
          <p data-part="grip">Белый сверху · зелёный спереди · красный справа</p>
        </div>
        <div class="bch-panel bch-task"></div>
      </div>
      <div class="bch-row bch-bottom">${button('stop','Прервать')}${button('restart','Ещё раз',true)}${button('settings','Другое задание')}${button('solver','Открыть в решателе')}</div>
    </div>
    <p role="status" class="bch-message" hidden></p>
  </section>`;
  const $=s=>host.querySelector(s),all=s=>[...host.querySelectorAll(s)];
  const part=k=>$(`[data-part="${k}"]`),action=k=>$(`[data-do="${k}"]`),field=k=>$(`[name="${k}"]`);
  const scene=$('.bch-canvas'),flat=$('.bch-net'),task=$('.bch-task'),clock=$('[data-time]');
  const setup=$('[data-panel="setup"]'),work=$('.bch-work');
  const support=()=>field('support').value;
  const now=()=>win.performance.now();
  const elapsed=()=>Math.round(now()-started);
  const status=text=>{const el=$('.bch-message');el.textContent=text;el.hidden=!text;};
  const cells=Array.from({length:54},()=>doc.createElement('span'));
  for(const [index,name] of FACE_NAMES.entries()){
    const face=doc.createElement('div');face.className='bch-face bch-'+name;
    face.append(...cells.slice(index*9,index*9+9));flat.append(face);
  }

  function view(){
    const use3D=renderer&&!net;
    scene.hidden=!use3D;flat.hidden=!!use3D;
    part('view').hidden=!renderer||phase==='physical';
    action('camera').hidden=!use3D;
    action('net').textContent=use3D?'Развёртка':'К 3D-кубу';
    if(use3D)renderer.resize?.();
  }
  function draw(cube,markers=[],force=false){
    const rebuild=force||cube.some((v,i)=>v!==drawing[i]);
    drawing=cube;marks=markers;
    cells.forEach((cell,i)=>{
      const role=markers.find(m=>m.index===i)?.role;
      cell.style.backgroundColor=swatches[cube[i]];
      cell.textContent=role==='buffer'?'○':role==='target'?'◇':cube[i]!==6&&i%9===4?FACE_NAMES[Math.floor(i/9)]:'';
    });
    if(rebuild)renderer?.setState(cube);
    renderer?.setHighlights?.(markers);
  }
  let loading=false;
  async function createScene(){
    if(loading||renderer)return;
    loading=true;
    try{
      const factory=ctx.createRenderer||(await import('../solver/renderer.mjs')).createRenderer;
      if(signal.aborted)return;
      scene.hidden=false;
      renderer=factory(scene);
      renderer.setEditable?.(false);
      scene.querySelector('canvas')?.setAttribute('aria-label','Перетащите для осмотра куба');
      view();draw(drawing,marks,true);
    }catch{renderer?.dispose();renderer=null;scene.replaceChildren();view();}
  }
  function clearTimer(){win.clearInterval(interval);interval=0;}
  function stopMotion(){animation?.abort();animation=null;}
  const dispose=()=>{ctx.stopSpeech?.();clearTimer();stopMotion();renderer?.dispose();renderer=null;};
  signal.addEventListener('abort',dispose,{once:true});

  function updateMode(){
    for(const node of all('[data-mode]'))node.setAttribute('aria-pressed',String(node.dataset.mode===mode));
    part('intro').textContent={
      recall:'Запомните буквы по кубу. После кнопки «Запомнил» куб и подсказки исчезнут. Введите цепочки рёбер и углов и отметьте экватор, если он нужен.',
      chain:'Проследите путь от буферов по неподвижному кубу. Запишите буквы рёбер и углов и решите, нужен ли экватор.',
      virtual:'После запоминания цвета скроются. Вводите установку и возврат ходами. Запад, Юг, Австралия и Экватор выполняются одной кнопкой.',
      physical:'Перемешайте свой куб по скрамблу, затем запустите таймер. После запоминания закройте глаза. Итог отметьте самостоятельно.'
    }[mode];
    action('start').textContent=mode==='chain'?'Начать проверку':'Начать запоминание';
    if(mode==='physical'&&raw)preview();
  }
  function preview(){
    raw=field('raw').value.trim();status('');
    part('ready').textContent='Начинайте с собранного куба. Белый сверху, зелёный спереди, красный справа.';
    if(!raw)return;
    try{
      const r=solve(raw);
      if(!r.steps.length)throw Error('Куб уже собран. Выберите другой скрамбл.');
      if(r.reorientation.length)part('ready').textContent+=' После скрамбла поверните куб целиком '+notation(r.reorientation.join(' '))+'.';
      return r;
    }catch(error){status(error.message);}
  }
  function generate(){
    const preset=field('preset').value;
    field('raw').readOnly=preset!=='input';
    part('filters').hidden=preset!=='custom';
    part('generate').hidden=!['custom','random'].includes(preset);
    field('raw').value='';
    status('');part('ready').textContent='';
    try{
      if(preset==='custom'){
        const config={overrides:ctx.overrides};
        for(const name of ['edges','corners','parity','breaks','flipped','twisted']){
          const val=field(name).value;
          config[name]=val===''?null:/^\d+$/.test(val)?Number(val):val;
        }
        raw=generateBlind(azbuka,config).scramble.join(' ');
      }else if(preset==='random')raw=generateScrambleMoves().join(' ');
      else if(preset==='first')raw=training;
      else if(preset==='u')raw='U';
      else raw=ctx.initialScramble||'';
      field('raw').value=raw;preview();
    }catch(error){raw='';status(error.message);}
  }

  function start(){
    ctx.stopSpeech?.();
    result=initialResult=preview();
    if(!result){if(!raw)status('Сначала подготовьте скрамбл.');return;}
    setup.hidden=true;work.hidden=false;
    phase=mode==='chain'?'chain':'memo';
    action('stop').hidden=false;action('stop').textContent='Прервать';
    for(const k of ['restart','settings','solver'])action(k).hidden=true;
    $('.bch-scene').hidden=false;
    host.closest('.bc-lesson')?.classList.add('bc-testing');
    part('grip').textContent='Белый сверху · зелёный спереди · красный справа';
    part('phase').textContent=phase==='chain'?'Чтение цепочки':'Запоминание';
    clock.hidden=false;clock.textContent=format(0);
    memoMs=0;executionMs=0;attempts=0;feedback='';assisted=false;
    practice=false;actions=[];stepIndex=0;checkpoint=0;
    moves=[];state=result.initial;frames=[state];modifier='';wide=false;
    renderer?.resetCamera?.();view();draw(state);createScene();
    started=now();clearTimer();
    interval=win.setInterval(()=>{clock.textContent=format(elapsed());},75);
    if(phase==='chain')beginChain();else beginMemo();
    work.scrollIntoView?.({block:'nearest'});
  }

  function beginChain(){
    entry={edges:'',corners:''};active=order.find(k=>result[k].length)||order[0];manualParity=false;
    if(phase==='recall')active=order[0];
    task.innerHTML=`<div class="bch-chain">${order.map(key=>`<label class="bch-entry">${names[key]}
      <input type="text" name="${key}Text" maxlength="64" spellcheck="false" autocomplete="off" placeholder="Буквы или пусто"></label>`).join('')}</div>
      <label class="bch-row bch-parity"><input name="equator" type="checkbox"> Выполнить экватор между блоками</label>
      <div class="bch-letters">${CHECHNEV_LETTERS.map(l=>`<button type="button" data-letter="${l}">${l}</button>`).join('')}</div>
      <div class="bch-row">${button('erase','⌫') }${button('switch','К углам')}${button('next','Подсказка')}</div>
      <div data-part="trace" class="bch-hint" hidden></div>
      <div data-part="alternatives" class="bch-row" hidden></div>
      <p data-part="verdict" aria-live="polite"></p>
      <div class="bch-row">${button('check','Проверить',true)}${button('break','Переплавка')}${button('reveal','Завершить и сверить')}</div>`;
    action('erase').setAttribute('aria-label','Удалить последнюю букву');
    action('next').hidden=action('break').hidden=phase==='recall'||support()==='off';
    if(phase==='recall'){
      task.insertAdjacentHTML('afterbegin','<h3>Восстановите цепочки по памяти</h3><p>Введите буквы с клавиатуры или кнопками. Пустой блок оставьте без букв. Отметьте экватор при нечётности.</p>');
      action('check').textContent='Сверить ответ';
    }
    refreshChain();
  }
  function refreshChain(hint=false,showBreaks=false){
    for(const key of order){
      const input=field(key+'Text');
      if(doc.activeElement!==input)input.value=entry[key];
      input.closest('label').classList.toggle('bch-active',key===active);
    }
    action('switch').textContent=active==='edges'?'К углам':'К рёбрам';
    const trace=part('trace'),choices=part('alternatives');
    choices.replaceChildren();choices.hidden=true;trace.hidden=true;
    part('verdict').textContent=feedback;
    action('reveal').hidden=!attempts;
    if(phase==='recall')return;
    const {result:r,error}=readChain(raw,entry,solve,initialResult);result=r;
    if(!(hint||showBreaks||support()==='guide')){draw(r.initial);return;}
    assisted=true;
    const index=error?.key===active?error.index:entry[active].length;
    const step=r[active][index];trace.hidden=false;
    if(!step){
      draw(r.initial);
      trace.textContent=error?'Проверьте выбранный блок.':names[active]+' · блок завершён.';
      return;
    }
    const source=staticSource(r,r.steps.indexOf(step));
    const isBreak=step.action==='break';
    const from=isBreak?step.buffer:source;
    const reveal=hint||support()==='guide';
    const markers=[{index:from,role:'buffer'}];
    if(reveal)markers.push({index:step.target,role:'target'});
    draw(r.initial,markers);
    trace.textContent=(isBreak?'Буфер вернулся. Начните новый цикл. ':'')+
      (reveal?'○ '+face(from)+' → ◇ '+face(step.target)+' · '+step.letter+'. ':'')+
      (step.closesCycle?'Цикл замкнётся. ':'')+
      (reveal?'Куб остаётся в исходном положении.':'');
    if(showBreaks&&!isBreak)trace.textContent+='На этом шаге переплавка не нужна.';
    if(isBreak&&(showBreaks||support()==='guide')){
      choices.hidden=false;
      const label=doc.createElement('span');label.textContent='Выберите начало цикла';choices.append(label);
      for(const opt of step.options){
        const b=doc.createElement('button');b.type='button';b.dataset.letter=opt.letter;
        b.dataset.breakAt=String(index);b.textContent=opt.letter;b.title=face(opt.target);choices.append(b);
      }
    }
  }

  function gradeRecall(){
    const {result:r}=readChain(raw,entry,solve,initialResult);
    result=r;
    const blocks=order.map(k=>[k,compareBlock(r[k],entry[k])]);
    const parityOK=manualParity===!!r.parity;
    const correct=parityOK&&blocks.every(([,report])=>!report.position);
    executionMs=elapsed();attempts=1;
    finish(correct);
    part('phase').textContent=correct?'Цепочки и чётность верны':'Сверка по памяти';
    task.innerHTML=`<div class="bch-timegrid"><div>Запоминание<strong>${format(memoMs)}</strong></div>
      <div>Ответ<strong>${format(executionMs)}</strong></div></div>`;
    for(const [key,report] of blocks){
      const section=doc.createElement('section');section.className='bch-check';
      const heading=doc.createElement('strong');
      heading.textContent=names[key]+(report.position?' · '+report.position+'-я буква · '+report.reason:' · верно');
      section.append(heading);
      for(const [label,seq] of [['Ваш ответ',report.typed],['Решатель',report.wanted]]){
        const line=doc.createElement('div'),caption=doc.createElement('span'),value=doc.createElement('b');
        caption.textContent=label;
        if(!report.position)value.textContent=pair(seq);
        else{
          for(let i=0;i<Math.max(seq.length,report.position);i++){
            if(i&&i%2===0)value.append(' ');
            if(i===report.position-1){
              const mark=doc.createElement('mark');mark.textContent=seq[i]||'–';value.append(mark);
            }else value.append(seq[i]);
          }
        }
        line.append(caption,value);section.append(line);
      }
      task.append(section);
    }
    const note=doc.createElement('p');note.className='bch-hint';
    note.textContent=(parityOK?'Верно. ':'Ошибка в чётности. ')+
      (r.parity?'Между блоками нужен экватор.':'Экватор не нужен.')+' Букв в рёбрах · '+r.edges.length+'.';
    task.append(note);
    task.insertAdjacentHTML('beforeend',button('drill','Отработать установки',true));
    work.scrollIntoView?.({block:'start'});
  }

  function checkChain(){
    if(phase==='recall'){gradeRecall();return;}
    const {result:r,error}=readChain(raw,entry,solve,initialResult);result=r;attempts++;
    for(const key of order){
      if(error?.key===key||entry[key]!==letters(r[key])){
        active=key;
        const i=error?.key===key?error.index:Math.min(entry[key].length,r[key].length);
        const reason=!r[key][i]?'лишняя буква':!entry[key][i]?'цепочка обрывается':'проверьте букву';
        feedback=names[key]+' · позиция '+(i+1)+' · '+reason+'.';
        refreshChain();return;
      }
    }
    if(manualParity!==Boolean(r.parity)){
      feedback='Буквы верны. Проверьте чётность числа рёберных букв и выбор экватора.';
      refreshChain();return;
    }
    memoMs=elapsed();finish(true);
  }

  function beginMemo(){
    task.innerHTML=`<h3>Запомните цепочки букв</h3>
      <p>${order[0]==='corners'?'Сначала углы, затем рёбра.':'Сначала рёбра, затем углы.'} Исполнение всегда начинается с рёбер.</p>
      <div data-part="memo" class="bch-hint" hidden></div>
      <div class="bch-row">${button('help','Показать подсказку')}${button('speak','Озвучить')}</div>
      <p>${mode==='recall'?'Когда будете готовы, скройте куб и запишите буквы по памяти.':mode==='physical'?'После нажатия закройте глаза. Когда закончите, остановите таймер пробелом или нажатием на большую кнопку.':'После нажатия цвета куба скроются. Выполните ходы по памяти.'}</p>
      <div class="bch-row">${button('remember','Запомнил',true)}</div>`;
    action('help').hidden=support()==='off';action('speak').hidden=true;
    if(support()==='guide')helpMemo();
  }
  function helpMemo(){
    const p=part('memo');
    if(!p.hidden){
      p.hidden=true;action('help').textContent='Показать подсказку';action('speak').hidden=true;
      ctx.stopSpeech?.();return;
    }
    assisted=true;p.hidden=false;p.replaceChildren();action('help').textContent='Скрыть подсказку';
    const lines=order.map(key=>names[key]+' · '+pair(letters(result[key])));
    if(result.parity)lines.push('После рёбер — экватор.');
    const words=ctx.images?.(result);
    if(words?.length)lines.push(words.join(' · '));
    if(settings.stories&&ctx.story){
      const story=ctx.story(result);if(story)lines.push(story);
    }
    for(const line of lines){const row=doc.createElement('p');row.textContent=line;p.append(row);}
    action('speak').hidden=!settings.voice||!ctx.speak;
  }
  function execute(){
    if(phase!=='memo')return;
    ctx.stopSpeech?.();
    memoMs=elapsed();phase=mode;
    part('phase').textContent='Исполнение';
    draw(hiddenState);renderer?.resetCamera?.();view();clock.textContent=format(0);
    part('grip').textContent='Цвета скрыты. Рёбра → экватор при нечётности → углы.';
    if(mode==='recall'){
      $('.bch-scene').hidden=true;
      part('phase').textContent='Ответ по памяти';
      beginChain();started=now();work.scrollIntoView?.({block:'start'});return;
    }
    if(mode==='physical'){
      $('.bch-scene').hidden=true;
      task.innerHTML=`<button class="bch-primary bch-finish" type="button" data-do="finish">Остановить таймер</button>
        <p>Нажмите на кнопку или пробел, когда закончите сборку.</p>`;
    }else{
      beginActions();
    }
    started=now();
    action('finish').focus({preventScroll:true});work.scrollIntoView?.({block:'nearest'});
  }

  function beginActions(){
    task.innerHTML=`
      ${practice?'<h3 data-part="target"></h3><p>Введите установку, выберите алгоритм и выполните возврат.</p>':'<h3 data-part="count">Ходов · 0</h3>'}
      <div class="bch-macros">${Object.entries(bases).map(([key,title],i)=>`<button type="button" data-base="${key}" aria-keyshortcuts="${i+1}"><span>${i+1}</span>${title}</button>`).join('')}</div>
      <div class="bch-entryline" data-part="actions" aria-live="polite"></div>
      <div class="bch-row">${button('inverse','Обратный ′')}${button('double','Двойной 2')}${button('wide','Широкий w')}</div>
      <div class="bch-keys">${taps.map(t=>`<button type="button" data-face="${t}">${t}</button>`).join('')}</div>
      <div class="bch-row">${practice?button('verify','Проверить шаг',true):button('finish','Завершить',true)}${button('undo','Отменить действие')}</div>
      ${practice?`<p data-part="step-feedback" role="status"></p><div class="bch-row">${button('clear-step','Очистить шаг')}${support()!=='off'?button('formula','Подсказка'):''}</div>`:''}
      <details><summary>Управление</summary><p>Кнопки 1–4 выполняют алгоритм целиком. Отмена убирает его за одно нажатие. В разборе виден каждый ход.</p>
      <p>Смахните по кнопке грани влево для обратного хода или вправо для двойного. На клавиатуре используйте буквы ходов. Ctrl меняет направление, Alt даёт двойной ход, Shift захватывает два слоя.</p></details>`;
    updateKeys();
  }
  function beginDrill(){
    host.closest('.bc-lesson')?.classList.add('bc-testing');
    practice=true;checkpoint=0;stepIndex=0;
    phase='virtual';moves=[];actions=[];state=result.initial;frames=[state];modifier='';wide=false;
    attempts=0;assisted=false;memoMs=0;executionMs=0;
    draw(hiddenState);$('.bch-scene').hidden=true;
    for(const key of ['restart','settings','solver'])action(key).hidden=true;
    action('stop').hidden=false;
    part('phase').textContent='Установки и возвраты';
    clock.textContent=format(0);started=now();clearTimer();
    interval=win.setInterval(()=>{clock.textContent=format(elapsed());},75);
    beginActions();work.scrollIntoView?.({block:'start'});
  }
  function verifyExchange(){
    const step=result.steps[stepIndex];
    const error=checkExchange(step,actions.slice(checkpoint));attempts++;
    if(error){part('step-feedback').textContent=error;return;}
    checkpoint=actions.length;stepIndex++;
    if(stepIndex===result.steps.length){stopSolve();return;}
    modifier='';wide=false;updateKeys();
    part('step-feedback').textContent='Верно! Переходите к следующему шагу.';
  }
  function hintExchange(){
    const step=result.steps[stepIndex];assisted=true;
    part('step-feedback').textContent=[...step.setup,'['+bases[step.key]+']',...step.undo].map(notation).join(' ');
  }
  function updateKeys(){
    const visible=actions.slice(checkpoint);
    if(practice){
      const step=result.steps[stepIndex];
      const label=step.kind==='parity'?'Экватор':(step.kind==='edge'?'Рёбра':'Углы')+' · '+step.letter;
      part('target').textContent=label+' · шаг '+(stepIndex+1)+' из '+result.steps.length;
      part('step-feedback').textContent='';
    }else part('count').textContent='Ходов · '+moves.length;
    const line=part('actions');
    line.textContent=visible.slice(-24).map(a=>a.key?'['+bases[a.key]+']':notation(a.tokens[0])).join(' ')||'Введите ходы или выберите алгоритм';
    if(visible.length>24)line.prepend('… ');
    action('undo').disabled=!visible.length;
    if(practice)action('clear-step').disabled=!visible.length;
    for(const [key,val] of [['inverse',modifier==="'"],['double',modifier==='2'],['wide',wide]])action(key).setAttribute('aria-pressed',String(val));
    for(const b of all('[data-face]'))b.textContent=notation(tapMove(b.dataset.face));
  }
  function tapMove(face,suffix=modifier){return face+(wide&&'URFDLB'.includes(face)?'w':'')+suffix;}
  function turn(token,key=null){
    if(phase!=='virtual')return;
    stopMotion();
    if(token||key){
      const tokens=key?algorithms[key]:[token];
      if(!tokens)return;
      actions.push({tokens,key,from:moves.length});
      for(const move of tokens){
        state=applyMove(state,move);moves.push(move);frames.push(state);
      }
      if(!practice&&!key&&renderer&&!net&&renderer.animateMove){
        const ctrl=new win.AbortController();animation=ctrl;
        renderer.animateMove(token,{duration:145,signal:ctrl.signal}).then(()=>{
          if(ctrl.signal.aborted||signal.aborted)return;
          animation=null;draw(hiddenState,[],true);
        }).catch(()=>{if(!ctrl.signal.aborted&&!signal.aborted)draw(hiddenState,[],true);});
      }
    }else if(actions.length>checkpoint){
      moves.length=actions.pop().from;frames.length=moves.length+1;state=frames.at(-1);assisted=true;
    }
    modifier='';wide=false;updateKeys();
  }

  function stopSolve(){
    if(!['virtual','physical'].includes(phase))return;
    executionMs=elapsed();clearTimer();stopMotion();clock.textContent=format(executionMs);
    if(phase==='virtual'){finish(isSolved(state));return;}
    phase='confirm';part('phase').textContent='Проверка результата';
    task.innerHTML=`<h3>Осмотрите свой куб</h3><p>Все шесть граней одноцветные?</p>
      <div class="bch-row">${button('pass','Собран',true)}${button('fail','Есть ошибки')}</div>`;
  }
  function finish(correct){
    clearTimer();stopMotion();phase='result';
    const replay=mode==='virtual'||practice;
    host.closest('.bc-lesson')?.classList.remove('bc-testing');
    clock.textContent=format(memoMs+executionMs);
    part('phase').textContent=!correct?'Попытка с ошибками':mode==='chain'?'Цепочка верна':'Куб собран';
    $('.bch-scene').hidden=false;
    part('grip').textContent=replay?'Положение после ваших ходов':'Исходная позиция';
    action('stop').hidden=true;
    for(const k of ['restart','settings','solver'])action(k).hidden=false;
    const breaks=result.steps.filter(x=>x.action==='break').length;
    task.innerHTML=`<div class="bch-timegrid">
      <div>${mode==='chain'?'Чтение':'Запоминание'}<strong>${format(memoMs)}</strong></div>
      ${mode==='chain'?`<div>Проверок<strong>${attempts}</strong></div>`:`<div>Исполнение<strong>${format(executionMs)}</strong></div>`}
      </div>
      <p>Рёбра · ${result.edges.length} букв<br><strong>${pair(letters(result.edges))}</strong></p>
      <p>${result.parity?'Экватор':'Без экватора'}</p>
      <p>Углы · ${result.corners.length} букв<br><strong>${pair(letters(result.corners))}</strong></p>
      <p>Переплавок · ${breaks}${assisted?' · с подсказками или отменой':''}</p>
      ${replay?`<h3 data-part="review"></h3>
      <input class="bch-range" aria-label="Ход в вашей сборке" name="review" type="range" min="0" max="${moves.length}" value="${moves.length}">
      <div class="bch-row">${button('prev','← Ход')}${button('forward','Ход →')}</div>
      <p class="bch-log" data-part="log"></p>`:''}`;
    if(mode==='chain'&&!correct){
      const note=doc.createElement('p');note.className='bch-hint';
      note.textContent='Ваш ответ · рёбра '+pair(entry.edges)+' · '+(manualParity?'экватор':'без экватора')+' · углы '+pair(entry.corners);
      task.prepend(note);
    }
    view();
    if(replay){
      if(practice){
        part('phase').textContent=correct?'Все установки верны':'Проверьте сборку';
        $('.bch-timegrid').textContent='Установки и возвраты · '+format(executionMs);
      }
      part('log').textContent=notation(moves.join(' '));review(moves.length);
    }else draw(result.initial);
    const kind=practice?'drill':mode;
    ctx.complete?.({correct,mode:kind,exercise:kind,ms:memoMs+executionMs,memoMs,executionMs,assisted,attempts,breaks,
      edges:result.edges.length,corners:result.corners.length,parity:!!result.parity});
  }
  function review(i){
    const index=Math.max(0,Math.min(moves.length,i));
    field('review').value=String(index);draw(frames[index]);
    const group=actions.find(a=>a.key&&index>a.from&&index<=a.from+a.tokens.length);
    part('review').textContent=(index?'Ход '+index+' из '+moves.length+' · '+(group?bases[group.key]+' · ':'')+notation(moves[index-1]):'Начало');
    part('grip').textContent='Ваши ходы · '+index+' / '+moves.length;
    action('prev').disabled=!index;action('forward').disabled=index===moves.length;
  }
  function reset(){
    clearTimer();stopMotion();ctx.stopSpeech?.();
    host.closest('.bc-lesson')?.classList.remove('bc-testing');
    phase='setup';setup.hidden=false;work.hidden=true;status('');updateMode();
  }

  const root=$('.bch-root');
  const on=(name,fn)=>root.addEventListener(name,fn,{signal});
  on('focusin',e=>{
    if(['chain','recall'].includes(phase)&&['edgesText','cornersText'].includes(e.target.name)){
      active=e.target.name.slice(0,-4);refreshChain();
    }
  });
  on('input',e=>{
    const {name,value,checked}=e.target;
    if(name==='raw'){status('');part('ready').textContent='';return;}
    if(name==='review'){review(Number(value));return;}
    if(!['chain','recall'].includes(phase))return;
    if(name==='equator')manualParity=checked;
    else if(['edgesText','cornersText'].includes(name)){
      active=name.slice(0,-4);entry[active]=normalize(value);
    }else return;
    feedback='';refreshChain();
  });
  on('change',e=>{
    const name=e.target.name;
    if(name==='preset')generate();
    else if(name==='raw')preview();
    else if(part('filters').contains(e.target)){
      field('raw').value=raw='';status('');
      part('ready').textContent='Нажмите «Сгенерировать», чтобы применить условия.';
    }
  });
  let gesture=null,swiped=null;
  on('pointerdown',e=>{
    swiped=null;
    const b=e.target.closest('[data-face]');
    if(!b||phase!=='virtual'||!e.isPrimary)return;
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,b};
    b.setPointerCapture?.(e.pointerId);
  });
  on('pointercancel',()=>{gesture=null;});
  on('pointerup',e=>{
    if(!gesture||gesture.id!==e.pointerId)return;
    const {x,y,b}=gesture;gesture=null;
    const dx=e.clientX-x;
    if(Math.abs(dx)>=24&&Math.abs(dx)>Math.abs(e.clientY-y)){
      swiped=b;turn(tapMove(b.dataset.face,dx<0?"'":'2'));
    }
  });
  on('click',async e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    if(b===swiped&&e.detail){swiped=null;return;}
    const {mode:choice,face,letter,breakAt,do:key}=b.dataset;
    if(choice){
      if(choice!==mode){mode=choice;field('support').value=mode==='chain'?'guide':'ask';updateMode();}
      return;
    }
    if(b.dataset.base){turn(null,b.dataset.base);return;}
    if(face){turn(tapMove(face));return;}
    if(letter&&['chain','recall'].includes(phase)){
      const prefix=entry[active].slice(0,Number(breakAt??entry[active].length));
      entry[active]=(prefix+letter).slice(0,64);feedback='';refreshChain();return;
    }
    try{
      switch(key){
        case 'generate':generate();break;
        case 'copy':
          if(!field('raw').value.trim()){status('Сначала подготовьте скрамбл.');break;}
          try{await win.navigator.clipboard.writeText(field('raw').value);if(!signal.aborted)status('Скрамбл скопирован.');}
          catch{if(!signal.aborted){field('raw').select();status('Скрамбл выделен. Скопируйте его.');}}
          break;
        case 'start':case 'restart':start();break;
        case 'settings':case 'stop':reset();break;
        case 'solver':ctx.openSolver?.(raw);break;
        case 'net':net=!net;view();break;
        case 'camera':renderer?.resetCamera?.();break;
        case 'erase':entry[active]=entry[active].slice(0,-1);feedback='';refreshChain();break;
        case 'switch':active=active==='edges'?'corners':'edges';feedback='';refreshChain();break;
        case 'next':refreshChain(true);break;
        case 'break':refreshChain(false,true);break;
        case 'check':checkChain();break;
        case 'reveal':memoMs=elapsed();finish(false);break;
        case 'help':helpMemo();break;
        case 'speak':ctx.speak?.([...part('memo').children].map(el=>el.textContent).join('. '));break;
        case 'remember':execute();break;
        case 'drill':beginDrill();break;
        case 'verify':verifyExchange();break;
        case 'formula':hintExchange();break;
        case 'clear-step':
          if(actions.length>checkpoint){
            moves.length=actions[checkpoint].from;actions.length=checkpoint;
            frames.length=moves.length+1;state=frames.at(-1);assisted=true;
            modifier='';wide=false;updateKeys();
          }
          break;
        case 'inverse':modifier=modifier==="'"?'':"'";updateKeys();break;
        case 'double':modifier=modifier==='2'?'':'2';updateKeys();break;
        case 'wide':wide=!wide;updateKeys();break;
        case 'undo':turn(null);break;
        case 'finish':stopSolve();break;
        case 'pass':case 'fail':finish(key==='pass');break;
        case 'prev':case 'forward':review(Number(field('review').value)+(key==='prev'?-1:1));break;
      }
    }catch(error){status(error.message);}
  });
  doc.addEventListener('keydown',e=>{
    if(e.defaultPrevented||!root.isConnected)return;
    if(phase==='recall'&&root.contains(e.target)){
      if(e.key==='Enter'&&e.target.matches('input[type=text]')&&!e.isComposing){
        e.preventDefault();if(!e.repeat)checkChain();
      }
      return;
    }
    if(!['virtual','physical'].includes(phase))return;
    if(e.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
    if(doc.activeElement!==doc.body&&!root.contains(doc.activeElement))return;
    if(phase==='virtual'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&/^(Digit|Numpad)[1-4]$/.test(e.code)){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat)turn(null,Object.keys(bases)[Number(e.code.at(-1))-1]);
      return;
    }
    const stop=phase==='physical'&&e.code==='Space';
    const token=phase==='virtual'&&keyMove(e);
    if(!stop&&!token)return;
    e.preventDefault();e.stopPropagation();
    if(e.repeat)return;
    if(stop)stopSolve();else turn(token);
  },{signal,capture:true});
  field('preset').value=ctx.initialScramble?'input':'u';
  field('support').value=mode==='chain'?'guide':'ask';
  updateMode();generate();
  return dispose;
}
