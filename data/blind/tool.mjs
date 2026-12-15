import {applyAlg,applyMove,CORNER_FACELETS,EDGE_FACELETS,FACE_NAMES,SOLVED} from '../solver/core.mjs';
import {generateScrambleMoves} from '../solver/scramble.mjs';
import {EQUATOR_WORD,solveBlind} from './core.mjs';
import {getMnemonic,validateOverride} from './words.mjs';
import {COURSE,DICT,SINGLE,blocks,makeStory,mnemonic,narrator,read,readCourseOverrides} from './memo.mjs';

const WORDS_KEY=DICT;
const TRAINING_KEY='rg2.blind.training.v1';
const SCRAMBLE_KEY='rg2.blind.scramble.v1';
const DICTIONARY_FORMAT='twistforge-blind-words';
const FACE_COLORS=['#f8f8f8','#f52a32','#00c853','#ffe600','#ff7a00','#1565e8'];
const COLOR_NAMES=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const TITLES={edge:'Рёбра',corner:'Углы',parity:EQUATOR_WORD};
const TABS=['letters','images','steps'];

function readStorage(window,key,fallback){
  try{return JSON.parse(window.localStorage.getItem(key))??fallback;}catch{return fallback;}
}

function writeStorage(window,key,value){
  try{window.localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
}

function readOverrides(value,{strict=false}={}){
  const parsed=Object.create(null);
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('В словаре должен быть список пар и слов.');
  const entries=Object.entries(value);
  if(entries.length>576)throw new Error('В словаре не может быть больше 576 разных пар.');
  for(const [pair,word] of entries){
    const checked=validateOverride(pair,word);
    if(checked.valid)parsed[pair]=checked.word;
    else if(strict)throw new Error(`Пара ${pair.slice(0,12)}: ${checked.error}`);
  }
  return parsed;
}

function letterCount(count){
  if(count%100>=11&&count%100<=14)return `${count} букв`;
  if(count%10===1)return `${count} буква`;
  return `${count} ${count%10>=2&&count%10<=4?'буквы':'букв'}`;
}

function groupSteps(indices,steps){
  const groups=[];
  for(let offset=0;offset<indices.length;offset+=2){
    const members=indices.slice(offset,offset+2);
    groups.push({members,pair:members.map(index=>steps[index].letter).join('')});
  }
  return groups;
}

function stickerName(index){
  const face=FACE_NAMES[Math.floor(index/9)];
  return `${face}${index%9+1}`;
}

function pieceAt(step,index){
  const groups=step.kind==='edge'?EDGE_FACELETS:CORNER_FACELETS;
  return groups.find(group=>group.includes(index));
}

function waitForFrame(duration,signal){
  if(!duration||signal.aborted)return Promise.resolve();
  return new Promise(resolve=>{
    const timer=setTimeout(done,duration);
    function done(){clearTimeout(timer);signal.removeEventListener('abort',done);resolve();}
    signal.addEventListener('abort',done,{once:true});
  });
}

export function mount(container,{trainerData,initialScramble,openItem,openCourse,toast,createRenderer}={}){
  const document=container.ownerDocument;
 const window=document.defaultView;
  const stylesheet=document.querySelector('link[data-blind-style]');
  if(!stylesheet){
    const link=document.createElement('link');
    link.rel='stylesheet';link.href=new URL('./view.css',import.meta.url).href;link.dataset.blindStyle='';
    document.head.append(link);
  }
  container.innerHTML=`
    <section class="blind-tool" aria-label="Блайнд 3×3">
      <header class="blind-heading"><h1>Блайнд 3×3</h1><p>Разбор скрамбла по азбуке Максима Чечнева</p></header>
      <form class="blind-panel blind-input" data-form="scramble">
        <label for="blind-scramble"><strong>Скрамбл 3×3</strong></label>
        <textarea id="blind-scramble" data-field="scramble" rows="2" maxlength="2000" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="R U R′ U′ F2" required></textarea>
        <div class="blind-actions">
          <button type="submit" class="blind-primary">Разобрать</button>
          <button type="button" data-action="random">Новый скрамбл</button>
          <button type="button" data-action="copy-scramble" disabled>Копировать скрамбл</button>
        </div>
        <p data-part="status" role="status" aria-live="polite"></p>
        <p data-part="error" role="alert" hidden></p>
      </form>
      <div class="blind-layout">
        <section class="blind-panel blind-stage" aria-label="Модель куба">
          <div class="blind-viewport">
            <div class="blind-canvas" data-part="canvas" hidden></div>
            <div class="blind-net" data-part="net" role="img" aria-label="Развёртка куба"></div>
          </div>
          <div class="blind-grip" aria-label="Хват для запоминания">
            <span><i style="--swatch:#f8f8f8"></i> U · белый сверху</span>
            <span><i style="--swatch:#00c853"></i> F · зелёный спереди</span>
            <span><i style="--swatch:#f52a32"></i> R · красный справа</span>
          </div>
          <div class="blind-actions blind-view-controls">
            <button type="button" data-action="net" aria-pressed="false" hidden>Развёртка</button>
            <button type="button" data-action="camera" hidden>К исходному виду</button>
          </div>
          <div class="blind-orientation" data-part="orientation" hidden>
            <p>Перед чтением поверни весь куб <code data-part="orientation-moves"></code>.</p>
            <button type="button" data-action="orientation">Показать поворот</button>
          </div>
          <div class="blind-marker-legend" data-part="markers" hidden><span>◯ Буфер</span><span>◇ Назначение</span></div>
          <div class="blind-playback" data-part="playback" hidden>
            <div class="blind-actions" aria-label="Управление ходами">
              <button type="button" data-action="back" aria-label="Предыдущий ход">← Ход</button>
              <button type="button" data-action="play" class="blind-primary">Проиграть</button>
              <button type="button" data-action="next" aria-label="Следующий ход">Ход →</button>
              <button type="button" data-action="restart">С начала</button>
            </div>
            <p data-part="progress" class="blind-progress" aria-live="polite"></p>
          </div>
        </section>
        <section class="blind-panel blind-result" aria-label="Цепочка запоминания">
          <div class="blind-result-heading">
            <strong>Цепочка запоминания</strong>
            <label class="blind-switch"><input type="checkbox" data-field="training"> Скрыть ответ</label>
          </div>
          <p data-part="empty">Вставь скрамбл или создай новый. Здесь появятся буквы по азбуке Максима Чечнева.</p>
          <div class="blind-reveal" data-part="reveal" hidden>
            <p>Проследи путь от буфера самостоятельно. Затем сверь ответ.</p>
            <div class="blind-actions">
              <button type="button" data-action="reveal-one">Открыть одну букву</button>
              <button type="button" data-action="reveal-all" class="blind-primary">Показать ответ</button>
              <button type="button" data-action="conceal" hidden>Скрыть снова</button>
            </div>
          </div>
          <div class="blind-tabs" data-part="tabs" role="group" aria-label="Представление цепочки" hidden>
            <button type="button" data-tab="letters" aria-pressed="true">Буквы</button>
            <button type="button" data-tab="images" aria-pressed="false">Образы</button>
            <button type="button" data-tab="steps" aria-pressed="false">По шагам</button>
          </div>
          <div data-part="memo"></div>
          <p data-part="memo-help" class="blind-memo-help" hidden></p>
          <div data-part="detail"></div>
          <div data-part="copy-result" class="blind-actions blind-copy" hidden><button type="button" data-action="copy-result">Копировать буквы</button></div>
        </section>
      </div>
      <details class="blind-panel blind-dictionary">
        <summary>Мой словарь</summary>
        <p>Одно слово закрепляется за парой в рёбрах и углах. Чтобы заменить слово, выбери образ в ответе или введи пару здесь.</p>
        <form data-form="word" class="blind-word-form">
          <label>Пара <input data-field="pair" maxlength="2" placeholder="КР" required></label>
          <label>Слово <input data-field="word" maxlength="60" placeholder="крапива" required></label>
          <button type="submit" class="blind-primary">Сохранить</button>
          <button type="button" data-action="reset-word">Вернуть исходное</button>
        </form>
        <p class="blind-edit-status" data-part="edit-status" role="status" aria-live="polite"></p>
        <details class="blind-transfer">
          <summary>Перенести свои слова на другое устройство</summary>
          <label for="blind-dictionary-copy">Данные словаря</label>
          <textarea id="blind-dictionary-copy" data-field="dictionary" rows="4" maxlength="65536" spellcheck="false" placeholder="Вставь сюда данные словаря с другого устройства"></textarea>
          <div class="blind-actions">
            <button type="button" data-action="export-words">Копировать мои слова</button>
            <button type="button" data-action="import-words">Добавить из поля</button>
          </div>
        </details>
      </details>
    </section>`;
  const root=container.querySelector('.blind-tool');
  const field=name=>root.querySelector(`[data-field="${name}"]`);
  const part=name=>root.querySelector(`[data-part="${name}"]`);
  const action=name=>root.querySelector(`[data-action="${name}"]`);
  const reduceMotion=()=>window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  const settings=read(window,COURSE).settings||{};
  const singles=read(window,SINGLE);
  const lifetime=new window.AbortController();
  const {speak,stopSpeech}=narrator(window,settings,toast||setStatus,lifetime.signal);
  if(openCourse)action('copy-scramble').after(button('Курс блайнда',{action:'course'}));
  let overrides=Object.create(null);
  try{overrides=readOverrides(readStorage(window,WORDS_KEY,{}));}catch{}
  const imageFor=code=>mnemonic(code,overrides,singles);
  const images=()=>blocks(result,settings.order,imageFor);
  const reading=()=>settings.stories===true?makeStory(images()):images().join(', ');
  const canRead=()=>tab==='images'&&fullAnswer()&&result.steps.length>0&&!field('training').checked;
  let result=null,stepIndex=-1,moveIndex=0,visible=0,tab='letters',selectedImage=null;
  let visualState=Uint8Array.from(SOLVED),renderer=null,showNet=true,disposed=false;
  let playback=null,playing=false,orientationPlaying=false;
  field('training').checked=readStorage(window,TRAINING_KEY,false)===true;

  function node(tag,text,className){
    const element=document.createElement(tag);
    if(text!==undefined)element.textContent=text;
    if(className)element.className=className;
    return element;
  }

  function button(text,data,className){
    const element=node('button',text,className);element.type='button';
    Object.assign(element.dataset,data);return element;
  }

  const stickers=[];
  for(const [faceIndex,face] of FACE_NAMES.entries()){
    const grid=node('div',undefined,`blind-face blind-face-${face}`);
    for(let offset=0;offset<9;offset++){
      const sticker=node('span');stickers.push(sticker);grid.append(sticker);
      sticker.dataset.facelet=String(faceIndex*9+offset);
    }
    part('net').append(grid);
  }

  const currentStep=()=>result?.steps[stepIndex];
  let revealedEmpty=false;
  function fullAnswer(){
    return Boolean(result&&visible===result.steps.length&&(!field('training').checked||result.steps.length||revealedEmpty));
  }

  function currentMarkers(){
    const step=currentStep();
    if(!step||stepIndex>=visible||orientationPlaying||step.kind==='parity'||(moveIndex>0&&moveIndex<step.moves.length))return [];
    return [{index:step.buffer,role:'buffer'},{index:step.target,role:'target'}];
  }

  function setVisual(state){
    visualState=Uint8Array.from(state);
    const markers=currentMarkers();
    const byIndex=new Map(markers.map(marker=>[marker.index,marker.role]));
    for(const [index,element] of stickers.entries()){
      const color=visualState[index],role=byIndex.get(index);
      element.style.setProperty('--swatch',FACE_COLORS[color]);
      element.dataset.marker=role||'';
      element.textContent=role==='buffer'?'◯':role==='target'?'◇':index%9===4?FACE_NAMES[Math.floor(index/9)]:'';
      element.title=`${stickerName(index)} · ${COLOR_NAMES[color]}`;
    }
    part('markers').hidden=!markers.length;
    const description=markers.length?` Буфер ${stickerName(markers[0].index)}. Назначение ${stickerName(markers[1].index)}.`:'';
    part('net').setAttribute('aria-label','Развёртка куба.'+description);
    renderer?.setState(visualState);
    renderer?.setHighlights?.(markers);
    part('canvas').querySelector('canvas')?.setAttribute('aria-label','Трёхмерный куб. Перетащи, чтобы повернуть вид.'+description);
  }

  function showModel(){
    part('canvas').hidden=showNet||!renderer;
    part('net').hidden=!showNet&&Boolean(renderer);
    action('net').hidden=!renderer;
    action('net').setAttribute('aria-pressed',String(showNet));
    action('net').textContent=showNet?'Показать 3D':'Развёртка';
    action('camera').hidden=showNet||!renderer;
    if(!showNet)renderer?.resize?.();
  }

  const ready=Promise.resolve().then(async()=>{
    const factory=createRenderer|| (await import('../solver/renderer.mjs')).createRenderer;
    if(disposed)return false;
    part('canvas').hidden=false;
    renderer=factory(part('canvas'));
    renderer.setEditable?.(false);
    showNet=false;showModel();setVisual(visualState);
    return true;
  }).catch(()=>{part('canvas').replaceChildren();renderer=null;showNet=true;showModel();return false;});

  function stopPlayback(){
    playback?.abort();playback=null;playing=false;orientationPlaying=false;
  }

  function stepState(){
    const step=currentStep();
    if(!step)return result?.initial||SOLVED;
    if(moveIndex===0)return step.before;
    if(moveIndex>=step.moves.length)return step.after;
    return applyAlg(step.before,step.moves.slice(0,moveIndex));
  }

  function setStatus(message,error=false){
    part('status').textContent=error?'':message;
    part('error').textContent=error?message:'';
    part('error').hidden=!error;
  }

  function parseScramble(raw){
    const text=raw.trim();
    if(!text)return;
    stopSpeech();
    try{
      const azbuka=trainerData?.azbuka;
      const complete=solveBlind(text,azbuka,{overrides:readCourseOverrides(window,azbuka)});
      stopPlayback();result=complete;moveIndex=0;selectedImage=null;revealedEmpty=false;
      field('scramble').value=complete.scramble.join(' ')||text;
      writeStorage(window,SCRAMBLE_KEY,field('scramble').value);
      visible=field('training').checked?0:complete.steps.length;
      stepIndex=visible?0:-1;
      if(!visible)tab='letters';
      renderer?.resetCamera?.();
      setVisual(complete.initial);
      setStatus(field('training').checked?'Куб готов для самостоятельного разбора.':'Разбор готов.');
      renderResult();
    }catch(error){
      stopPlayback();result=null;stepIndex=-1;moveIndex=0;visible=0;selectedImage=null;
      setVisual(SOLVED);renderResult();
      setStatus(error instanceof Error?error.message:'Не удалось разобрать скрамбл.',true);
    }
  }

  function setTraining(){
    stopSpeech();
    writeStorage(window,TRAINING_KEY,field('training').checked);
    if(!result)return;
    stopPlayback();moveIndex=0;selectedImage=null;revealedEmpty=false;
    visible=field('training').checked?0:result.steps.length;
    stepIndex=visible?0:-1;
    if(!visible)tab='letters';
    setVisual(result.initial);
    setStatus(visible?'Разбор готов.':'Куб готов для самостоятельного разбора.');
    renderResult();
  }

  function reveal(one){
    if(!result)return;
    if(one&&visible<result.steps.length){
      if(result.steps[visible]?.kind==='parity')visible++;
      if(visible<result.steps.length)visible++;
      if(result.steps[visible]?.kind==='parity')visible++;
    }else{
      visible=result.steps.length;revealedEmpty=true;
    }
    if(stepIndex<0&&visible){stepIndex=0;moveIndex=0;setVisual(result.initial);}
    renderResult();
  }

  function select(index,{resetCamera=false}={}){
    if(!Number.isInteger(index)||index<0||index>=visible)return;
    stopPlayback();stepIndex=index;moveIndex=0;
    if(resetCamera)renderer?.resetCamera?.();
    setVisual(stepState());renderResult();
  }

  function stepIndices(kind){
    return result.steps.slice(0,visible).flatMap((step,index)=>step.kind===kind?[index]:[]);
  }

  function renderMemo(){
    const output=part('memo');output.replaceChildren();
    part('memo-help').hidden=true;
    if(!result||!visible&&!fullAnswer())return;
    const complete=fullAnswer();
    if(complete&&!result.steps.length){
      output.append(node('p','Куб уже собран. Ходы не нужны.','blind-solved'));return;
    }
    // The chosen mnemonic order never changes the order of physical moves.
    const reverse=tab==='images'&&complete&&settings.order==='corners';
    if(reverse)output.append(node('p','Запоминайте углы первыми. Выполняйте ходы с рёбер.','blind-memo-help'));
    for(const kind of reverse?['corner','parity','edge']:['edge','parity','corner']){
      const indices=stepIndices(kind);
      if(kind==='parity'){
        if(indices.length){
          const index=indices[0],marker=button(EQUATOR_WORD,{step:String(index)},'blind-equator');
          marker.setAttribute('aria-label','экватор, переход между рёбрами и углами');
          marker.setAttribute('aria-pressed',String(stepIndex===index));output.append(marker);
        }
        continue;
      }
      if(!indices.length&&!complete)continue;
      const block=node('section',undefined,'blind-memo-block'),heading=node('h3',TITLES[kind]);
      block.dataset.kind=kind;
      if(complete)heading.append(node('small',` · ${letterCount(indices.length)}`));
      block.append(heading);
      if(!indices.length){block.append(node('p','Уже собраны.'));output.append(block);continue;}
      if(tab==='steps'&&complete){
        const options=node('div',undefined,'blind-step-list');
        for(const index of indices){
          const step=result.steps[index];
          const label=step.action==='break'?`${step.letter} · Переплавка`:step.letter;
          const item=button(label,{step:String(index)},'blind-step-choice');
          item.setAttribute('aria-pressed',String(stepIndex===index));options.append(item);
        }
        block.append(options);
      }else{
        const options=node('div',undefined,'blind-pairs');
        for(const {members,pair} of groupSteps(indices,result.steps)){
          if(tab==='images'&&complete){
            const word=getMnemonic(pair,overrides);
            const entry=button(imageFor(pair),{image:pair,step:String(members[0])},'blind-word');
            entry.title=word?.hint||(pair.length===1?'Одиночная буква':'Показать пару');
            entry.setAttribute('aria-pressed',String(selectedImage?.index===members[0]));
            options.append(entry);continue;
          }
          const group=node('span',undefined,'blind-pair');
          if(members.length===1&&complete)group.classList.add('blind-single');
          for(const index of members){
            const step=result.steps[index];
            const entry=button(step.letter,{step:String(index)},'blind-letter');
            const note=step.action==='break'?', переплавка буфера':'';
            entry.setAttribute('aria-label',`${step.letter}${note}`);
            entry.setAttribute('aria-pressed',String(stepIndex===index));
            if(step.action==='break'){entry.classList.add('blind-break');entry.title='Начало переплавки буфера';}
            group.append(entry);
          }
          options.append(group);
        }
        block.append(options);
      }
      output.append(block);
    }
    if(canRead()){
      if(settings.stories===true){
        const story=node('section',undefined,'blind-image-detail');
        story.dataset.part='story';
        story.append(node('h3','История'),node('p',reading()));
        output.append(story);
      }
      if(settings.voice===true){
        const controls=node('div',undefined,'blind-actions');
        controls.append(button(settings.stories===true?'Прочитать историю':'Прочитать образы',{action:'read-images'}),
          button('Остановить чтение',{action:'stop-reading'}));
        output.append(controls);
      }
    }
    if(complete&&tab==='letters'&&result.steps.some(step=>step.action==='break')){
      part('memo-help').textContent='Точка над буквой отмечает начало переплавки буфера.';part('memo-help').hidden=false;
    }
  }

  function moveGroups(step){
    return [
      ['Установочные ходы',step.setup],
      [step.name,step.algorithm],
      ['Обратные ходы',step.undo],
    ].filter(([,moves])=>moves.length);
  }

  function renderDetail(){
    const output=part('detail');output.replaceChildren();
    const step=currentStep();
    if(!step||!fullAnswer())return;
    if(selectedImage&&tab==='images'){
      const word=getMnemonic(selectedImage.pair,overrides);
      const image=node('section',undefined,'blind-image-detail');
      image.append(node('strong',`${selectedImage.pair} — ${imageFor(selectedImage.pair)}`));
      if(word?.hint)image.append(node('p',word.hint));
      if(word)image.append(button('Заменить образ',{editPair:word.pair}));
      else image.append(node('p','Одиночная буква в конце блока. Образ можно изменить в словаре курса.'));
      output.append(image);
    }
    const detail=node('section',undefined,'blind-shot');
    const heading=step.kind==='parity'?EQUATOR_WORD:`${TITLES[step.kind]} · ${step.letter}`;
    const header=node('div',undefined,'blind-shot-header');
    header.append(node('h3',heading));
    header.append(node('span',`Шаг ${stepIndex+1} из ${result.steps.length}`));
    detail.append(header);
    if(step.kind==='parity'){
      detail.append(node('p','Число рёберных букв нечётное. Этот переход выполняется один раз перед углами.'));
    }else{
      const source=pieceAt(step,step.buffer),destination=pieceAt(step,step.target);
      const colors=source.map(index=>COLOR_NAMES[step.before[index]]).join(' · ');
      const address=group=>group.map(index=>FACE_NAMES[Math.floor(index/9)]).join('');
      detail.append(node('p',`В буфере ${address(source)} — ${colors}.`));
      detail.append(node('p',`Наклейка ${stickerName(step.buffer)} → ${stickerName(step.target)} на позиции ${address(destination)}.`));
      const notes=[];
      if(step.action==='break')notes.push('Переплавка буфера');
      if(step.inPlaceOrientation)notes.push(step.kind==='edge'?'ребро на месте, но перевёрнуто':'угол на месте, но скручен');
      if(step.closesCycle)notes.push('цикл закрывается');
      if(notes.length)detail.append(node('p',notes.join(' · '),'blind-shot-note'));
    }
    let order=0;
    for(const [name,moves] of moveGroups(step)){
      const row=node('div',undefined,'blind-move-group');row.append(node('span',name));
      const tokens=node('div',undefined,'blind-moves');
      for(const token of moves){
        const index=order++;
        const chip=node('code',token);chip.dataset.move=String(index);
        tokens.append(chip);
      }
      row.append(tokens);detail.append(row);
    }
    const actions=node('div',undefined,'blind-actions');
    actions.append(button('К кубу',{action:'model'},'blind-to-model'));
    if(stepIndex>0)actions.append(button('← Предыдущий шаг',{step:String(stepIndex-1)}));
    if(stepIndex+1<visible)actions.append(button('Дальше по цепочке →',{step:String(stepIndex+1)}));
    if(step.lessonId&&openItem)actions.append(button('Открыть урок',{lesson:step.lessonId}));
    detail.append(actions);output.append(detail);
    renderPosition();
  }

  function renderPosition(){
    const step=currentStep(),complete=fullAnswer(),last=step&&stepIndex===result.steps.length-1&&moveIndex===step.moves.length;
    part('playback').hidden=!step||!complete;
    part('progress').textContent=last?'Куб собран':step?`Ход ${moveIndex} из ${step.moves.length} · шаг ${stepIndex+1}/${result.steps.length}`:'';
    for(const chip of part('detail').querySelectorAll('[data-move]')){
      const index=Number(chip.dataset.move);
      chip.classList.toggle('is-done',index<moveIndex);
      chip.classList.toggle('is-current',index===moveIndex);
      if(index===moveIndex)chip.setAttribute('aria-current','step');else chip.removeAttribute('aria-current');
    }
    const busy=Boolean(playback);
    action('back').disabled=busy||!step||stepIndex===0&&moveIndex===0;
    action('next').disabled=busy||!step||last;
    action('play').disabled=!step||last||busy&&!playing;
    action('play').textContent=playing?'Пауза':'Проиграть';
    action('restart').disabled=!step||stepIndex===0&&moveIndex===0&&!busy;
    action('orientation').disabled=busy;
  }

  function renderResult(){
    const complete=fullAnswer(),training=field('training').checked;
    part('empty').hidden=Boolean(result);
    part('reveal').hidden=!result||!training;
    action('reveal-one').hidden=complete;
    action('reveal-all').hidden=complete;
    action('conceal').hidden=!complete&&visible===0;
    part('reveal').querySelector('p').hidden=complete;
    part('tabs').hidden=!complete||!result.steps.length;
    part('copy-result').hidden=!complete||!result.steps.length;
    action('copy-result').textContent=tab==='images'?'Копировать образы':'Копировать буквы';
    for(const option of root.querySelectorAll('[data-tab]'))option.setAttribute('aria-pressed',String(option.dataset.tab===tab));
    action('copy-scramble').disabled=!result;
    part('orientation').hidden=!result?.reorientation.length;
    part('orientation-moves').textContent=result?.reorientation.join(' ')||'';
    renderMemo();renderDetail();renderPosition();
  }

  async function showMove(token,signal,fallbackDelay){
    if(renderer&&!showNet){
      try{await renderer.animateMove(token,{duration:reduceMotion()?0:235,signal});}
      catch(error){
        if(signal.aborted||disposed)return;
        renderer.dispose();renderer=null;showNet=true;showModel();
      }
    }else if(fallbackDelay&&!reduceMotion())await waitForFrame(150,signal);
  }

  async function forward(signal,fallbackDelay){
    let step=currentStep();
    if(!step||stepIndex>=visible)return false;
    if(moveIndex>=step.moves.length){
      if(stepIndex+1>=visible)return false;
      stepIndex++;moveIndex=0;selectedImage=null;step=currentStep();
      setVisual(step.before);renderMemo();renderDetail();
    }
    const token=step.moves[moveIndex];
    const next=moveIndex+1;
    // Keep markers aligned to the selected addresses at the ends of a shot.
    renderer?.setHighlights?.([]);
    await showMove(token,signal,fallbackDelay);
    if(signal.aborted||disposed)return false;
    moveIndex=next;setVisual(stepState());renderPosition();
    return true;
  }

  async function run(continuous=false){
    if(!fullAnswer()||!currentStep()||playback)return;
    const controller=new AbortController();playback=controller;playing=continuous;
    try{
      renderPosition();
      do{if(!await forward(controller.signal,continuous))break;}while(continuous&&!controller.signal.aborted);
    }finally{
      if(playback===controller){playback=null;playing=false;renderPosition();}
    }
  }

  function backward(){
    stopPlayback();
    if(moveIndex>0)moveIndex--;
    else if(stepIndex>0){stepIndex--;moveIndex=Math.max(0,currentStep().moves.length-1);selectedImage=null;}
    setVisual(stepState());renderResult();
  }

  async function animateOrientation(){
    if(!result?.reorientation.length||playback)return;
    const controller=new AbortController();playback=controller;orientationPlaying=true;
    renderPosition();renderer?.resetCamera?.();
    setVisual(result.scrambled);setStatus('Поворот всего куба к хвату для чтения.');
    try{
      for(const token of result.reorientation){
        await showMove(token,controller.signal,true);
        if(controller.signal.aborted||disposed)return;
        setVisual(applyMove(visualState,token));
      }
      stepIndex=visible?0:-1;moveIndex=0;selectedImage=null;
      setStatus('Белый сверху · зелёный спереди · красный справа.');
    }finally{
      if(playback===controller){playback=null;orientationPlaying=false;setVisual(stepState());renderResult();}
    }
  }

  function copyMessage(text,message){
    const clipboard=document.defaultView?.navigator.clipboard;
    if(!clipboard?.writeText){setStatus('Буфер обмена недоступен. Ты можешь выделить запись вручную.');return;}
    clipboard.writeText(text).then(()=>{if(!disposed)(toast||setStatus)(message);}).catch(()=>{
      if(!disposed)setStatus('Буфер обмена недоступен. Ты можешь выделить запись вручную.');
    });
  }

  function answerText(){
    if(tab==='images')return images().join(' · ');
    return ['edge','parity','corner'].flatMap(kind=>{
      const indices=stepIndices(kind);
      if(!indices.length)return [];
      if(kind==='parity')return [EQUATOR_WORD];
      return groupSteps(indices,result.steps).map(({pair})=>pair);
    }).join(' · ');
  }

  function displayPair(pair,focus=false){
    const word=getMnemonic(pair,overrides);
    field('pair').value=pair;
    field('word').value=word?.word||'';
    part('edit-status').textContent=word?.hint||'';
    if(focus){root.querySelector('.blind-dictionary').open=true;field('word').focus();}
  }

  function storeOverrides(next){
    stopSpeech();
    overrides=next;
    const saved=writeStorage(window,WORDS_KEY,overrides);
    renderResult();return saved;
  }

  function saveWord(){
    const pair=field('pair').value.normalize('NFC').trim().toUpperCase();
    const checked=validateOverride(pair,field('word').value);
    if(!checked.valid){part('edit-status').textContent=checked.error;return;}
    const saved=storeOverrides({...overrides,[pair]:checked.word});
    field('pair').value=pair;field('word').value=checked.word;
    part('edit-status').textContent=saved?`${pair} — ${checked.word} сохранено.`:'Слово изменено на эту сессию. Хранилище недоступно.';
  }

  function resetWord(){
    const pair=field('pair').value.normalize('NFC').trim().toUpperCase();
    if(!getMnemonic(pair)){part('edit-status').textContent='Введи две буквы азбуки Чечнева.';return;}
    const next={...overrides};delete next[pair];
    const saved=storeOverrides(next);displayPair(pair);
    part('edit-status').textContent=saved?'Исходный образ возвращён.':'Исходный образ возвращён на эту сессию.';
  }

  function transferWords(mode){
    const input=field('dictionary');
    if(mode==='export'){
      input.value=JSON.stringify({format:DICTIONARY_FORMAT,version:1,words:overrides},null,2);
      copyMessage(input.value,'Твои слова скопированы');return;
    }
    try{
      if(input.value.length>65536)throw new Error('Вставленный словарь слишком большой.');
      const record=JSON.parse(input.value);
      if(record?.format!==DICTIONARY_FORMAT||record?.version!==1)throw new Error('Не удалось распознать словарь TwistForge.');
      const imported=readOverrides(record.words,{strict:true});
      const saved=storeOverrides({...overrides,...imported});
      part('edit-status').textContent=`Добавлено записей: ${Object.keys(imported).length}.${saved?'':' Изменения действуют в этой сессии.'}`;
    }catch(error){part('edit-status').textContent=error instanceof SyntaxError?'Вставь полные данные словаря.':error.message;}
  }

  root.addEventListener('submit',event=>{
    event.preventDefault();
    if(event.target.dataset.form==='scramble')parseScramble(field('scramble').value);
    if(event.target.dataset.form==='word')saveWord();
  });
  root.addEventListener('change',event=>{
    if(event.target===field('training'))setTraining();
    if(event.target===field('pair'))displayPair(field('pair').value.normalize('NFC').trim().toUpperCase());
  });
  root.addEventListener('input',event=>{
    if(event.target===field('scramble')&&result)setStatus('Нажми «Разобрать», чтобы обновить куб и цепочку.');
  });
  root.addEventListener('keydown',event=>{
    if(event.target===field('scramble')&&event.key==='Enter'&&(event.ctrlKey||event.metaKey)){
      event.preventDefault();parseScramble(field('scramble').value);
    }
  });
  root.addEventListener('click',event=>{
    const target=event.target.closest('button');
    if(!target||target.disabled)return;
    const data=target.dataset;
    if(data.tab&&TABS.includes(data.tab)){
      stopSpeech();tab=data.tab;selectedImage=null;renderResult();return;
    }
    if(data.step!==undefined){
      const index=Number(data.step);
      selectedImage=data.image?{index,pair:data.image}:null;
      select(index);
      part('memo').querySelector(`[data-step="${index}"]`)?.focus({preventScroll:true});
      if(data.image)part('detail').querySelector('.blind-image-detail')?.scrollIntoView?.({block:'nearest'});
      else if(fullAnswer())part('detail').querySelector('.blind-shot')?.scrollIntoView?.({block:'nearest'});
      return;
    }
    if(data.editPair){displayPair(data.editPair,true);return;}
    if(data.lesson){openItem?.(data.lesson);return;}
    switch(data.action){
      case 'course':stopSpeech();openCourse?.();break;
      case 'read-images':if(canRead()&&settings.voice===true)speak(reading());break;
      case 'stop-reading':stopSpeech();break;
      case 'random':{
        try{parseScramble(generateScrambleMoves({previousMoves:result?.scramble}).join(' '));}
        catch(error){setStatus(error.message,true);}
        break;
      }
      case 'copy-scramble':if(result)copyMessage(result.scramble.join(' ')||field('scramble').value,'Скрамбл скопирован');break;
      case 'copy-result':if(fullAnswer())copyMessage(answerText(),'Цепочка скопирована');break;
      case 'net':showNet=!showNet;showModel();break;
      case 'camera':renderer?.resetCamera?.();break;
      case 'model':part('canvas').parentElement.scrollIntoView?.({block:'start'});break;
      case 'orientation':void animateOrientation();break;
      case 'back':backward();break;
      case 'next':void run();break;
      case 'play':if(playing){stopPlayback();setVisual(stepState());renderPosition();}else void run(true);break;
      case 'restart':select(0,{resetCamera:true});break;
      case 'reveal-all':reveal(false);break;
      case 'reveal-one':reveal(true);break;
      case 'conceal':setTraining();break;
      case 'reset-word':resetWord();break;
      case 'export-words':transferWords('export');break;
      case 'import-words':transferWords('import');break;
    }
  });

  function pause(){
    stopSpeech();
    if(!playback)return;
    stopPlayback();setVisual(stepState());renderPosition();
  }
  document.defaultView?.addEventListener('blur',pause);
  document.defaultView?.addEventListener('rg2:pause',pause);
  setVisual(SOLVED);showModel();renderResult();
  const saved=initialScramble??readStorage(window,SCRAMBLE_KEY,'');
  if(typeof saved==='string'&&saved.trim())parseScramble(saved.replaceAll('_',' '));
  container.blindTool={
    ready,
    debug(){return {result,stepIndex,moveIndex,visible,tab,playing,orientationPlaying,showNet,visualState:[...visualState],markers:currentMarkers(),overrides:{...overrides},renderer:renderer?.getVisualState?.()??null};},
  };
  return ()=>{
    disposed=true;lifetime.abort();stopPlayback();document.defaultView?.removeEventListener('blur',pause);
    document.defaultView?.removeEventListener('rg2:pause',pause);
    renderer?.dispose();delete container.blindTool;root.remove();
  };
}
