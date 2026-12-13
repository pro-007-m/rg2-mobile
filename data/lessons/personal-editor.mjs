import { diagram, marks } from './oll.mjs';
import { checkPersonal } from './personal.mjs';
import { invertAlg } from '../solver/core.mjs';
import { regripExample } from './f2l.mjs';

export function personalEditor(dialog,{views,signal,getPersonal,commit,example}) {
  const exercise=views[0].goal;
  const pair=views[0].family==='F2L',pll=views[0].family==='PLL',coll=views[0].family==='COLL';
  const $=selector=>dialog.querySelector(selector);
  $('.lab-choices').insertAdjacentHTML('beforebegin',`<button type="button" class="lab-edit" aria-expanded="false" aria-controls="personal-form">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4M4 16l4 4"/></svg>
    <strong>Свой алгоритм</strong><span></span></button>`);
  dialog.insertAdjacentHTML('beforeend',`<form id="personal-form" hidden>
    <fieldset><legend>Как держишь куб перед первым ходом?</legend>
      <p>После общей подготовки оставь жёлтый сверху и поверни весь куб к себе нужным центром. ${exercise?'Сравните три видимые грани со схемой.':pair?'Ищи бело-сине-красный угол и сине-красное ребро.':'Нижний край схемы смотрит на тебя.'}</p>
      <div class="personal-grips">${views.map((view,i)=>`<label>
        <input type="radio" name="grip" value="${i}">
        ${diagram(view.pattern)}
        <span><i style="background:${view.color}"></i>${view.front}</span>
        <small>${view.label}</small>
      </label>`).join('')}</div>
    </fieldset>
    <label class="personal-entry">Ходы алгоритма
      <textarea maxlength="1500" rows="2" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
    </label>
    <p>Вводи только ходы после выбора хвата. Можно использовать скобки, повторы, r или Rw и штрихи ′ или '.</p>
    <div class="personal-verdict" role="status" aria-live="polite"></div>
    <div class="personal-actions">
      <button type="button" class="action-button" data-edit="remove">Убрать из урока</button>
      <button type="button" class="action-button" data-edit="back">Назад</button>
      <button type="submit" class="action-button">Проверить и сохранить</button>
    </div>
  </form>`);
  const win=dialog.ownerDocument.defaultView;
  const form=$('#personal-form'),field=$('.personal-entry textarea'),status=$('.personal-verdict');
  const opener=$('.lab-edit'),remove=$('[data-edit=remove]');
  const choices=[...form.querySelectorAll('input[name=grip]')];
  let pending=0,confirmRemoval=false;
  const selectedView=()=>views[Number(choices.find(r=>r.checked).value)];
  function updateExample(){
    if(pair||pll||coll||exercise){
      field.placeholder='Например, '+regripExample(example,selectedView().rotation).join(' ');
      return;
    }
    // A y regrip rotates the OLL pattern in exactly the same direction as U.
    const align=invertAlg(selectedView().rotation.replace('y','U'));
    field.placeholder='Например, '+[...align,...example].join(' ');
  }
  function label(){
    $('.lab-edit span').textContent=form.hidden?(getPersonal()?'Изменить':'Добавить'):'К замерам';
  }
  function message(text,kind=''){
    status.textContent=text;
    status.dataset.state=kind;
  }
  function validate(){
    win.clearTimeout(pending);
    const grip=selectedView();
    const {plan,error,matches,finish}=checkPersonal(views,field.value,grip.rotation);
    if(!plan){
      message(error,'error');
      if(finish){
        const button=dialog.ownerDocument.createElement('button');
        button.type='button';
        button.dataset.finish=finish.join(' ');
        button.textContent='Добавить '+finish.map(marks).join(' ');
        status.append(button);
      }
      for(const match of matches??[]){
        const button=dialog.ownerDocument.createElement('button');
        button.type='button';
        button.dataset.grip=String(views.indexOf(match));
        button.textContent=match.label+' · '+match.front+' спереди';
        status.append(button);
      }
      return;
    }
    message(exercise?'Цель упражнения достигнута. Алгоритм подходит для этой подготовки и хвата.':coll?'Углы на месте, жёлтая грань и первые два слоя собраны. Перестановка рёбер допускается.':
      pll?'Куб полностью собран. Все боковые цвета совпадают с центрами.':
      pair?'Пара на месте. Белый крест и три другие пары сохранены при любом последнем слое.':'Подходит для всех 288 перестановок. Жёлтая сторона собрана, первые два слоя сохранены.','ok');
    return plan;
  }
  function resetRemoval(){
    confirmRemoval=false;
    remove.textContent='Убрать из урока';
  }
  function close(){
    win.clearTimeout(pending);
    dialog.classList.remove('editing');
    form.hidden=true;
    opener.setAttribute('aria-expanded','false');
    label();
    dialog.scrollTop=0;
  }
  function open(){
    const saved=getPersonal()?.source;
    field.value=saved?.raw??'';
    choices[views.findIndex(v=>v.rotation===(saved?.rotation??''))].checked=true;
    updateExample();
    remove.hidden=!saved;
    resetRemoval();
    dialog.classList.add('editing');
    form.hidden=false;
    opener.setAttribute('aria-expanded','true');
    label();
    if(saved)validate();
    else message('Решатель проверит ход за ходом и подскажет, если нужен другой хват.');
    field.focus({preventScroll:true});
    dialog.scrollTop=0;
  }
  function store(plan){
    if(!commit(plan)){
      message('Сохранить не удалось. Проверь доступное место и повтори попытку.','error');
      return;
    }
    close();
    if(plan)dialog.close();
    else opener.focus();
  }
  opener.addEventListener('click',()=>form.hidden?open():close(),{signal});
  form.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.dataset.edit==='back'){close();opener.focus();return;}
    if(button.dataset.finish){
      field.value=field.value.trim()+' '+button.dataset.finish;
      resetRemoval();validate();field.focus({preventScroll:true});
      return;
    }
    if(button.dataset.edit==='remove'){
      if(confirmRemoval){store(null);return;}
      confirmRemoval=true;
      remove.textContent='Да, убрать';
      message('Личная карточка исчезнет из урока. Замеры и заметки сохранятся для этой формулы и хвата.');
    }
    if(button.dataset.grip!==undefined){
      choices[Number(button.dataset.grip)].checked=true;
      resetRemoval();updateExample();validate();
    }
  },{signal});
  form.addEventListener('input',event=>{
    if(event.target.name==='grip')updateExample();
    resetRemoval();
    win.clearTimeout(pending);
    message('');
    if(field.value.trim())pending=win.setTimeout(validate,220);
  },{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(form.hidden)return;
    resetRemoval();
    const plan=validate();
    if(plan)store(plan);
  },{signal});
  dialog.addEventListener('close',close,{signal});
  signal.addEventListener('abort',()=>win.clearTimeout(pending),{once:true});
  label();
  return {close,editing:()=>!form.hidden};
}
