import {formatAlg,invertAlg,parseAlg,isSolved} from '../puzzles/core.mjs';
import {start} from './art.mjs';

export const stages=[
  ['Центры',"2R U2 2R'",'Два последних центра разделены на зелёные и жёлтые столбцы. Поднимите правый внутренний столбец, поверните верх на 180° и верните столбец. Проверьте все шесть квадратов.'],
  ['Рёбра',"Uw' R U R' F R' F' R Uw",'Проверьте вертикальные рёбра слева и справа от переднего центра. Сначала соедините крылья, замените пару и верните срез. Теперь каждая из двенадцати пар работает как одно ребро.'],
  ['Крест','F2','Белая пара смотрит вверх спереди. Полуоборот передней грани вернёт её вниз. Боковые части всех четырёх рёбер креста должны совпасть с центрами.'],
  ['F2L',"R U R' U'",'Угол и двойное ребро занимают передний правый слот. После четвёртого хода под верхним слоем на каждой боковой грани останется один цвет.'],
  ['OLL',"R U R' U R U2 R'",'Верхние рёбра уже ориентированы. Жёлтая наклейка только одного угла направлена вверх. Разверните три оставшихся угла.'],
  ['PLL',"R U' R U R U R U' R' U' R2",'Сзади уже одноцветная грань. Три остальные пары должны поменяться местами по кругу. После заключительного R2 все шесть граней будут одноцветны.']
];
export const solution=stages.map(s=>s[1]).join(' ');
export const scramble='z2 '+formatAlg(invertAlg(solution,4),4);

export function example(host,ctx){
  const {signal,player,icon,esc,openItem,copy,virtual,topic,solve}=ctx;
  const $=s=>host.querySelector(s);
  host.innerHTML=`<button class="back-link" data-up>${icon('back')} Первая сборка</button>
    <header class="fc-heading"><div class="eyebrow">4×4 · От центров до PLL</div><h1>Соберите вместе со мной</h1>
    <p>Одна позиция на все шесть этапов. Начните с собранного куба белой стороной вверх и зелёной к себе. Выполните установку один раз, включая поворот z2.</p></header>
    <div class="fc-pair"><section class="fc-page fc-media"><div data-player></div>
    <div class="fc-actions"><button data-virtual>Повторить на кубе</button><button data-solve>Открыть в решателе</button></div></section>
    <div class="fc-column"><section class="fc-page"><div class="fc-actions">${stages.map(([title],i)=>`<button data-part="${i}">${i+1} · ${title}</button>`).join('')}</div>
    <h2 data-title></h2><p data-hint></p><code data-formula></code>
    <div class="fc-actions"><button data-playpart class="fc-primary">Проиграть этап</button><button data-forward>Далее →</button></div>
    <p class="fc-callout" data-status></p></section>
    <section class="fc-page"><h2>Смоделировать</h2><code>${esc(scramble)}</code>
    <div class="fc-actions"><button data-copy>Копировать установку</button><button data-copy-all>Копировать решение</button></div></section></div></div>`;
  let current=0,view;
  function show(i){
    current=i;view?.destroy();
    const [title,alg,text]=stages[i],before=start([scramble,...stages.slice(0,i).map(a=>a[1])].join(' '));
    for(const b of host.querySelectorAll('[data-part]'))b.setAttribute('aria-pressed',String(Number(b.dataset.part)===i));
    $('[data-title]').textContent=title;$('[data-hint]').textContent=text;$('[data-formula]').textContent=alg;
    $('[data-forward]').textContent=i===stages.length-1?'К паритетам →':'Далее · '+stages[i+1][0]+' →';
    $('[data-status]').textContent='Этап '+(i+1)+' из 6 · Ходов в записи · '+parseAlg(alg,4).length;
    view=player($('[data-player]'),{state:before,algorithm:alg,signal,onChange:({index,total,state})=>{
      $('[data-status]').textContent=index===total?(isSolved(state,4)?'Куб собран. В этом примере паритетов нет.':'Этап завершён. Сверьте результат и переходите дальше.'):'Выполнено ходов · '+index+' / '+total;
    }});
  }
  for(const b of host.querySelectorAll('[data-part]'))b.onclick=()=>show(Number(b.dataset.part));
  $('[data-forward]').onclick=()=>current===stages.length-1?topic('parity'):show(current+1);
  $('[data-playpart]').onclick=()=>{view.reset();view.play();if(host.clientWidth<820)$('[data-player]').scrollIntoView({block:'center'});};
  $('[data-copy]').onclick=()=>copy(scramble);$('[data-copy-all]').onclick=()=>copy(solution);
  $('[data-solve]').onclick=()=>solve('reduction',scramble);$('[data-virtual]').onclick=()=>virtual(scramble);
  $('[data-up]').onclick=()=>openItem('FOUR_REDUCTION');
  show(0);
}
