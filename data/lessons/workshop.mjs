import { SOLVED, applyAlg, EDGE_FACELETS as edges, CORNER_FACELETS as corners, isSolved } from '../solver/core.mjs';
import { moveMetrics } from '../solver/catalog.mjs';
import './artwork.js';
import { lessonViewState } from './focus.mjs';

// Every exercise starts with the same physical grip. The side colours of the
// left and right blocks must stay fixed even if the student changes their grip.
const start=applyAlg(SOLVED,'x2');
const left=[edges[6],edges[9],edges[10],corners[5],corners[6]];
const blocks=[...left,edges[4],edges[8],edges[11],corners[4],corners[7]];
const goals={
  edge:[edges[5]], adjacent:[edges[5],edges[4]], cross:edges.slice(4,8),
  left, blocks, corners:[...blocks,...corners.slice(0,4)]
};
export function reaches(state,goal){
  if(goal==='solved')return isSolved(state);
  return goals[goal].every(part=>part.every(i=>state[i]===start[i]));
}
const finish="M2 U' M U2 M' U' M2 U M' U' M";
const cornersSetup=finish+" R U R' U R U2 R'";
const rightSetup=finish+" R U R' U R U R'";
const whole=rightSetup+" L' U L";
const cornerFormulas=["R U2 R' U' R U' R'","F' U' F U' F' U2 F","U' R' U' R U' R' U2 R U"];
const endings=["M2 U M U2 M' U M2","F2 U' M' U2 M U' F2","R U' R U R U R U' R' U' R2"];
const lse=endings.map(end=>"M' U M U' "+end);
const full=lse.map(end=>"L' U' L Lw F Lw' "+cornerFormulas[0]+' '+end);
const lastHints=[
  'Удерживайте боковые слои. После ориентации завершите сборку движениями M и U.',
  'После ориентации два полуоборота передней грани обрамляют связку из пяти ходов.',
  'После ориентации работают только правая и верхняя грани. Завершите сборку полуоборотом R2.'
];
const exercises={
  CROSS:[
    {
      name:'Одно ребро',goal:'edge',setup:'F2 U',formulas:["U' F2",'L2 D',"U2 R2 D'"],
      hints:['Совместите синюю наклейку с передним центром и опустите ребро на два слоя.',
        'Опустите ребро слева и доверните нижнюю грань. Следите за синей наклейкой.',
        'Верхний полуоборот переносит ребро вправо. Опустите его и доверните низ.'],
      clue:'Бело-синее ребро находится сверху слева. Белая наклейка смотрит вверх.',
      aim:'Поставьте ребро между белым и синим центрами. Другие детали пока не учитываются.',
      steps:['Держите жёлтый центр сверху, синий перед собой. Белый центр окажется снизу.',
        'Найдите бело-синее ребро. У ребра две наклейки, поэтому бело-синий угол с третьим цветом не подходит.',
        'В коротком варианте поверните верх против часовой стрелки. Синяя наклейка окажется над синим центром. Полуоборот передней грани опустит ребро на место.'],
      result:'На передней грани под синим центром видна синяя наклейка. Снизу белая наклейка примыкает к белому центру.'
    },{
      name:'Два соседних ребра',goal:'adjacent',setup:'R U F2',formulas:["F2 R'",'L D2 F2',"L F D2 F"],
      hints:['Ход F2 ставит первое ребро и одновременно подводит второе под R′.',
        'Сначала опустите бело-красное ребро слева. Полуоборот низа перенесёт его вправо.',
        'Разделите два поворота F полуоборотом нижней грани. Проверьте оба боковых центра.'],
      clue:'Бело-синее ребро находится сверху спереди. Бело-красное стоит между передней и левой гранями.',
      aim:'Установите два ребра рядом. Перед первым ходом проследите, куда переместится второе.',
      steps:['Найдите бело-синее ребро и проверьте, что синяя наклейка находится над синим центром.',
        'Полуоборот передней грани ставит первое ребро на место. Одновременно бело-красное ребро переходит на правую сторону.',
        'Поверните правую грань против часовой стрелки, глядя прямо на неё. Белая наклейка второго ребра окажется снизу.'],
      result:'На нижней грани две белые наклейки соседствуют с центром под прямым углом. Передняя наклейка синяя, правая красная.'
    },{
      name:'Крест целиком',goal:'cross',setup:"F R' U F2 L2 B",formulas:["B' L2 F R","B' F R L2","F B' R L2"],
      hints:['Сначала поставьте заднее и левое рёбра. Переднее и правое останутся в поле зрения.',
        'Начните с противоположных граней B′ и F. Закончите движениями правой и левой рук.',
        'Начните с видимого бело-синего ребра. За поворотом задней грани следите по верхнему слою.'],
      clue:'Сверху слева видно бело-оранжевое ребро. Бело-синее стоит между передней и правой гранями.',
      aim:'Соберите все четыре ребра нижнего слоя. Белый крест должен совпасть с каждым боковым центром.',
      steps:['Найдите белые наклейки только на рёбрах. Назовите вторые цвета в порядке их центров вокруг белой грани.',
        'В первом варианте начните с задней грани. Затем полуоборот левой грани опустит бело-оранжевое ребро.',
        'Поставьте бело-синее ребро поворотом передней грани. Завершите крест правой гранью. Проверьте заднюю сторону, вращая модель мышью или пальцем.'],
      result:'Снизу белый крест, на передней стороне совпали синие наклейки, справа красные, сзади зелёные, слева оранжевые. Можно переходить к F2L.'
    }
  ],
  ROUX:[
    {
      name:'Левый блок · FB',goal:'left',setup:whole,formulas:["L' U' L","Rw' F' Rw","L' U L U L' U L"],
      hints:['Три хода левой рукой. После U′ пара войдёт на место при возврате левой грани.',
        'На Rw′ поверните два правых слоя вместе. После F′ верните оба слоя.',
        'Дважды выполните L′ U L. Между повторами сделайте ещё один поворот U.'],
      clue:'Оранжевый центр слева. Передний бело-оранжево-синий угол находится сверху слева.',
      aim:'Постройте блок 1×2×3 слева. В этом упражнении задняя пара и нижнее ребро уже на месте.',
      steps:['Для первого блока выберите боковой центр. Здесь это оранжевый. Под ним найдите бело-оранжевое ребро.',
        'К этому ребру с двух сторон примыкают пары из угла и ребра. Проверьте заднюю пару по зелёному цвету.',
        'Найдите синюю пару на верхнем слое. Откройте место слева, подведите пару поворотом верха и верните левую грань. Средний вертикальный слой оставьте свободным.'],
      result:'Два нижних ряда слева оранжевые. Нижняя левая полоса белая, а на передней и задней гранях у блока совпадают синий и зелёный цвета.'
    },{
      name:'Правый блок · SB',goal:'blocks',setup:rightSetup,formulas:["R U R'","Lw F Lw'","R U' R' U' R U' R'"],
      hints:['Проследите за сине-красным ребром. Поворот U подводит пару к открытому месту справа.',
        'Поверните два левых слоя вместе, выполните F и верните слои. Первый блок движется целиком.',
        'Дважды выполните R U′ R′ с одним поворотом U′ между повторами.'],
      clue:'Левый блок готов. Справа осталось установить сине-красную пару.',
      aim:'Соберите такой же блок справа. На время работы оставьте собранный блок слева.',
      steps:['Убедитесь, что бело-красное ребро находится внизу справа. Проверьте пару с зелёной наклейкой сзади.',
        'Найдите на верхнем слое бело-сине-красный угол и сине-красное ребро. Проследите за ними на первых двух ходах.',
        'В коротком варианте правая грань открывает место, верх подводит пару, правая грань возвращается. Проверьте, что первый блок сохранился.'],
      result:'По бокам готовы два блока 1×2×3. В среднем вертикальном слое рёбра ещё могут стоять неправильно.'
    },{
      name:'Четыре угла · CMLL',goal:'corners',setup:cornersSetup,formulas:cornerFormulas,
      hints:['Выполните R U2 R′. Оставшуюся часть разделите на U′ R и U′ R′.',
        'Чередуйте переднюю и верхнюю грани. В конце поверните верх на 180° и верните переднюю грань.',
        'Начальный U′ меняет положение углов для входа в формулу. Последний U совмещает углы с блоками.'],
      clue:'Только задний правый угол обращён жёлтым вверх. Ориентация верхних рёбер для выбора этого случая не важна.',
      aim:'Разверните верхние углы и расставьте их по местам, сохранив оба блока.',
      steps:['Проверьте положение двух блоков. Смотрите на три наклейки каждого верхнего угла, не учитывая рёбра.',
        'Сравните, какой угол уже обращён жёлтым вверх и куда смотрят остальные жёлтые наклейки. Здесь разобран один конкретный случай CMLL.',
        'Выполните выбранный вариант. Если используете свою формулу, включите в неё завершающий поворот верхнего слоя, когда он нужен для совмещения углов.'],
      result:'Сверху видны четыре жёлтые угловые наклейки. Цвета углов совпадают с боковыми центрами. Оба блока на месте.'
    },{
      name:'Шесть рёбер · LSE',goal:'solved',setup:finish,formulas:lse,hints:lastHints,
      clue:'Блоки и углы на месте. Четыре из шести оставшихся рёбер развёрнуты неверно.',
      aim:'Сначала ориентируйте рёбра. Затем совместите верхние боковые рёбра и завершите перестановку.',
      steps:['Проверьте четыре верхних ребра и два нижних в среднем слое. На правильно ориентированном ребре белая или жёлтая наклейка смотрит вверх либо вниз.',
        'Выполните M′ U M U′. Буква M обозначает средний слой между левой и правой гранями. Ход M перемещает передний столбец вниз, M′ поднимает его.',
        'После четырёх ходов все рёбра ориентированы. Остаётся перестановка трёх рёбер. Вариант на M и U удобно выполнять, удерживая блоки с двух сторон.'],
      result:'Все шесть граней одноцветные. Оба блока, четыре верхних угла и центры совпадают с исходной ориентацией.',
      checkpoints:[[4,'Ориентация']]
    },{
      name:'Сборка по этапам',goal:'solved',setup:whole,formulas:full,hints:lastHints,
      clue:'Тот же старт, что в первом упражнении. Теперь пройдите все четыре этапа без повторной подготовки.',
      aim:'Выполните последовательную сборку Roux от первой пары до последнего ребра.',
      steps:['Поставьте синюю пару слева и проверьте оранжевый блок. На следующем этапе установите пару справа.',
        'После двух блоков найдите жёлтые наклейки верхних углов. Разверните и расставьте углы, не меняя положения блоков.',
        'Ориентируйте шесть рёбер, затем завершите перестановку. Нажмите на схему этапа, чтобы перейти к этому моменту.'],
      result:'Куб собран. При повторе постарайтесь находить детали следующего этапа во время последних движений предыдущего.',
      checkpoints:[[3,'FB'],[6,'SB'],[13,'CMLL'],[17,'Ориентация']]
    }
  ]
};

