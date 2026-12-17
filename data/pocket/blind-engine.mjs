import {listRecipes, listStickers} from '../blind/core.mjs';
import {applyAlg, formatAlg, invertAlg, isSolved, parseAlg, FACE_NAMES} from '../puzzles/core.mjs';

// Each corner of a 3×3 is also a corner of a 2×2. Project addresses only;
// every permutation below is evaluated on the actual 24-sticker model.
function project(i) {
  const corner = [0,2,6,8].indexOf(i % 9);
  if (corner < 0) throw new RangeError('Адрес вне углов.');
  return 4 * Math.floor(i / 9) + corner;
}
const ID = Uint32Array.from({length:24}, (_,i)=>i);
const face = i => Math.floor(i / 4);
const colors = perm => Uint32Array.from(perm, face);
const eq = (a,b) => a.every((value,i)=>value===b[i]);
const flip = moves => invertAlg(moves,2).map(m=>m.token);
const rotate = (group,start) => {
  const n=group.indexOf(start);
  return [...group.slice(n),...group.slice(0,n)];
};
const parse = (input,limit) => {
  if(typeof input!=='string' || input.length>limit*10) throw new Error('Слишком длинная запись ходов.');
  const moves=parseAlg(input,2);
  if(moves.length>limit)throw new Error('После раскрытия скобок допускается до '+limit+' ходов.');
  return moves.map(m=>m.token);
};
export const normalizeLetters = value => String(value).normalize('NFC').toUpperCase().replace(/[\s,.·•–—-]+/g,'');

export function createBlindEngine(azbuka, saved={}) {
  const labels = Array(24);
  for(const s of listStickers(azbuka,'corner')) {
    const index=project(s.target), group=rotate(s.group.map(project),index);
    labels[index]={index,letter:s.letter,group,buffer:s.buffer,primary:s.primary,
      address:group.map(i=>FACE_NAMES[face(i)]).join('')};
  }
  const buffer=labels.find(s=>s.primary);
  const alphabet=new Map(labels.map(s=>[s.letter,s]));
  const defaults=new Map();
  function makeRecipe(slot,setup,algorithm) {
    const undo=flip(setup),moves=[...setup,...algorithm,...undo];
    const expected=ID.slice();
    slot.group.forEach((i,k)=>{
      expected[i]=buffer.group[k];
      expected[buffer.group[k]]=i;
    });
    const permutation=applyAlg(ID,2,moves);
    if(!eq(permutation,expected))throw new Error('Установка должна обменять буфер с наклейкой «'+slot.letter+'» и сохранить остальные углы.');
    return {slot,setup,algorithm,undo,moves,permutation};
  }
  for(const r of listRecipes(azbuka).filter(r=>r.kind==='corner')) {
    const slot=alphabet.get(r.letter);
    defaults.set(r.letter,makeRecipe(slot,r.setup,r.algorithm));
  }
  function personal(letter,text) {
    const original=defaults.get(letter);
    if(!original)throw new Error('Для буфера нет установки.');
    return makeRecipe(original.slot,parse(text,24),original.algorithm);
  }
  const recipes=new Map(defaults);
  for(const [letter,text] of Object.entries(saved)) {
    try{recipes.set(letter,personal(letter,text));}catch{/* Ignore stale overrides individually. */}
  }
  // Start with the U/D sticker of each non-buffer corner. All three stickers
  // of every unsolved corner are legal when the buffer piece returns.
  const breaks=[3,15,12,14,13,1,2].flatMap(i=>labels[i].group.map(j=>labels[j]));
  function solve(text, answer, preferred='') {
    const scramble=parse(text,150);
    if(!scramble.length)throw new Error('Введите скрамбл или выберите пример.');
    const checking=answer!==undefined, input=checking?normalizeLetters(answer):'';
    const initial=applyAlg(ID,2,scramble), start=colors(initial);
    const steps=[],moves=[];
    let current=initial,cycle=1,error=null;
    // The chosen colour frame stays fixed. A puzzle solved in a different
    // orientation initially needs no turns, even after an explicit x, y or z.
    if(!isSolved(start,2))while(!eq(current,ID)) {
      if(steps.length>=24)throw new Error('Не удалось замкнуть цикл углов.');
      const head=labels[current[buffer.index]];
      const options=head.buffer?breaks.filter(s=>current[s.index]!==s.index):[head];
      if(!options.length)throw new Error('Нарушена ориентация углов.');
      const typed=input[steps.length];
      const accepted=checking&&!error&&options.find(s=>s.letter===typed);
      const chosen=!checking&&options.find(s=>s.letter===preferred[steps.length]);
      const slot=accepted||chosen||options[0];
      if(checking&&!accepted&&!error){
        error={index:steps.length,typed,kind:!typed?'missing':head.buffer?'break':'target',
          expected:options.map(s=>s.letter)};
      }
      const recipe=recipes.get(slot.letter);
      const before=colors(current);
      const twisted=head.buffer&&slot.group.includes(current[slot.index]);
      current=Uint32Array.from(recipe.permutation,i=>current[i]);
      const closed=labels[current[buffer.index]].buffer;
      steps.push({letter:slot.letter,slot,recipe,cycle,head,closed,twisted,isBreak:head.buffer,
        options:options.map(s=>s.letter),offset:moves.length,before,after:colors(current)});
      moves.push(...recipe.moves);
      if(closed)cycle++;
    }
    if(checking&&!error&&input.length>steps.length)
      error={index:steps.length,typed:input[steps.length],kind:'extra',expected:[]};
    const final=colors(current);
    if(!isSolved(final,2)||!eq(applyAlg(start,2,moves),final))throw new Error('Сверка сборки на 2×2 не пройдена.');
    return {start,final,scramble:formatAlg(scramble,2),moves,steps,
      letters:steps.map(s=>s.letter).join(''),input,error,correct:checking&&!error};
  }
  return {labels,buffer,alphabet,defaults,recipes,personal,solve};
}
