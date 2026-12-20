import {analyze, checkAnswer, address, LABELS} from './blind-engine.mjs';
import {FACE_NAMES} from '../puzzles/core.mjs';
import {scrambleState} from '../puzzles/scramble.mjs';
import {cubeArt,colors,start} from './art.mjs';

const DEFAULT_SCRAMBLE="Rw U R' U'";
export const topics=[
  {
    title:'Пять групп деталей',kind:'x',sample:DEFAULT_SCRAMBLE,
    intro:'Задайте хват и найдите буферы пяти групп на одном скрамбле.',
    guide:[
      'Начните с белой гранью сверху, зелёной спереди и красной справа. Середина каждой грани задаёт её цвет. Если скрамбл изменил хват, перед запоминанием верните эти три цвета на место по подсказке.',
      'Внутри центрального квадрата 3×3 четыре детали лежат по диагоналям и четыре касаются середины стороной. Это две группы. На каждом ребре есть две крайние детали, винги, и одна средняя. Углы образуют пятую группу.',
      'У каждой группы своя строка букв. Начните с буфера, найдите место его детали и назовите букву цели. Теперь посмотрите, что стоит там. Когда цепочка замкнулась, а детали ещё остались, выберите первую нерешённую позицию вне буфера. В разборе показано, где начинается новый цикл.',
      'Здесь порядок исполнения такой. Сначала соберите X-центры, потом Т-центры и винги. Дальше идут средние рёбра и углы. Сначала разберите каждую группу с открытыми глазами. Затем запомните все пять строк до первого хода.'
    ],
    task:'Переключайте группы и нажимайте «Буфер». Найдите три разные позиции с буквой Б на верхней грани. Обратите внимание, какие из них находятся на одном ребре.'
  },
  {
    title:'X-центры',kind:'x',sample:"2R U 2L' U' 2R' U 2L U'",
    intro:'Соберите диагональные центры, выбирая места для деталей одного цвета.',
    guide:[
      'У каждой грани четыре X-центра. Вместе с неподвижной серединой они образуют букву X. Буквы повторяют расположение углов в азбуке 3×3. Буфер А находится сверху слева внутри белого квадрата центров.',
      'Посмотрите, какого цвета деталь в буфере. На грани этого цвета найдите X-центр с чужой наклейкой. Запишите букву позиции и переходите к следующему цвету. По возможности замыкайте цикл сразу, как встретили нужный для его начала цвет.',
      'Одинаковые X-центры взаимозаменяемы. Если осталась непарная цель, можно поменять назначения двух одинаковых деталей этой группы. Иногда в цикл попадает уже верный центр. Разбор выбирает один вариант, который можно выполнить парами.'
    ],
    task:'В примере найдите пару ВЗ. Сравните позиции В и А в режиме «Собранный». Обе белые детали подходят для верхней грани. После выполнения проверьте все четыре диагонали квадрата на U.'
  },
  {
    title:'Т-центры',kind:'plus',sample:"2R U M U' 2R' U M' U'",
    intro:'Отработайте вторую группу центров на цикле из трёх деталей.',
    guide:[
      'Т-центры также называют плюс-центрами. На каждой грани они образуют крест вокруг середины. Их 24, как и X-центров. Буквы расположены по схеме рёбер 3×3. Буфер Б на U примыкает к белой середине справа.',
      'Даже если два центра одного цвета, переставлять их друг с другом можно только внутри одной группы. Для Т-центра выбирайте место на луче креста. Правило чётной записи остаётся тем же.',
      'Один цикл перемещает три детали. Буфер переходит к первой цели, она ко второй, а вторая в буфер. В формуле примера M поворачивает только средний вертикальный слой в направлении L. Второй слой справа обозначен 2R.'
    ],
    task:'Разберите Б → Ё → И → Б по ходам. Проверьте, что группа X остаётся собранной после полного цикла.'
  },
  {
    title:'Азбука вингов',kind:'wing',sample:"2R U R U' 2R' U R' U'",
    intro:'Различайте два винга одной пары по порядку цветов и замыкайте циклы.',
    guide:[
      'На каждом ребре три детали. Пока пропустите среднюю. У двух вингов одинаковые цвета, но выделенная наклейка у них находится на разных гранях.',
      'На каждой грани обойдите край по часовой стрелке. У каждой стороны отмечайте последний винг перед углом. На верхнем крае это правый винг, на правом крае нижний. Так на каждый винг приходится одна буква.',
      'Буфер Б на бело-красном ребре ближе к передней грани. Прочитайте цвет отмеченной наклейки, затем цвет второй наклейки того же винга. Найдите такую же последовательность в режиме «Собранный». Если буфер уже верный, откройте цикл с другой детали и повторите её букву при замыкании.'
    ],
    task:'В примере АЕ ЁА первая и последняя А относятся к одному вингу. Найдите его обе наклейки на схеме и проследите, как он возвращается на место.'
  },
  {
    title:'Установка и возврат',kind:'wing',sample:"R' 2R U R U' 2R' U R' U' R",
    intro:'Подведите винги к рабочим позициям и отмените подготовительные ходы.',
    guide:[
      'Для пары букв используется коммутатор. Выполните группу ходов A, затем B. Теперь отмените A, а потом B. В основном цикле на примере A — поворот 2R, B — три хода U R U′.',
      'Установка совмещает буфер и две цели с рабочими местами этого цикла. На примере достаточно повернуть правую грань против часовой стрелки. После основного цикла верните правую грань по часовой.',
      'Для длинной установки начните возврат с последнего хода, меняя направление каждого поворота. Полуоборот остаётся полуоборотом. Например, для R U2 F′ возврат будет F U2 R′.'
    ],
    task:'Найдите на схеме Б, А и Е. Остановите анимацию после установки и перед возвратом. В конце сравните состояние с собранным кубом.'
  },
  {
    title:'Непарный винг',kind:'wing',sample:'2R',
    intro:'Исправьте обмен двух вингов и отделите вспомогательную цель от записи.',
    guide:[
      'Число букв вингов бывает нечётным. После обычных пар остаётся одна цель. Поменяйте её с буфером. Чётность других строк для этого шага не важна.',
      'Коррекция меняет соседние винги Б и У на ребре UR. Если одиночная цель У, достаточно одной коррекции. Для любой другой цели сначала выполните цикл Б → цель → У → Б, затем коррекцию.',
      'Вспомогательную У в память не добавляйте. После последнего хода оба винга и все центры должны совпадать по цветам с собранным кубом. Средняя деталь ребра пока может стоять неверно.'
    ],
    task:'Прочитайте пять букв АЕ ЮЛ А. Откройте последнюю А, найдите У и проверьте, что после коррекции винг У вернулся на место.'
  },
  {
    title:'Средние рёбра',kind:'edge',sample:"R U R' U'",
    intro:'Примените «Запад» и «Юг» с сохранением уже собранных вингов.',
    guide:[
      'Смотрите только на середины двенадцати рёбер. Их азбука совпадает с рёбрами 3×3. Буфер Б — центральная деталь на UR, белая наклейка сверху. Букву определяйте по наклейке, которая в буфере смотрит вверх.',
      'Каждую букву выполняйте отдельно. Установка 2-4Lw поворачивает три внутренних слоя вместе в направлении L. Ход 4Dw поворачивает четыре нижних слоя в направлении D. Обозначение 4Dw2 означает их полуоборот.',
      'После «Запада» или «Юга» меняются местами ещё две пары вингов. Выполните показанные два цикла для их восстановления до возврата установки. Так исходная запись углов и уже собранные группы сохраняются после завершения всех шагов.'
    ],
    task:'Разберите ЁА. На первом обмене сравните винги сразу после «Запада» и перед возвратом. Проверьте память по двум буквам без записи ходов.'
  },
  {
    title:'Экватор и углы',kind:'corner',sample:'U',
    intro:'Свяжите чётность средних рёбер с углами и завершите сборку «Австралией».',
    guide:[
      'Посчитайте буквы средних рёбер. Если число нечётное, выполните «Экватор» один раз между средними рёбрами и углами. В разборе он стоит отдельным шагом после последней цели средних рёбер. При чётной записи сразу переходите к углам.',
      'Буфер углов А в верхнем левом заднем углу. На собранном кубе его цвета белый, синий и оранжевый. По трём цветам найдите место детали, а по цвету на месте А выберите букву нужной наклейки. Если угол развёрнут на месте, зайдите на него и выйдите через другую наклейку.',
      'Для каждой буквы выполните установку, «Австралию» и возврат. «Экватор» и «Австралия» затрагивают одни и те же рёбра. Суммарное число этих операций чётное, поэтому после последней буквы рёбра восстановятся.'
    ],
    task:'В примере порядок такой — АГВ, экватор, ГВБ. Сначала проверьте три буквы в блоке средних рёбер. Затем проверьте отдельно три буквы углов и выполните последний обмен.'
  }
];
const colorNames=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const escape=text=>String(text).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const button=(id,label,primary=false,attrs='')=>`<button type="button" class="four-bbtn${primary?' four-bprimary':''}" data-b="${id}" ${attrs}>${label}</button>`;
const num=n=>String(n+1).padStart(2,'0');
const countLetters=n=>n+' '+(n%100>=11&&n%100<=14?'букв':n%10===1?'буква':n%10>=2&&n%10<=4?'буквы':'букв');
const maskFor=kind=>Array.from({length:150},(_,i)=>{
  const row=Math.floor(i%25/5),col=i%5;
  const outer=Number(row===0||row===4)+Number(col===0||col===4);
  const mid=row===2||col===2;
  const orbit=outer===2?'corner':outer===1?(mid?'edge':'wing'):mid?'plus':'x';
  return i%25===12||orbit===kind;
});
const stepName=s=>s.letters||(s.special==='grip'?'Хват':'Экватор');
const faceSlots=[2,7,6,10,5,8];
function board(block,state,selected,mode='lesson'){
  const positions=new Map(block.labels.map(label=>[label.i,label]));
  const focus=positions.get(selected);
  const buffer=positions.get(block.buffer);
  const ready=mode==='home';
  return `<div class="four-bnet" aria-label="Развёртка 5×5">${FACE_NAMES.map((face,f)=>{
    const slot=faceSlots[f]-1;
    return `<div class="four-bface" style="grid-area:${1+Math.floor(slot/4)}/${1+slot%4}" aria-label="Грань ${face}">${Array.from({length:25},(_,offset)=>{
      const i=25*f+offset;
      const label=positions.get(i),mark=focus?.group.includes(i);
      if(offset!==12&&!label&&!mark&&!buffer.group.includes(i))return '<i></i>';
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
    <div>${indices.map(i=>`<span><i style="background:${colors[state[i]]}"></i>${FACE_NAMES[Math.floor(i/25)]} · ${colorNames[state[i]]}</span>`).join('')}</div></div>`;
}
function stepInfo(step,block){
  if(!step)return '';
  const byIndex=i=>block.labels.find(label=>label.i===i);
  const aid=step.targets.map(t=>t.opening?'С буквы '+t.letter+' начинается цикл вне буфера.':t.closing?'Буква '+t.letter+' замыкает цикл.':'').filter(Boolean);
  if(step.special==='grip')aid.push('Верните белую середину наверх, зелёную вперёд. Этот поворот не входит в запись.');
  if(step.special==='equator')aid.push('Нечётное число средних рёбер. Выполните «Экватор» один раз, затем переходите к углам.');
  if(step.special==='wingParity')aid.push(step.bridge?'Для одиночной цели добавьте в цикл вспомогательный винг '+byIndex(step.bridge).letter+', затем выполните коррекцию.':'Остались два соседних винга. Выполните только коррекцию.');
  const letters=[byIndex(block.buffer),...step.targets,...(step.bridge?[byIndex(step.bridge)]:[]),byIndex(block.buffer)];
  const lines=[
    ['Установка',step.setup],
    [step.special==='grip'?'Вернуть хват':step.name||'Коммутатор',step.base],
    ['Восстановить винги',step.correction],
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
  let model=analyze(initial,az),which=lesson?.kind||'x',move=0,cell=null,home=false;
  let recall=false,player=null,disposed=false,error='',liveState=null;
  let draft=options.scramble||initial;
  if(options.scramble){
    try{model=analyze(draft,az);}catch(e){error=e.message;}
  }
  const block=()=>model.blocks.find(b=>b.kind===which);
  function favorite(n){
    const id='BLIND_5X5-'+n;
    return options.icon?`<button class="card-favorite" data-favorite="${id}" aria-pressed="${Boolean(options.favorites?.has(id))}" aria-label="Избранное">${options.icon('star')}</button>`:'';
  }
  const header=lesson?`<div class="four-brow">${button('menu','← Блайнд 5×5')}<span class="four-bcap">Урок ${num(options.index)} / 08</span></div>
    <h1>${lesson.title}</h1>
    <section class="four-bpanel four-bguide">
      <ol>${lesson.guide.map(s=>`<li>${s}</li>`).join('')}</ol>
      <p><strong>Попробуйте на примере</strong> ${lesson.task}</p>
    </section>`:`<div class="four-brow">${button('hub','← Кубик 5×5')}<span class="four-bcap">5BLD · 8 уроков</span></div>
    <h1>Сборка вслепую</h1>
    <p>Освойте азбуку каждой группы деталей, проследите циклы на своём скрамбле и проверьте, как запомнили буквы.</p>
    <div class="four-btopics">${topics.map((item,n)=>`<article>
      <button type="button" data-b="open" data-id="${n}">${cubeArt(start(item.sample),n===0?'all':maskFor(item.kind),item.title)}
        <span><span class="four-bcap">${num(n)}</span><strong>${item.title}</strong><span>${item.intro}</span></span></button>${favorite(n)}</article>`).join('')}</div>`;
  host.innerHTML=`<div class="four-blind five-blind">${header}
    <section class="four-bpanel">
      <label class="four-btitle" for="four-bscramble">Разбор скрамбла</label>
      <p>Начните с собранного куба. Белая сверху, зелёная спереди, красная справа. 2R поворачивает второй слой справа, Rw — два правых слоя вместе.</p>
      <textarea id="four-bscramble" rows="2" spellcheck="false" autocorrect="off" maxlength="2000" placeholder="Rw U R' U'">${escape(draft)}</textarea>
      <div class="four-brow">${button('analyze','Разобрать',true)}${button('random','Новый скрамбл')}${button('reset',lesson?'Пример урока':'Пример')}${options.copy?button('copy-scramble','Копировать скрамбл'):''}</div>
      <div role="alert" data-b-error>${escape(error)}</div>
    </section>
    <section class="four-bpanel" data-b-lab></section>
    ${lesson?`<div class="four-brow">${options.index>0?button('prev','← Предыдущий урок'):''}${options.index<topics.length-1?button('next','Следующий урок →',true):button('menu','К списку уроков →',true)}</div>`:''}</div>`;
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
      <strong>${move+1} / ${b.steps.length} · ${escape(stepName(step))}</strong>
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
      <p>Введите буквы по порядку, без буфера, экватора и вспомогательных ходов. Пробелы между парами можно пропускать. Е и Ё различаются.</p>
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
      ${model.grip?`<p>Перед запоминанием верните хват · <strong>${escape(model.grip)}</strong>. Поворот показан в начале X-центров.</p>`:''}
      <div class="four-btabs">${model.blocks.map((item,n)=>button('block',`<span>${num(n)} · ${LABELS[item.kind]}</span><span>${item.memo.length?escape(item.memo.match(/.{1,2}/gu).join(' ')):'Готово'}</span>${item.steps.some(s=>s.special==='equator')?'<strong class="five-equator">+ Экватор</strong>':''}`,false,`data-kind="${item.kind}" aria-pressed="${item.kind===which}"`)).join('')}</div>
      <div class="four-brow"><h3>${LABELS[which]} · ${countLetters(b.memo.length)}</h3>
        ${b.memo?button('recall','Проверить память',true):''}</div>
      ${b.exchanged?`<p>Для чётной записи поменяли назначения двух одинаковых центров. Их позиции перед этапом — ${b.exchanged.map(address).join(' и ')}.</p>`:''}
      ${['edge','corner'].includes(b.kind)&&b.memo?'<p>Пары в строке помогают запомнить буквы. Выполняйте каждую отдельно.</p>':''}
      <div class="four-brow four-bsteps">${b.steps.map((s,n)=>button('step',escape(stepName(s)),false,`data-id="${n}" aria-pressed="${n===move}" aria-label="Шаг ${n+1} · ${escape(stepName(s))}"`)).join('')}</div>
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
      which=lesson?.kind||model.blocks.find(b=>b.memo)?.kind||'x';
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
      case 'random':return loadSample(scrambleState(5,{length:50}).alg);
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
