import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shapeScene} from '../data/notation/shapes.mjs';

const groups = JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url),'utf8')).notation;
const counts = {
  BASIC_CLOVER:[48,6], BASIC_CONTAINER:[18,9], BASIC_IVY:[18,6], BASIC_REDI:[48,9], BASIC_SKEWB:[30,15]
};
const body = '#222837';
const add = (a,b)=>a.map((v,i)=>v+b[i]);
const dot = (a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross = ([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const normal = p=>p.reduce((n,x,i)=>add(n,cross(x,p[(i+1)%p.length])),[0,0,0]);
const key = p=>p.map(x=>Math.round(x*1e6)).join(':');
function rotate(p,{axis,angle}) {
  const q = cross(axis,p), c = Math.cos(angle), s = Math.sin(angle), k = dot(axis,p)*(1-c);
  return p.map((v,i)=>v*c+s*q[i]+k*axis[i]);
}
function finish(scene) {
  return scene.faces.filter(f=>f.color!==body).map(f=>({
    color:f.color,points:f.points.map(p=>f.turn===0?rotate(p,scene.turns[0]):p)
  }));
}
function polygons(faces){
  return faces.map(f=>f.points.map(key).sort().join(';')).sort();
}

for(const [id,[total,moving]] of Object.entries(counts)) test(id+' · valid geometry and exact turns for every tile',()=>{
  const group = groups.find(g=>g.id===id);
  assert.ok(group);
  for(const {move} of group.items){
    const scene=shapeScene(id,move);
    const {faces,turns:[turn]}=scene;
    assert.equal(scene.cull,true);
    assert.ok(Math.abs(Math.hypot(...turn.axis)-1)<1e-10);
    assert.equal(turn.angle>0,move.endsWith("'"));
    assert.ok(scene.description.includes(id==='BASIC_CLOVER'?'180°':'120°'));
    const stickers=faces.filter(f=>f.color!==body);
    assert.equal(stickers.length,total);
    assert.equal(stickers.filter(f=>f.turn===0).length,moving);
    for(const f of faces){
      assert.ok(f.points.length>=3);
      assert.ok(f.points.every(p=>p.length===3&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<1.001)));
      assert.ok(Math.hypot(...normal(f.points))>1e-6);
      if(f.color!==body) assert.ok(dot(normal(f.points),f.points[0])>0);
    }
    const result = finish(scene);
    if(id==='BASIC_CONTAINER'){
      // The rectangular puzzle deliberately changes shape.
      assert.ok(result.some(f=>f.points.some(p=>Math.max(Math.abs(p[0]),Math.abs(p[2]))>.8)));
    } else assert.deepEqual(polygons(result),polygons(stickers),move);
    for(const f of stickers.filter(f=>f.turn===0)){
      for(const p of f.points){
        let q = p;
        for(let i=0;i<(id==='BASIC_CLOVER'?2:3);i++) q=rotate(q,turn);
        assert.equal(key(q),key(p));
      }
    }
  }
});

test('Clockwise examples agree with the colour transitions in the original diagrams',()=>{
  const samples=[
    ['BASIC_SKEWB','R',[1,0,0],'#FFE600'],
    ['BASIC_SKEWB','L',[0,0,1],'#FF7A00'],
    ['BASIC_SKEWB','U',[0,1,0],'#1565E8'],
    ['BASIC_SKEWB','F',[0,0,1],'#F52A32'],
    ['BASIC_SKEWB','D',[0,0,1],'#FFE600'],
    ['BASIC_SKEWB','B',[0,1,0],'#F8F8F8'],
    ['BASIC_IVY','R',[0,1,0],'#F52A32'],
    ['BASIC_IVY','L',[0,1,0],'#FF7A00'],
    ['BASIC_REDI','R',[1,1,1],'#F52A32'],
    ['BASIC_REDI','L',[-1,1,1],'#F8F8F8']
  ];
  for(const [id,move,pos,expected] of samples){
    const face=finish(shapeScene(id,move)).find(({points})=>{
      const center=points.reduce(add).map(v=>v/points.length);
      if(id==='BASIC_REDI') return center[2]>.99 && center[0]*pos[0]>.5 && center[1]>.5;
      return key(center)===key(pos);
    });
    assert.equal(face?.color,expected,id+' '+move);
  }
  assert.throws(()=>shapeScene('BASIC_CONTAINER','R'),RangeError);
  assert.throws(()=>shapeScene('BASIC_SKEWB','R2'),RangeError);
});
