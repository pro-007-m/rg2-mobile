import {analyze, checkAnswer, address, LABELS} from './blind-engine.mjs';
import {FACE_NAMES} from '../puzzles/core.mjs';
import {scrambleState} from '../puzzles/scramble.mjs';
import {cubeArt, colors, start} from './art.mjs';

const DEFAULT_SCRAMBLE="Rw U R' U'";
export const topics=[
  {
    title:'Принципы 4BLD', kind:'center', sample:DEFAULT_SCRAMBLE,
    intro:'Зафиксируйте хват, разделите детали на три группы и проследите первый цикл.',
    guide:[
      'Начните с собранного куба. Белая грань сверху, зелёная спереди, красная справа. На 4×4 все центры подвижны, поэтому ориентируйтесь по исходному хвату. Сохраняйте его после перемешивания.',
      'Проследите, куда должна уйти деталь из выбранной позиции, или буфера. Назовите букву цели. Теперь посмотрите, что стоит на месте цели, и продолжайте. Если буфер вернулся раньше времени, откройте следующий цикл с любой оставшейся детали. В разборе первая такая цель выбирается по порядку граней U R F D L B.',
      'Запомните три строки отдельно. В этом курсе сначала собираем 24 центра, затем 24 половины рёбер и в конце 8 углов. Для центров и половин рёбер выполняйте по две буквы за раз. Для углов выполняйте по одной. Коррекции показаны отдельно и в запись не входят.'
    ],
    task:'Разберите пример с открытыми глазами. По очереди выберите три группы и найдите в каждой буфер. Потом скройте запись и воспроизведите буквы.'
  },
  {
    title:'Углы и Австралия',kind:'corner',sample:"R U R' U'",
    intro:'Прочитайте три цвета угла в правильном порядке и проверьте его ориентацию.',
    guide:[
      'Буфер находится вверху слева сзади. Его белая наклейка на собранном кубе обозначена буквой А. Два других цвета этого угла — синий и оранжевый. Для углов здесь используется азбука из блайнда 3×3.',
      'Посмотрите на три цвета в буфере. Найдите по ним место угла на собранном кубе. Прочитайте букву той наклейки, цвет которой сейчас смотрит вверх из буфера. Если угол на месте, но развёрнут, зайдите на него и выйдите через другую наклейку.',
      'Установка подводит цель к рабочему месту. Выполните «Австралию» и отмените установку. Каждый такой обмен затрагивает ещё две пары вингов. После двух обменов они возвращаются. При нечётном числе букв в конце блока выполните показанную коррекцию.'
    ],
    task:'Выберите первую букву и найдите три наклейки одного угла на схеме. Пройдите алгоритм по ходам и проверьте, какой цвет оказался сверху в буфере.'
  },
  {
    title:'Как читать винги',kind:'wing',sample:"2R U R U' 2R' U R' U'",
    intro:'Отличите половины одного ребра и проследите цикл, который начался вне буфера.',
    guide:[
      'У каждой из 12 пар рёбер две отдельные детали. Здесь называем их вингами. У двух вингов одной пары одинаковые цвета. Их различают по расположению наклеек.',
      'Посмотрите прямо на грань и обойдите её по часовой стрелке. У каждой стороны выбирайте вторую из двух реберных наклеек по ходу движения. На верхнем крае это правая, на правом — нижняя. Так у каждого винга остаётся ровно одна буквенная метка.',
      'Буфер Б расположен на бело-красной паре ближе к передней грани. Сначала читайте цвет на отмеченной наклейке, затем на соседней наклейке той же детали. На собранном кубе найдите метку с такой же последовательностью цветов. Это следующая буква.'
    ],
    task:'В исходном примере буфер уже стоит верно. Найдите А в начале записи и при замыкании цикла. Проверьте обе наклейки каждого винга на схеме.'
  },
  {
    title:'Сборка вингов',kind:'wing',sample:'2R',
    intro:'Соедините две буквы в один цикл и узнайте, что делать с последней непарной буквой.',
    guide:[
      'Прочитайте две буквы подряд. Деталь из Б идёт к первой цели, оттуда ко второй, от второй обратно в Б. Такой цикл затрагивает ровно три винга.',
      'Сначала выполните установку. Внутри основной формулы чередуются две группы ходов A и B. Сделайте A, затем B, затем обратные ходы A и обратные ходы B. Этот приём называется коммутатором. Верните установку.',
      'Если осталась одна буква, нужно поменять два винга. Коррекция меняет соседей Б и У на одном ребре. Для другой цели сначала выполните цикл Б → цель → У → Б. После коррекции У вернётся на место. В память записывайте только саму цель.'
    ],
    task:'Разберите скрамбл 2R. Сравните первую пару и последнюю одиночную букву. После последнего хода проверьте обе наклейки у каждого винга пары UR.'
  },
  {
    title:'Установки и возврат',kind:'wing',sample:"R' 2R U R U' 2R' U R' U' R",
    intro:'Разберите одну пару букв на подготовку, основной цикл и точное возвращение слоёв.',
    guide:[
      'В примере надо собрать винги А и Е. Сначала поверните правую грань против часовой стрелки. Буфер и цели окажутся в трёх позициях, на которые действует основная формула.',
      'В записи 2R означает один внутренний слой со стороны R. Rw двигает два правых слоя вместе, а R2 поворачивает только внешнюю грань на пол-оборота. Направление всегда определяйте со стороны названной грани.',
      'Отменяйте установку с конца, меняя направление каждого хода. Например, после R U2 F′ возврат будет F U2 R′. Полуоборот остаётся полуоборотом. Проверьте, что после возврата все детали вне цикла сохранили свои места.'
    ],
    task:'Остановите проигрывание после установки и перед возвратом. Предскажите последний ход. Проверьте, что в итоге сработал только цикл Б → А → Е → Б.'
  },
  {
    title:'Центры',kind:'center',sample:"2R U 2L' U' 2R' U 2L U'",
    intro:'Выберите подходящие места для четырёх одинаковых центров каждого цвета.',
    guide:[
      'Буфер А находится в левом верхнем углу центрального квадрата на U. Для центров используется рисунок букв углов. Определяйте грань по исходному хвату, даже если на ней уже нет центров нужного цвета.',
      'Увидев цвет буфера, выберите на грани этого цвета место с чужой наклейкой. Перейдите к ней и повторите. Закрывайте цикл, как только можно вернуть в его начало нужный цвет. Не занимайте уже выбранное место второй раз.',
      'Центры одного цвета взаимозаменяемы. Если число обменов нечётное, можно поменять назначение двух одинаковых деталей и получить чётную запись. Иногда для этого приходится временно затронуть уже верный центр. Разбор показывает одну конкретную запись и проверяет именно её.'
    ],
    task:'Посмотрите, какие позиции участвуют в смене назначения. Выполните пару и проверьте, что на каждой грани все четыре центра совпали по цвету.'
  }
];
const colorNames=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const escape=text=>String(text).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const button=(id,label,primary=false,attrs='')=>`<button type="button" class="four-bbtn${primary?' four-bprimary':''}" data-b="${id}" ${attrs}>${label}</button>`;
const num=n=>String(n+1).padStart(2,'0');
const countLetters=n=>n+' '+(n%100>=11&&n%100<=14?'букв':n%10===1?'буква':n%10>=2&&n%10<=4?'буквы':'букв');
const maskFor=kind=>Array.from({length:96},(_,i)=>{
  const edges=Number([0,3].includes(i%4))+Number([0,3].includes((i>>2)%4));
  return edges==={center:0,wing:1,corner:2}[kind];
});
const faceSlots=[2,7,6,10,5,8];
function board(block,state,selected,mode='lesson'){
  const positions=new Map(block.labels.map(label=>[label.i,label]));
  const focus=positions.get(selected);
  const buffer=positions.get(block.buffer);
  const ready=mode==='home';
  return `<div class="four-bnet" aria-label="Развёртка 4×4">${FACE_NAMES.map((face,f)=>{
    const slot=faceSlots[f]-1;
    return `<div class="four-bface" style="grid-area:${1+Math.floor(slot/4)}/${1+slot%4}" aria-label="Грань ${face}">${Array.from({length:16},(_,offset)=>{
      const i=16*f+offset;
      const label=positions.get(i),mark=focus?.group.includes(i);
      if(!label&&!mark&&!buffer.group.includes(i))return '<i></i>';
      const color=ready?f:state[i];
      const cls=[mark?'four-bsel':'',buffer.group.includes(i)?'four-bbuf':''].join(' ');
      const attr=`class="${cls}" style="background:${colors[color]};color:${color===5?'white':'#101522'}"`;
      return label?`<button type="button" ${attr} data-b="cell" data-id="${i}" aria-label="${escape(label.letter)} · ${label.address} · ${colorNames[color]}" aria-pressed="${i===selected}">${escape(label.letter)}</button>`:`<i ${attr}></i>`;
    }).join('')}</div>`;
  }).join('')}<span>U сверху<br>F спереди</span></div>`;
}
function describe(label,state){
  const indices=[label.i,...label.group.filter(i=>i!==label.i)];
  return `<div class="four-bread"><strong>${escape(label.letter)} · ${label.address}${label.primary?' · Буфер':''}</strong>
    <div>${indices.map(i=>`<span><i style="background:${colors[state[i]]}"></i>${FACE_NAMES[i>>4]} · ${colorNames[state[i]]}</span>`).join('')}</div></div>`;
}
function stepInfo(step,block){
  if(!step)return '';
  const byIndex=i=>block.labels.find(label=>label.i===i);
  const aid=step.targets.map(t=>t.opening?'С буквы '+t.letter+' начинается цикл вне буфера.':t.closing?'Буква '+t.letter+' замыкает дополнительный цикл.':'').filter(Boolean);
  if(step.special==='cornerParity')aid.push('Нечётное число обменов углов. Верните затронутые винги. Дополнительную букву не записывайте.');
  if(step.special==='wingParity')aid.push(step.bridge?'Для одиночной цели добавьте в цикл вспомогательный винг '+byIndex(step.bridge).letter+', затем выполните коррекцию.':'Остались два соседних винга. Выполните только коррекцию.');
  const letters=[byIndex(block.buffer),...step.targets,...(step.bridge?[byIndex(step.bridge)]:[]),byIndex(block.buffer)];
  const lines=[
    ['Установка',step.setup],
    [step.special==='cornerParity'?'Коррекция углов':block.kind==='corner'?'Австралия':'Коммутатор',step.base],
    ['Возврат',step.undo],['Коррекция вингов',step.parity]
  ];
  return `<div class="four-bformula">${step.targets.length?`<strong>${letters.map(t=>escape(t.letter)).join(' → ')}</strong>`:''}
    ${aid.map(note=>`<p>${escape(note)}</p>`).join('')}
    ${step.comm?`<p>A = <code>${step.comm[0]}</code> · B = <code>${step.comm[1]}</code></p>`:''}
    ${lines.filter(([,a])=>a).map(([title,a])=>`<div><span>${title}</span><code>${escape(a)}</code></div>`).join('')}</div>`;
}

