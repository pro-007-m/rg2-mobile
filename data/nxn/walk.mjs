import {formatAlg,invertAlg,parseAlg,isSolved} from '../puzzles/core.mjs';
import {start} from '../large/art.mjs';

export function pathFor(n){
  const d=n>>1,wide=d+'Uw',w=n-2;
  const stages=[
    ['Центры',`${d}R U2 ${d}R'`,`Смотрите на рабочий столбец верхнего центра. Отсчитайте ${d} слоёв от правой грани. Поднимите только этот срез, разверните верх на 180° и верните срез. Теперь все шесть квадратов ${w}×${w} одноцветны.`],
    ['Рёбра',`${wide}' R U R' F R' F' R ${wide}`,`На передней стороне сравните два вертикальных ребра. Сдвиньте вместе ${d} верхних слоёв, разверните правое ребро и верните слои. Сверьте обе стороны всех двенадцати рёбер.`],
    ['Крест','F2',`У переднего края верхней грани стоят ${w} белых наклеек. Соседний цвет ребра совпадает с зелёным центром. Полуоборотом F2 перенесите ребро вниз. Проверьте все четыре луча креста.`],
    ['F2L',"R U R' U'",'Вставьте пару впереди справа. Угол с белой наклейкой и составное ребро должны попасть каждый на своё место. Все боковые ряды ниже верхнего теперь одноцветны.'],
    ['OLL',"R U R' U R U2 R'",'Найдите четыре жёлтых ребра сверху и один угол жёлтой наклейкой вверх. Сохраните зелёный центр перед собой. После формулы вся верхняя грань станет жёлтой.'],
    ['PLL',"R U' R U R U R U' R' U' R2",'Сзади уже собрана синяя сторона. Переставьте три верхних ребра по кругу внешними ходами. Проверьте все шесть граней.']
  ];
  const solution=stages.map(s=>s[1]).join(' ');
  return {stages,solution,scramble:'z2 '+formatAlg(invertAlg(solution,n),n)};
}

