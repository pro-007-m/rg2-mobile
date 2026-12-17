import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {home,turn,maskFor} from '../data/pocket/engine.mjs';
import {firstScramble} from '../data/pocket/illustrations.mjs';
import '../data/lessons/artwork.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file+'.json',import.meta.url)));
const cards=new Map(read('catalog').phases.filter(p=>p.pocket).flatMap(p=>p.items).map(i=>[i.id,i]));
const art=globalThis.TwistForgeArt;
const svg=id=>decodeURIComponent(art.tile(cards.get(id)).split(',')[1]);
const tiles=id=>[...svg(id).matchAll(/<rect [^>]+fill="url\(#p([a-z])\)"[^>]*\/>/gi)].map(m=>m[1]).join('');

test('All Pocket pages, search hits and favourites stay in the 2×2 artwork family',()=>{
  assert.equal(cards.size,181);
  for(const [id,item] of cards){
    const src=art.tile(item);
    assert.notEqual(src,art.cover('MAIN3X3'),id);
    assert.notEqual(src,art.cover('unknown'),id);
    if(['MAIN_2X2-7','P2_PRACTICE-1'].includes(id)){
      assert.equal(src,art.cover('timer'));continue;
    }
    const painted=tiles(id);
    assert.equal(painted.length,12+Number(['P2_PRACTICE-2','P2_PRACTICE-3'].includes(id)),id);
    if(item.pocketArt){
      assert.match(item.pocketArt,/^[wruyova]{12}$/);
      // The isometric painter draws F, R and then U.
      assert.equal(painted.slice(0,12),item.pocketArt.slice(4)+item.pocketArt.slice(0,4),id);
    }
  }
  assert.equal(art.tile({pocket:true,id:'NEW-1'}),art.cover('MAIN_2X2'));
});
test('Non-algorithm lessons illustrate their own example, frame and recognition cue',()=>{
  const pose=key=>cards.get(key).pocketArt;
  const front=s=>[0,1,2,3,8,9,10,11,4,5,6,7].map(i=>'wruyov'[s[i]]).join('');
  assert.equal(pose('P2_BASE-0'),'yyyyvvvvrrrr');
  assert.equal(pose('P2_BASE-1'),front(turn(home,'R')));
  assert.equal(pose('P2_BASE-2'),front(turn(home,firstScramble)));
  assert.equal(pose('CLL-0'),pose('CLL-1'));
  assert.equal(pose('ADVANCED_2X2-2'),pose('P2_LBL_OLL-0'));
  assert.equal(pose('ADVANCED_2X2-3'),pose('P2_LBL_PLL-0'));
  assert.equal(pose('ORTEGA-2'),pose('P2_PBL-3'));
  for(const id of ['P2_BASE','BEGIN_2X2','ADVANCED_2X2','ORTEGA','P2_PRACTICE','P2_EG']){
    const group=[...cards.keys()].filter(k=>k.startsWith(id+'-'));
    assert.equal(new Set(group.map(svg)).size,group.length,id);
  }
  const pairs=k=>[6,10].filter(i=>pose(k)[i]===pose(k)[i+1]).length;
  assert.equal(pairs('CLL-0'),2);assert.equal(pairs('P2_EG-0'),1);assert.equal(pairs('P2_EG-1'),0);
});
test('All 158 algorithm thumbnails use the setup and the lesson colour mask',()=>{
  const records=[...read('pocket/basics'),...read('pocket/advanced')];
  for(const r of records){
    let state=turn(home,r.setup);
    if(['face','layer'].includes(r.goal))state=turn(state,'x2');
    const mask=maskFor(state,r.goal);
    const expected=[8,9,10,11,4,5,6,7,0,1,2,3].map(i=>mask&&!mask[i]?'a':'wruyov'[state[i]]).join('');
    assert.equal(tiles(r.id),expected,r.id);
  }
});
