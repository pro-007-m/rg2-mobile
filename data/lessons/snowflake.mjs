import { lessonViewState } from './focus.mjs';
import { workshopPanel } from './workshop.mjs';
import { createRenderer, PALETTE } from '../solver/renderer.mjs';
import { invertAlg, isSolved } from '../solver/core.mjs';
import { lessonPlans, diagram, recognition, preparation } from './oll.mjs';
import { lessonKeys } from './keys.mjs';
import { attachPractice, defaultChoice } from './practice.mjs';
import { planKey } from './personal.mjs';

const paths = {
  personal: 'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4M4 16l4 4',
  speed: 'M4 19a10 10 0 1 1 16 0H4ZM12 14l5-6M6 14h1m1-5 1 1m3-4v1m6 7h-1',
  balance: 'M3 7h6m4 0h8M3 17h11m4 0h3M9 5h4v4H9zM14 15h4v4h-4z',
  memory: 'M4 11V9a3 3 0 0 1 3-3h13l-3-3m3 3-3 3M20 13v2a3 3 0 0 1-3 3H4l3-3m-3 3 3 3',
  view: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M6 9l6-3 6 3v6l-6 3-6-3zM6 9l6 3 6-3m-6 3v6',
  restart: 'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  previous: 'M6 5v14m12-13-9 6 9 6z',
  next: 'M18 5v14M6 6l9 6-9 6z',
  pause: 'M9 6v12m6-12v12',
  play: 'M6 4l13 8-13 8z',
  bulb: 'M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9H9Zm1 3h4'
};
const glyph = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="${name==='pause'?3:1.75}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const marks = move => move.replace("'", '′');
const cues = {
  M: 'Средний столбец вниз, к себе', "M'": 'Средний столбец вверх, от себя', M2: 'Средний столбец на 180°',
  U: 'Верхний ряд влево', "U'": 'Верхний ряд вправо',
  R: 'Правый столбец вверх', "R'": 'Правый столбец вниз',
  F: 'Передняя грань по часовой', "F'": 'Передняя грань против часовой',
  S: 'Средний слой по часовой, как F', "S'": 'Средний слой против часовой, как F′',
  Rw: 'Два правых столбца вверх', "Rw'": 'Два правых столбца вниз', Rw2: 'Два правых слоя на 180°',
  Lw: 'Два левых столбца вниз', "Lw'": 'Два левых столбца вверх',
  Uw: 'Два верхних ряда влево', "Uw'": 'Два верхних ряда вправо',
  Dw: 'Два нижних ряда вправо', "Dw'": 'Два нижних ряда влево',
  Bw: 'Два задних слоя по часовой, если смотреть сзади', "Bw'": 'Два задних слоя против часовой, если смотреть сзади',
  E: 'Средний ряд вправо', "E'": 'Средний ряд влево',
  x: 'Весь куб от себя, как R', "x'": 'Весь куб к себе, как R′',
  y: 'Весь куб влево, как U', "y'": 'Весь куб вправо, как U′',
  z: 'Весь куб по часовой, как F', "z'": 'Весь куб против часовой, как F′',
  Fw: 'Два передних слоя по часовой', "Fw'": 'Два передних слоя против часовой', Fw2: 'Два передних слоя на 180°',
  L: 'Левый столбец вниз', "L'": 'Левый столбец вверх',
  D: 'Нижний ряд вправо', "D'": 'Нижний ряд влево',
  B: 'Задняя грань по часовой, если смотреть сзади', "B'": 'Задняя грань против часовой, если смотреть сзади',
  F2: 'Передняя грань на 180°', R2: 'Правая грань на 180°', U2: 'Верхняя грань на 180°'
};

function groupsOf(plan, button = false) {
  let index = 0;
  return plan.groups.map(size => {
    const moves = plan.moves.slice(index, index + size).map(move => {
      index++;
      if (!button) return marks(move);
      return `<button type="button" data-jump="${index}" title="Показать ход ${index} · ${marks(move)}"
        aria-label="Ход ${index} из ${plan.moves.length}, ${marks(move)}">${marks(move)}</button>`;
    });
    return `<span>${moves.join(button ? '' : ' ')}</span>`;
  }).join(' ');
}

