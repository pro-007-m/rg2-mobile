import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {polyScene} from '../data/notation/poly.mjs';
import {createPolyPuzzle} from '../data/puzzles/poly-core.mjs';

const groups=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url),'utf8')).notation;
const moves=id=>groups.find(g=>g.id===id).items.map(item=>item.move);
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const sub=(a,b)=>a.map((c,i)=>c-b[i]);
const visible=scene=>scene.faces.filter(f=>f.color!=='#222934');
const center=points=>[0,1,2].map(i=>points.reduce((s,p)=>s+p[i],0)/points.length);
function rotate(p,{axis:n,angle:a}){
  const v=cross(n,p);
  return p.map((c,i)=>c*Math.cos(a)+v[i]*Math.sin(a)+n[i]*dot(n,p)*(1-Math.cos(a)));
}

test('all tetrahedron and Square-1 tiles have valid outward-facing surfaces',()=>{
  let count=0;
  for(const id of ['BASIC_PYRAMINX','BASIC_PYRAMINX_4X4','BASIC_SQUARE']){
    for(const move of moves(id)){
      const scene=polyScene(id,move);
      count++;
      assert.equal(scene.cull,true);
      assert.ok(scene.description.length>0);
      for(const {axis,angle} of scene.turns){
        assert.ok(Math.abs(Math.hypot(...axis)-1)<1e-10);
        assert.ok(Number.isFinite(angle)&&angle!==0);
      }
      for(const f of scene.faces){
        assert.ok(f.turn===undefined||scene.turns[f.turn]);
        const [a,b,c]=f.points,normal=cross(sub(b,a),sub(c,a));
        assert.ok(Math.hypot(...normal)>1e-6);
        if(f.color!=='#222934')assert.ok(dot(a,normal)>0,id+' '+move+' winding');
      }
    }
  }
  assert.equal(count,44);
});

test('projected Pyraminx turns land on the exact stickers of the solver permutation',()=>{
  const rotations={y:'Uv',"y'":"Uv'",z:"Bv'","z'":'Bv'};
  for(const order of [3,4]){
    const puzzle=createPolyPuzzle('pyramid',order);
    const id=order===3?'BASIC_PYRAMINX':'BASIC_PYRAMINX_4X4';
    for(const move of moves(id)){
      const scene=polyScene(id,move), stickers=visible(scene);
      const perm=puzzle.getPermutation(rotations[move]??(move.includes('w')?'3'+move:move));
      assert.equal(stickers.length,4*order*order);
      const count=move in rotations?stickers.length:move.includes('w')?27:/^[a-z]/.test(move)?3:12;
      assert.equal(stickers.filter(f=>f.turn===0).length,count);
      for(const [to,from] of perm.entries()){
        const f=stickers[from], p=center(f.points);
        const landed=f.turn===undefined?p:rotate(p,scene.turns[f.turn]);
        assert.ok(Math.hypot(...sub(landed,center(stickers[to].points)))<1e-8,move+' sticker '+from);
      }
    }
  }
});

test('Square-1 rotates 30° per unit from the correct end and slices between pieces',()=>{
  for(const move of moves('BASIC_SQUARE')){
    const scene=polyScene('BASIC_SQUARE',move), surfaces=visible(scene);
    assert.equal(surfaces.filter(f=>f.color==='#F8F8F8').length,8);
    assert.equal(surfaces.filter(f=>f.color==='#FFE600').length,8);
    if(move==='/'){
      const [turn]=scene.turns;
      assert.equal(turn.angle,Math.PI);
      assert.equal(surfaces.filter(f=>f.turn===0).length,surfaces.length/2);
      for(const f of surfaces){
        for(const p of f.points){
          const sign=f.turn===0?1:-1;
          assert.ok(dot(p,turn.axis)*sign>=-1e-8,'slice cannot bisect a piece');
          if(f.turn===0)assert.ok(Math.abs(rotate(p,turn)[1]+p[1])<1e-8);
        }
      }
    }else{
      const [top,bottom]=move.slice(1,-1).split(',').map(Number);
      for(const f of surfaces){
        const h=center(f.points)[1];
        const expected=h>.28?-top:h<-.28?bottom:0;
        const t=scene.turns[f.turn];
        const actual=t?t.axis[1]*t.angle:0;
        assert.ok(Math.abs(actual-expected*Math.PI/6)<1e-8,move);
      }
    }
  }
});
