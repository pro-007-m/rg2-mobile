import {CHECHNEV_LETTERS,getMnemonic,validateOverride} from './words.mjs';
import {listRecipes} from './core.mjs';
export const COURSE='rg2.blind.course.v1', DICT='rg2.blind.words.v1', FORMULAS='rg2.blind.formulas.v1', SINGLE='rg2.blind.singles.v1';
export function read(win,key){
  try{const x=JSON.parse(win.localStorage.getItem(key));if(x&&typeof x==='object'&&!Array.isArray(x))return x;}catch{}
  return {};
}
export function readCourseOverrides(win,azbuka){
  const data=read(win,FORMULAS);
  try{if(Object.keys(data).length)listRecipes(azbuka,data);return data;}catch{return {};}
}
const defaults=Object.fromEntries(Array.from(CHECHNEV_LETTERS,(letter,i)=>[letter,
 'акула барабан вулкан груша енот ёж жираф зонт игла кит лампа маяк осьминог поезд робот слон улитка фонарь хомяк цирк шар эльф юла якорь'.split(' ')[i]]));
export function checkWord(code,raw){
  if(code.length!==1)return validateOverride(code,raw);
  const word=raw.trim().normalize('NFC');
  if(word.toLowerCase()==='экватор')return {valid:false,error:'Это слово зарезервировано для перехода между блоками.'};
  if(!defaults[code]||!/^[а-яё]{2,48}$/i.test(word)||word[0].toUpperCase()!==code)return {valid:false,error:'Нужно одно слово на букву «'+code+'».'};
  return {valid:true,word};
}
export function mnemonic(code,pairs,singles){
  if(code.length===2)return getMnemonic(code,pairs)?.word||code;
  return checkWord(code,String(singles?.[code]||'')).word||defaults[code]||code;
}
export function blocks(result,order,word){
  const images=steps=>{
    const out=[];
    for(let i=0;i<steps.length;i+=2)out.push(word(steps.slice(i,i+2).map(s=>s.letter).join('')));
    return out;
  };
  const names=order==='corners'?['corners','edges']:['edges','corners'];
  return [...images(result[names[0]]),...(result.parity?['экватор']:[]),...images(result[names[1]])];
}
// Keep each cue verbatim and in its original position, including the block boundary.
export function makeStory(images){
  // A set of linked scenes keeps the exact cue words and their order. Quotes
  // keep borrowed names and invented mnemonic words in dictionary form.
  const scenes=[
    ['На арене цирка под прожектором — ','Из шляпы фокусника вылетает ','В воздухе раскрывается парашют с надписью ','На канате раскачивается ','Канат лопается, и на батут падает ','На каждом прыжке в небе вспыхивает слово '],
    ['На дне прозрачного озера светится ','К поверхности в пузыре поднимается ','Пузырь лопается, а в брызгах мелькает ','На берег накатывает волна, и на песке остаётся ','Вдруг из песка вырастает ','На верхушке блестит '],
    ['На перроне стоит огромный чемодан с наклейкой ','Крышка открывается, а внутри — ','За окном вагона проносится ','Поезд въезжает в тоннель, где светится ','На выходе из тоннеля нас встречает ','И на билете проступает штамп '],
    ['На Луне в кратере спрятан знак ','В облаке пыли взлетает ','В иллюминаторе появляется ','В невесомости мимо проплывает ','Включается сирена, на экране мигает ','Люк распахивается, за ним — ']
  ];
  let scene=images.join('').split('').reduce((s,c)=>(s*31+c.charCodeAt(0))>>>0,0)%scenes.length;
  let step=0;
  return images.map(word=>{
    if(word==='экватор'){step=0;scene=(scene+1)%scenes.length;return 'Пересекаем экватор.';}
    if(step>=scenes[scene].length){step=0;scene=(scene+1)%scenes.length;}
    return scenes[scene][step++]+'«'+word+'».';
  }).join(' ');
}
export function narrator(win,settings,toast,signal){
  let active=false,delayed=0,current=0;
  const port=win.RG2NativePort,synth=win.speechSynthesis;
  const post=text=>port.postMessage(JSON.stringify({type:'blind-speak',text}));
  const missing=()=>{if(!signal.aborted&&active)toast('Нет локального русского голоса. Установите голос в настройках устройства.');};
  function stop(){
    ++current;win.clearTimeout(delayed);
    if(!active)return;
    active=false;
    try{if(port)post('');else synth?.cancel();}catch{}
  }
  function speak(text){
    stop();
    if(!text||!settings.voice||signal.aborted)return;
    active=true;
    const token=current;
    const play=wait=>{
      if(!active||token!==current)return;
      try{
        if(port){post(text);return;}
        const voices=synth?.getVoices()||[];
        if(!voices.length&&wait&&synth){delayed=win.setTimeout(()=>play(false),700);return;}
        const voice=voices.find(v=>v.localService&&/^ru\b/i.test(v.lang));
        if(!voice)return missing();
        const msg=new win.SpeechSynthesisUtterance(text);
        msg.lang='ru-RU';msg.voice=voice;msg.rate=.94;
        msg.onerror=()=>{if(token===current)missing();};
        msg.onend=()=>{if(token===current)active=false;};
        synth.speak(msg);
      }catch{missing();}
    };
    play(true);
  }
  win.addEventListener('rg2:voice-unavailable',missing,{signal});
  win.document.addEventListener('visibilitychange',()=>{if(win.document.hidden)stop();},{signal});
  signal.addEventListener('abort',stop,{once:true});
  return {speak,stopSpeech:stop};
}