export function example(host,ctx){
  const {size:n,signal,player,icon,esc,openItem,copy,virtual,topic,solve}=ctx;
  const {stages,solution,scramble}=pathFor(n);
  const $=s=>host.querySelector(s);
  host.innerHTML=`<button class="back-link" data-up>${icon('back')} Первая сборка</button>
    <header class="fc-heading"><div class="eyebrow">${n}×${n} · От центров до PLL</div><h1>Соберите вместе со мной</h1>
    <p>Начните с собранного куба белой стороной вверх и зелёной к себе. Выполните установку один раз, включая поворот z2. Каждый следующий этап начинается там, где закончился предыдущий.</p></header>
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
    const [title,alg,text]=stages[i],before=start(n,[scramble,...stages.slice(0,i).map(a=>a[1])].join(' '));
    for(const b of host.querySelectorAll('[data-part]'))b.setAttribute('aria-pressed',String(Number(b.dataset.part)===i));
    $('[data-title]').textContent=title;$('[data-hint]').textContent=text;$('[data-formula]').textContent=alg;
    $('[data-forward]').textContent=i===stages.length-1?'К последним рёбрам →':'Далее · '+stages[i+1][0]+' →';
    $('[data-status]').textContent='Этап '+(i+1)+' из 6 · Ходов в записи · '+parseAlg(alg,n).length;
    view=player($('[data-player]'),{state:before,algorithm:alg,signal,onChange:({index,total,state})=>{
      $('[data-status]').textContent=index===total?(isSolved(state,n)?'Куб собран. В этом примере паритет не понадобился.':'Этап завершён. Сверьте результат и переходите дальше.'):'Выполнено ходов · '+index+' / '+total;
    }});
  }
  for(const b of host.querySelectorAll('[data-part]'))b.onclick=()=>show(Number(b.dataset.part));
  $('[data-forward]').onclick=()=>current===stages.length-1?topic('parity'):show(current+1);
  $('[data-playpart]').onclick=()=>{view.reset();view.play();if(host.clientWidth<820)$('[data-player]').scrollIntoView({block:'center'});};
  $('[data-copy]').onclick=()=>copy(scramble);$('[data-copy-all]').onclick=()=>copy(solution);
  $('[data-solve]').onclick=()=>solve('reduction',scramble);$('[data-virtual]').onclick=()=>virtual(scramble);
  $('[data-up]').onclick=()=>openItem('NX_REDUCTION');
  show(0);
}

export function layers(host,{size:n,icon,player,signal,hub,topic,virtual}){
  const limit=n>>1;
  const $=s=>host.querySelector(s);
  host.innerHTML=`<button class="back-link" data-up>${icon('back')} Кубик ${n}×${n}</button>
  <header class="fc-heading"><div class="eyebrow">${n}×${n} · Орбиты крыльев</div><h1>Карта срезов</h1>
  <p>Взгляните на переднее верхнее ребро. Две детали на одинаковом расстоянии от концов принадлежат одной орбите. В другую орбиту поворотами их не перевести.</p></header>
  <div class="fc-pair"><section class="fc-page fc-media"><div data-player></div>
  <div class="fc-actions"><button data-loop class="fc-primary">Показать разницу</button><button data-virtual>На своём кубе</button></div></section>
  <section class="fc-page"><h2 data-depth></h2><label>Глубина от правой грани<input type="range" data-depth min="2" max="${limit}" value="2" step="1"></label>
  <div class="nx-row" aria-label="Верхняя строка передней грани"></div>
  <p class="nx-legend"><span>Выбранная пара</span>${n%2?'<span>Середина</span>':''}</p>
  <p data-legend></p><code data-code></code><p data-directions></p>
  <div class="fc-actions"><button data-back>← Ближе</button><button data-next>Глубже →</button><button data-edges>Сборка рёбер</button></div></section></div>`;
  let view;
  const slider=$('input[data-depth]');
  function show(d){
    slider.value=d;
    const slice=`${d}R`,wide=d===2?'Rw':`${d}Rw`;
    $('h2[data-depth]').textContent=`Орбита ${d-1} из ${limit-1}`;
    $('.nx-row').innerHTML=Array.from({length:n},(_,i)=>`<i class="${i===0||i===n-1?'corner':i===d-1||i===n-d?'active':2*i===n-1?'mid':''}"></i>`).join('');
    $('[data-legend]').textContent=`Считая вместе с углами, найдите позиции ${d} и ${n+1-d} слева. ${n%2?'Средняя деталь в позиции '+(limit+1)+' служит ориентиром.':'У ребра нет средней детали.'}`;
    const alg=`${slice} ${slice}' ${wide} ${wide}'`;
    $('[data-code]').textContent=alg;
    $('[data-directions]').textContent=`${slice} поворачивает только слой № ${d} справа. Верните его обратно. Сравните с ${wide} — вместе движутся все слои с первого по ${d}-й.`;
    $('[data-back]').disabled=d===2;$('[data-next]').disabled=d===limit;
    $('[data-virtual]').onclick=()=>virtual(slice);
    view?.destroy();
    view=player($('[data-player]'),{algorithm:alg,signal,mask:Array.from({length:6*n*n},(_,i)=>{
      const f=Math.floor(i/(n*n)),col=i%n,row=Math.floor(i/n)%n;
      return f===1||[0,2,3,5].includes(f)&&(col===d-1||col===n-d||col>=n-d);
    })});
  }
  slider.onchange=()=>show(+slider.value);
  $('[data-next]').onclick=()=>show(+slider.value+1);
  $('[data-back]').onclick=()=>show(+slider.value-1);
  $('[data-loop]').onclick=()=>{view.reset();view.play();};
  $('[data-edges]').onclick=()=>topic('edges');
  $('[data-up]').onclick=hub;
  show(2);
}
