import {colors,start} from './art.mjs';
import {caseSetup} from './cases.mjs';

// Upper face seen from above, with the back row reversed into the same frame.
export function edgePlan(state){
  const cell=(x,y,n,w,h)=>`<rect data-sticker="${n}" x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${colors[state[n]]}"/>`;
  const strip=(y,indices)=>indices.map((n,i)=>cell(20+18*i,y,n,16,10)).join('');
  const top=Array.from({length:25},(_,i)=>{
    const x=2+18*(i%5),y=15+18*Math.floor(i/5);
    return i%5>0&&i%5<4&&(i<5||i>=20)?cell(x,y,i,16,16):
      `<rect x="${x}" y="${y}" width="16" height="16" rx="2" fill="#929cad" opacity=".38"/>`;
  }).join('');
  return `<svg class="five-plan" viewBox="0 0 92 118" role="img" aria-label="Верхняя грань. Сзади B, спереди F">
    ${strip(2,[128,127,126])}${top}${strip(106,[51,52,53])}
    <g fill="currentColor" text-anchor="middle" font-size="12" font-weight="700">
    <text x="10" y="12">B</text><text x="10" y="116">F</text><text x="46" y="63">U</text></g></svg>`;
}
export function edgeRecognition(entry,c,quiz=false){
  if(entry.group!=='parity')return '';
  const plan=edgePlan(start(caseSetup(c)));
  return `<div class="five-key">${plan}<div><small>Вид сверху</small>
    <p>Переднее ребро UF внизу, заднее UB вверху. Сравните оба крыла с серединой каждого ряда.</p></div></div>`;
}
export function picker(lesson,current,esc){
  if(lesson.group!=='parity')return '';
  return `<div class="five-picker" role="group" aria-label="Ситуации последних двух рёбер">
    ${lesson.cases.map((c,i)=>`<button data-case="${i}" aria-pressed="${i===current}" title="${esc(c.title)}" aria-label="${esc(c.title)}">${edgePlan(start(caseSetup(c)))}<span>${String(i+1).padStart(2,'0')}</span></button>`).join('')}</div>`;
}
