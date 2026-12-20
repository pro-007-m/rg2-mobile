import {replay} from '../puzzles/core.mjs';

export const colors=['#f9fafc','#fa3946','#00c872','#ffe32b','#ff851b','#2873fa','#949daa'];
export const start=(n,setup)=>Uint8Array.from(replay(n,setup||''));
export function masked(n,state,mask){
  if(!mask||mask==='all')return Uint8Array.from(state);
  return Uint8Array.from(state,(value,i)=>{
    const row=Math.floor(i/n)%n,col=i%n,face=Math.floor(i/(n*n));
    const r=row>0&&row<n-1,c=col>0&&col<n-1;
    const visible=mask==='centers'?r&&c:mask==='edges'?r!==c:mask==='top'?face===0||face!==3&&row===0:mask==='wings'?r!==c&&row!==2&&col!==2:
      mask==='midges'?r!==c&&(row===2||col===2):mask[i];
    return visible?value:6;
  });
}

// U's front edge is the last row, R's front edge the first column.
export function cubeArt(n,state,mask,label=`Кубик ${n}×${n}`){
  const view=masked(n,state,mask),step=80/n;
  const surfaces=[[0,'matrix(1 .52 -1 .52 84 4)'],[2,'matrix(1 .52 0 1.14 4 45.6)'],[1,'matrix(1 -.52 0 1.14 84 87.2)']];
  const faces=surfaces.map(([f,m],k)=>`<g transform="${m}">
    <rect x="-.6" y="-.6" width="81.2" height="81.2" rx="3" fill="#19233a"/>
    ${Array.from({length:n*n},(_,i)=>`<rect x="${step*(i%n)+.48}" y="${step*Math.floor(i/n)+.48}" width="${step-.96}" height="${step-.96}" fill="${colors[view[n*n*f+i]]}" rx="2.1"/>`).join('')}
    <rect width="80" height="80" rx="2" fill="${k?'#111d36':'#fff'}" opacity="${[.1,.035,.15][k]}"/></g>`).join('');
  return `<svg class="four-art" viewBox="0 0 168 183" role="img" aria-label="${label}">${faces}</svg>`;
}
