import { EDGE_FACELETS, CORNER_FACELETS, FACE_NAMES, SOLVED } from '../solver/core.mjs';
import { getMnemonic } from './words.mjs';
import { listStickers } from './course-engine.mjs';

const key='rg2.blind.letters.v1';
const names=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const grip=['сверху','справа','спереди','снизу','слева','сзади'];
const views=[[-62,-23],[-22,-72],[-22,-23],[62,-23],[-22,72],[-22,157]];
const alphabetModes={map:'Карта',recognize:'Цвета → буква',locate:'Буква → наклейка',buffer:'Из буфера',speed:'За минуту'};
const memoryModes={pair:'Пара → слово',word:'Слово → пара',single:'Одна буква',sequence:'Цепочка букв',recall:'Порядок образов'};
const tag={edge:'Ребро',corner:'Угол'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,label,active)=>`<button type="button" data-blt="${esc(action)}"${active===undefined?'':' aria-pressed="'+active+'"'}>${esc(label)}</button>`;
const tabs=(modes,mode)=>`<div class="blt-tabs" role="group" aria-label="Режим">${Object.keys(modes).map(k=>button('mode-'+k,modes[k],mode===k)).join('')}</div>`;
const sample=arr=>arr[Math.floor(Math.random()*arr.length)];
const swatch=color=>`<i class="blt-dot blt-color-${color}"></i>${names[color]}`;
const colorRow=colors=>`<div class="blt-colors">${colors.map(c=>' <span>'+swatch(c)+'</span>').join('')}</div>`;
const keyboard=letters=>`<div class="blt-keys">${letters.map(l=>button('key-'+l,l)).join('')}</div>`;
const bounded=(n,min,max,def)=>Number.isInteger(n)&&n>=min&&n<=max?n:def;
const targetName=index=>FACE_NAMES[SOLVED[index]]+((index%9)+1);
const timeMS=()=>Date.now();

function getData(win){
  let raw;
  try {raw=JSON.parse(win.localStorage.getItem(key));}catch{}
  const counts=Array.from({length:54},(_,i)=>{
    const record=raw?.counts?.[i];
    return [0,1].map(n=>bounded(record?.[n],0,1e8,0));
  });
  return {counts,n:bounded(raw?.n,2,12,4),sec:bounded(raw?.sec,0,180,30),odd:raw?.odd===true,distraction:raw?.distraction===true};
}

export function mountLetters(host,ctx,mode){
  const win=host.ownerDocument.defaultView;
  const root=host.ownerDocument.createElement('section');
  root.className='blt';
  host.replaceChildren(root);
  const data=getData(win);
  let timer=0,warned=false;
  const save=()=>{
    try{win.localStorage.setItem(key,JSON.stringify(data));}
    catch{if(!warned)ctx.toast?.('Не удалось сохранить статистику азбуки.');warned=true;}
  };
  const cancel=()=>{win.clearInterval(timer);};
  function countdown(sec,done){
    cancel();
    if(!sec)return;
    const end=timeMS()+sec*1000;
    timer=win.setInterval(()=>{
      const now=Math.ceil((end-timeMS())/1000);
      if(now<=0){cancel();done();return;}
      const clock=root.querySelector('.blt-time');
      if(clock)clock.textContent=now+' с';
    },200);
  }
  const clock={cancel,countdown};
  ctx.signal.addEventListener('abort',cancel,{once:true});
  if(mode==='memory')mountMemory(root,ctx,data,save,clock);
  else mountAlphabet(root,ctx,data,save,clock);
}

