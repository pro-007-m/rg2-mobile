import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sceneFor} from '../data/notation/view.mjs';
import {rotation} from '../data/notation/draw.mjs';
import {getPermutation,geometryToFacelet} from '../data/puzzles/core.mjs';
const groups=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url),'utf8')).notation;

test('all 212 alphabet tiles have a finite 3D model, readable caption and a moving part',()=>{
  let total=0;
  for(const group of groups)for(const {move} of group.items){
    const scene=sceneFor(group.id,move);
    assert.ok(scene.description && !scene.description.includes('undefined'));
    assert.ok(scene.turns.length>0&&scene.faces.some(f=>f.turn!==undefined));
    for(const f of scene.faces){
      assert.ok(f.turn===undefined||scene.turns[f.turn]);
      assert.match(f.color,/^#[a-f0-9]{6}$/i);
      assert.ok(f.points.length>=3&&f.points.every(p=>p.length===3&&p.every(Number.isFinite)));
    }
    total++;
  }
  assert.equal(total,212);
});
test('all 138 cube diagrams end on the exact facelet permutation used by the virtual solver',()=>{
  let moves=0;
  for(const group of groups.slice(0,3))for(const {move} of group.items){
    const n=Number(group.id[6]),scene=sceneFor(group.id,move);
    const expected=getPermutation(n,move.split('(')[0].trim());
    const turn=rotation(scene.turns[0],1);
    scene.faces.slice(0,n*n*6).forEach(({points,normal,turn:turnId},src)=>{
      const center=normal.map((_,j)=>points.reduce((s,p)=>s+p[j],0)/4);
      const position=center.map((v,j)=>v*n-normal[j]);
      const transform=v=>turnId===undefined?v:turn(v);
      const dst=geometryToFacelet(n,transform(position).map(p=>Math.round((p+n-1)/2)),transform(normal).map(Math.round));
      assert.equal(expected[dst],src,group.id+' '+move+' sticker '+src);
    });
    moves++;
  }
  assert.equal(moves,138);
});
test('outer, wide, inner and entire cube moves remain distinct',()=>{
  const moving=move=>sceneFor('BASIC_4X4',move).faces.filter(f=>!f.cap&&f.turn===0).length;
  assert.deepEqual(['R','2R (r)','Rw','x'].map(moving),[32,16,48,96]);
  assert.equal(sceneFor('BASIC_4X4',"2R' (r')").token,"2R'");
});
