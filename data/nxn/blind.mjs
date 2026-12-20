import {makeTopics} from './blind-topics.mjs';
import {address,analyze,before,checkAnswer,mask,orbits} from './blind-engine.mjs';
import {FACE_NAMES,formatAlg,solvedState} from '../puzzles/core.mjs';
import {generateScramble} from '../puzzles/scramble.mjs';
import {colors,cubeArt,start} from '../large/art.mjs';
export {makeTopics};

const shade=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const slot=[2,7,6,10,5,8];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,text,primary=false,attrs='')=>`<button type="button" class="four-bbtn${primary?' four-bprimary':''}" data-b="${action}" ${attrs}>${text}</button>`;
const pair=memo=>memo?esc(memo.match(/.{1,2}/gu).join(' ')):'Готово';
const ordinal=i=>String(i+1).padStart(2,'0');
const nameOf=step=>step.letters||({equator:'Экватор',grip:'Хват',cornerParity:'Коррекция'}[step.special]||'Цикл');
const pick=(key,id,active,label)=>button(key,label,false,`data-id="${id}" aria-pressed="${active}"`);
const arrow=(action,right,disabled)=>button(action,right?'→':'←',false,`aria-label="${right?'Вперёд':'Назад'}" ${disabled?'disabled':''}`);

function tile(n,lesson,groups){
  const group=groups.find(g=>g.kind===lesson.kind);
  const state=start(n,lesson.sample),visible=mask(n,group);
  return cubeArt(n,state,visible,esc(lesson.title));
}
function board(n,b,state,selected){
  const current=b.labels.find(l=>l.i===selected)||b.labels.find(l=>l.primary);
  const buf=b.labels.find(l=>l.primary),size=n*n;
  const pins=new Set([...b.labels.map(t=>t.i),...buf.group,...current.group]);
  if(n%2)for(let f=0;f<6;f++)pins.add(f*size+(size-1)/2);
  const faces=FACE_NAMES.map((letter,f)=>{
    const position=slot[f]-1;
    const cells=[...pins].filter(i=>Math.floor(i/size)===f).map(i=>{
      const target=b.labels.find(l=>l.i===i),color=state[i];
      const attrs=`class="${current.group.includes(i)?'four-bsel':''} ${buf.group.includes(i)?'four-bbuf':''}" style="grid-area:${Math.floor(i/n)%n+1}/${i%n+1};background:${colors[color]};color:${color===5?'white':'#101522'}"`;
      return !target?`<i ${attrs}></i>`:`<button type="button" ${attrs} data-b="cell" data-id="${i}" aria-label="${esc(target.letter)} · ${target.address} · ${shade[color]}" aria-pressed="${i===current.i}">${n<=9?esc(target.letter):''}</button>`;
    }).join('');
    return `<div class="four-bface" aria-label="Грань ${letter}" style="grid-area:${1+Math.floor(position/4)}/${1+position%4}">${cells}</div>`;
  }).join('');
  const key=b.labels.map(l=>`<button type="button" data-b="cell" data-id="${l.i}" aria-pressed="${l.i===current.i}" aria-label="${esc(l.letter)} · ${l.address}"><i style="background:${colors[state[l.i]]}"></i>${esc(l.letter)}</button>`).join('');
  return `<div class="four-bnet" aria-label="Развёртка ${n}×${n}">${faces}<span>U сверху<br>F спереди</span></div>
    <div class="four-bread"><strong>${esc(current.letter)} · ${current.address}${current.primary?' · Буфер':''}</strong>
    <div>${[current.i,...current.group.filter(i=>i!==current.i)].map(i=>`<span><i style="background:${colors[state[i]]}"></i>${FACE_NAMES[Math.floor(i/size)]} · ${shade[state[i]]}</span>`).join('')}</div></div>
    <div class="nx-labels${n>9?' nx-always':''}" aria-label="Выбор позиции по букве">${key}</div>`;
}

function instructions(step,b){
  const lookup=i=>b.labels.find(l=>l.i===i);
  const path=[lookup(b.buffer),...step.targets,...(step.bridge?[lookup(step.bridge)]:[]),lookup(b.buffer)];
  const notes=step.targets.map(t=>t.opening?'Буква '+t.letter+' открывает цикл вне буфера.':t.closing?'Буква '+t.letter+' замыкает цикл.':'').filter(Boolean);
  if(step.special==='grip')notes.push('Верните неподвижные середины на место до запоминания.');
  if(step.special==='wingParity')notes.push(step.bridge?'Добавьте вспомогательный винг '+lookup(step.bridge).letter+' только для исполнения. В память входит одна цель.':'Выполните обмен пары вингов на UR.');
  if(step.special==='equator')notes.push('Нечётное число букв средних рёбер. Выполните «Экватор» один раз перед углами.');
  if(step.special==='cornerParity')notes.push('После последней «Австралии» восстановите рёбра на всех глубинах.');
  const rows=[['Установка',step.setup],[step.name||({grip:'Вернуть хват',cornerParity:'Коррекция',equator:'Экватор'}[step.special])||(b.type==='corner'?'Австралия':'Коммутатор'),step.base],['Восстановить винги',step.correction],['Возврат',step.undo],['Коррекция вингов',step.parity]];
  return `<div class="four-bformula">${step.targets.length?`<strong>${path.map(l=>esc(l.letter)).join(' → ')}</strong>`:''}
    ${notes.map(note=>`<p>${esc(note)}</p>`).join('')}
    ${rows.filter(r=>r[1]).map(([label,alg])=>`<div><span>${label}</span><code>${esc(alg)}</code></div>`).join('')}</div>`;
}

