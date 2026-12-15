import {SOLVED,applyMove,applyAlg,parseAlg,invertAlg,CENTER_INDICES,CORNER_FACELETS,EDGE_FACELETS} from '../solver/core.mjs';
import {solveBlind,listRecipes,BLIND_ALGORITHMS,validateOverride} from './core.mjs';
import {sample} from './samples.mjs';
const identity=Uint8Array.from({length:54},(_,i)=>i);
const groups=[...EDGE_FACELETS,...CORNER_FACELETS];
const names={west:'Запад',south:'Юг',equator:'Экватор',australia:'Австралия'};
const coord=i=>'URFDLB'[Math.floor(i/9)];
const address=i=>[i,...groups.find(g=>g.includes(i)).filter(j=>j!==i)].map(coord).join('');
const parts=(r)=>[['Установка',r.setup], [r.name,r.algorithm], ['Возврат',r.undo]];
const CLOCK='rg2.blind.compare.v1';
export function demonstrate(mode,azbuka,letter,overrides){
  if(mode==='intro'){
    const result=solvePair(azbuka,overrides),[a,b]=result.edges;
    return {start:result.initial,moves:[...a.moves,...b.moves],segments:[['Г · Запад',a.moves],['В · Юг',b.moves]],active:[5,3,7,2,8],buffer:5,target:3};
  }
  if(mode==='equator'){
    const moves=overrides[mode]?parseAlg(overrides[mode]):BLIND_ALGORITHMS.equator;
    return {moves,segments:[['Экватор',moves]],active:[1,3,2,8],buffer:1,target:3};
  }
  const all=listRecipes(azbuka,overrides);
  const r=letter?all.find(r=>r.id===mode+':'+letter):all.find(r=>r.key===mode&&r.target===({west:3,south:7,australia:8})[mode]);
  return {...r,segments:parts(r),active:[r.buffer,r.target],collateral:r.kind==='corner'?[1,3]:[2,8]};
}