// Cyclic order identifies the sticker the student is reading. In a buffer
// exercise the leading colour must move to the U sticker of UR or UBL.
function oriented(index,kind){
  const groups=kind==='edge'?EDGE_FACELETS:CORNER_FACELETS;
  const piece=groups.find(g=>g.includes(index)),at=piece.indexOf(index);
  return [...piece.slice(at),...piece.slice(0,at)];
}
function mountAlphabet(root,ctx,data,save,clock){
  const items=['edge','corner'].flatMap(kind=>listStickers(ctx.azbuka,kind).map(item=>({
    ...item,kind,piece:oriented(item.target,kind),face:SOLVED[item.target]
  })));
  const byIndex=new Map(items.map(item=>[item.target,item]));
  const $=s=>root.querySelector(s);
  let mode=Object.hasOwn(alphabetModes,ctx.startMode)?ctx.startMode:'map';
  let kind=['corner','edge'].includes(ctx.startKind)?ctx.startKind:'all',face=-1;
  let active=null,answer=null,show=true,flat=false,round=null,started=0,open=false;
  let tilt=-28,yaw=-36,drag=null,suppress=0;
  const pool=()=>items.filter(x=>(kind==='all'||x.kind===kind)&&(face<0||face===x.face)&&(mode!=='buffer'||!x.buffer));
  const statsOf=item=>data.counts[item.target];
  function pick(){
    const available=pool();
    const candidates=available.length>1?available.filter(item=>item!==active):available;
    const weights=candidates.map(x=>{
      const [hit,miss]=statsOf(x);
      return hit+miss===0?2:1+5*miss/(hit+miss);
    });
    let relative=Math.random()*weights.reduce((a,b)=>a+b,0);
    return candidates.find((_,i)=>(relative-=weights[i])<0)||candidates[0];
  }
  function position(){
    if(!active)return null;
    return mode==='buffer' ? items.find(x=>x.kind===active.kind&&x.primary) : active;
  }
  function aim(index){
    const c=SOLVED[index];
    [tilt,yaw]=views[c];
    if(mode==='buffer'){tilt=-37;yaw=active.kind==='edge'?-37:138;}
  }
  function next(){
    answer=null;
    active=pick();
    if(mode==='locate'){tilt=-28;yaw=-36;}
    else aim(position().target);
    started=timeMS();
  }
  function start(reset=true){
    clock.cancel();round=null;
    if(reset)active=null;
    answer=null;
    if(mode!=='map'&&mode!=='speed')next();
    else if(face<0){tilt=-28;yaw=-36;}
    else [tilt,yaw]=views[face];
    render();
  }
  function finish(){
    clock.cancel();
    round.finished=true;active=null;answer=null;
    render();
    ctx.complete({correct:round.right>0&&round.right>=round.missed*4,ms:Math.min(60000,timeMS()+60000-round.end),exercise:mode,right:round.right,missed:round.missed});
  }
  function respond(value){
    if(!active||answer)return;
    const correct=value===active.letter;
    answer={value,correct};
    statsOf(active)[correct?0:1]++;
    save();
    if(mode==='locate')aim(active.target);
    if(round){
      round[correct?'right':'missed']++;
      round.last=correct?'Верно · '+active.letter:'Ответ · '+active.letter;
      next();
      render();
    }else{
      render();
      ctx.complete({correct,exercise:mode,letter:active.letter,kind:active.kind,ms:timeMS()-started});
    }
  }
  function select(index){
    const x=byIndex.get(index);
    if(!x)return;
    if(mode==='locate'&&active&&!answer&&active.kind===x.kind){
      respond(x.letter);
    }else if(mode==='map'){
      if(active===x){active=null;render();return;}
      active=x;aim(index);render();
    }
  }
  function markup(){
    const focus=position(),learn=mode==='map',guess=mode==='locate'&&!answer;
    const assigned=focus?new Map(focus.piece.map((index,j)=>[index,SOLVED[active.piece[j]]])):new Map();
    const faces=FACE_NAMES.map((name,f)=>{
      let cells='';
      for(let index=f*9;index<f*9+9;index++){
        const item=byIndex.get(index);
        if(!item){
          cells+=`<span class="blt-center blt-color-${f}" aria-label="Центр ${name}">${name}</span>`;
          continue;
        }
        const target=index===focus?.target&&!guess;
        const matching=learn?(kind==='all'||item.kind===kind)&&(face===-1||face===f):item.kind===active?.kind;
        const visible=guess?matching:focus?assigned.has(index):matching;
        const color=visible?(guess?f:assigned.get(index)??f):6;
        const enabled=learn||guess&&matching;
        const caption=target?(learn?show?item.letter:'●':answer?active.letter:'?'):learn&&show&&matching&&!active?item.letter:'';
        cells+=`<button type="button" data-sticker-id="${index}" aria-label="${targetName(index)}${caption?' · '+caption:''}" ${enabled?'':'disabled'} class="blt-color-${color}${target?' blt-selected':''}">${caption}</button>`;
      }
      return `<div class="blt-face blt-side-${name}">${cells}</div>`;
    }).join('');
    return `<div class="blt-stage${flat?' blt-flat':''}"><div class="blt-cube" style="transform:rotateX(${tilt}deg) rotateY(${yaw}deg)">${faces}</div></div>
        <div class="blt-toolbar">${button('flat',flat?'3D-куб':'Развёртка')}${flat?'':button('reset','Исходный вид')}${learn?button('toggle',show?'Скрыть буквы':'Показать буквы'):''}</div>`;
  }
  function stats(){
    const rows=[...pool()].sort((a,b)=>statsOf(b)[1]-statsOf(a)[1]||a.target-b.target);
    const [right,missed]=rows.reduce(([r,m],item)=>[r+statsOf(item)[0],m+statsOf(item)[1]],[0,0]);
    const total=right+missed;
    const row=item=>{
      const [ok,no]=statsOf(item);
      return `<button type="button" data-blt="inspect-${item.target}" title="Найти ${item.letter} на кубе"><strong>${item.letter}</strong> ${item.piece.map(i=>FACE_NAMES[SOLVED[i]]).join('')} <small>${ok+no?ok+' из '+(ok+no):'—'}</small></button>`;
    };
    return `<details class="blt-stats" ${open?'open':''}><summary>Статистика · ${total?right+' из '+total+' верно':'пока нет ответов'}</summary>
      <p>Сначала показаны буквы с наибольшим числом ошибок. Они будут встречаться чаще. Выберите букву, чтобы увидеть её на кубе.</p>
      <div>${rows.map(row).join('')}</div></details>`;
  }
  function task(){
    if(mode==='map'){
      if(!active)return `<h3>Азбука Максима Чечнева</h3><p>Поверните куб и выберите наклейку. У одного ребра две буквы, у одного угла три. Буква зависит от того, на какую наклейку вы смотрите.</p>
      <p>Белый центр сверху, зелёный спереди, красный справа. Нажмите на название грани, чтобы учить по четыре ребра или угла.</p>${button('mode-recognize','Проверить себя')}`;
      const p=active.piece;
      return `<h3>${tag[active.kind]} · ${show?active.letter+' · ':''}${p.map(i=>FACE_NAMES[SOLVED[i]]).join('')}</h3>
        <p>${names[active.face][0].toUpperCase()+names[active.face].slice(1)} цвет ${grip[active.face]}. Наклейка ${targetName(active.target)}${active.buffer?' находится в буферной позиции':''}.</p>
        ${colorRow(p.map(i=>SOLVED[i]))}<p>${show?'Буквы этой детали':'Другие наклейки этой детали'}</p>
        <div class="blt-toolbar">${p.map(i=>button('inspect-'+i,(show?byIndex.get(i).letter+' · ':'')+targetName(i),i===active.target)).join('')}</div>
        ${button('clear','Показать все детали')} ${button('mode-recognize','К проверке')}`;
    }
    const bar=round?`<div class="blt-summary"><strong class="blt-time">${Math.max(0,Math.ceil((round.end-timeMS())/1000))} с</strong><span>Верно ${round.right} · ошибок ${round.missed}</span>${button('end','Завершить')}</div>`:'';
    const prompt=mode==='locate'?`Где буква ${active.letter}?`:mode==='buffer'?'Какая буква в буфере?':'Какая это буква?';
    const parts=mode==='locate'&&!answer?'':colorRow(active.piece.map(i=>SOLVED[i]));
    const detail=mode==='locate'?'Выберите нужную наклейку на модели или развёртке.':
      mode==='buffer'?'Первая наклейка находится на верхней грани. Найдите её место на собранном кубе.':'Сначала прочитайте цвет наклейки со знаком вопроса. Остальные цвета определяют деталь.';
    return `${bar}<div class="blt-muted">${tag[active.kind]}${round?.last?' · '+round.last:''}</div>
      <h3>${prompt}</h3>${parts}
      ${answer?`<div class="blt-feedback" role="status">${answer.correct?'Верно':'Ваш ответ '+answer.value+'. Правильно'} · <strong>${active.letter}</strong><br>Наклейка ${targetName(active.target)} на позиции ${active.piece.map(i=>FACE_NAMES[SOLVED[i]]).join('')}.</div>${button('next','Следующий вопрос')}`:
      `<p>${detail}</p>${mode!=='locate'?keyboard(ctx.letters):''}`}`;
  }
  function render(){
    if(ctx.signal.aborted)return;
    const playing=round&&!round.finished;
    open=$('.blt-stats')?.open??open;
    const filters=`<div class="blt-filters"><div class="blt-toolbar">${[['all','Все'],['edge','Рёбра'],['corner','Углы']].map(([k,t])=>button('kind-'+k,t,kind===k)).join('')}</div>
    <label>Грань <select data-face><option value="-1">Все грани</option>${FACE_NAMES.map((n,i)=>`<option value="${i}" ${face===i?'selected':''}>${n} · ${names[i]}</option>`).join('')}</select></label></div>`;
    const startSpeed=mode==='speed'&&!playing;
    root.innerHTML=`${playing?'':tabs(alphabetModes,mode)+filters}
      ${startSpeed?`<div class="blt-card"><h3>${round?'Результат · '+round.right+' из '+(round.right+round.missed):'Сколько букв вы узнаете за минуту?'}</h3><p>Выберите букву наклейки со знаком вопроса. После ответа появится следующая деталь.</p>${button('start','Начать минуту')}</div>`:
        `<div class="blt-layout"><div class="blt-panel">${markup()}</div><div class="blt-card">${task()}</div></div>`}
      ${playing?'':stats()}`;
  }
  const opts={signal:ctx.signal};
  root.addEventListener('change',e=>{
    if(e.target.matches('[data-face]')){face=Number(e.target.value);start();}
  },opts);
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    if(b.dataset.stickerId!==undefined){if(timeMS()>suppress)select(+b.dataset.stickerId);return;}
    const [act,v]=(b.dataset.blt||'').split('-');
    if(act==='mode'){mode=v;start();return;}
    if(act==='kind'){kind=v;start();return;}
    if(act==='key'){respond(v);return;}
    if(act==='start'){
      next();round={right:0,missed:0,end:timeMS()+60000};clock.countdown(60,finish);
    }
    if(act==='end'){finish();return;}
    if(act==='next')next();
    if(act==='flat')flat=!flat;
    if(act==='toggle')show=!show;
    if(act==='clear')active=null;
    if(act==='reset'){tilt=-28;yaw=-36;}
    if(act==='inspect'){mode='map';active=byIndex.get(+v);answer=null;aim(+v);}
    render();
  },opts);
  root.addEventListener('pointerdown',e=>{
    if(flat||!e.target.closest('.blt-stage'))return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,tilt,yaw};
  },opts);
  root.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)<5&&!drag.moved)return;
    if(!drag.moved){drag.moved=true;root.setPointerCapture?.(e.pointerId);}
    tilt=Math.max(-85,Math.min(85,drag.tilt-dy*.65));yaw=drag.yaw+dx*.65;
    const cube=$('.blt-cube');
    if(cube)cube.style.transform=`rotateX(${tilt}deg) rotateY(${yaw}deg)`;
  },opts);
  function up(e){if(drag?.id===e.pointerId){suppress=drag.moved?timeMS()+90:0;drag=null;}}
  root.addEventListener('pointerup',up,opts);root.addEventListener('pointercancel',up,opts);
  start();
}