export async function mount(host,ctx){
  const {size:n,signal,index,player,star,copy,virtual}=ctx;
  const topics=makeTopics(n),lesson=topics[index],dim=n+'×'+n;
  const groups=orbits(n),initial=(lesson||topics[0]).sample;
  const az=ctx.trainerData?.azbuka||(await (await fetch(new URL('../trainer-data.json',import.meta.url),{signal})).json()).azbuka;
  if(signal?.aborted)return ()=>{};
  let model,blockIndex,move,cell,home=false,view,live=null,disposed=false;
  let recall=null,passed=false;
  const header=lesson?`<div class="four-brow">${button('menu','← Вслепую · '+dim)}<span class="four-bcap">Урок ${ordinal(index)} / 09</span></div>
    <h1>${lesson.title}</h1><section class="four-bpanel four-bguide">
    <ol>${lesson.guide.map(s=>`<li>${s}</li>`).join('')}</ol>
    <p><strong>Попробуйте на примере</strong> ${lesson.task}</p></section>`:
    `<div class="four-brow">${button('hub','← Кубик '+dim)}<span class="four-bcap">${n}BLD · 9 уроков</span></div>
    <h1>Сборка вслепую · ${dim}</h1>
    <p>Разберите свой скрамбл по орбитам. Выберите группу деталей, проследите за буквами на модели и проверьте запись по памяти.</p>
    <div class="four-btopics">${topics.map((t,i)=>`<article><button type="button" data-b="open" data-id="${i}">${tile(n,t,groups)}
      <span><span class="four-bcap">${ordinal(i)}</span><strong>${t.title}</strong><span>${t.intro}</span></span></button>${star?.('BLIND_NXN-'+i)||''}</article>`).join('')}</div>`;
  host.innerHTML=`<div class="four-blind nx-blind" style="--nx-size:${n}">${header}
    <section class="four-bpanel">
    <label for="nx-blind-input" class="four-btitle">Разбор скрамбла · ${dim}</label>
    <p>Начните с собранного куба. Белая сверху, зелёная спереди, красная справа. Ход 3R поворачивает третий слой справа, а 3Rw — три правых слоя вместе.</p>
    <textarea id="nx-blind-input" maxlength="2000" rows="2" autocorrect="off" spellcheck="false" placeholder="Rw U R' U'"></textarea>
    <div class="four-brow">${button('analyze','Разобрать',true)}${button('random','Новый скрамбл')}${button('reset',lesson?'Пример урока':'Пример')}${copy?button('copy-scramble','Копировать скрамбл'):''}</div>
    <div role="alert" data-b-error></div></section>
    <section class="four-bpanel" data-b-lab></section>
    ${lesson?`<div class="four-brow">${index?button('prev','← Предыдущий урок'):''}${index<topics.length-1?button('next','Следующий урок →',true):button('menu','Все уроки →',true)}</div>`:''}</div>`;
  const root=host.querySelector('.nx-blind');
  const $=sel=>root.querySelector(sel),lab=$('[data-b-lab]'),input=$('textarea'),status=$('[data-b-error]');
  const block=()=>model.blocks[blockIndex];
  const setMove=i=>{move=i;home=false;cell=block().steps[i]?.targets[0]?.i??block().buffer;};
  function showMap(){
    const b=block();
    const buf=b.labels.find(l=>l.primary);
    $('[data-b-board]').innerHTML=`<div class="four-brow">${button('current','На кубе',!home,'aria-pressed="'+!home+'"')}${button('home','Собранный',home,'aria-pressed="'+home+'"')}${button('buf','Буфер '+esc(buf.letter))}</div>
      ${board(n,b,home?solvedState(n):live,cell)}
      <p>Выберите букву или коснитесь детали на кубе. Цифры в адресе обозначают ряд и столбец, считая слева сверху. Точка отмечает буфер.</p>`;
  }
  function showStep(){
    view?.destroy();view=null;
    const b=block(),step=b.steps[move];
    const snapshot=before(model,blockIndex,move);
    live=snapshot;
    root.querySelectorAll('[data-b="step"]').forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.dataset.id===move)));
    $('[data-b-demo]').innerHTML=(step?`<div class="four-brow">${arrow('before',false,!move)}
      <strong>${move+1} / ${b.steps.length} · ${esc(nameOf(step))}</strong>${arrow('after',true,move===b.steps.length-1)}
      ${copy?button('copy-step','Копировать ходы'):''}</div>`:`<p>Эта группа уже собрана. Её можно рассмотреть на модели.</p>`)+
      '<div data-b-player></div>'+(step?instructions(step,b):'');
    showMap();
    if(player)view=player($('[data-b-player]'),{
      state:snapshot,signal,algorithm:step?.algorithm||'',autoplay:false,
      mask:step?.special==='cornerParity'||step?.special==='equator'||step?.correction?'edges':mask(n,b),
      onChange:({state})=>{
        if(disposed||recall||b!==block()||step!==b.steps[move])return;
        live=state;if(!home)showMap();
      },
      onSticker:i=>{
        if(disposed||recall||b!==block()||step!==b.steps[move])return;
        const l=b.labels.find(t=>t.i===i)||b.labels.find(t=>t.group.includes(i));
        if(!l)return ctx.toast?.('Выберите деталь группы «'+b.title+'».');
        cell=l.i;home=false;showMap();
      }
    });
  }
  const memo=b=>`<span>${pair(b.memo)}</span>${b.steps.some(s=>s.special==='equator')?'<b>+ Экватор</b>':''}${b.steps.some(s=>s.special==='cornerParity'||s.special==='wingParity')?'<b>+ Коррекция</b>':''}`;
  function groupMenu(){
    if(model.blocks.length<=10)return `<div class="four-btabs">${model.blocks.map((b,i)=>pick('block',i,i===blockIndex,`<span>${ordinal(i)} · ${b.title}</span>${memo(b)}`)).join('')}</div>`;
    return `<div class="nx-groups">${arrow('prev-group',false,!blockIndex)}
      <select aria-label="Орбита" data-b-groups>${model.blocks.map((b,i)=>`<option value="${i}" ${i===blockIndex?'selected':''}>${ordinal(i)} · ${b.title} · ${b.memo.length||'✓'}</option>`).join('')}</select>
      ${arrow('next-group',true,blockIndex===model.blocks.length-1)}</div>
      <div class="nx-memo">${memo(block())}</div>
      <details><summary>Все непустые строки</summary><div class="four-btabs">${model.blocks.map((b,i)=>b.memo?pick('block',i,i===blockIndex,`<span>${ordinal(i)} · ${b.title}</span>${memo(b)}`):'').join('')}</div></details>`;
  }
  function render(){
    view?.destroy();view=null;
    for(const section of root.children)if(section!==lab)section.hidden=Boolean(recall);
    if(recall)return quiz();
    const b=block();
    lab.innerHTML=`<div class="four-brow"><h2>Порядок сборки</h2>
      ${virtual?button('virtual','На виртуальном кубе'):''}${copy&&model.algorithm?button('copy-all','Копировать решение'):''}</div>
      ${model.grip?`<p>Сначала верните хват · <strong>${esc(model.grip)}</strong>. Шаг показан в начале первой группы.</p>`:''}
      ${groupMenu()}
      <div class="four-brow"><h3>${b.title} · Букв в строке — ${b.memo.length}</h3>
      ${b.memo?button('recall','Проверить память',true):''}${model.blocks.some(g=>g.memo)?button('all','Все строки по памяти'):''}</div>
      ${b.exchanged?`<p>Для чётной записи изменено назначение двух центров одного цвета. Их адреса перед этапом — ${b.exchanged.map(i=>address(n,i)).join(' и ')}.</p>`:''}
      ${b.memo&&['edge','corner'].includes(b.type)?'<p>Буквы сгруппированы для запоминания. Выполняйте каждую отдельно.</p>':''}
      <div class="four-brow four-bsteps">${b.steps.map((s,i)=>pick('step',i,i===move,esc(nameOf(s)))).join('')}</div>
      <div class="four-bsplit"><div data-b-board></div><div data-b-demo></div></div>`;
    showStep();
  }
  function load(raw){
    try{
      model=analyze(n,raw,az);
    }catch(e){status.textContent=e.message+' Ниже остаётся предыдущий разбор.';return;}
    input.value=model.scramble;status.textContent='';recall=null;
    blockIndex=Math.max(0,model.blocks.findIndex(b=>lesson?b.kind===lesson.kind:b.memo));
    setMove(0);render();
  }
  function quiz(){
    passed=false;
    const b=model.blocks[recall.order[recall.cursor]];
    const keys=b.labels.map(l=>l.letter).sort((a,b)=>a.localeCompare(b,'ru'));
    lab.innerHTML=`<span class="four-bcap">Проверка памяти · ${recall.cursor+1} / ${recall.order.length}</span><h2>${b.title}</h2>
      <p>Введите только буквы целей. Пробелы между парами можно пропустить. Е и Ё различаются. Коррекции и вспомогательные позиции не записывайте.</p>
      <input type="text" aria-label="Буквы по памяти" maxlength="100" autocomplete="off" spellcheck="false" autocorrect="off" data-b-answer>
      <div class="four-bkeys">${keys.map(k=>button('letter',esc(k),false,'data-letter="'+esc(k)+'"')).join('')}</div>
      <div class="four-brow">${button('check','Проверить',true)}${button('erase','Стереть букву')}${button('return','Вернуться к разбору')}</div>
      <p role="status" data-b-result></p>`;
  }
  function clearResult(){
    passed=false;$('[data-b=check]').textContent='Проверить';$('[data-b-result]').textContent='';
  }
  function check(){
    if(passed&&recall.cursor+1<recall.order.length){recall.cursor++;return quiz();}
    const result=checkAnswer(model.blocks[recall.order[recall.cursor]].memo,$('[data-b-answer]').value);
    const final=recall.cursor===recall.order.length-1;
    const feedback=result.correct?(final?'Верно. Все выбранные строки совпали.':'Верно. Строка совпала.'):result.extra?'После последней цели есть лишние буквы.':result.missing?'Продолжите с позиции '+(result.matched+1)+'.':'Первое расхождение на позиции '+(result.matched+1)+'.';
    $('[data-b-result]').textContent=feedback+' Совпало '+result.matched+' из '+result.total+'.';
    passed=result.correct;
    if(passed&&!final)$('[data-b=check]').textContent='Следующая строка →';
  }
  function pickBlock(i){
    blockIndex=i;setMove(0);render();
  }
  function click(event){
    const el=event.target.closest('[data-b]');
    if(!el||el.disabled||!root.contains(el)||disposed)return;
    const i=Number(el.dataset.id),key=el.dataset.b;
    switch(key){
      case 'hub':return ctx.back();
      case 'menu':return ctx.open(-1);
      case 'prev':return ctx.open(index-1);
      case 'next':return ctx.open(index+1);
      case 'open':return ctx.open(i);
      case 'analyze':return load(input.value.trim());
      case 'random':return load(formatAlg(generateScramble(n,{length:Math.min(100,n*10)}),n));
      case 'reset':return load(initial);
      case 'virtual':return virtual(model.scramble);
      case 'copy-scramble':return copy(input.value.trim());
      case 'copy-step':return copy(block().steps[move].algorithm);
      case 'copy-all':return copy(model.algorithm);
      case 'block':return pickBlock(i);
      case 'prev-group':case 'next-group':return pickBlock(blockIndex+(key==='prev-group'?-1:1));
      case 'before':case 'step':case 'after':setMove(key==='step'?i:move+(key==='before'?-1:1));return showStep();
      case 'cell':case 'buf':cell=key==='cell'?i:block().buffer;return showMap();
      case 'home':case 'current':home=key==='home';return showMap();
      case 'recall':case 'all':case 'return':
        recall=key==='return'?null:{order:key==='recall'?[blockIndex]:model.blocks.flatMap((b,i)=>b.memo?[i]:[]),cursor:0};
        render();lab.scrollIntoView?.({block:'start'});return;
      case 'letter':case 'erase':{
        const answer=$('[data-b-answer]');
        answer.value=key==='letter'?(answer.value+el.dataset.letter).slice(0,100):answer.value.slice(0,-1);
        clearResult();return;
      }
      case 'check':return check();
    }
  }
  function key(event){
    if(event.key!=='Enter'||event.isComposing)return;
    if(event.target.matches('[data-b-answer]')){event.preventDefault();check();}
    if(event.target===input&&!event.shiftKey){event.preventDefault();load(input.value.trim());}
  }
  function edit(event){
    if(event.target.matches('[data-b-answer]'))clearResult();
    if(event.target===input)status.textContent=input.value===model.scramble?'':'Нажмите «Разобрать», чтобы применить изменения.';
  }
  const change=event=>{if(event.target.matches('[data-b-groups]'))pickBlock(+event.target.value);};
  const listeners={click,keydown:key,input:edit,change};
  function dispose(){
    if(disposed)return;
    disposed=true;view?.destroy();
    for(const [name,handler] of Object.entries(listeners))root.removeEventListener(name,handler);
    signal?.removeEventListener('abort',dispose);
  }
  for(const [name,handler] of Object.entries(listeners))root.addEventListener(name,handler);
  signal?.addEventListener('abort',dispose,{once:true});
  load(initial);
  if(ctx.scramble){input.value=ctx.scramble;load(ctx.scramble);}
  return dispose;
}