function choice(plan, icon) {
  const notation = plan.record === 'scdb-5e01bf9b732d1f0594eb'
    ? [0, 8].map(i => `<span>(${plan.moves.slice(i, i + 2).map(marks).join(' ')}) × 4</span>`).join(' ')
    : groupsOf(plan);
  return `<button class="sf-choice" data-plan="${plan.key}" aria-pressed="false">
    <span class="sf-title">${glyph(plan.key)}<strong>${plan.title}</strong>
      <span class="sf-count">${plan.moves.length} ${({one:'ход',few:'хода'})[new Intl.PluralRules('ru').select(plan.moves.length)]??'ходов'}</span><span class="sf-tick">${icon('check')}</span></span>
    <span class="sf-alg">${notation}</span><span class="sf-description">${plan.explanation}</span>
  </button>`;
}

function lessonView(plans, setup, icon) {
  const control = (key, title) => `<button class="sf-control" data-action="${key}" title="${title}" aria-label="${title}">${glyph(key)}</button>`;
  return `<section class="oll-setup" aria-label="Подготовка случая">
    <div class="oll-setup-text"><strong>Подготовка</strong><span>Жёлтый сверху · синий спереди</span></div>
    <div class="oll-setup-formula" title="Одинаковая для всех вариантов">${setup.moves.map(marks).join(' ')}</div>
    <div class="oll-setup-tools"><button class="icon-button" data-copy-algorithm="${setup.moves.join(' ')}"
      title="Копировать подготовку" aria-label="Копировать подготовку">${icon('copy')}</button>
      <button class="oll-demo" data-action="setup" aria-pressed="false"></button></div>
  </section>
  <section class="sf-player" aria-label="Разбор алгоритма на кубе">
    <div class="sf-stage">
      <div class="sf-viewport"></div>
      <button class="sf-camera" data-action="view" title="Вернуть исходный ракурс">${glyph('view')}Исходный вид</button>
      <label class="sf-tempo"><select aria-label="Скорость показа">${[0.5, 0.75, 1, 1.5, 2].map(n =>
        `<option value="${n}" ${n===1?'selected':''}>${String(n).replace('.',',')}×</option>`).join('')}</select></label>
    </div>
    <div class="sf-cue"><strong></strong><span></span></div>
    <div class="sf-panel">
      <div class="sf-progress"><span class="sf-counter"></span><progress value="0" max="1"></progress>
        <button class="sf-copy" data-copy-algorithm="" title="Копировать всю формулу">${icon('copy')}Копировать</button></div>
      <div class="sf-steps" role="group" aria-label="Перейти к ходу"></div>
      <div class="sf-controls">${control('restart','К началу')}${control('previous','Ход назад')}
        <button data-action="play" class="sf-play"></button>${control('next','Ход вперёд')}</div>
    </div>
  </section>
  <section class="sf-choices" aria-label="Выбор алгоритма">
    ${plans.map(plan=>choice(plan,icon)).join('')}
    <div class="sf-note"><strong>${glyph('bulb')}Как держать куб</strong><p></p></div>
  </section>`;
}

// WebGL may be unavailable in remote sessions. Still allow every frame to be inspected.
function flatView(viewport) {
  viewport.innerHTML = `<div class="sf-flat">${[['Верх',0],['Перед',18],['Справа',9]].map(([label,offset]) =>
    `<div>${label}<div class="sf-face">${Array.from({ length: 9 }, (_, i) =>
      `<i data-index="${offset+i}"></i>`).join('')}</div></div>`).join('')}</div>`;
  const cells = viewport.querySelectorAll('[data-index]');
  return {
    setState(state) { cells.forEach(cell => cell.style.backgroundColor = PALETTE[state[cell.dataset.index]]??'#747e8a'); },
    animateMove(move,{duration,signal}) {
      return new Promise((resolve,reject) => {
        const abort = () => { clearTimeout(timer); reject(new DOMException('Cancelled','AbortError')); };
        const timer = setTimeout(()=>{signal.removeEventListener('abort',abort); resolve();}, duration);
        signal.addEventListener('abort',abort,{once:true});
      });
    },
    resetCamera() {}, dispose() {}
  };
}