export function scene(state,{family,goal},description=''){
  return {family,description,state:Array.from(lessonViewState(state,{family,goal}))};
}
export function sceneDiagram(pattern){
  return `<img class="oll-diagram tf-position" alt="Вид сверху, спереди и справа" src="${globalThis.TwistForgeArt.position(pattern.state)}">`;
}
export function indexWorkshop(catalog){
  for(const [family,rows] of Object.entries(exercises)){
    const phase=catalog.phases.find(p=>p.id===family);
    if(phase.items.length!==rows.length)throw Error('Проверьте состав раздела '+family);
    rows.forEach((entry,index)=>{
      const item=phase.items[index],number=index+1;
      if(item.id!==family+'-'+index)throw Error('Изменился идентификатор урока '+family);
      const state=applyAlg(start,entry.setup);
      const pattern=scene(state,{family,goal:entry.goal},entry.clue);
      const choices=entry.formulas.map((formula,i)=>{
        const count=formula.split(' ').length;
        const boundaries=[0,...(entry.checkpoints||[]).map(([k])=>k),count];
        const groups=boundaries.slice(1).map((end,j)=>end-boundaries[j]);
        if(groups.length===1 && count>4)groups.splice(0,1,Math.floor(count/2),Math.ceil(count/2));
        return {id:item.id+'-v1-'+i,formula,groups,hint:entry.hints[i],score:moveMetrics(formula).score};
      }).sort((a,b)=>a.score-b.score);
      Object.assign(item,{kind:'article',title:entry.name,html:[entry.aim,...entry.steps,entry.result,...entry.formulas].join(' · '),
        lesson:{...entry,number,family,pattern,choices,id:item.id}});
    });
  }
}

