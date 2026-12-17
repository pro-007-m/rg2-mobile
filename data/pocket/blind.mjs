import {applyAlg, solvedState,formatAlg} from '../puzzles/core.mjs';
import {scrambleState} from '../puzzles/scramble.mjs';
import {mnemonic, read, DICT, SINGLE} from '../blind/memo.mjs';
import {createBlindEngine} from './blind-engine.mjs';
import {mountPlayer} from './player.mjs';

const SETTINGS='rg2.pocket.blind.setups.v1', STATS='rg2.pocket.blind.stats.v1';
const TABS={intro:'Хват и азбука',setups:'Установки',trace:'Разбор',recall:'По памяти'};
const EXAMPLES=[['U','Один цикл'],['R','Разрыв цикла'],["(R U R' U')2",'Развороты']];
const COLORS=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const hold='До скрамбла белая сторона сверху, зелёная спереди, красная справа. После скрамбла сохраняйте хват.';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const code=moves=>esc(moves.join(' ')||'—');
const pair=letters=>letters.match(/.{1,2}/gu)||[];
const info=s=>s.group.map(i=>COLORS[Math.floor(i/4)]).join(' · ');
const button=(action,title,cls='',attrs='')=>`<button type="button" class="pb-button ${cls}" data-pb="${action}" ${attrs}>${title}</button>`;
const tag=name=>`<div class="pb-tag">${name}</div>`;
const panel=(...contents)=>`<div class="pb-panel">${contents.join('')}</div>`;
const split=(left,right)=>`<div class="pb-split">${left}${right}</div>`;
const scene='<div class="pb-player" data-pb-player></div>';
const formula=(recipe,offset=0)=>`<div class="pb-formula">${[
  ['Установка',recipe.setup,offset],
  ['Австралия',recipe.algorithm,offset+recipe.setup.length],
  ['Возврат',recipe.undo,offset+recipe.setup.length+recipe.algorithm.length],
].map(([label,moves,i])=>moves.length?button('seek',`<span>${label}</span><code>${code(moves)}</code>`,'',`data-index="${i}"`):`<div><span>${label}</span><code>Не требуется</code></div>`).join('')}</div>`;
function save(win,key,data){
  try{win.localStorage.setItem(key,JSON.stringify(data));return true;}catch{return false;}
}
function statCount(value){return Number.isSafeInteger(value)&&value>=0?value:0;}
function seconds(ms){return (ms/1000).toFixed(1).replace('.',',')+' с';}