function solvePair(azbuka,overrides){return solveBlind(sample('pair',azbuka),azbuka,{overrides});}
export function framesFor(demo,masked=true,extra=false){
  const indices=new Set(CENTER_INDICES);
  for(const i of [...demo.active,...(extra?demo.collateral||[]:[])])
    for(const j of groups.find(g=>g.includes(i)))indices.add(j);
  const start=demo.start||applyAlg(SOLVED,invertAlg(demo.moves));
  const result=[{state:start.map((v,i)=>!masked||indices.has(i)?v:6),ids:identity}];
  for(const token of demo.moves){
    const {state,ids}=result.at(-1);
    result.push({state:applyMove(state,token),ids:applyMove(ids,token)});
  }
  return result;
}
export async function mountPlayer(host,ctx){
  const {signal,mode,azbuka,esc,overrides}=ctx,doc=host.ownerDocument,win=doc.defaultView;
  const $=s=>host.querySelector(s),on=(el,event,handler)=>el.addEventListener(event,handler,{signal});
  const btn=(text,key,style='')=>`<button class="bc-btn ${style}" type="button" data-pl="${key}">${text}</button>`;
  const catalog=mode==='edge'||mode==='corner',basic=Object.hasOwn(names,mode);
  const options=catalog?listRecipes(azbuka).filter(r=>r.kind===mode):[];
  let letter=catalog?ctx.startMode:null,renderer=null,playback=null,index=0,demo,frames,started=null;
  let mask=true,extra=false,custom=true,selected=5,grip=applyAlg(SOLVED,parseAlg("x y'")),quiz,question;
  const timers=ctx.read(CLOCK);
  const key=()=>catalog?mode+':'+letter:mode;
  function paint(i){
    const second=mode==='intro'&&i>=demo.segments[0][1].length;
    const buffer=second?frames[demo.segments[0][1].length].ids[5]:demo.buffer,target=second?7:demo.target;
    const frame=frames[i],state=frame.state;
    if(renderer){
      renderer.setState(state);
      renderer.setHighlights([['buffer',buffer],['target',target]].filter(([,v])=>v!=null).map(([role,v])=>({role,index:frame.ids.indexOf(v)})));
    }else if(win.TwistForgeArt)$('.bc-stage').innerHTML=`<img src="${esc(win.TwistForgeArt.position(state))}" alt="Положение куба">`;
  }
  function stop(){
    playback?.abort();playback=null;
    const play=$('[data-pl=play]');if(play)play.textContent='Пуск';
  }
  on(signal,'abort',()=>{stop();renderer?.dispose();});
  function reset(){
    stop();started=null;index=0;
    if(mode==='buffer'||mode==='grip'){
      demo={start:mode==='grip'?grip:SOLVED,buffer:mode==='buffer'?selected:null,moves:[],active:mode==='buffer'?[selected]:[]};
    }else if(mode==='parity'){
      const odd=quiz?.parity?false:quiz?true:Math.random()<.5;
      quiz=ctx.solve(odd?'U':sample('four',azbuka));question=true;
      demo={start:quiz.initial,moves:[],active:[]};
    }else{
      const used={...overrides};if(!custom)delete used[key()];
      demo=demonstrate(mode,azbuka,letter,used);
    }
    frames=framesFor(demo,mask&&mode!=='parity',extra);
    render();
  }
  function special(){
    if(mode==='grip'){
      const correct=CENTER_INDICES.every(i=>grip[i]===SOLVED[i]);
      const colors=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
      return `<h3>Ориентация по центрам</h3><p>U · ${colors[grip[4]]}<br>F · ${colors[grip[22]]}<br>R · ${colors[grip[13]]}</p>
        <div class="bc-row">${['x',"x'",'y',"y'",'z',"z'"].map(t=>btn(t,t)).join('')}</div>
        <output>${correct?'Верно! Хват восстановлен.':'Поверните весь куб, сохраняя белый верх в качестве цели.'}</output>${btn('Другое положение','new')}`;
    }
    if(mode==='buffer'){
      const edge=selected===5;
      return `<h3>${edge?'UR · Ребро':'UBL · Угол'}</h3><p>${edge?'Белая наклейка сверху справа. Красная обращена вправо.':'Белая наклейка сверху в дальнем левом углу. Синяя смотрит назад, оранжевая влево.'}</p>
      <div class="bc-row">${btn('Ребро','ur',edge?'bc-primary':'')}${btn('Угол','ubl',!edge?'bc-primary':'')}</div><p>Осмотрите деталь со всех сторон. Первую букву цепочки определяет наклейка, которая окажется на выделенном месте при перемешивании.</p>`;
    }
    if(mode==='parity'){
      return `<h3>Нужен ли экватор?</h3><p>Рёбра · ${quiz.edges.map(s=>s.letter).join(' ')}</p><div class="bc-row">${btn('Да','yes')}${btn('Нет','no')}</div><output role="status"></output>${btn('Другой пример','new')}`;
    }
    return '';
  }
  function render(){
    const moving=demo.moves.length>0;
    if(!$('.bc-stage'))host.innerHTML=`<section class="bc-board"><div><div class="bc-stage"></div><div class="bc-controls"></div></div><div class="bc-desc"></div></section>`;
    $('.bc-controls').innerHTML=`${moving?`<div class="bc-caption"></div><input class="bc-track" aria-label="Ход" type="range" min="0" max="${demo.moves.length}" value="0">
      <div class="bc-row bc-nav">${btn('Сначала','first')}${btn('←','prev')}${btn('Пуск','play','bc-primary')}${btn('→','next')}<select aria-label="Скорость" data-speed><option value="800">½×</option><option value="400" selected>1×</option><option value="200">2×</option></select></div>`:''}
      <div class="bc-row bc-nav">${btn('Вернуть вид','view')}${mode!=='parity'?btn(mask?'Все цвета':'Только важное','mask'):''}</div>`;
    const r=demo,personal=Object.hasOwn(overrides,key());
    const raw=personal?overrides[key()]:catalog?r.setup.join(' '):basic?BLIND_ALGORITHMS[mode].join(' '):'';
    const list=key=>(Array.isArray(timers[key])?timers[key]:[]).slice(-5).map(v=>(v/1000).toFixed(2)).join(' · ')||'—';
    const compare=()=>`Исходный · ${esc(list(key()+':base'))} с<br>Личный · ${esc(list(key()+':mine'))} с`;
    $('.bc-desc').innerHTML=!moving?special():`
      ${mode==='intro'?`<h3>ГВ · ${esc(ctx.word('ГВ'))}</h3><p>Из UR отправьте ребро в UL, затем новое ребро из UR в UF. Нажмите на название обмена, чтобы перейти к его началу.</p>`:''}
      ${catalog?`<label class="bc-row">Назначение <select data-address>${options.map(o=>`<option value="${o.letter}" ${letter===o.letter?'selected':''}>${o.letter} · ${address(o.target)} · ${o.name}</option>`).join('')}</select></label>`:''}
      ${basic||catalog?`<h3>${mode==='equator'?'UB ↔ UL · UFR ↔ UBR':r.letter+' · '+address(r.buffer)+' → '+address(r.target)}</h3>`:''}
      ${personal?`<div class="bc-row">${btn('Исходный','base',custom?'':'bc-primary')}${btn('Личный','mine',custom?'bc-primary':'')}</div>`:''}
      <div class="bc-segments"></div>
      <div class="bc-row">${r.collateral?btn(extra?'Скрыть побочный обмен':'Показать побочный обмен','extra'):''}${btn('Копировать','copy')}${mode==='intro'?btn('Попробовать','practice','bc-primary'):''}</div>
      <details class="bc-editor"><summary>Подготовить реальный куб</summary><p>Белый сверху, зелёный спереди. С собранного положения выполните</p><p>${esc((mode==='intro'?sample('pair',azbuka):invertAlg(r.moves).join(' ')))}</p>${btn('Копировать подготовку','prep')}</details>
      ${catalog||basic?`<details class="bc-editor" ${[35,36].includes(ctx.id)?'open':''}><summary>${catalog?'Своя установка':'Свой алгоритм'}</summary>
        <p>${catalog?'Впишите только установку. Основной алгоритм и возврат добавятся автоматически.':'Введите весь алгоритм. Проверяются все 54 наклейки.'}</p>
        <input aria-label="Личная формула" value="${esc(raw)}" maxlength="1500" spellcheck="false">
        <div class="bc-row">${btn('Проверить и сохранить','save','bc-primary')}${personal?btn('Сбросить','remove'):''}</div><output role="status"></output></details>
        <details class="bc-editor"><summary>Мои замеры</summary><p>Выберите формулу, запустите таймер и выполните её на своём кубе.</p>${btn('Начать замер','clock')}<p class="bc-times">${compare()}</p></details>`:''}`;
    if(moving){on($('.bc-track'),'input',e=>{stop();seek(+e.target.value);});seek(0);}
    else paint(0);
    if(catalog)on($('[data-address]'),'change',e=>{letter=e.target.value;custom=true;reset();});
  }
  function seek(n){
    index=Math.max(0,Math.min(n,demo.moves.length));paint(index);
    $('.bc-track').value=index;
    $('.bc-caption').textContent=index+' / '+demo.moves.length+(index===demo.moves.length?' · Готово':' · Далее '+demo.moves[index]);
    let offset=0;
    $('.bc-segments').innerHTML=demo.segments.filter(([,a])=>a.length).map(([name,a])=>{
      const from=offset;offset+=a.length;
      return `<button type="button" class="bc-formula" data-start="${from}" aria-current="${index>=from&&index<offset}"><b>${name}</b>${a.map((t,i)=>from+i===index?'<mark>'+esc(t)+'</mark>':esc(t)).join(' ')}</button>`;
    }).join('');
  }
  async function run(single=false){
    if(playback){stop();if(!single)return;}
    if(index>=demo.moves.length)seek(0);
    playback=new win.AbortController();
    const current=playback;
    $('[data-pl=play]').textContent='Пауза';
    try{
      do{
        if(renderer)await renderer.animateMove(demo.moves[index],{duration:+$('[data-speed]').value,signal:current.signal});
        else await new Promise(resolve=>win.setTimeout(resolve,+$('[data-speed]').value));
        if(current.signal.aborted)return;
        seek(index+1);
      }while(!single&&index<demo.moves.length);
    }catch(error){if(!current.signal.aborted)ctx.toast(error.message);}
    finally{if(playback===current)stop();}
  }
  on(host,'click',e=>{
    const b=e.target.closest('button');if(!b)return;
    const a=b.dataset.pl;
    if(b.hasAttribute('data-start')){stop();seek(+b.dataset.start);return;}
    if(!a)return;
    if(/^[xyz]'?$/.test(a)){
      grip=applyMove(grip,a);reset();
      if(CENTER_INDICES.every(i=>grip[i]===SOLVED[i]))ctx.complete({exercise:'grip',correct:true});return;
    }
    switch(a){
      case 'view':renderer?.resetCamera();break;
      case 'mask':case 'extra':
        stop();if(a==='mask'){mask=!mask;b.textContent=mask?'Все цвета':'Только важное';}
        else {extra=!extra;mask=true;$('[data-pl=mask]').textContent='Все цвета';b.textContent=extra?'Скрыть побочный обмен':'Показать побочный обмен';}
        frames=framesFor(demo,mask,extra);if(demo.moves.length)seek(index);else paint(0);break;
      case 'ur':case 'ubl':selected=a==='ur'?5:0;reset();break;
      case 'new':
        grip=applyAlg(SOLVED,parseAlg(["x' z","y2 z'","x2 y","z2 x'"][Math.floor(Math.random()*4)]));reset();break;
      case 'yes':case 'no':{
        if(!question)return;question=false;
        const correct=(a==='yes')===!!quiz.parity;
        $('output').textContent=(correct?'Верно. ':'Проверьте счёт. ')+quiz.edges.length+' '+(quiz.parity?'буквы. Между блоками нужен экватор.':'буквы. Сразу переходим к углам.');
        ctx.complete({correct,exercise:'parity'});break;
      }
      case 'first':stop();seek(0);break;
      case 'prev':stop();seek(index-1);break;
      case 'next':run(true);break;
      case 'play':run();break;
      case 'base':case 'mine':custom=a==='mine';reset();break;
      case 'practice':ctx.openLesson(30);break;
      case 'copy':case 'prep':{
        const text=a==='copy'?demo.moves.join(' '):mode==='intro'?sample('pair',azbuka):invertAlg(demo.moves).join(' ');
        if(ctx.copy)ctx.copy(text);else win.navigator.clipboard?.writeText(text).then(()=>ctx.toast('Скопировано'),()=>ctx.toast('Нет доступа к буферу обмена.'));break;
      }
      case 'save':case 'remove':{
        const values={...overrides},id=key();
        if(a==='remove')delete values[id];else{
          const checked=validateOverride(azbuka,id,$('.bc-editor input').value,overrides);
          if(!checked.valid){$('.bc-editor output').textContent=checked.error;return;}
          values[id]=checked.moves.join(' ');
        }
        if(!ctx.saveOverrides(values))return;
        if(overrides[id]!==values[id]){delete timers[id+':mine'];ctx.save(CLOCK,timers);}
        delete overrides[id];Object.assign(overrides,values);custom=true;reset();
        $('.bc-editor input').closest('details').open=true;
        $('.bc-editor output').textContent=a==='save'?'Проверено. Этот вариант используется в решателе.':'Восстановлен исходный вариант.';
        break;
      }
      case 'clock':{
        if(started==null){started=win.performance.now();b.textContent='Остановить';break;}
        const ms=Math.round(win.performance.now()-started);started=null;
        const id=key()+(custom&&Object.hasOwn(overrides,key())?':mine':':base');
        timers[id]=[...(Array.isArray(timers[id])?timers[id]:[]),ms].slice(-30);ctx.save(CLOCK,timers);
        reset();$('.bc-times').closest('details').open=true;break;
      }
    }
  });
  reset();
  try{
    const {createRenderer}=await import('../solver/renderer.mjs');
    if(signal.aborted)return;
    const stage=$('.bc-stage');stage.replaceChildren();
    renderer=createRenderer(stage);renderer.setEditable(false);paint(index);
  }catch{if(!signal.aborted)paint(index);}
}
