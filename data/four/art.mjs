import {replay} from '../puzzles/core.mjs';

export const colors=['#f9fafc','#fa3946','#00c872','#ffe32b','#ff851b','#2873fa','#949daa'];
export const start=setup=>Uint8Array.from(replay(4,setup||''));
export function masked(state,mask){
  if(!mask||mask==='all')return Uint8Array.from(state);
  return Uint8Array.from(state,(value,i)=>{
    const row=(i>>2)%4,col=i%4,face=i>>4,r=row===1||row===2,c=col===1||col===2;
    const visible=mask==='centers'?r&&c:mask==='edges'?r!==c:mask==='top'?face===0||face!==3&&row===0:mask[i];
    return visible?value:6;
  });
}

// U's front edge is the last row, R's front edge the first column.
export function cubeArt(state,mask,label='Кубик 4×4'){
  const view=masked(state,mask);
  const surfaces=[[0,'matrix(1 .52 -1 .52 84 4)'],[2,'matrix(1 .52 0 1.14 4 45.6)'],[1,'matrix(1 -.52 0 1.14 84 87.2)']];
  const faces=surfaces.map(([f,m],k)=>`<g transform="${m}">
    <rect x="-.6" y="-.6" width="81.2" height="81.2" rx="3" fill="#19233a"/>
    ${Array.from({length:16},(_,i)=>`<rect x="${20*(i%4)+.48}" y="${20*Math.floor(i/4)+.48}" width="19.04" height="19.04" fill="${colors[view[16*f+i]]}" rx="2.1"/>`).join('')}
    <rect width="80" height="80" rx="2" fill="${k?'#111d36':'#fff'}" opacity="${[.1,.035,.15][k]}"/></g>`).join('');
  return `<svg class="four-art" viewBox="0 0 168 183" role="img" aria-label="${label}">${faces}</svg>`;
}