export function mountBlind(host,{signal,trainerData,tab:initialTab,copy,toast}={}) {
  if(signal?.aborted)return ()=>{};
  const win=host.ownerDocument.defaultView;
  const azbuka=trainerData?.azbuka;
  const saved=read(win,SETTINGS), stats=read(win,STATS);
  const words=read(win,DICT),singles=read(win,SINGLE);
  const memory=letters=>pair(letters).map(k=>esc(mnemonic(k,words,singles))).join(' · ');
  const engine=createBlindEngine(azbuka,saved);
  const targets=[...engine.recipes.keys()];
  const $=sel=>root.querySelector(sel);
  const root=host.ownerDocument.createElement('section');
  root.className='pb';
  host.replaceChildren(root);
  let tab=Object.hasOwn(TABS,initialTab)?initialTab:'intro';
  let selected=engine.buffer, target='В', player=null;
  let plan=engine.solve('U'), stepIndex=0, status='ready';
  let began=0,elapsed=0,disposed=false;
  const faceletLabels=engine.labels.map(s=>s.letter);
  const startPlayer=(state,options={})=>{
    player=mountPlayer($('[data-pb-player]'),{state,signal,...options});
  };
  function render(){
    player?.destroy();player=null;
    root.innerHTML=`<div class="pb-tabs" role="group" aria-label="Разделы блайнда 2×2">${Object.entries(TABS).map(([id,name])=>button('tab',name,'',`data-tab="${id}" aria-pressed="${tab===id}"`)).join('')}</div><div class="pb-page"></div>`;
    const page=$('.pb-page');
    if(tab==='intro')intro(page);
    else if(tab==='setups')setups(page);
    else if(tab==='trace')trace(page);
    else recall(page);
  }
  function navigate(next){
    tab=next;
    status='ready';
    render();
    if(root.getBoundingClientRect().top<0)root.scrollIntoView?.({block:'start'});
  }
  function setPlan(input){
    try{
      plan=engine.solve(input);stepIndex=0;
      status='ready';render();
    }catch(error){$('.pb-problem').textContent=error.message;}
  }

  function intro(page){
    const net=`<div class="pb-net" aria-label="Развёртка азбуки">${['U','R','F','D','L','B'].map((f,i)=>`<div class="pb-face pb-f${f}">${engine.labels.slice(4*i,4*i+4).map(s=>button('letter',s.letter,'',`data-letter="${s.letter}" aria-label="${s.letter} · ${s.address}"`)).join('')}</div>`).join('')}</div>`;
    page.innerHTML=split(panel(scene,'<p class="pb-muted">Поверните модель или выберите букву на развёртке.</p>'),
      panel(tag('01 · Ориентация'),'<h3>Один буфер для восьми углов</h3>',
        `<p>${hold} У 2×2 нет центров. Буквы закреплены за местами в выбранной системе координат.</p>`,
        '<p>Буфер находится вверху слева сзади. В собранном виде здесь бело-сине-оранжевый угол. Начинайте с его верхней наклейки <b>А</b>.</p>',
        '<p class="pb-muted">U и D обозначают верх и низ, F и B — переднюю и заднюю грани, L и R — левую и правую.</p>',
        net,'<div class="pb-selection" aria-live="polite"></div>'));
    page.insertAdjacentHTML('beforeend',`<div class="pb-lessons">
      ${panel(tag('02 · Цепочка'),'<h3>Читайте из буфера</h3>','<p>Посмотрите на верхнюю наклейку в позиции А. Найдите по трём цветам угла его место в собранном кубе. Буква той же наклейки в этом месте и есть цель. Продолжайте с наклейки, которая сейчас занимает цель.</p>',
        '<p>Например, после хода U в буфер попадает белый, зелёный, оранжевый угол. Белой наклейке соответствует Г. Весь цикл даёт <b>ГВ Б</b>.</p>',button('example','Проследить цикл','', 'data-example="0"'))}
      ${panel(tag('03 · Разрыв'),'<h3>Продолжайте с другого угла</h3>','<p>Появление любой наклейки буферного угла (А, О или И) завершает цикл. Если остались несобранные углы, выберите наклейку одного из них и запишите её букву. В конце нового цикла запишите также букву возврата на этот угол.</p>',
        '<p>У развёрнутого на месте угла вход и выход будут разными буквами. После обменов проверьте, остались ли ещё несобранные углы.</p>',button('example','Посмотреть разрыв','', 'data-example="1"'))}
      ${panel(tag('04 · Исполнение'),'<h3>Меняйте углы по одному</h3>','<p>Сгруппируйте буквы попарно для запоминания. На каждую букву выполните установку, «Австралию» и обратную установку. Для В достаточно одной «Австралии».</p>',
        '<p>В 2×2 нет рёбер. «Экватор» не нужен даже при нечётной длине цепочки. Последнюю букву запомните отдельно.</p>',button('target','Изучить «Австралию»','pb-primary','data-target="В"'))}
    </div>`);
    startPlayer(solvedState(2),{labels:faceletLabels,highlight:selected.index});
    showLetter();
  }
  function showLetter(){
    player.setHighlight(selected.index);
    for(const node of root.querySelectorAll('[data-letter]'))node.setAttribute('aria-pressed',String(node.dataset.letter===selected.letter));
    $('.pb-selection').innerHTML=`<b>${selected.letter} · ${selected.address}</b><span>${info(selected)}</span>
      <p>${selected.buffer?'Буферный угол. Его три буквы в цепочку не записывают.':'Первая буква латинского адреса указывает грань выбранной наклейки.'}</p>
      ${selected.buffer?'':button('target','Установка для «'+selected.letter+'»','','data-target="'+selected.letter+'"')}`;
  }
  function setups(page){
    const recipe=engine.recipes.get(target);
    const mine=recipe!==engine.defaults.get(target);
    const picker=`<label class="pb-field">Назначение<select data-pb-select="target">${targets.map(letter=>{
      const s=engine.alphabet.get(letter);
      return `<option value="${letter}" ${letter===target?'selected':''}>${letter} · ${s.address}</option>`;
    }).join('')}</select></label>`;
    const editor=`<details class="pb-editor"><summary>Своя установка</summary>
      <form data-pb-form="override"><label class="pb-field">До 24 ходов<input type="text" name="custom" maxlength="240" autocomplete="off" spellcheck="false" value="${esc(recipe.setup.join(' '))}"></label>
      <p class="pb-muted">Запишите только установку. Программа добавит «Австралию» и возврат, затем проверит все 24 наклейки.</p>
      <div class="pb-actions"><button type="submit" class="pb-button pb-primary">Проверить и сохранить</button>${mine?button('remove','Вернуть исходную'):''}</div>
      <output class="pb-problem" role="alert"></output></form></details>`;
    page.innerHTML=split(panel(scene,'<p class="pb-muted">В исходной позиции обмен уже смоделирован. После воспроизведения куб должен быть собран.</p>'),
      panel(tag('21 назначение · один алгоритм'),picker,`<h3>${target} · ${recipe.slot.address}${mine?' · личная':''}</h3><p>${info(recipe.slot)}</p>`,
        `<p>Переместите цель в В, сохранив буфер А. После обмена отмените установку в обратном порядке. Выберите строку, чтобы перейти к её началу.</p>`,
        formula(recipe),`<div class="pb-actions">${button('copy-recipe','Копировать ходы')}${button('trace-recipe','Разобрать обмен')}</div>`,editor));
    startPlayer(applyAlg(solvedState(2),2,recipe.moves),{moves:recipe.moves.join(' '),highlight:engine.buffer.index});
  }

  function scrambleCard(){
    return panel(`<form data-pb-form="scramble">
      <label class="pb-field">Скрамбл 2×2<textarea name="scramble" rows="2" maxlength="1500" spellcheck="false">${esc(plan.scramble)}</textarea></label>
      <div class="pb-actions"><button type="submit" class="pb-button pb-primary">Применить скрамбл</button>${button('new','Случайный')}${button('copy-scramble','Копировать')}</div>
      <output class="pb-problem" role="alert"></output></form>`,
      `<div class="pb-actions">${EXAMPLES.map(([scramble,label],i)=>button('example',label,'',`data-example="${i}" aria-pressed="${plan.scramble===formatAlg(scramble,2)}"`)).join('')}</div>`,
      `<p class="pb-muted">${hold} Для продолжения после ручного ввода нажмите «Применить скрамбл».</p>`);
  }
  function solvedCard(){
    return panel('<h3>Куб уже собран</h3><p>Все шесть сторон одноцветны. Выберите другой скрамбл.</p>');
  }
  function cues(){
    return `<div class="pb-cues"><code>${pair(plan.letters).join(' ')}</code><span>${memory(plan.letters)}</span></div>`;
  }
  function trace(page){
    if(!plan.steps.length){page.innerHTML=scrambleCard()+solvedCard();return;}
    const track=`<div class="pb-track">${plan.steps.map((s,i)=>button('seek',s.letter,s.isBreak?'pb-break':'',`data-index="${s.offset}" aria-label="Шаг ${i+1}, ${s.letter}${s.isBreak?', разрыв цикла':''}"`)).join('')}</div>`;
    page.innerHTML=scrambleCard()+split(
      panel(scene,`<div class="pb-actions">${button('prev','← Буква')}${button('next','Буква →')}${button('copy-answer','Копировать решение')}</div>`),
      panel(tag('Цепочка углов · '+plan.steps.length+' букв'),track,'<p class="pb-muted">Пунктир отмечает разрыв цикла. Нажмите букву, чтобы перейти к обмену.</p>',
        cues(),'<div class="pb-detail"></div>',button('practice','Проверить память','pb-primary')));
    let previous=-1,ended=false;
    const sync=(n)=>{
      const atEnd=n===plan.moves.length;
      const i=plan.steps.findLastIndex(s=>s.offset<=n);
      if(i<0||i===previous&&atEnd===ended)return;
      ended=atEnd;previous=i;stepIndex=i;
      const step=plan.steps[i];
      // When dragging into the middle of a swap, mark the same sticker
      // that was highlighted at its start, even after it left the buffer.
      const tracked=step.isBreak?step.slot.index:engine.buffer.index;
      const perm=applyAlg(Uint32Array.from({length:24},(_,j)=>j),2,step.recipe.moves.slice(0,n-step.offset));
      player?.setHighlight(atEnd?null:perm.indexOf(tracked));
      root.querySelectorAll('.pb-track button').forEach((el,k)=>el.setAttribute('aria-pressed',String(i===k&&!ended)));
      $('[data-pb="prev"]').disabled=!i&&!ended;
      $('[data-pb="next"]').disabled=ended;
      if(ended){
        $('.pb-detail').innerHTML=`<h3>Куб собран</h3><p>Все восемь углов заняли свои места.</p>${button('seek','К началу','','data-index="0"')}`;
        return;
      }
      const explain=step.isBreak
        ?'В буфер вернулся его собственный угол. Начните новый цикл с выбранной наклейки несобранного угла.'
        :`В начале обмена в буфере находится угол с цветами «${info(step.head)}». Наклейка сверху должна перейти в ${step.slot.address} (${step.letter}).`;
      const choices=step.isBreak?`<label class="pb-field">Выход из буфера<select data-pb-select="break">${step.options.map(letter=>`<option value="${letter}" ${letter===step.letter?'selected':''}>${letter} · ${engine.alphabet.get(letter).address}</option>`).join('')}</select></label>`:'';
      const annotation=step.twisted?'Угол уже на месте, но развёрнут. Следующая буква вернёт его в правильную ориентацию.':step.closed?'После этого обмена цикл замыкается.':'';
      $('.pb-detail').innerHTML=`${tag('Цикл '+step.cycle+' · шаг '+(i+1)+' из '+plan.steps.length)}
        <h3>${step.isBreak?'Разрыв цикла · ':''}${step.letter} · ${step.slot.address}</h3>
        <p>${explain}</p>${choices}${annotation?`<p>${annotation}</p>`:''}
        ${formula(step.recipe,step.offset)}`;
    };
    startPlayer(plan.start,{moves:plan.moves.join(' '),showMoves:false,highlight:engine.buffer.index,onStep:sync});
    const position=plan.steps[stepIndex]?.offset||0;
    if(position)player.seek(position);
    sync(position);
  }
  function recall(page){
    if(status==='ready'){
      if(!plan.steps.length){page.innerHTML=scrambleCard()+solvedCard();return;}
      page.innerHTML=scrambleCard()+split(panel(scene),panel(tag('Запоминание'),
        '<h3>Восстановите цепочку углов</h3>',
        '<p>Начните с А. Проследите за наклейками, запомните буквы парами. При разрыве цикла можно выбрать любой несобранный угол.</p>',
        `<details class="pb-editor"><summary>Подсказка с буквами и образами</summary>${cues()}</details>`,
        button('remember','Запомнил','pb-primary'),
        '<p class="pb-muted">Скрамбл, куб и подсказка скроются. Время ответа отсчитывается с этого момента.</p>',
        results()));
      startPlayer(plan.start);
    }else if(status==='answer'){
      page.innerHTML=panel(tag('Ответ по памяти'),'<h3>Какие буквы вы запомнили?</h3>',
        `<form data-pb-form="answer"><label class="pb-field">Углы<input type="text" name="letters" maxlength="96" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Буквы по порядку"></label>
          <div class="pb-keys">${targets.map(letter=>button('key',letter,'','data-key="'+letter+'"')).join('')}</div>
          <p class="pb-muted">Можно вводить пары через пробел. Буквы А, О и И принадлежат буферу. Отмечать «Экватор» не нужно.</p>
          <div class="pb-actions"><button type="submit" class="pb-button pb-primary">Сверить ответ</button>${button('erase','⌫ Удалить')}${button('cancel','Вернуться к кубу')}</div>
        </form>`);
    }else{
      const e=plan.error;
      let feedback='';
      if(e){
        const typed=e.typed?`Вы ввели «${esc(e.typed)}». `:'';
        const explanation={
          missing:`Цепочка не закончена. Возможное продолжение — ${e.expected.join(', ')}.`,
          break:`Для разрыва цикла подходят ${e.expected.join(', ')}.`,
          target:`В буфере наклейка для ${e.expected[0]}.`,
          extra:'Цепочка уже завершена. Все последующие буквы лишние.',
        };
        feedback=`<p>${typed}${explanation[e.kind]}</p>`;
      }
      page.innerHTML=panel(tag('Время ответа · '+seconds(elapsed)),
        `<h3>${e?'Ошибка на позиции '+(e.index+1):'Цепочка верна'}</h3>${feedback}
        <p>Ваш ответ</p><code>${esc(pair(plan.input).join(' ')||'—')}</code>
        <p>${e?'Пример верного продолжения с учётом ваших разрывов':'Буквы и образы'}</p>${cues()}`,
        `<div class="pb-actions">${button('review',e?'К первой ошибке':'Разобрать по шагам','pb-primary')}${button('cancel','Ещё раз')}${button('new','Другой скрамбл')}</div>`,
        results());
    }
  }
  function results(){
    const total=statCount(stats.total),ok=statCount(stats.ok);
    return `<p class="pb-muted">Правильных ответов на устройстве · ${ok} из ${total}${total?' · '+Math.round(100*ok/total)+'%':''}</p>`;
  }

  function jump(index){
    player.pause();
    player.seek(index);
  }
  function handleClick(event){
    const node=event.target.closest?.('[data-pb]');
    if(!node||node.disabled||!root.contains(node))return;
    const data=node.dataset;
    switch(data.pb){
      case 'tab':if(tab!==data.tab)navigate(data.tab);break;
      case 'letter':selected=engine.alphabet.get(data.letter);showLetter();break;
      case 'target':target=data.target;navigate('setups');break;
      case 'seek':jump(Number(data.index));break;
      case 'prev':jump(player.index===plan.moves.length?plan.steps.at(-1).offset:plan.steps[stepIndex-1].offset);break;
      case 'next':jump(plan.steps[stepIndex+1]?.offset??plan.moves.length);break;
      case 'practice':navigate('recall');break;
      case 'example':
        if(tab==='intro')tab='trace';
        setPlan(EXAMPLES[Number(data.example)][0]);break;
      case 'new':setPlan(scrambleState(2,{length:12}).alg);break;
      case 'trace-recipe':
        tab='trace';setPlan(engine.recipes.get(target).moves.join(' '));break;
      case 'copy-scramble':copy?.($('[name="scramble"]').value);break;
      case 'copy-answer':copy?.(plan.moves.join(' '));break;
      case 'copy-recipe':copy?.(engine.recipes.get(target).moves.join(' '));break;
      case 'remove':storeSetup(engine.defaults.get(target),true);break;
      case 'remember':
        if($('[name="scramble"]').value.trim()!==plan.scramble){
          setPlan($('[name="scramble"]').value);
          if(!$('.pb-problem').textContent)toast?.('Новый скрамбл применён. Запомните цепочку.');
          break;
        }
        began=win.performance.now();status='answer';render();
        if(root.getBoundingClientRect().top<0)root.scrollIntoView?.({block:'start'});
        break;
      case 'cancel':navigate('recall');break;
      case 'key':case 'erase':{
        const field=$('[name="letters"]');
        const from=field.selectionStart,to=field.selectionEnd;
        const erase=data.pb==='erase';
        if(!erase&&field.value.length-(to-from)>=field.maxLength)break;
        field.setRangeText(erase?'':data.key,erase&&from===to?Math.max(0,from-1):from,to,'end');
        break;
      }
      case 'review':
        stepIndex=Math.min(plan.error?.index??0,plan.steps.length-1);navigate('trace');break;
    }
  }
  function storeSetup(recipe,remove){
    if(remove)delete saved[target];else saved[target]=recipe.setup.join(' ');
    engine.recipes.set(target,recipe);
    const persisted=save(win,SETTINGS,saved);
    plan=engine.solve(plan.scramble,undefined,plan.letters);
    toast?.(persisted?(remove?'Исходная установка восстановлена':'Установка проверена и сохранена'):'Установка действует до выхода из урока');
    render();
  }
  function handleChange(event){
    const el=event.target;
    if(el.dataset.pbSelect==='target'){
      target=el.value;render();
    }else if(el.dataset.pbSelect==='break'){
      plan=engine.solve(plan.scramble,undefined,plan.letters.slice(0,stepIndex)+el.value);
      render();
    }
  }
  function handleSubmit(event){
    const type=event.target.dataset.pbForm;
    if(!type)return;
    event.preventDefault();
    if(type==='scramble')setPlan($('[name="scramble"]').value);
    if(type==='override'){
      try{storeSetup(engine.personal(target,$('[name="custom"]').value),false);}
      catch(error){$('.pb-problem').textContent=error.message;}
    }
    if(type==='answer'&&status==='answer'){
      elapsed=win.performance.now()-began;
      plan=engine.solve(plan.scramble,$('[name="letters"]').value);
      stats.total=statCount(stats.total)+1;
      stats.ok=statCount(stats.ok)+Number(plan.correct);
      save(win,STATS,stats);
      status='checked';render();
    }
  }
  function destroy(){
    if(disposed)return;
    disposed=true;player?.destroy();player=null;
    root.removeEventListener('click',handleClick);
    root.removeEventListener('change',handleChange);
    root.removeEventListener('submit',handleSubmit);
    signal?.removeEventListener('abort',destroy);
    root.remove();
  }
  root.addEventListener('click',handleClick);
  root.addEventListener('change',handleChange);
  root.addEventListener('submit',handleSubmit);
  signal?.addEventListener('abort',destroy,{once:true});
  render();
  return destroy;
}
