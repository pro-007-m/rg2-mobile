import * as THREE from '../solver/vendor/three.module.js';
import {PALETTE} from '../puzzles/renderer.mjs';
import {capRadii,createCapGeometry,CELL_PITCH} from '../solver/model-geometry.mjs';
import {RoundedBoxGeometry} from '../solver/vendor/addons/geometries/RoundedBoxGeometry.js';
import {qualityProfile} from '../puzzles/performance.mjs';
import {faceletGeometry} from '../puzzles/core.mjs';
import {readImageSettings,imageColor} from '../solver/image-settings.mjs';
import {EffectComposer} from '../solver/vendor/addons/postprocessing/EffectComposer.js';
import {RenderPass} from '../solver/vendor/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from '../solver/vendor/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from '../solver/vendor/addons/postprocessing/OutputPass.js';
import {ShaderPass} from '../solver/vendor/addons/postprocessing/ShaderPass.js';

export const COLORS=[...PALETTE,'#919AA6'];
const faces=Array.from({length:24},(_,i)=>faceletGeometry(2,i));
const axes=['x','y','z'];
const dirs=axes.map((_,k)=>new THREE.Vector3().setComponent(k,1));
const corners=[];
for(const tile of faces){
  const [x,y,z]=tile.position;
  const i=x*4+y*2+z;
  const corner=corners[i]??={center:[x-.5,y-.5,z-.5],tiles:[]};
  corner.tiles[tile.normal.findIndex(Boolean)]=tile.index;
}