export function workshopPanel(host,lesson,jump,signal){
  const doc=host.ownerDocument;
  const panel=doc.createElement('details');
  panel.className='tf-workshop';
  const add=(parent,tag,text,cls='')=>{
    const child=doc.createElement(tag);child.className=cls;child.textContent=text;parent.append(child);return child;
  };
  add(panel,'summary','Разбор · '+lesson.aim);
  const list=add(panel,'ol','');
  for(const text of lesson.steps)add(list,'li',text);
  add(panel,'p','Проверка. '+lesson.result,'tf-check');
  const checkpoints=add(panel,'div','','tf-checkpoints');
  host.before(panel);
  const dispose=()=>panel.remove();
  signal.addEventListener('abort',dispose,{once:true});
  return {
    select(plan){
      checkpoints.replaceChildren();
      const last=plan.moves.length;
      const middle=plan.key==='personal'||plan.key==='setup'?[]:[...(lesson.checkpoints||[])];
      if(lesson.family==='CROSS' && plan.key!=='setup' && plan.key!=='personal'){
        const colors=['Красное','Синее','Оранжевое','Зелёное'];
        const placed=(frame,i)=>edges[4+i].every(index=>frame[index]===start[index]);
        for(let at=1;at<last;at++){
          const index=colors.findIndex((_,i)=>placed(plan.frames[at],i)&&!placed(plan.frames[at-1],i));
          middle.push([at,index<0?'После '+plan.moves[at-1].replace("'",'′'):colors[index]+' ребро']);
        }
      }
      for(const [at,text] of [[0,'Начало'],...middle,[last,'Результат']]){
        const button=add(checkpoints,'button',text);
        button.type='button';button.dataset.frame=at;
        const pic=doc.createElement('img');pic.alt='';pic.src=globalThis.TwistForgeArt.position(lessonViewState(plan.frames[at],lesson));
        button.prepend(pic);
        button.onclick=()=>jump(at);
      }
    },
    show(position){
      for(const button of checkpoints.children){
        if(+button.dataset.frame===position)button.setAttribute('aria-current','step');
        else button.removeAttribute('aria-current');
      }
    }
  };
}
