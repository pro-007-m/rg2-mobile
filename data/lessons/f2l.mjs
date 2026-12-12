import { SOLVED, applyAlg, applyMove, invertAlg, CORNER_FACELETS, EDGE_FACELETS, MOVE_PERMUTATIONS } from '../solver/core.mjs';

const base=applyAlg(SOLVED,'x2');
const palette=['#ffffff','#f52a32','#00cb62','#ffe600','#ff7900','#1767ed'];
const sides=['вверх','вправо','вперёд','вниз','влево','назад'];
const cornerPlaces=['спереди справа','спереди слева','сзади слева','сзади справа'];
const edgePlaces=['справа','спереди','слева','сзади'];
const codes=['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
const edges=['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
const groups=['Обе детали сверху','Угол в слоте','Ребро в слоте','Обе детали в слоте'];
export const pairGroups=groups;

// The target is always the white-blue-red corner and blue-red edge, including
// after a personal y regrip. Other top-layer pieces never define the case.
export function pairPattern(state){
  const locate=(pieces,key)=>pieces.findIndex(indices=>indices.map(i=>state[i]).sort().join('')===key);
  const c=locate(CORNER_FACELETS,'015'),e=locate(EDGE_FACELETS,'15');
  if(c<0||e<0)throw Error('Не найдена пара F2L');
  const corner=CORNER_FACELETS[c],edge=EDGE_FACELETS[e];
  const tiles=Array(54).fill(-1);
  for(const i of [...corner,...edge])tiles[i]=state[i];
  const group=Number(c>=4)+2*Number(e>=8);
  const white=sides[Math.floor(corner.find(i=>state[i]===0)/9)];
  const blue=sides[Math.floor(edge.find(i=>state[i]===5)/9)];
  const location=(c<4?'сверху ':'снизу ')+cornerPlaces[c%4];
  const edgeLocation=e<4?'сверху '+edgePlaces[e]:'в слоте '+edges[e];
  const description=`Угол ${location}, белая наклейка смотрит ${white}. Ребро ${edgeLocation}, синяя наклейка смотрит ${blue}.`;
  return {family:'F2L',tiles,centers:[state[4],state[22],state[13]],group,c,e,white,blue,description};
}

function title(p){
  if(p.group===0)return `Угол ${codes[p.c]} · ребро ${edges[p.e]}`;
  if(p.group===1)return `Угол в слоте · ребро ${edges[p.e]}`;
  if(p.group===2)return `Угол ${codes[p.c]} · ребро в слоте`;
  return (p.white==='вниз'?'Угол на месте':'Белая '+p.white)+' · '+(p.blue==='вперёд'?'ребро на месте':'ребро перевёрнуто');
}

// Three projected faces plus slim strips for the hidden upper row of L/B.
// Thin outlines make the white sticker readable in both themes.
export function pairDiagram(p){
  const tile=(index,x,y,center,strip=false)=>{
    const color=p.tiles[index];
    const face=color>=0?palette[color]:center>=0?palette[center]:'#a6afb9';
    return `<rect x="${x+.035}" y="${y+.035}" width=".93" height="${strip?.28:.93}" rx=".09" fill="${face}" fill-opacity="${color>=0?1:center>=0?.6:.48}" stroke="${color>=0?'#25313d':'#677584'}" stroke-width="${color>=0?.065:.032}"/>`;
  };
  const face=(offset,transform,center)=>`<g transform="matrix(${transform})">${Array.from({length:9},(_,i)=>tile(offset+i,i%3,Math.floor(i/3),i===4?center:-1)).join('')}</g>`;
  const strip=(offset,transform)=>`<g transform="matrix(${transform})">${[0,1,2].map(j=>tile(offset+j,j,0,-1,true)).join('')}</g>`;
  return `<svg class="oll-diagram f2l-diagram" role="img" aria-label="${p.description}" viewBox="-4 0 108 108">
    ${face(0,'15 8 -15 8 50 7',p.centers[0])}
    ${face(18,'15 8 0 16 5 31',p.centers[1])}
    ${face(9,'15 -8 0 16 50 55',p.centers[2])}
    ${strip(36,'-15 8 -12 -9 50 6')}
    ${strip(45,'-15 -8 12 -9 95 30')}
  </svg>`;
}

export function indexPairs(catalog,list){
  const root=catalog.phases.find(p=>p.id==='MAIN_F2L');
  const id='F2L_CASES';
  if(!root||list.length!==41||list.some((l,i)=>l.number!==i+1))throw Error('Неполный каталог F2L');
  const items=list.map((entry,index)=>{
    const pattern=pairPattern(applyAlg(base,entry.setup));
    const name=title(pattern);
    const lesson={...entry,family:'F2L',name,pattern};
    return {id:'F2L-CASE-'+entry.number,kind:'article',index,lesson,title:`F2L ${entry.number} · ${name}`,
      html:[groups[pattern.group],pattern.description,...entry.choices.map(c=>c.formula)].join(' · ')};
  });
  catalog.phases.push({id,title:'41 случай F2L',items});
  root.items.unshift({id:'MAIN_F2L-CASES',kind:'submenu',index:root.items.length,target_phase:id,
    title:'41 случай F2L · 3D и замеры',icon:root.items[0].icon});
}

// Conjugate each move, so a change of front face is not confused with turning
// only U. A real y regrip changes both the target slot and the visible centers.
export function regripExample(example,rotation){
  if(!rotation)return example;
  const labels=Uint8Array.from({length:54},(_,i)=>i);
  const map=new Map(Object.keys(MOVE_PERMUTATIONS).map(m=>[String(applyMove(labels,m)),m]));
  return example.map(move=>{
    const key=applyAlg(labels,[...invertAlg(rotation),move,rotation]);
    const result=map.get(String(key));
    if(!result)throw Error('Не удалось повернуть пример F2L');
    return result;
  });
}

// Compare sticker identities on the cross and ALL four slots, independent of
// the last layer. A successful insertion also preserves any unfinished slots
// outside the pair. This needs just one permutation, not 62,208 random trials.
export function preservesPairs(setup,rotation,moves){
  const labels=Uint8Array.from({length:54},(_,i)=>i);
  const after=applyAlg(labels,[...setup,...(rotation?[rotation]:[]),...moves,...invertAlg(rotation)]);
  return [...CORNER_FACELETS.slice(4),...EDGE_FACELETS.slice(4)].every(piece=>piece.every(i=>after[i]===i));
}
