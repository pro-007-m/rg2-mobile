import {replay} from '../puzzles/core.mjs';

export const colors=['#f9fafc','#fa3946','#00c872','#ffe32b','#ff851b','#2873fa','#949daa'];
export const start=(n,setup)=>Uint8Array.from(replay(n,setup||''));
export function masked(n,state,mask){
  if(!mask||mask==='all')return Uint8Array.from(state);
  return Uint8Array.from(state,(value,i)=>{
    const row=Math.floor(i/n)%n,col=i%n,face=Math.floor(i/(n*n));
    const r=row>0&&row<n-1,c=col>0&&col<n-1;
    const middle=n%2===1&&(row===Math.floor(n/2)||col===Math.floor(n/2));
    const visible=mask==='centers'?r&&c:mask==='edges'?r!==c:mask==='top'?face===0||face!==3&&row===0:mask==='wings'?r!==c&&!middle:
      mask==='midges'?r!==c&&middle:mask[i];
    return visible?value:6;
  });
}

// U's front edge is the last row, R's front edge the first column.
export function cubeArt(n,state,mask,label=`Кубик ${n}×${n}`){
  const view=masked(n,state,mask),step=80/n;
  // Combine runs by colour on dense cubes. This keeps thumbnails exact without
  // inserting as many as 7,500 DOM nodes for each 50×50 tile.
  function surface(f){
    const paths=colors.map(()=>'');
    for(let row=0;row<n;row++){
      for(let col=0;col<n;){
        const offset=n*n*f+row*n,value=view[offset+col];
        let end=col+1;
        while(end<n&&view[offset+end]===value)end++;
        paths[value]+=`M${col} ${row}h${end-col}v1H${col}Z`;
        col=end;
      }
    }
    const grid=Array.from({length:n-1},(_,i)=>`M0 ${i+1}h${n}M${i+1} 0v${n}`).join('');
    return `<g transform="scale(${step})">${paths.map((p,i)=>p?`<path d="${p}" fill="${colors[i]}"/>`:'').join('')}<path d="${grid}" fill="none" stroke="#19233a" stroke-width="${n>24?.07:.11}"/></g>`;
  }
  const surfaces=[[0,'matrix(1 .52 -1 .52 84 4)'],[2,'matrix(1 .52 0 1.14 4 45.6)'],[1,'matrix(1 -.52 0 1.14 84 87.2)']];
  const faces=surfaces.map(([f,m],k)=>`<g transform="${m}">
    <rect x="-.6" y="-.6" width="81.2" height="81.2" rx="3" fill="#19233a"/>
    ${n>10?surface(f):Array.from({length:n*n},(_,i)=>`<rect x="${step*(i%n)+.48}" y="${step*Math.floor(i/n)+.48}" width="${step-.96}" height="${step-.96}" fill="${colors[view[n*n*f+i]]}" rx="2.1"/>`).join('')}
    <rect width="80" height="80" rx="2" fill="${k?'#111d36':'#fff'}" opacity="${[.1,.035,.15][k]}"/></g>`).join('');
  return `<svg class="four-art" viewBox="0 0 168 183" role="img" aria-label="${label}">${faces}</svg>`;
}