function mountMemory(root,ctx,data,save,clock){
  const $=s=>root.querySelector(s);
  const alphabet=Array.from(ctx.letters);
  const arbitrary=()=>sample(alphabet)+sample(alphabet);
  const normalized=s=>s.trim().normalize('NFC').toUpperCase();
  const images=words=>`<div class="blt-images">${words.map((word,i)=>`<span><small>${i+1}</small>${esc(word)}</span>`).join('')}</div>`;
  let mode=Object.hasOwn(memoryModes,ctx.startMode)?ctx.startMode:'pair';
  const flashcard=()=>mode==='word'||mode==='pair'||mode==='single';
  let phase='question',target='',story='',words=[],order=[],chosen=[],challenge=0,born=0,displayed='',request='';
  function speak(){if(ctx.settings.voice&&request)ctx.speak(request);}
  function next(){
    clock.cancel();born=timeMS();request='';
    if(flashcard()){
      phase='question';
      target=mode==='single'?sample(alphabet):arbitrary();
      request=mode==='pair'?target.split('').join(', '):ctx.word(target);
    }else{
      phase='options';target='';
    }
    render();
  }
  function begin(){
    const fields=$('.blt-options');
    data.n=bounded(Number(fields.querySelector('[name=count]').value),2,12,4);
    data.sec=bounded(Number(fields.querySelector('[name=seconds]').value),0,180,30);
    data.odd=fields.querySelector('[name=single]').checked;
    data.distraction=fields.querySelector('[name=distract]').checked;save();
    // Sampling without replacement keeps the ordering exercise unambiguous.
    const all=alphabet.flatMap(a=>alphabet.map(b=>a+b));
    const pieces=Array.from({length:data.n},(_,i)=>data.odd&&i===data.n-1?sample(alphabet):all.splice(Math.floor(Math.random()*all.length),1)[0]);
    target=pieces.join('');
    words=pieces.map(p=>ctx.word(p));
    story=ctx.settings.stories?ctx.story(words):'';
    request=story||words.join(', ');
    chosen=[];order=words.map((_,i)=>i);
    for(let i=order.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [order[i],order[j]]=[order[j],order[i]];
    }
    if(order.every((x,i)=>x===i))order.reverse();
    phase='learn';born=timeMS();render();speak();clock.countdown(data.sec,recollect);
  }
  function recollect(){
    if(phase!=='learn')return;
    clock.cancel();request='';ctx.stopSpeech?.();
    if(data.distraction){
      const a=sample([12,23,34,41,57,65]),b=sample([7,9,13,16,24]);
      challenge=a+b;phase='distraction';displayed=a+' + '+b;render();
    }else{phase='retrieve';render();}
  }
  function check(){
    const val=$('input[data-answer]')?.value??'';
    const note=$('.blt-inline');
    if(phase==='distraction'){
      if(!val.trim()||Number(val)!==challenge){note.textContent='Попробуйте ещё раз.';return;}
      phase='retrieve';render();return;
    }
    let correct;
    if(phase==='question'){
      if(!val.trim()){note.textContent='Введите ответ.';return;}
      const word=ctx.word(target);
      correct=normalized(val)===(mode==='pair'?normalized(word):target);
      const entry=mode==='single'?null:getMnemonic(target);
      const hint=entry?.word===word?entry.hint:'';
      displayed=target+' · '+word+(hint?' — '+hint:'');
      request=word;
    }else if(phase==='retrieve'){
      if(mode==='sequence'){
        const entered=normalized(val).replace(/[\s,.·\-]/g,'');
        if(!entered){note.textContent='Введите цепочку.';return;}
        const i=Array.from({length:Math.max(target.length,entered.length)},(_,j)=>j).find(j=>target[j]!==entered[j]);
        correct=i===undefined;
        displayed=correct?'Цепочка восстановлена.':'Первое отличие на позиции '+(i+1)+'. Ваш ответ — '+entered;
      }else{
        if(chosen.length!==words.length){note.textContent='Выберите все образы.';return;}
        // Two custom words may coincide. Compare the actual images.
        const first=chosen.findIndex((v,i)=>words[v]!==words[i]);
        correct=first===-1;
        displayed=correct?'Порядок восстановлен.':'Первое отличие на позиции '+(first+1)+'. Ваш ответ — '+chosen.map(i=>words[i]).join(' · ');
      }
      request=words.join(', ');
    }else return;
    phase='done';render(correct);ctx.complete({correct,exercise:mode,ms:timeMS()-born});
  }
  function render(correct){
    if(ctx.signal.aborted)return;
    const field=(title,num=false)=>`<label class="blt-field">${title}
      <input data-answer maxlength="48" autocomplete="off" autocapitalize="off" spellcheck="false" ${num?'inputmode="numeric"':''}></label>`;
    const audio=ctx.settings.voice&&request?button('speak','Озвучить'):'';
    const summary=()=>`${images(words)}${story?`<p class="blt-story">${esc(story)}</p>`:''}`;
    let html='';
    const submit='<p aria-live="polite" class="blt-inline"></p><button class="blt-go" type="submit">Проверить</button>';
    if(phase==='question'){
      const pair=mode==='pair';
      html=`<p>${pair?'Вспомните слово, которое начинается с этих двух букв.':mode==='single'?'В конце блока осталась одна буква. Какую букву обозначает этот образ?':'Введите первые две буквы образа. Е и Ё различаются.'}</p>
        <h3 class="blt-prompt">${esc(pair?target:ctx.word(target))}</h3>
        ${field(pair?'Слово из вашего словаря':mode==='single'?'Последняя буква':'Пара букв')}
        ${pair?'':keyboard(alphabet)+button('erase','Стереть букву')}${submit} ${audio} ${button('reveal','Показать ответ')}`;
    }
    if(phase==='options'){
      html=`<h3>${mode==='sequence'?'Восстановите цепочку букв':'Расставьте образы по памяти'}</h3>
        <p>${mode==='sequence'?'Запомните слова. Когда они исчезнут, введите буквы каждой пары по порядку.':'Запомните образы, затем выберите их в исходном порядке.'} Последний образ может обозначать одну букву.</p>
        <div class="blt-options">
          <label>Число образов <input type="number" inputmode="numeric" name="count" required min="2" max="12" value="${data.n}"></label>
          <label>Время, с · 0 без лимита <input type="number" inputmode="numeric" name="seconds" required min="0" max="180" value="${data.sec}"></label>
          <label><input type="checkbox" name="single" ${data.odd?'checked':''}> Последняя буква без пары</label>
          <label><input type="checkbox" name="distract" ${data.distraction?'checked':''}> Пример на счёт перед ответом</label>
        </div><button type="submit" class="blt-go">Начать</button>`;
    }
    if(phase==='learn')html=`<h3>Запомните образы <span class="blt-time">${data.sec?data.sec+' с':''}</span></h3>
        ${summary()}<button type="button" class="blt-go" data-blt="remember">Запомнил</button> ${audio}`;
    if(phase==='distraction')html=`<h3>Посчитайте в уме</h3>${field(displayed,true)}${submit}`;
    if(phase==='retrieve'){
      html=mode==='sequence'?`${field('Введите буквы образов по порядку')}${keyboard(alphabet)} ${button('erase','Стереть букву')}`:
        `<h3>Выберите образы по порядку</h3><div class="blt-toolbar">${order.map(i=>`<button type="button" data-blt="word-${i}" ${chosen.includes(i)?'disabled':''}>${esc(words[i])}</button>`).join('')}</div>
        ${images(chosen.map(i=>words[i]))}${button('erase','Вернуть последний')}`;
      html+=submit;
    }
    if(phase==='done'){
      const single=flashcard();
      html=`<div class="blt-feedback" role="status"><h3>${correct===undefined?'Ответ':correct?'Верно':'Сверьте ответ'}</h3>
        <p>${esc(displayed)}</p>${single?'':`<strong>${target.match(/.{1,2}/g).join(' · ')}</strong>${summary()}`}</div>
        ${button('next',single?'Следующий вопрос':'Ещё одна цепочка')} ${audio}`;
    }
    root.innerHTML=`${tabs(memoryModes,mode)}<form class="blt-card">${html}</form>`;
  }
  const opts={signal:ctx.signal};
  root.addEventListener('submit',e=>{e.preventDefault();if(phase==='options')begin();else check();},opts);
  root.addEventListener('click',e=>{
    const action=e.target.closest('[data-blt]')?.dataset.blt;
    if(!action)return;
    const [act,v]=action.split('-'),input=$('[data-answer]');
    if(act==='mode'||act==='next'){ctx.stopSpeech?.();if(v)mode=v;next();return;}
    if(act==='key'&&input&&input.value.length<48)input.value=mode==='single'?v:input.value+v;
    if(act==='word'){chosen.push(+v);render();}
    if(act==='remember')recollect();
    if(act==='speak')speak();
    if(act==='erase'){if(input)input.value=input.value.slice(0,-1);else{chosen.pop();render();}}
    if(act==='reveal'){
      displayed=target+' · '+ctx.word(target);request=ctx.word(target);phase='done';render();
    }
  },opts);
  next();
}
