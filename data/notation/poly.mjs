import {createPolyPuzzle} from '../puzzles/poly-core.mjs';

const CUT='#222934';
const WHITE='#F8F8F8', YELLOW='#FFE600', RED='#F52A32', GREEN='#00C853', BLUE='#1565E8', ORANGE='#FF7A00';
const direction=prime=>prime?'против часовой стрелки':'по часовой стрелке';
const face=(points,color,turn)=>turn===undefined?{points,color,band:0}:{points,color,turn,band:1};

function pyramid(order,move){
  if(!/^(?:[URLB]w?|[urlb]|[yz])'?$/.test(move))throw new RangeError('Неизвестный ход пирамидки.');
  const puzzle=createPolyPuzzle('pyramid',order);
  const prime=move.endsWith("'"), letter=move[0], wide=move.includes('w');
  // The alphabet counts a tip in addition to the two layers of a wide turn.
  // z is viewed from the front face, opposite the solver's B vertex.
  let token=wide?'3'+move:move;
  if(letter==='y')token=prime?"Uv'":'Uv';
  if(letter==='z')token=prime?'Bv':"Bv'";
  const {axis,axisId,angle,affectedIndices,cutPlanes}=puzzle.moveInfo(token);
  const moving=new Set(affectedIndices);
  // Face IDs denote the opposite vertex in poly-core. The initial grip shows
  // green on the left of the front edge and blue on the right.
  const colors={U:YELLOW,L:BLUE,R:RED,B:GREEN};
  const scale=p=>p.map(c=>c*.55);
  const faces=puzzle.facelets.map(f=>face(f.vertices.map(scale),colors[f.face],moving.has(f.index)?0:undefined));
  for(const {offset} of cutPlanes){
    const tip=axis.map(c=>3*c);
    const base=puzzle.hull.find(f=>f.id===axisId);
    const t=(3-offset)/4;
    const cap=base.vertices.map(v=>scale(v.map((c,i)=>tip[i]+t*(c-tip[i]))));
    faces.push({...face(cap,CUT,0),cap:true},{...face([...cap].reverse(),CUT),cap:true});
  }
  const vertex={R:'правой',L:'левой',U:'верхней',B:'задней'}[axisId];
  const tip={R:'правая',L:'левая',U:'верхняя',B:'задняя'}[axisId];
  const part=letter==='y'?'Вся пирамидка, вид сверху':letter==='z'?'Вся пирамидка, вид со стороны зелёной грани':
    letter===letter.toLowerCase()?'Только '+tip+' вершина':(wide?'Три слоя':'Два слоя')+' у '+vertex+' вершины';
  return {faces,turns:[{axis,angle}],yaw:Math.PI/3,pitch:.46,cull:true,bandAxis:0,
    description:part+' · 120° '+direction(prime)};
}

// Square-1 in its cubic shape. The boundary of each 30° edge and 60° corner
// lies on a ray at 15° from the corresponding face normal.
const TILT=Math.PI/12, A=Math.tan(TILT), H=.28;
const SIDES=[RED,BLUE,ORANGE,GREEN];
function rotateSide([x,z],i){
  return [[x,z],[z,-x],[-x,-z],[-z,x]][i];
}
const lift=([x,z],h)=>[x,h,z];
const wall=(a,b,lo,hi)=>[lift(a,lo),lift(b,lo),lift(b,hi),lift(a,hi)];
const right=([x,z])=>x+A*z>1e-8;

function square(move){
  const slice=move==='/';
  const pair=/^\((-?[0-6]),(-?[0-6])\)$/.exec(move);
  if(!slice&&(!pair||(!Number(pair[1])&&!Number(pair[2]))))throw new RangeError('Неизвестный ход Square-1.');
  const faces=[],turns=[],labels=[];
  if(slice)turns.push({axis:[Math.cos(TILT),0,Math.sin(TILT)],angle:Math.PI});
  for(const sign of [1,-1]){
    const top=sign>0;
    const steps=slice?0:Number(pair[top?1:2]);
    // Positive steps are clockwise when looking directly at that layer.
    const turn=steps?turns.push({axis:[0,sign,0],angle:-steps*Math.PI/6})-1:undefined;
    if(steps)labels.push((top?'Верх':'Низ')+' на '+Math.abs(steps)*30+'° '+direction(steps<0));
    for(let i=0;i<4;i++){
      const [a,b,c,d]=[[-A,1],[A,1],[1,1],[1,A]].map(p=>rotateSide(p,i));
      for(const outline of [[a,b],[b,c,d]]){
        const index=slice&&outline.some(right)?0:turn;
        const outer=[[0,0],...outline];
        if(!top)outer.reverse();
        faces.push(face(outer.map(p=>lift(p,sign)),top?WHITE:YELLOW,index));
        for(let j=1;j<outline.length;j++){
          faces.push(face(wall(outline[j-1],outline[j],top?H:-1,top?1:-H),SIDES[(i+j-1)%4],index));
        }
        if(steps){
          const cap=outer.map(p=>lift(p,sign*H));
          // A 30° or 60° offset leaves parts of the horizontal cuts exposed
          // even at the last frame. Keep these surfaces throughout playback.
          faces.push({...face(cap,CUT),round:false},{...face([...cap].reverse(),CUT,turn),round:false});
        }
      }
    }
  }
  for(let i=0;i<4;i++){
    const side=(i%2===0?[[-1,1],[-A,1],[1,1]]:[[-1,1],[1,1]]).map(p=>rotateSide(p,i));
    for(let j=1;j<side.length;j++){
      const a=side[j-1], b=side[j];
      faces.push(face(wall(a,b,-H,H),SIDES[i],slice&&(right(a)||right(b))?0:undefined));
    }
  }
  if(slice){
    const cap=wall([-A,1],[A,-1],-1,1);
    faces.push({...face(cap,CUT),cap:true},{...face([...cap].reverse(),CUT,0),cap:true});
  }
  // With two simultaneous turns the renderer orders both slabs relative to
  // the first turn axis, so the bottom belongs behind the middle band.
  if(turns.length===2)for(const f of faces)if(f.turn===1)f.band=-1;
  return {faces,turns,yaw:.61,pitch:!slice&&!Number(pair[1])?-.54:.51,cull:true,bandAxis:0,
    description:slice?'Правая половина на 180° по линии разреза':labels.join(' · ')};
}

export function polyScene(groupId,move){
  if(groupId==='BASIC_PYRAMINX')return pyramid(3,move);
  if(groupId==='BASIC_PYRAMINX_4X4')return pyramid(4,move);
  if(groupId==='BASIC_SQUARE')return square(move);
  throw new RangeError('Неизвестный раздел азбуки вращений.');
}
