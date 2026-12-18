import {imageColor,normalizeImageSettings} from '../solver/image-settings.mjs';

// A shared CPU projection avoids a WebGL context (and a render loop) per tile.
export function rotation({axis,angle},fraction) {
  const [x,y,z]=axis.map(v=>v/Math.hypot(...axis));
  const c=Math.cos(angle*fraction),s=Math.sin(angle*fraction),t=1-c;
  return ([a,b,d])=>{
    const u=t*(x*a+y*b+z*d);
    return [c*a+u*x+s*(y*d-z*b),c*b+u*y+s*(z*a-x*d),c*d+u*z+s*(x*b-y*a)];
  };
}
export function camera(scene) {
  return {yaw:scene.yaw??.6,pitch:scene.pitch??.47,zoom:1};
}
function projectFor({yaw,pitch}) {
  const c=Math.cos(yaw),s=Math.sin(yaw),p=Math.cos(pitch),q=Math.sin(pitch);
  return ([x,y,z])=>[x*c-z*s,q*(x*s+z*c)-p*y,q*y+p*(x*s+z*c)];
}
function frameBounds(scene,project) {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const progress of [0,.25,.5,.75,1]){
    const turns=scene.turns.map(t=>rotation(t,progress));
    for(const face of scene.faces)for(const point of face.points){
      const [x,y]=project(turns[face.turn]?.(point)??point);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
  }
  return {x:(left+right)/2,y:(top+bottom)/2,w:right-left,h:bottom-top};
}
const midpoint=(a,b)=>a.map((v,i)=>(v+b[i])/2);
function path(ctx,points,round) {
  ctx.beginPath();
  if(!round){
    ctx.moveTo(...points[0].slice(0,2));
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
  }else{
    const last=midpoint(points.at(-1),points[0]);
    ctx.moveTo(last[0],last[1]);
    for(let i=0;i<points.length;i++){
      const a=points[(i+points.length-1)%points.length],b=points[i],c=points[(i+1)%points.length];
      ctx.lineTo(b[0]+(a[0]-b[0])*.095,b[1]+(a[1]-b[1])*.095);
      ctx.quadraticCurveTo(b[0],b[1],b[0]+(c[0]-b[0])*.095,b[1]+(c[1]-b[1])*.095);
    }
  }
  ctx.closePath();
}
function direction(ctx,scene,project,unit) {
  const turn=scene.turns[0],arc=[],span=.41/Math.abs(turn.angle);
  for(let i=-6;i<=6;i++)arc.push(project(rotation(turn,span*i/6)(scene.arrow)));
  const [x,y]=arc.at(-1),[u,v]=arc.at(-2),a=Math.atan2(y-v,x-u);
  ctx.beginPath();ctx.moveTo(arc[0][0],arc[0][1]);
  for(const p of arc)ctx.lineTo(p[0],p[1]);
  for(const b of [a-.76,a+.76]){ctx.moveTo(x,y);ctx.lineTo(x-.145*Math.cos(b),y-.145*Math.sin(b));}
  ctx.lineCap=ctx.lineJoin='round';
  ctx.lineWidth=unit*4.8;ctx.strokeStyle='#ffffffed';ctx.stroke();
  ctx.lineWidth=unit*2.7;ctx.strokeStyle='#14223c';ctx.stroke();
}

export function paintModel(canvas,scene,settings,small=false) {
  const ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx)throw new Error('Включите поддержку Canvas для просмотра модели.');
  const colors=new Map(),image=normalizeImageSettings(settings);
  for(const {color} of scene.faces)if(!colors.has(color)){
    const rgb=imageColor(color,image).map(x=>Math.round(x*255));
    colors.set(color,'rgb('+rgb.join(',')+')');
  }
  let bounds,oldYaw,oldPitch;
  return (fraction,view= camera(scene),hint=false)=>{
    const ratio=Math.min(small?1.8:2,window.devicePixelRatio||1);
    const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
    if(!w||!h)return;
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    ctx.resetTransform();ctx.clearRect(0,0,w,h);
    const project=projectFor(view),turns=scene.turns.map(t=>rotation(t,fraction));
    if(!bounds||oldYaw!==view.yaw||oldPitch!==view.pitch){
      bounds=frameBounds(scene,project);oldYaw=view.yaw;oldPitch=view.pitch;
    }
    const scale=Math.min(w/bounds.w,h/bounds.h)*view.zoom*(small?.91:.88);
    ctx.translate(w/2,h/2);ctx.scale(scale,scale);ctx.translate(-bounds.x,-bounds.y);
    ctx.lineJoin='round';
    const faces=[];
    const near=scene.bandAxis===undefined?0:Math.sign(project(scene.turns[0].axis)[2]);
    for(const face of scene.faces){
      if(face.cap && (fraction===0||fraction===1))continue;
      const rotate=turns[face.turn];
      const points=face.points.map(p=>project(rotate?rotate(p):p));
      let winding=0,z=0;
      for(let j=0;j<points.length;j++){
        const [x,y,d]=points[j],q=points[(j+1)%points.length];
        winding+=x*q[1]-y*q[0];z+=d;
      }
      if(scene.cull && winding>=-1e-8)continue;
      faces.push({face,points,z:z/points.length+(face.band||0)*near*5});
    }
    faces.sort((a,b)=>a.z-b.z);
    const unit=Math.max(ratio/scale,.011);
    for(const {face,points} of faces){
      path(ctx,points,!face.cap&&face.round!==false&&points.length<=5);
      ctx.fillStyle=colors.get(face.color);ctx.fill();
      ctx.strokeStyle='#151b28';ctx.lineWidth=unit*(small?1.16:1.55);ctx.stroke();
      if(hint&&face.turn===undefined){
        ctx.fillStyle='#18223455';ctx.fill();
      }
    }
    if(hint&&scene.arrow)direction(ctx,scene,project,unit);
  };
}
