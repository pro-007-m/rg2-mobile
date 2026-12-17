import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildCatalog,ordered} from '../data/pocket/syllabus.mjs';
import {exercises} from '../data/pocket/beginner.mjs';
import {turn,home,checkGoal} from '../data/pocket/engine.mjs';

const load=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
const records=[...load('pocket/advanced'),...load('pocket/basics')];
test('All 158 exercises are reachable from the new menu and agree with the static catalog',()=>{
  const phases=buildCatalog(records);
  const catalog=load('catalog').phases.filter(p=>p.pocket);
  assert.equal(catalog.length,14);
  for(const phase of phases)assert.deepEqual(catalog.find(p=>p.id===phase.id),phase);
  const byId=new Map(catalog.map(p=>[p.id,p]));
  const reached=new Set(),items=new Set();
  function visit(id){
    const p=byId.get(id);
    assert.ok(p,id);
    if(reached.has(id))return;
    reached.add(id);
    for(const entry of ordered(p)){
      assert(!items.has(entry.id));items.add(entry.id);
      if(entry.kind==='submenu')visit(entry.target_phase);
    }
  }
  visit('MAIN_2X2');
  assert.equal(reached.size,14);
  assert.equal(records.length,158);
  for(const row of records)assert(items.has(row.id),row.id);
  assert.deepEqual(ordered(byId.get('MAIN_2X2')).map(x=>x.index),[5,0,1,2,3,6,4,7]);
  assert.deepEqual(ordered(byId.get('BEGIN_2X2')).map(x=>x.index),[0,2,1]);
});
test('Beginner walkthroughs start at the promised sticker and preserve their stated goals',()=>{
  for(const [index,count] of [[0,3],[2,7],[1,2]]){
    const {rows,goal}=exercises('BEGIN_2X2-'+index,records);
    assert.equal(rows.length,count);
    for(const [i,row] of rows.entries()){
      const start=turn(home,row.setup);
      if(!index)assert.equal(start[[4,9,3][i]],0,row.title);
      assert(!checkGoal(start,goal),row.title);
      assert.equal(row.moves,row.steps.join(' '));
      assert(checkGoal(turn(start,row.moves),goal),row.title);
    }
  }
});
