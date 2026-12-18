// The faces are generated from each puzzle's actual cuts. All coordinates
// use the player's fixed frame: right +X, up +Y, front +Z.
const COLORS = ['#F52A32','#FF7A00','#F8F8F8','#FFE600','#00C853','#1565E8'];
const BODY = '#222837';
const THIRD = 2 * Math.PI / 3;
const SKEWB = {
  R:[1,-1,-1], L:[-1,-1,1], U:[-1,1,-1],
  B:[-1,-1,-1], F:[1,1,1], D:[1,-1,1]
};
const add = (a,b) => a.map((v,i)=>v+b[i]);
const scale = (a,k) => a.map(v=>v*k);
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const cross = ([a,b,c],[d,e,f]) => [b*f-c*e,c*d-a*f,a*e-b*d];
const normal = p => p.reduce((n,x,i)=>add(n,cross(x,p[(i+1)%p.length])),[0,0,0]);
const mean = p => scale(p.reduce(add),1/p.length);
const unit = a => scale(a,1/Math.hypot(...a));
const vector = (i,s) => [0,1,2].map(j=>i===j?s:0);
const signs = [-1,1];

function geometry(axis,shapeShifts) {
  const faces = [];
  function panel(points, color, moving, outward, round=true) {
    if (dot(normal(points),outward)<0) points = [...points].reverse();
    const face = {points,color,band:moving?1:0};
    if(moving) face.turn = 0;
    if(!round) face.round = false;
    // Container's rectangular cut can remain visible after its turn.
    if(color===BODY && !shapeShifts) face.cap = true;
    faces.push(face);
  }
  // Opposite sides of the same cut. These surfaces separate during a turn.
  function cap(points) {
    panel(points,BODY,false,axis,false);
    panel(points,BODY,true,scale(axis,-1),false);
  }
  function seam(points,depth) {
    const apex = scale(axis,depth);
    for(let i=1;i<points.length;i++) cap([apex,points[i-1],points[i]]);
  }
  function sides(makeSide) {
    COLORS.forEach((color,index)=>{
      const i = index>>1, n = vector(i,index%2 ? -1 : 1);
      const u = vector((i+1)%3,1), v = vector((i+2)%3,1);
      const at = (x,y) => add(n,add(scale(u,x),scale(v,y)));
      const sticker = (points,moving=dot(mean(points),axis)>0,round=true) =>
        panel(points,color,moving,n,round);
      makeSide({n,i,at,sticker});
    });
  }
  return {faces,cap,seam,sides};
}

function skewb(axis,{sides,cap}) {
  sides(({at,sticker})=>{
    sticker([at(1,0),at(0,1),at(-1,0),at(0,-1)]);
    for(const x of signs) for(const y of signs)
      sticker([at(x,y),at(x,0),at(0,y)]);
  });
  const rim = [[1,-1,0],[1,0,-1],[0,1,-1],[-1,1,0],[-1,0,1],[0,-1,1]];
  cap(rim.map(p=>p.map((v,i)=>v*axis[i])));
}

// A shape modification of the Skewb turned 45° about Y. Two adjacent
// vertical triangles form a two-colour centre. The lids are single pieces.
function container(axis,{sides,cap}) {
  const fit = p=>[p[0]*Math.SQRT1_2,p[1],p[2]*Math.SQRT1_2];
  sides(({i,at,sticker})=>{
    const corners = [at(1,1),at(-1,1),at(-1,-1),at(1,-1)].map(fit);
    if(i===1) sticker(corners);
    else for(let j=0;j<4;j++) sticker([corners[j],corners[(j+1)%4],fit(at(0,0))]);
  });
  cap([[1,1],[1,-1],[-1,-1],[-1,1]].map(([x,z])=>
    fit([x,-(axis[0]*x+axis[2]*z)*Math.SQRT1_2/axis[1],z])));
}

function redi(axis,{sides,seam}) {
  const k = 1/3;
  sides(({n,at,sticker})=>{
    const on = dot(n,axis)>0;
    for(const x of signs) for(const y of signs)
      sticker([at(x,y),at(k*x,y),at(k*x,k*y),at(x,k*y)],dot(at(x,y),axis)===3);
    for(const s of signs) {
      sticker([at(s,k),at(s,-k),at(k*s,-k),at(0,0),at(k*s,k)],dot(at(s,0),axis)===2);
      sticker([at(k,s),at(-k,s),at(-k,s*k),at(0,0),at(k,s*k)],dot(at(0,s),axis)===2);
    }
    if(on) {
      const x = dot(at(1,0),axis)-1, y = dot(at(0,1),axis)-1;
      seam([at(x,-k*y),at(k*x,-k*y),at(0,0),at(-k*x,k*y),at(-k*x,y)],.3);
    }
  });
}