// Use the very same rounded corner profile as the 3×3 course. All 24 caps
// share the mesh; a local quarter-turn brings the large radius to the centre.
function cornerCap(){
  const geometry=createCapGeometry([.32,.045,.045,.045]);
  const vertices=geometry.getAttribute('position'),tints=[];
  for(let i=0;i<vertices.count;i++){
    const tint=.76+.24*Math.max(0,Math.min(1,(vertices.getZ(i)-.46)/.045));
    tints.push(tint,tint,tint);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
  return geometry;
}

// Each corner carries a local coordinate frame defined by its three stickers.
// Recovering it from the exact permutation also makes arbitrary seeks drift-free.
export function cornerPoses(ids,move=null,amount=0){
  const slot=[];
  ids.forEach((id,pos)=>{slot[id]=pos;});
  const axis=move?axes.indexOf(move.axis):-1;
  const turn=move?new THREE.Quaternion().setFromAxisAngle(dirs[axis],amount*move.turns*Math.PI/2):null;
  const matrix=new THREE.Matrix4();
  return corners.map(({tiles})=>{
    const basis=tiles.map((id,k)=>new THREE.Vector3(...faces[slot[id]].normal).multiplyScalar(faces[id].normal[k]));
    const pose=new THREE.Quaternion().setFromRotationMatrix(matrix.makeBasis(...basis));
    if(turn&&move.layers.includes(faces[slot[tiles[0]]].position[axis]))pose.premultiply(turn);
    return pose;
  });
}

export function createScene(host,{ids,colors,labels,marked,signal,onUnavailable}){
  const doc=host.ownerDocument,win=doc.defaultView;
  if(!win.WebGL2RenderingContext)return null;
  const mobile=/Android|iPhone|iPad/i.test(win.navigator.userAgent);
  const quality=qualityProfile({size:2,mobile,deviceMemory:win.navigator.deviceMemory||4,
    hardwareConcurrency:win.navigator.hardwareConcurrency,devicePixelRatio:win.devicePixelRatio});
  const canvas=doc.createElement('canvas');
  const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:mobile?'low-power':'high-performance'});
  if(!context)return null;
  const renderer=new THREE.WebGLRenderer({canvas,context,alpha:false,antialias:true});
  renderer.setPixelRatio(quality.dpr);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label','Куб 2×2. Вращайте вид пальцем, мышью или стрелками. Двойное нажатие возвращает исходный вид.');
  canvas.setAttribute('role','application');
  host.append(canvas);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(33,1,.1,80);
  const owned=new Set();
  const own=x=>{owned.add(x);return x;};
  const paint=options=>own(new THREE.MeshBasicMaterial(options));
  const palette=COLORS.map(()=>paint({vertexColors:true}));
  const bodyPaint=paint({color:0x151b26});
  const bodyGeometry=own(new RoundedBoxGeometry(.98,.98,.98,2,.095));
  scene.add(new THREE.Mesh(own(new THREE.SphereGeometry(.73,20,16)),bodyPaint));
  const cap=own(cornerCap());
  const badge=own(new THREE.PlaneGeometry(.61,.61));
  const ring=own(new THREE.RingGeometry(.305,.4,48)),inner=own(new THREE.RingGeometry(.329,.376,48));
  const dark=paint({color:0x162235}),bright=paint({color:0xffffff});
  const caps=[],badges=[],marks=[];
  const normalZ=dirs[2];
  const pivots=corners.map(({center,tiles})=>{
    const pivot=new THREE.Group(),part=new THREE.Mesh(bodyGeometry,bodyPaint);
    part.position.set(...center).multiplyScalar(CELL_PITCH);pivot.add(part);scene.add(pivot);
    for(const id of tiles){
      const sticker=caps[id]=new THREE.Mesh(cap,palette[colors[id]]);
      sticker.quaternion.setFromUnitVectors(normalZ,new THREE.Vector3(...faces[id].normal));
      const radii=capRadii({normal:faces[id].normal,position:center.map(v=>v*2)});
      sticker.rotateZ(radii.indexOf(Math.max(...radii))*Math.PI/2);
      part.add(sticker);
      if(labels?.[id]){
        const label=doc.createElement('canvas');label.width=label.height=128;
        const g=label.getContext('2d');
        g.fillStyle='rgba(15,27,42,.86)';g.beginPath();g.arc(64,64,59,0,Math.PI*2);g.fill();
        g.font='bold 80px "Segoe UI", sans-serif';g.textAlign='center';g.textBaseline='middle';
        g.fillStyle='#fff';g.fillText(String(labels[id]).slice(0,4),64,67,103);
        const texture=own(new THREE.CanvasTexture(label));texture.colorSpace=THREE.SRGBColorSpace;
        const plate=new THREE.Mesh(badge,paint({map:texture,transparent:true,depthWrite:false}));
        plate.position.z=.535;sticker.add(plate);badges.push(plate);
      }
      const halo=marks[id]=new THREE.Mesh(ring,dark),inlay=new THREE.Mesh(inner,bright);
      halo.position.z=.536;inlay.position.z=.002;halo.add(inlay);sticker.add(halo);
      halo.visible=marked.has(id);
    }
    return pivot;
  });
  let theta=.68,phi=.96,width=1,height=1,pointer=null,raf=0,disposed=false;
  let composer=null,bloom,sharpness,fx=false;
  const localRight=new THREE.Vector3(),cameraRight=new THREE.Vector3(),rotation=new THREE.Quaternion();
  function draw(){
    if(disposed)return;
    if(raf){win.cancelAnimationFrame(raf);raf=0;}
    if(badges.length){
      cameraRight.setFromMatrixColumn(camera.matrixWorld,0);
      for(const plate of badges){
        // Keep Cyrillic letters readable even after turning a layer upside down.
        plate.parent.getWorldQuaternion(rotation);
        localRight.copy(cameraRight).applyQuaternion(rotation.invert());
        plate.rotation.z=Math.atan2(localRight.y,localRight.x);
      }
    }
    if(fx)composer.render();else renderer.render(scene,camera);
  }
  function request(){if(!disposed&&!raf)raf=win.requestAnimationFrame(draw);}
  function view(){
    camera.aspect=width/height;
    const radius=6.57/Math.min(1,camera.aspect);
    camera.position.setFromSphericalCoords(radius,phi,theta);
    camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();request();
  }
  function resetView(){theta=.68;phi=.96;view();}
  function resize(){
    width=Math.max(1,host.clientWidth);height=Math.max(1,host.clientHeight);
    renderer.setSize(width,height,false);
    if(composer){
      composer.setSize(width,height);
      sharpness.uniforms.stepSize.value.set(1/(width*quality.dpr),1/(height*quality.dpr));
    }
    view();
  }
  function appearance(){
    const root=doc.documentElement;
    const image=readImageSettings(root.dataset.modelImage);
    const neon=root.dataset.theme==='graphite'&&root.dataset.modelNeon==='on';
    const surface=win.getComputedStyle(host).getPropertyValue('--surface').trim();
    scene.background=new THREE.Color(surface||'#fffefa');
    palette.forEach((mat,i)=>{
      mat.color.setRGB(...imageColor(COLORS[i],image),THREE.SRGBColorSpace);
      if(neon&&i<6)mat.color.multiplyScalar(1+image.glow*.0065);
    });
    const glow=neon&&image.glow>0&&quality.bloom;
    fx=(glow||image.sharpness>0)&&Boolean(context.getExtension('EXT_color_buffer_float'));
    if(fx&&!composer){
      composer=new EffectComposer(renderer);
      bloom=own(new UnrealBloomPass(new THREE.Vector2(width,height),.04,.12,.32));
      sharpness=own(new ShaderPass({uniforms:{tDiffuse:{value:null},stepSize:{value:new THREE.Vector2()},amount:{value:0}},
        vertexShader:'varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:`uniform sampler2D tDiffuse; uniform vec2 stepSize; uniform float amount; varying vec2 v;
          void main(){vec4 c=texture2D(tDiffuse,v);
          vec3 b=(texture2D(tDiffuse,v+stepSize.xy).rgb+texture2D(tDiffuse,v-stepSize.xy).rgb+
          texture2D(tDiffuse,v+vec2(stepSize.x,-stepSize.y)).rgb+texture2D(tDiffuse,v+vec2(-stepSize.x,stepSize.y)).rgb)*.25;
          gl_FragColor=vec4(clamp(c.rgb+(c.rgb-b)*amount,0.,1.),c.a);}`}));
      composer.addPass(new RenderPass(scene,camera));composer.addPass(bloom);
      composer.addPass(own(new OutputPass()));composer.addPass(sharpness);resize();
    }
    if(composer){
      bloom.enabled=glow;bloom.strength=image.glow*.001;
      sharpness.enabled=image.sharpness>0;sharpness.uniforms.amount.value=image.sharpness*.01;
    }
    request();
  }
  function pose(order,move=null,amount=0){
    cornerPoses(order,move,amount).forEach((q,i)=>pivots[i].quaternion.copy(q));draw();
  }
  function orbit(x,y){
    theta-=x;phi=Math.max(.04,Math.min(Math.PI-.04,phi-y));view();
  }
  function listen(type,handler){canvas.addEventListener(type,handler,{signal});}
  listen('pointerdown',e=>{
    if(pointer||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  listen('pointermove',e=>{
    if(pointer?.id!==e.pointerId)return;
    orbit((e.clientX-pointer.x)*.009,(e.clientY-pointer.y)*.009);
    pointer.x=e.clientX;pointer.y=e.clientY;
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])listen(name,e=>{
    if(e.pointerId===pointer?.id)pointer=null;
  });
  listen('dblclick',resetView);
  listen('keydown',e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!delta&&e.key!=='Home')return;
    e.stopPropagation();e.preventDefault();
    if(delta)orbit(delta[0]*.2,delta[1]*.2);else resetView();
  });
  listen('webglcontextlost',()=>{if(!disposed)onUnavailable();});
  const observer=new win.MutationObserver(appearance);
  observer.observe(doc.documentElement,{attributes:true,attributeFilter:['data-theme','data-model-image','data-model-neon']});
  const resizeObserver=new win.ResizeObserver(resize);resizeObserver.observe(host);
  resize();appearance();pose(ids);
  return {
    pose,resetView,
    update(nextColors,nextMarks){
      caps.forEach((tile,i)=>{tile.material=palette[nextColors[i]];marks[i].visible=nextMarks.has(i);});
      request();
    },
    destroy(){
      if(disposed)return;
      disposed=true;observer.disconnect();resizeObserver.disconnect();win.cancelAnimationFrame(raf);
      for(const obj of owned)obj.dispose();
      composer?.dispose();scene.clear();renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }
  };
}
