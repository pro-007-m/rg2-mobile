import {faceletGeometry,solvedState} from '../puzzles/core.mjs';
import {parseMove} from '../puzzles/notation.mjs';

const palette=['#F8F8F8','#F52A32','#00C853','#FFE600','#FF7A00','#1565E8'];
const names={R:'Правая грань',L:'Левая грань',U:'Верхняя грань',D:'Нижняя грань',B:'Задняя грань',F:'Передняя грань'};
const from={R:'справа',L:'слева',U:'сверху',D:'снизу',B:'сзади',F:'спереди'};
const reference={M:'L',E:'D',S:'F',x:'R',y:'U',z:'F'};

function describe(token,face) {
  const name=token.startsWith('2')?'Второй слой '+from[face]:
    token.includes('w')?'Два слоя '+from[face]:
    /[xyz]/.test(token)?'Весь куб, как '+face:
    /[MES]/.test(token)?'Средний слой, как '+face:names[face];
  return name+' · '+(token.endsWith('2')?'180°':token.endsWith("'")?'против часовой':'по часовой');
}

function square(center,normal,half) {
  const k=normal.findIndex(Boolean),a=(k+1)%3,b=(k+2)%3;
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
    const p=center.slice();p[a]+=u*half;p[b]+=v*half*normal[k];return p;
  });
}

// Read the single-slice token before its historical lower-case alias on 4×4.
// The virtual puzzle engine interprets an unqualified lower-case letter as wide.
export function cubeScene(id,label) {
  const size=Number(/^BASIC_(\d)X\1$/.exec(id)?.[1]);
  const token=label.split('(')[0].trim();
  const move=parseMove(token,size), k='xyz'.indexOf(move.axis);
  const axis=[0,0,0];axis[k]=1;
  const symbol=token.replace(/^2/,'')[0],face=reference[symbol]||symbol;
  const angle=(move.turns===2 && 'RUF'.includes(face)?-2:move.turns)*Math.PI/2;
  const faces=Array.from(solvedState(size),(color,i)=>{
    const {position,normal}=faceletGeometry(size,i);
    const center=position.map((v,j)=>(2*v+1+normal[j])/size-1);
    return {points:square(center,normal,1/size),normal,color:palette[color],
      turn:move.layers.includes(position[k])?0:undefined,band:position[k]};
  });
  // Cover both sides of each cut. The rotating slab stays opaque at every angle.
  for(const [boundary,side] of [[move.layers[0],-1],[move.layers.at(-1)+1,1]]){
    if(boundary===0 || boundary===size)continue;
    for(const direction of [side,-side]){
      const normal=axis.map(v=>direction*v),center=axis.map(v=>v*(2*boundary/size-1));
      faces.push({points:square(center,normal,1),normal,color:'#202635',cap:true,
        turn:direction===side?0:undefined,band:direction===1?boundary-1:boundary});
    }
  }
  const yaw=face==='L'?-.62:face==='B'?2.54:.62;
  const pitch=face==='D'?-.46:.46;
  const arrow=[0,0,0];
  arrow[k]=(move.layers[0]+move.layers.at(-1)+1)/size-1;
  arrow[k===2?1:2]=1.02;
  return {faces,turns:[{axis,angle}],yaw,pitch,cull:true,bandAxis:k,arrow,
    description:describe(token,face),token,face};
}