export async function mount(host, { icon, toast, signal, lesson, navigate=()=>{}, renderCube = createRenderer }) {
  if (signal.aborted) return;
  const setup=preparation(lesson),plans=lessonPlans(lesson,setup);
  const pair=lesson.family==='F2L',pll=lesson.family==='PLL',coll=lesson.family==='COLL';
  if (!host.isConnected) return;
  const $ = selector => host.querySelector(selector);
  host.innerHTML = lessonView(plans,setup,icon);
  const title = host.closest('.snowflake-preview').querySelector('.article-heading > div');
  title.insertAdjacentHTML('beforeend','<div class="sf-recognition"></div><div class="oll-grip"></div>');
  const workshop=lesson.goal?workshopPanel(host,lesson,at=>{
    seek(at);
    $('.sf-viewport').scrollIntoView?.({block:'nearest'});
  },signal):null;
  let renderer;
  try {
    renderer = renderCube($('.sf-viewport'));
    renderer.setEditable(false);
    $('canvas').setAttribute('aria-label','Перетаскивай куб, чтобы рассмотреть его. Двойной щелчок возвращает исходный вид.');
  } catch (error) {
    console.warn('3D недоступно. Показываем три грани.',error);
    renderer = flatView($('.sf-viewport'));
    $('.sf-camera').hidden = true;
  }
  const play = $('[data-action="play"]'), steps = $('.sf-steps');
  let plan, selected, position, animation, continuous = false;

  function display(turn = null) {
    workshop?.show(position);
    const size = plan.moves.length, done = position === size && !turn;
    const target = turn?.number ?? (done ? size : position + 1);
    const move = turn?.move ?? plan.moves[target - 1];
    $('.sf-counter').textContent = done ? 'Готово · ' + size + '/' + size : `${plan===setup?'Подготовка':'Ход'} ${target} из ${size}`;
    $('progress').value = position / size;
    $('.sf-cue strong').textContent = done ? '✓' : marks(move);
    $('.sf-cue span').textContent = done
      ? (plan===setup ? (selected.view?.rotation ? 'Перед личным вариантом поверни куб '+marks(selected.view.rotation) : 'Можно начинать любой вариант') :
        workshop ? (plan.restore?.length?'Цель достигнута. Верните хват '+plan.restore.map(marks).join(' '):lesson.goal==='solved'?'Куб собран':'Цель упражнения достигнута') :
        plan.restore?.length ? (coll?'Углы на месте. Верни хват ':pll?'Куб собран. Верни хват ':pair?'Пара на месте. Верни хват ':'OLL готов. Верни хват ')+plan.restore.map(marks).join(' ') :
        coll ? (isSolved(plan.frames[position])?'Углы на месте. Куб собран':'Углы на месте. Осталось переставить рёбра (EPLL)') :
        pll ? 'Куб собран. Все шесть граней готовы' :
        pair ? 'Пара на месте. Первые два слоя собраны' :
        isSolved(plan.frames[position]) ? 'В этом примере куб собран' : 'Жёлтая грань собрана. Подготовку можно повторить')
      : cues[move] || (move.endsWith('2')?marks(move[0]+(move.includes('w')?'w':''))+' на 180°':marks(move));
    for (const token of steps.querySelectorAll('button')) {
      const index = Number(token.dataset.jump);
      token.classList.toggle('is-done',index <= position);
      if (!done && target === index) token.setAttribute('aria-current','step');
      else token.removeAttribute('aria-current');
    }
    if(steps.scrollHeight>steps.clientHeight){
      const current=steps.querySelector('[aria-current]')??steps.lastElementChild;
      steps.scrollTop=current.offsetTop-steps.clientHeight/2+current.offsetHeight/2;
    }
    const label = continuous ? 'Пауза' : done ? 'Повторить' : position ? 'Продолжить' : 'Смотреть';
    play.innerHTML = glyph(continuous ? 'pause' : 'play') + label;
    $('[data-action="previous"]').disabled = position === 0;
    $('[data-action="restart"]').disabled = position === 0 && !animation;
    $('[data-action="next"]').disabled = done;
  }

  function cancel() {
    continuous = false;
    animation?.abort();
    animation = null;
  }

  const drawFrame=()=>renderer.setState(lessonViewState(plan.frames[position],lesson));
  function seek(index) {
    cancel();
    position = index;
    drawFrame();
    display();
  }

  function select(next) {
    cancel();
    plan = next;
    if(plan!==setup)selected=next;
    const preparing=plan===setup;
    workshop?.select(plan);
    title.querySelector('.oll-grip').innerHTML=diagram(plan.view?.pattern??lesson.pattern);
    title.querySelector('.sf-recognition').textContent=plan.view ?
      'Жёлтый сверху. '+plan.view.instruction+(coll?' '+plan.view.pattern.description:'') : recognition(lesson);
    const button=$('[data-action="setup"]');
    button.setAttribute('aria-pressed',String(preparing));
    button.innerHTML=preparing?icon('back')+'К решению':glyph('play')+'Показать';
    $('.oll-setup').classList.toggle('is-playing',preparing);
    for (const card of host.querySelectorAll('[data-plan]')) card.setAttribute('aria-pressed',String(card.dataset.plan===selected.key));
    $('.sf-note p').textContent = preparing ?
      (workshop?'Начните с собранного куба. Жёлтый сверху, синий спереди. Сравните результат со схемой начала упражнения.':coll?'Жёлтый сверху, синий спереди. Начни с собранного куба. При повторе можно оставить рёбра верхнего слоя на других местах.':
      pll?'Начни с полностью собранного куба. Жёлтый сверху, синий спереди. Повтори ходы и сверь боковые наклейки со схемой.':
      pair?'Жёлтый сверху, синий спереди. Начни с собранных первых двух слоёв. Верхний слой можно не собирать.':
      'Начни с собранного куба. Для повторов достаточно жёлтого верха и двух собранных слоёв. PLL можно пропустить.') : plan.grip;
    $('.sf-copy').dataset.copyAlgorithm = plan.moves.join(' ');
    steps.innerHTML = groupsOf(plan,true);
    renderer.resetCamera();
    seek(0);
  }

  async function run(direction, auto = false) {
    cancel();
    if (auto && position === plan.moves.length) seek(0);
    const job = animation = new AbortController();
    continuous = auto;
    try {
      do {
        const next = position + direction;
        if (next < 0 || next > plan.moves.length) break;
        const number = Math.max(position, next);
        const token = plan.moves[number-1];
        const move = direction === 1 ? token : invertAlg([token])[0];
        display({number,move});
        await renderer.animateMove(move, {
          duration: (move.endsWith('2') ? 940 : 680) / Number($('select').value),
          signal: job.signal
        });
        if (job.signal.aborted) return;
        position = next;
        drawFrame();
      } while (continuous && position < plan.moves.length);
    } catch (error) {
      if (!job.signal.aborted) {
        drawFrame();
        toast('Не удалось показать ход');
        console.error(error);
      }
    } finally {
      if (animation === job) { animation = null; continuous = false; display(); }
    }
  }

  host.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.plan) {
      if (button.dataset.plan !== plan.key) select(plans.find(item => item.key === button.dataset.plan));
    } else if (button.dataset.jump) {
      seek(Number(button.dataset.jump) - 1);
      run(1);
    } else switch (button.dataset.action) {
      case 'setup':
        if(plan===setup)select(selected);
        else {select(setup);run(1,true);}
        break;
      case 'view': renderer.resetCamera(); break;
      case 'restart': seek(0); renderer.resetCamera(); break;
      case 'previous': run(-1); break;
      case 'next': run(1); break;
      case 'play': if (continuous) seek(position); else run(1,true); break;
    }
  },{signal});
  $('.sf-viewport').addEventListener('dblclick',()=>renderer.resetCamera(),{signal});
  signal.addEventListener('abort',()=>{cancel();renderer.dispose();},{once:true});
  lessonKeys(host.ownerDocument,{signal,navigate,step:direction=>{
    if(position+direction>=0 && position+direction<=plan.moves.length)run(direction);
  },variant:direction=>{
    const next=plans[plans.indexOf(selected)+direction];
    if(next)select(next);
  }});
  function installPersonal(next) {
    const index=plans.findIndex(p=>p.key==='personal');
    if(index>=0)plans.splice(index,1);
    $('[data-plan="personal"]')?.remove();
    host.classList.toggle('has-personal',Boolean(next));
    if(next){
      plans.push(next);
      $('.sf-note').insertAdjacentHTML('beforebegin',choice(next,icon));
    }
  }
  const practice=attachPractice(host,{lesson,plans,setup,signal,select,installPersonal,toast,current:()=>selected,pause:()=>seek(position)});
  select(plans.find(item=>planKey(item)===practice.preferred) ?? defaultChoice(lesson,plans));
}
