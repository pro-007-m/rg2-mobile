import {home,turn,maskFor} from './engine.mjs';

export const firstScramble="R U F2 U' R2 U2 F R' U R2 F'";
export const demoCases={'ADVANCED_2X2-0':'ADVANCED_2X2-1','CLL-0':'CLL-1'};

// U, F, R in the same row-major order as the model. The small thumbnail is
// indexed with the lesson, so global search works before opening the course.
const sampleIds={
  ...demoCases,
  'ADVANCED_2X2-2':'P2_LBL_OLL-0','ADVANCED_2X2-3':'P2_LBL_PLL-0',
  'ORTEGA-1':'P2_ORT_OLL-2','ORTEGA-2':'P2_PBL-3',
  'P2_EG-0':'EG1-1','P2_EG-1':'EG2-1',
  'P2_PRACTICE-0':'CLL-3','P2_PRACTICE-2':'P2_LBL_OLL-1'
};
const moves={'P2_BASE-0':'','P2_BASE-1':'R','P2_BASE-2':firstScramble,'P2_PRACTICE-3':'x2'};
const faces=[0,1,2,3,8,9,10,11,4,5,6,7];
export function thumbnail(id,byId){
  if(id.startsWith('MAIN_2X2-')||id==='P2_PRACTICE-1')return {};
  const reference=sampleIds[id]||id;
  const row=byId.get(reference);
  const setup=row?.setup??moves[id];
  if(setup===undefined)throw Error('Missing 2×2 illustration for '+id);
  let state=turn(home,setup);
  // Expose the white face when placing corners. On the EG selector show the
  // back pair so one can distinguish the two sets before opening them.
  if(id==='ADVANCED_2X2-0')state=turn(state,'y2');
  else if(row?.goal==='layer'||row?.goal==='face')state=turn(state,'x2');
  else if(id.startsWith('P2_EG-'))state=turn(state,'y2');
  const mask=maskFor(state,row?.goal);
  const pocketArt=faces.map(i=>mask&&!mask[i]?'a':'wruyov'[state[i]]).join('');
  return {pocketArt};
}