function arc(point) {
  return Array.from({length:13},(_,i)=>{
    const a = i*Math.PI/24;
    return point(i===0?0:Math.sin(a), i===12?0:Math.cos(a));
  });
}

function ivy(axis,{sides,seam}) {
  sides(({at,sticker,n})=>{
    // On each face only two diagonally opposite corners are pivots.
    const corners = signs.map(x=>[x,signs.find(y=>at(x,y).reduce((a,b)=>a*b)===-1)]);
    const arcs = corners.map(([x,y])=>arc((s,c)=>at(x*(1-2*s),y*(1-2*c))));
    for(let i=0;i<2;i++){
      const corner = at(...corners[i]);
      const on = dot(corner,axis)===3;
      sticker([corner,...arcs[1-i]],on,false);
      if(on) seam(arcs[i],.1);
    }
    sticker([...arcs[0],...arcs[1].slice(1,-1)],dot(n,axis)>0,false);
  });
}

function clover(axis,{sides,seam}) {
  sides(({at,sticker,n})=>{
    const on = dot(n,axis)>0;
    const leaf = (x,y,alongX)=>arc((s,c)=>alongX?at(x*s,y*(1-c)):at(x*(1-c),y*s));
    for(const x of signs) for(const y of signs){
      const a = leaf(x,y,true), b = leaf(x,y,false);
      const moving = on && dot(at(x,y),axis)===2;
      sticker([...a,...b.slice(1,-1).reverse()],moving,false);
      if(moving) seam(dot(at(x,0),axis)===2?b:a,.42);
    }
    for(const s of signs) {
      sticker([...leaf(s,1,true),...leaf(s,-1,true).slice(1).reverse()],dot(at(s,0),axis)===2,false);
      sticker([...leaf(1,s,false),...leaf(-1,s,false).slice(1).reverse()],dot(at(0,s),axis)===2,false);
    }
  });
}

export function shapeScene(groupId,move) {
  const token = String(move);
  const inverse = token.endsWith("'");
  const code = inverse ? token.slice(0,-1) : token;
  const right = code.startsWith('R'), up = code.endsWith('U');
  let axis,build,description;
  if(groupId==='BASIC_SKEWB' && Object.hasOwn(SKEWB,code)) {
    axis=SKEWB[code];
    build=skewb;
    description='Поверните половину скьюба вокруг '+({
      R:'правого нижнего заднего',L:'левого нижнего переднего',U:'левого верхнего заднего',
      B:'левого нижнего заднего',F:'правого верхнего переднего',D:'правого нижнего переднего'
    })[code]+' угла';
  } else if(groupId==='BASIC_CONTAINER' && /^[RL][UD]$/.test(code)){
    axis=[right?Math.SQRT2:0,up?1:-1,right?0:Math.SQRT2];
    build=container;
    description='Поверните '+(right?'правую':'левую')+' часть вместе с '+(up?'верхним':'нижним')+' центром';
  } else if(/^[RL]$/.test(code)){
    if(groupId==='BASIC_REDI'){
      axis=[right?1:-1,1,1];
      build=redi;
      description='Поверните '+(right?'правый':'левый')+' передний верхний угол и три соседних ребра';
    } else if(groupId==='BASIC_IVY'){
      axis=right?[1,1,-1]:[-1,1,1];
      build=ivy;
      description='Поверните три лепестка вместе с '+(right?'правым верхним задним':'левым верхним передним')+' углом';
    } else if(groupId==='BASIC_CLOVER' && !inverse){
      axis=right?[1,1,0]:[0,1,1];
      build=clover;
      description='Поверните верхнее ребро '+(right?'справа':'слева')+' на 180°.';
    }
  }
  if(!build || !/^[A-Z]{1,2}'?$/.test(token)) throw new RangeError('Неизвестный ход для '+groupId+': '+token);
  const model = geometry(axis,build===container);
  build(axis,model);
  const half = build===clover;
  const angle = half ? -Math.PI : (inverse?THIRD:-THIRD);
  if(!half) description += ' на 120° '+(inverse?'против часовой стрелки.':'по часовой стрелке.');
  return {faces:model.faces,turns:[{axis:unit(axis),angle}],yaw:Math.PI/4,pitch:.46,description,cull:true,bandAxis:0};
}
