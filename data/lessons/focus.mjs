import { CENTER_INDICES, CORNER_FACELETS, EDGE_FACELETS } from '../solver/core.mjs';

// Fixed physical pieces in the teaching grip (white D, blue F, red R).
// Positions change with a move or a regrip, sticker colour sets do not.
export const NEUTRAL = 6;
const locate = (pieces,state,key) => pieces.findIndex(piece =>
  piece.map(i=>state[i]).sort().join('')===key);

export function pairPieces(state){
  const c=locate(CORNER_FACELETS,state,'015');
  const e=locate(EDGE_FACELETS,state,'15');
  if(c<0||e<0)throw Error('Не найдена пара F2L');
  return {c,e,corner:CORNER_FACELETS[c],edge:EDGE_FACELETS[e]};
}

// Output for illustration only. Validation, saving and the general solver
// always receive the actual cube, with all 54 stickers intact.
export function lessonViewState(state,{family,goal}){
  if(family!=='CROSS'&&family!=='F2L')return state;
  const result=new Uint8Array(54).fill(NEUTRAL);
  function show(piece){ for(const i of piece)result[i]=state[i]; }
  show(CENTER_INDICES);
  if(family==='F2L'){
    const {corner,edge}=pairPieces(state);
    show(corner);
    show(edge);
  }else{
    for(const edge of EDGE_FACELETS){
      const a=state[edge[0]],b=state[edge[1]];
      if(a!==0&&b!==0)continue;
      const side=a===0?b:a;
      if(goal==='cross'||side===5||(goal==='adjacent'&&side===1))show(edge);
    }
  }
  return result;
}
