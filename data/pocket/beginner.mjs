import {home,turn,checkGoal,inverse,repeated,sune,swap,maskFor} from './engine.mjs';
import {diagram,mountPlayer} from './player.mjs';

export function exercises(id,records){
  if(id==='BEGIN_2X2-0')return {
    heading:'Куда смотрит белая наклейка?',
    intro:'Для начала поставьте один угол белой наклейкой вниз. Держите его спереди слева. Найдите второй белый угол с тем же передним цветом. Поворотом верхней грани поставьте его над свободным местом спереди справа. Если нужный угол застрял внизу, поверните весь куб так, чтобы он был спереди справа, и выведите его наверх ходами R U R′. Вернитесь к исходному хвату.',
    goal:'layer',
    rows:[['Вправо',"R U R'"],['Вперёд',"F' U' F"],['Вверх',"R U2 R' U' R U R'"]].map(([title,moves])=>({title,moves,setup:inverse(moves),steps:[moves]})),
    exit:'Поверните весь куб вокруг вертикальной оси к следующему месту. В конце проверьте все четыре боковые пары. Если белая сторона уже собрана, но нижние ряды не совпадают, выньте неверный угол и вставьте подходящий.'
  };
  const oll=id==='BEGIN_2X2-2';
  const unit=oll?sune:swap,goal=oll?'oll':'solved';
  const rows=records.filter(r=>r.id.startsWith(oll?'P2_LBL_OLL-':'P2_LBL_PLL-')).map(({title,setup})=>{
    const moves=repeated(turn(home,setup),unit,goal);
    const steps=moves.split(unit).flatMap((u,i)=>i?[unit,u.trim()]:[u.trim()]).filter(Boolean);
    return {title,setup,moves,steps};
  });
  return {goal,rows,heading:oll?'Все семь рисунков с одной формулой':'Два обмена с одной формулой',
    intro:oll?'Совместите жёлтые наклейки с одной из схем поворотом U. Повторяйте Sune, выполняя между повторами указанные повороты верхнего слоя. Чтобы вернуться к началу любого фрагмента, нажмите на него под моделью.':
    'Осмотрите верхние боковые ряды. Если одна пара одноцветна, совместите её положение со схемой, затем обменяйте соседние углы. Если пар нет, выполните обмен дважды с указанным доворотом. В этом упражнении сравнивайте пары, а не конкретные боковые цвета.',
    exit:oll?'Остановитесь сразу, как только жёлтая сторона станет одноцветной. Первый слой должен остаться целым.':
    'Когда все четыре верхние пары совпадают, останется совместить слои. Для своего куба подберите последний поворот U по боковым цветам.'};
}

export function mountExamples(host,{id,records,esc,signal}){
  const lesson=exercises(id,records);
  host.innerHTML=`<h2>${esc(lesson.heading)}</h2><p>${esc(lesson.intro)}</p>
    <div class="pk-examples">${lesson.rows.map((r,i)=>{
      const s=turn(home,r.setup);
      return `<button class="pk-btn" data-example="${i}">${diagram(s,{mask:maskFor(s,lesson.goal),lower:lesson.goal==='layer'})}<span>${esc(r.title)}</span></button>`;
    }).join('')}</div>
    <div class="pk-example-demo"></div><div class="pk-chunks"></div>
    <div class="pk-example-copy"></div><p>${esc(lesson.exit)}</p>`;
  let player;
  const choose=index=>{
    player?.destroy();
    const r=lesson.rows[index],state=turn(home,r.setup);
    if(!checkGoal(turn(state,r.moves),lesson.goal))throw Error('Проверьте пример.');
    player=mountPlayer(host.querySelector('.pk-example-demo'),{state,moves:r.moves,signal,mask:maskFor(state,lesson.goal)});
    host.querySelectorAll('[data-example]').forEach(btn=>btn.setAttribute('aria-pressed',String(index===+btn.dataset.example)));
    host.querySelector('.pk-example-copy').innerHTML=`<button class="pk-btn" data-copy-algorithm="${esc(r.setup)}">Скопировать установку</button> <code>${esc(r.setup)}</code>`;
    let count=0;
    host.querySelector('.pk-chunks').innerHTML=r.steps.map(s=>{
      const at=count;count+=s.split(' ').length;
      return `<button class="pk-btn" data-point="${at}"><code>${esc(s)}</code></button>`;
    }).join('');
    for(const btn of host.querySelectorAll('[data-point]'))btn.onclick=()=>player.seek(+btn.dataset.point);
  };
  for(const btn of host.querySelectorAll('[data-example]'))btn.onclick=()=>choose(+btn.dataset.example);
  choose(0);
  return ()=>player?.destroy();
}