export async function mount(host,options={}){
  const lesson=topics[options.index];
  const initial=lesson?.sample||DEFAULT_SCRAMBLE;
  let az=options.trainerData?.azbuka;
  if(!az)az=(await (await fetch(new URL('../trainer-data.json',import.meta.url),{signal:options.signal})).json()).azbuka;
  if(options.signal?.aborted)return ()=>{};
  let model=analyze(initial,az),which=lesson?.kind||'center',move=0,cell=null,home=false;
  let recall=false,player=null,disposed=false,error='',liveState=null;
  let draft=options.scramble||initial;
  if(options.scramble){
    try{model=analyze(draft,az);}catch(e){error=e.message;}
  }
  const block=()=>model.blocks.find(b=>b.kind===which);
  function favorite(n){
    const id='BLIND_4X4-'+n;
    return options.icon?`<button class="card-favorite" data-favorite="${id}" aria-pressed="${Boolean(options.favorites?.has(id))}" aria-label="Избранное">${options.icon('star')}</button>`:'';
  }
  const header=lesson?`<div class="four-brow">${button('menu','← Блайнд 4×4')}<span class="four-bcap">Урок ${num(options.index)} / 06</span></div>
    <h1>${lesson.title}</h1>
    <section class="four-bpanel four-bguide">
      <ol>${lesson.guide.map(s=>`<li>${s}</li>`).join('')}</ol>
      <p><strong>Попробуйте на примере</strong> ${lesson.task}</p>
    </section>`:`<div class="four-brow">${button('hub','← Кубик 4×4')}<span class="four-bcap">4BLD · 6 уроков</span></div>
    <h1>Сборка вслепую</h1>
    <p>Освойте азбуку каждой группы деталей, проследите циклы на своём скрамбле и проверьте, как запомнили буквы.</p>
    <div class="four-btopics">${topics.map((item,n)=>`<article>
      <button type="button" data-b="open" data-id="${n}">${cubeArt(start(item.sample),n===0?'all':maskFor(item.kind),item.title)}
        <span><span class="four-bcap">${num(n)}</span><strong>${item.title}</strong><span>${item.intro}</span></span></button>${favorite(n)}</article>`).join('')}</div>`;
  host.innerHTML=`<div class="four-blind">${header}
    <section class="four-bpanel">
      <label class="four-btitle" for="four-bscramble">Разбор скрамбла</label>
      <p>Начните с собранного куба. Белая сверху, зелёная спереди, красная справа. 2R поворачивает второй слой справа, Rw — два правых слоя вместе.</p>
      <textarea id="four-bscramble" rows="2" spellcheck="false" autocorrect="off" maxlength="2000" placeholder="Rw U R' U'">${escape(draft)}</textarea>
      <div class="four-brow">${button('analyze','Разобрать',true)}${button('random','Новый скрамбл')}${button('reset',lesson?'Пример урока':'Пример')}${options.copy?button('copy-scramble','Копировать скрамбл'):''}</div>
      <div role="alert" data-b-error>${escape(error)}</div>
    </section>
    <section class="four-bpanel" data-b-lab></section>
    ${lesson?`<div class="four-brow">${options.index>0?button('prev','← Предыдущий урок'):''}${options.index<5?button('next','Следующий урок →',true):button('menu','К списку уроков →',true)}</div>`:''}</div>`;
  const root=host.querySelector('.four-blind');
  const lab=root.querySelector('[data-b-lab]');
  const textarea=root.querySelector('textarea');
  const status=root.querySelector('[data-b-error]');
  const showError=s=>{status.textContent=s;};
  function renderMap(){
    const b=block(),step=b.steps[move];
    const state=home?start(''):liveState||step?.before||b.final;
    const label=b.labels.find(t=>t.i===cell)||b.labels.find(t=>t.primary);
    const buf=b.labels.find(t=>t.primary);
    lab.querySelector('[data-b-board]').innerHTML=`<div class="four-brow">
      ${button('current','На кубе',!home,'aria-pressed="'+!home+'"') }
      ${button('home','Собранный',home,'aria-pressed="'+home+'"')}
      ${button('buf','Буфер '+escape(buf.letter))}</div>
      ${board(b,state,label.i,home?'home':'lesson')}
      ${describe(label,state)}
      <p>Выберите букву на схеме${step?' или соответствующую деталь на 3D-кубе':''}. Две цифры у грани обозначают ряд и столбец, считая слева сверху. Точка отмечает буфер.</p>`;
  }
  function renderPlayer(){
    const b=block(),step=b.steps[move];
    player?.destroy();
    player=null;
    liveState=null;
    lab.querySelectorAll('[data-b="step"]').forEach(btn=>btn.setAttribute('aria-pressed',String(Number(btn.dataset.id)===move)));
    const pane=lab.querySelector('[data-b-demo]');
    pane.innerHTML=step?`<div class="four-brow">
      ${button('before','←',false,'aria-label="Назад на один алгоритм" '+(!move?'disabled':''))}
      <strong>${move+1} / ${b.steps.length} · ${escape(step.letters||'Коррекция')}</strong>
      ${button('after','→',false,'aria-label="Вперёд на один алгоритм" '+(move===b.steps.length-1?'disabled':''))}
      ${options.copy?button('copy-step','Копировать ходы'):''}
      </div>${stepInfo(step,b)}<div data-b-player></div>`:`<div class="four-bdone">${cubeArt(b.final,maskFor(b.kind),LABELS[which])}<p>Эта группа уже собрана. Перейдите к следующей или выберите новый скрамбл.</p></div>`;
    renderMap();
    if(step&&options.player){
      player=options.player(pane.querySelector('[data-b-player]'),{
        state:step.before.slice(),algorithm:step.algorithm,signal:options.signal,autoplay:false,
        onChange:({state})=>{
          if(disposed||recall||step!==block().steps[move])return;
          liveState=state;
          if(!home)renderMap();
        },
        onSticker:i=>{
          if(disposed||recall||step!==block().steps[move])return;
          const label=b.labels.find(t=>t.i===i)||b.labels.find(t=>t.group.includes(i));
          if(!label){options.toast?.('Выберите деталь из группы «'+LABELS[which]+'».');return;}
          cell=label.i;home=false;renderMap();
        },
      });
    }
  }
  function renderQuiz(){
    const b=block();
    const keys=b.labels.map(t=>t.letter).sort((a,b)=>a.localeCompare(b,'ru'));
    lab.innerHTML=`<h2>${LABELS[which]} · Проверка памяти</h2>
      <p>Введите буквы по порядку, без буфера и вспомогательных ходов. Пробелы между парами можно пропускать. Е и Ё различаются.</p>
      <input type="text" aria-label="Буквы по памяти" maxlength="100" autocomplete="off" spellcheck="false" autocorrect="off" data-b-answer>
      <div class="four-bkeys">${keys.map(k=>button('letter',escape(k),false,'data-letter="'+escape(k)+'"')).join('')}</div>
      <div class="four-brow">${button('check','Проверить',true)}${button('erase','Стереть букву')}${button('return','Вернуться к разбору')}</div>
      <p role="status" data-b-result></p>`;
  }
  function render(){
    player?.destroy();
    player=null;
    for(const sibling of root.children)if(sibling!==lab)sibling.hidden=recall;
    if(recall){renderQuiz();return;}
    const b=block();
    lab.innerHTML=`<div class="four-brow"><h2>Порядок сборки</h2>
      ${options.virtual?button('virtual','На виртуальном кубе'):''}
      ${options.copy&&model.algorithm?button('copy-all','Копировать решение'):''}</div>
      <div class="four-btabs">${model.blocks.map((item,n)=>button('block',`<span>${num(n)} · ${LABELS[item.kind]}</span><span>${item.memo.length?escape(item.memo.match(/.{1,2}/gu).join(' ')):'Готово'}</span>`,false,`data-kind="${item.kind}" aria-pressed="${item.kind===which}"`)).join('')}</div>
      <div class="four-brow"><h3>${LABELS[which]} · ${countLetters(b.memo.length)}</h3>
        ${b.memo?button('recall','Проверить память',true):''}</div>
      ${b.exchanged?`<p>Для чётной записи поменяли назначения двух одинаковых центров. Их позиции перед этапом — ${b.exchanged.map(address).join(' и ')}.</p>`:''}
      ${b.kind==='corner'&&b.memo?'<p>Пары в строке выше помогают запомнить буквы. На углах выполняйте каждую букву отдельно.</p>':''}
      <div class="four-brow four-bsteps">${b.steps.map((s,n)=>button('step',escape(s.letters||'Коррекция'),false,`data-id="${n}" aria-pressed="${n===move}" aria-label="Шаг ${n+1} · ${escape(s.letters||'Коррекция')}"`)).join('')}</div>
      <div class="four-bsplit"><div data-b-board></div><div data-b-demo></div></div>`;
    renderPlayer();
  }
  function validate(){
    const answer=lab.querySelector('[data-b-answer]');
    const result=checkAnswer(block().memo,answer.value);
    const verdict=result.correct?'Верно. Вся цепочка совпадает.':result.extra?'После последней цели есть лишние буквы.':
      result.missing?'Продолжите с позиции '+(result.matched+1)+'.':'Первое расхождение на позиции '+(result.matched+1)+'.';
    lab.querySelector('[data-b-result]').textContent=verdict+' Совпало '+result.matched+' из '+result.total+'.';
  }
  function setMove(n){
    move=n;home=false;
    cell=block().steps[move]?.targets[0]?.i??block().buffer;
  }
  function loadSample(raw){
    try{
      model=analyze(raw,az);
      textarea.value=model.scramble;
      showError('');
      recall=false;
      which=lesson?.kind||model.blocks.find(b=>b.memo)?.kind||'center';
      setMove(0);render();
    }catch(e){showError(e.message+' Ниже остаётся предыдущий разбор.');}
  }
  function click(event){
    const btn=event.target.closest('[data-b]');
    if(!btn||btn.disabled||disposed||!root.contains(btn))return;
    const n=Number(btn.dataset.id),key=btn.dataset.b;
    switch(key){
      case 'hub':return options.back();
      case 'menu':return options.open(-1);
      case 'prev':return options.open(options.index-1);
      case 'next':return options.open(options.index+1);
      case 'open':return options.open(n);
      case 'analyze':return loadSample(textarea.value.trim());
      case 'random':return loadSample(scrambleState(4,{length:35}).alg);
      case 'reset':return loadSample(initial);
      case 'virtual':return options.virtual(model.scramble);
      case 'copy-all':return options.copy(model.algorithm);
      case 'copy-scramble':return options.copy(textarea.value.trim());
      case 'copy-step':return options.copy(block().steps[move].algorithm);
      case 'block':which=btn.dataset.kind;setMove(0);return render();
      case 'step':case 'before':case 'after':setMove(key==='step'?n:move+(key==='before'?-1:1));return renderPlayer();
      case 'cell':case 'buf':cell=key==='cell'?n:block().buffer;return renderMap();
      case 'current':case 'home':home=key==='home';return renderMap();
      case 'recall':case 'return':
        recall=key==='recall';render();
        lab.scrollIntoView?.({block:'start'});
        return;
      case 'letter':case 'erase':{
        const answer=lab.querySelector('[data-b-answer]');
        answer.value=key==='letter'?(answer.value+btn.dataset.letter).slice(0,100):answer.value.slice(0,-1);
        lab.querySelector('[data-b-result]').textContent='';
        return;
      }
      case 'check':return validate();
    }
  }
  function keydown(event){
    if(event.key!=='Enter'||event.isComposing)return;
    if(event.target.matches('[data-b-answer]')){event.preventDefault();validate();}
    if(event.target===textarea&&!event.shiftKey){event.preventDefault();loadSample(textarea.value.trim());}
  }
  function input(event){
    if(event.target.matches('[data-b-answer]'))lab.querySelector('[data-b-result]').textContent='';
    if(event.target===textarea)showError(textarea.value===model.scramble?'':'Нажмите «Разобрать», чтобы применить изменения.');
  }
  function dispose(){
    if(disposed)return;
    disposed=true;
    player?.destroy();
    root.removeEventListener('click',click);
    root.removeEventListener('keydown',keydown);
    root.removeEventListener('input',input);
    options.signal?.removeEventListener('abort',dispose);
  }
  root.addEventListener('click',click);
  root.addEventListener('keydown',keydown);
  root.addEventListener('input',input);
  options.signal?.addEventListener('abort',dispose,{once:true});
  setMove(0);render();
  return dispose;
}
