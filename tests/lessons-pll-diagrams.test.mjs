import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {SOLVED, applyAlg, invertAlg, isSolved} from '../data/solver/core.mjs';
import {pllDiagram,pllPattern,indexPLL} from '../data/lessons/pll.mjs';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const base=applyAlg(SOLVED,'x2');
const labels=Uint8Array.from({length:54},(_,i)=>i);
const colors=['#ffffff','#f52a32','#00cb62','#ffe600','#ff7900','#1767ed'];

test('PLL diagram for a T permutation has the two correct exchanges and correctly oriented strips',()=>{
  const state=applyAlg(base,"R U R' U' R' F R2 U' R' U' R U R' F'");
  const p=pllPattern(state);
  assert.deepEqual(p.arrows,[{from:8,to:2,both:true,kind:'corner'},{from:5,to:3,both:true,kind:'edge'}]);
  const dom=new JSDOM(pllDiagram(p),{contentType:'image/svg+xml'});
  const doc=dom.window.document;
  assert.equal(doc.querySelectorAll('g[data-piece] path[transform]').length,4);
  for(let i=0;i<3;i++){
    const t=13.5+34*i;
    for(const [x,y,index] of [[t,117,18+i],[117,t,11-i],[t,1,47-i],[1,t,36+i]]){
      assert.equal(doc.querySelector(`rect[x="${x}"][y="${y}"]`).getAttribute('fill'),colors[state[index]]);
    }
  }
  dom.window.close();
  assert.throws(()=>pllPattern(applyAlg(base,'R')),/PLL/);
});

test('21 PLL lesson IDs and alternate names survive catalog indexing',()=>{
  const catalog=read('catalog.json'),phase=catalog.phases.find(p=>p.id==='PLL');
  const original=phase.items.slice();
  const list=read('lessons/pll.json');
  indexPLL(catalog,list);
  assert.equal(phase.items.length,21);
  for(const [i,item] of phase.items.entries()){
    const before=original[i];
    assert.equal(item.index,before.index);
    assert.equal(item.id,before.id);
    assert.ok(item.html.includes(before.title));
    assert.ok(item.title.includes(item.lesson.code+'-Perm'));
    assert.equal(item.lesson.number,i+1);
    assert.equal(item.lesson.family,'PLL');
    assert.ok(item.lesson.pattern.description.length>0);
    for(const choice of item.lesson.choices)assert.ok(item.html.includes(choice.formula));
  }
});

test('Every PLL arrow matches the physical sticker destination for 21 cases, four grips and 3 solutions',()=>{
  for(const lesson of read('lessons/pll.json'))for(const y of ['','y','y2',"y'"]){
    const state=applyAlg(applyAlg(base,lesson.setup),y);
    const p=pllPattern(state),svg=pllDiagram(p);
    assert.doesNotMatch(svg,/NaN|undefined|Infinity/);
    if(lesson.code==='Z'){
      const neighbor=state[19]===state[13]?'правым':'левым';
      assert.ok(p.description.includes('Переднее ребро меняется с '+neighbor));
    }
    const arcs=new Map();
    for(const {from,to,both,kind} of p.arrows){
      assert.equal(kind,from%2?'edge':'corner');
      assert.equal(to%2,from%2);
      assert.notEqual(from,to);
      assert.ok(!arcs.has(from));
      arcs.set(from,to);
      if(both){assert.ok(!arcs.has(to));arcs.set(to,from);}
    }
    assert.equal((svg.match(/<path transform=/g)||[]).length,arcs.size);
    for(const {formula} of lesson.choices){
      const moves=[...invertAlg(y),...formula.split(' '),...(y?[y]:[])];
      assert.ok(isSolved(applyAlg(state,moves)),lesson.code+' '+formula);
      const permutation=applyAlg(labels,moves);
      for(let i=0;i<9;i++){
        const target=permutation.indexOf(i);
        assert.equal(arcs.get(i)??i,target,lesson.code+' '+formula+' y='+y+' from '+i);
      }
    }
  }
});
