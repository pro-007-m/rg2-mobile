import {order,lessons,sections,checks} from './syllabus.mjs';
import {solveBlind} from './core.mjs';
import {CHECHNEV_LETTERS} from './words.mjs';

import {read,readCourseOverrides,COURSE,DICT,SINGLE,FORMULAS,mnemonic,blocks,makeStory,checkWord,narrator} from './memo.mjs';

import {sample} from './samples.mjs';
const fmt=ms=>((Number(ms)||0)/1000).toFixed(1)+' с';
export async function mountCourse(host,{signal,azbuka,icon,esc,toast,copy,openItem,navigate,favorites,id}){
  const doc=host.ownerDocument,win=doc.defaultView,$=selector=>host.querySelector(selector);
  const state=read(win,COURSE),pairs=read(win,DICT),singles=read(win,SINGLE);
  const overrides=readCourseOverrides(win,azbuka);
  const settings=state.settings={order:state.settings?.order==='corners'?'corners':'edges',stories:state.settings?.stories===true,voice:state.settings?.voice===true};
  const done=new Set((Array.isArray(state.done)?state.done:[]).filter(n=>order.includes(n)));
  const passed=new Set((Array.isArray(state.passed)?state.passed:[]).filter(n=>checks[n]));
  const log=(Array.isArray(state.log)?state.log:[]).filter(x=>x&&order.includes(x.id));
  const save=(key,value)=>{try{win.localStorage.setItem(key,JSON.stringify(value));return true;}catch{toast('Не удалось сохранить данные на устройстве.');return false;}};
  const persist=()=>save(COURSE,{settings,done:[...done],passed:[...passed],last:state.last,log:log.slice(-300)});
  const openLesson=n=>openItem('BLIND-'+n),openSolver=raw=>navigate({type:'tool',id:'blind-3x3',...(raw?{scramble:raw}:{})});
  const word=code=>mnemonic(code,pairs,singles),images=result=>blocks(result,settings.order,word);
  const story=r=>settings.stories?makeStory(Array.isArray(r)?r:images(r)):'';
  const audio=narrator(win,settings,toast,signal);
  const solve=(raw,options={})=>solveBlind(raw,azbuka,{...options,overrides});
  const section=sections.findIndex(([, ,ids])=>ids.includes(id)),index=order.indexOf(id);
  const progress=ids=>ids.filter(n=>done.has(n)).length;
  const stop=()=>audio.stopSpeech();
  const goHome=()=>navigate({type:'phase',id:'BLIND'});
  const listen=(el,event,handler)=>el.addEventListener(event,handler,{signal});
  const btn=(text,action,style='')=>`<button type="button" class="bc-btn ${style}" data-bc="${action}">${text}</button>`;
  const stats=()=> {
    const recall=log.filter(a=>a.mode==='recall');
    const attempts=log.filter(a=>['physical','virtual'].includes(a.mode));
    return `<details class="bc-panel bc-results"><summary>Результаты · ${log.filter(a=>a.correct).length} из ${log.length} упражнений</summary>
      <p>Последние 300 упражнений на этом устройстве. По памяти · ${recall.filter(a=>a.correct&&!a.assisted).length} из ${recall.length} без подсказок. Самостоятельные сборки · ${attempts.filter(a=>a.correct&&!a.assisted).length} из ${attempts.length}.</p>
      ${log.slice(-12).reverse().map(a=>`<div class="bc-stat"><button type="button" data-bc="open-${a.id}">${esc(lessons[a.id][0])}</button>
      <span>${a.correct?'Верно':'Повторить'}${a.assisted?' · с подсказкой':''}</span><span>${a.mode==='drill'?'Установки · '+fmt(a.executionMs):a.mode==='recall'?'Память '+fmt(a.memoMs)+' · ответ '+fmt(a.executionMs):a.executionMs!=null?'Память '+fmt(a.memoMs)+' · сборка '+fmt(a.executionMs):fmt(a.ms)}</span></div>`).join('')}</details>`;
  };
  host.className='bc-root';
  if(index<0){
    const resume=order.includes(state.last)&&!done.has(state.last)?state.last:order.find(n=>!done.has(n))??0;
    const active=sections.findIndex(s=>s[2].includes(resume));
    const cover=win.TwistForgeArt?.cover('blind-3x3');
    host.innerHTML=`<div class="bc-home">
      <div class="bc-hero"><div><div class="eyebrow">Кубик 3×3 · Азбука Чечнева</div>
      <h1 class="page-title">Сборка вслепую</h1><p>Научитесь читать куб по буквам, запоминать образы и собирать по памяти.</p>
      <div class="bc-row">${btn(index<0&&state.last==null?'Начать обучение':'Продолжить обучение','open-'+resume,'bc-primary')}${btn('Тренировка','open-33')}${btn('Решатель','solver')}</div>
      </div>${cover?`<img src="${esc(cover)}" alt="">`:''}</div>
      <div class="bc-progress"><span>${done.size} из 39 уроков</span><progress max="39" value="${done.size}"></progress><span>Проверки · ${passed.size}/10</span></div>
      <div class="bc-options"><label>Запоминать сначала <select data-opt="order"><option value="edges">Рёбра</option><option value="corners" ${settings.order==='corners'?'selected':''}>Углы</option></select></label>
       ${[['stories','Генерация историй'],['voice','Озвучка']].map(([k,label])=>`<label class="bc-switch"><input type="checkbox" data-opt="${k}" ${settings[k]?'checked':''}><span>${label}</span></label>`).join('')}
       <small>Порядок запоминания можно менять. Выполнение всегда начинается с рёбер.</small>
       <div class="bc-demo" hidden><span></span>${btn('Прослушать','listen')}</div>
      </div>
      <div class="bc-row bc-between"><h2>Программа курса</h2><span class="bc-muted">10 разделов</span></div>
      <div class="bc-chapters">${sections.map(([title,sub,ids],i)=>`<details class="bc-chapter" ${i===active?'open':''}>
        <summary><span class="bc-number">${String(i+1).padStart(2,'0')}</span><span><b>${title}</b><small>${sub}</small></span><span>${progress(ids)}/${ids.length} ${passed.has(i)?'✓':''}</span>${icon('forward')}</summary>
        <div>${ids.map(n=>`<button data-open-item="BLIND-${n}" class="${resume===n?'bc-resume':''}"><span>${done.has(n)?'✓':String(order.indexOf(n)+1).padStart(2,'0')}</span>${esc(lessons[n][0])}</button>`).join('')}
        ${btn(passed.has(i)?'✓ Проверка пройдена':'Проверить себя','check-'+i)}<div data-check="${i}"></div></div></details>`).join('')}</div>
      <details class="bc-panel"><summary>Мой словарь · буквы и пары</summary><p>Для одиночной буквы задайте слово с этой начальной буквой. Для пары должны совпасть обе первые буквы. Пары общие с решателем.</p>
      <div class="bc-row"><input data-code aria-label="Буква или пара" value="КР" maxlength="2"><input data-word aria-label="Образ" maxlength="48">${btn('Сохранить','save')}${btn('Вернуть исходное','reset')}</div><output role="status"></output></details>
      ${stats()}<footer>Курс TwistForge · Павел</footer></div>`;
    const code=()=>$('[data-code]').value.trim().toUpperCase();
    const lookup=()=>{$('[data-word]').value=word(code())||'';$('output').textContent='';};
    const demo=()=>{
      const line=$('.bc-demo');line.hidden=!settings.stories&&!settings.voice;
      const words=['КР','ЖЁ'].map(word);
      line.querySelector('span').textContent=story(words)||words.join(' · ');
      line.querySelector('button').hidden=!settings.voice;
    };
    lookup();demo();listen($('[data-code]'),'input',lookup);
    listen(host,'change',({target:t})=>{
      const k=t.dataset.opt;if(!['order','voice','stories'].includes(k))return;
      stop();settings[k]=k==='order'?t.value:t.checked;persist();demo();
    });
    listen(host,'click',e=>{
      const b=e.target.closest('[data-bc]');if(!b)return;
      const [action,n,choice]=b.dataset.bc.split('-');
      if(action==='open')openLesson(+n);
      if(action==='solver')openSolver();
      if(action==='listen')audio.speak($('.bc-demo span').textContent);
      if(action==='check'){
        const [q,...answers]=checks[n];
        const indices=[0,1,2];
        for(let i=2;i>0;i--){const j=Math.floor(Math.random()*(i+1));[indices[i],indices[j]]=[indices[j],indices[i]];}
        $('[data-check="'+n+'"]').innerHTML=`<p>${esc(q)}</p><div class="bc-row">${indices.map(i=>btn(esc(answers[i]),'answer-'+n+'-'+i)).join('')}</div><p role="status"></p>`;
      }
      if(action==='answer'){
        const box=b.closest('[data-check]'),ok=choice==='0';
        box.querySelector('[role=status]').textContent=ok?'Верно!':'Пока нет. Посмотрите ещё раз раздел «'+sections[n][0]+'».';
        b.disabled=true;
        if(ok){
          box.querySelectorAll('button').forEach(t=>t.disabled=true);
          box.previousElementSibling.textContent='✓ Проверка пройдена';passed.add(+n);persist();
          $('.bc-progress span:last-child').textContent='Проверки · '+passed.size+'/10';
        }
      }
      if(action==='save'||action==='reset'){
        const k=code(),checked=checkWord(k,$('[data-word]').value);
        const dst=k.length===1?singles:pairs;
        if(!k||![...k].every(l=>CHECHNEV_LETTERS.includes(l)))return toast('Выберите букву или пару из азбуки.');
        if(action==='save'&&!checked.valid){$('output').textContent=checked.error;return;}
        if(action==='reset')delete dst[k];else dst[k]=checked.word;
        const ok=save(k.length===1?SINGLE:DICT,dst);lookup();demo();
        $('output').textContent=ok?'Сохранено · '+word(k):'Не удалось сохранить.';
      }
    });
    return;
  }

  state.last=id;persist();
  const [title,mode,body,tip,startMode,startKind]=lessons[id],fav=favorites.has('BLIND-'+id);
  const challenge=['chain','physical','virtual','recall'].includes(mode);
  const initialScramble=challenge?sample(startMode,azbuka):'';
  host.innerHTML=`<div class="bc-lesson">
    <div class="bc-row bc-between"><button class="back-link" data-bc="home">${icon('back')} Все уроки</button>
    <div class="bc-row">${btn('Решатель','solver')}<button class="action-button" data-favorite="BLIND-${id}" aria-pressed="${fav}">${icon(fav?'check':'star')}<span>${fav?'В избранном':'В избранное'}</span></button></div></div>
    <div class="eyebrow">${sections[section][0]} · Урок ${index+1} из 39</div>
    <h1 class="page-title">${esc(title)}</h1>
    <p class="bc-description">${esc(body)}</p>
    <aside class="bc-tip">${esc(tip)} ${settings.voice?btn('Прослушать','listen'):''}</aside>
    <div class="bc-practice"></div>
    <div class="bc-row bc-between bc-bottom">${index?btn('← Назад','back'):btn('Все уроки','home')}
     ${btn(done.has(id)?'✓ Урок пройден':'Отметить пройденным','done')}
     ${btn(index<38?'Далее →':'К программе','next','bc-primary')}</div>
  </div>`;
  function mark(value){
    if(value)done.add(id);else done.delete(id);persist();
    $('[data-bc="done"]').textContent=value?'✓ Урок пройден':'Отметить пройденным';
  }
  function complete(event){
    if(signal.aborted)return;
    log.push({...event,id,at:Date.now()});
    if(event.correct&&!event.assisted)mark(true);else persist();
  }
  const jump=delta=>{const n=order[index+delta];if(n!=null)openLesson(n);else goHome();};
  listen(host,'click',e=>{
    switch(e.target.closest('[data-bc]')?.dataset.bc){
      case 'home':goHome();break;
      case 'solver':openSolver($('.bch-root [name=raw]')?.value?.trim()||initialScramble||(mode==='intro'?sample('pair',azbuka):''));break;
      case 'done':mark(!done.has(id));break;
      case 'listen':audio.speak(body+' '+tip);break;
      case 'next':jump(1);break;
      case 'back':jump(-1);break;
    }
  });
  listen(doc,'keydown',e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||
      e.target?.closest?.('input,textarea,select,button,[contenteditable=true],.bc-practice')||$('.bch-work:not([hidden])'))return;
    if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();jump(e.key==='ArrowRight'?1:-1);}
  });
  const ctx={signal,id,azbuka,toast,esc,copy,settings,complete,openLesson,openSolver,...audio,images,solve,word,story,letters:CHECHNEV_LETTERS,
    overrides,initialScramble,mode,startMode,startKind,saveOverrides:value=>save(FORMULAS,value),read:k=>read(win,k),save};
  const stage=$('.bc-practice');
  if(challenge){
    const {mountChallenge}=await import('./challenge.mjs');if(!signal.aborted)mountChallenge(stage,ctx);
  }else if(['alphabet','memory'].includes(mode)){
    const {mountLetters}=await import('./letters.mjs');if(!signal.aborted)mountLetters(stage,ctx,mode);
  }else{
    const {mountPlayer}=await import('./player.mjs');if(!signal.aborted)return mountPlayer(stage,ctx);
  }
}
