import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { SOLVED, applyAlg, applyMove, invertAlg, validate, isF2L, isOLL, CORNER_FACELETS, EDGE_FACELETS } from '../data/solver/core.mjs';
import { compileCatalog, moveMetrics } from '../data/solver/catalog.mjs';
import { snowflakeState, snowflakeChoices } from '../data/lessons/snowflake-case.mjs';
import { mount } from '../data/lessons/snowflake.mjs';
import { preparation, lessonPlans } from '../data/lessons/oll.mjs';

const data = JSON.parse(readFileSync(new URL('../data/solver/algorithm-data.json', import.meta.url), 'utf8'));
const plans = snowflakeChoices(data);

test('OLL 20 uses one valid X, direct solver choices and the least execution cost', () => {
  const start = snowflakeState();
  assert.ok(validate(start).valid && isF2L(start) && !isOLL(start));
  assert.deepEqual([...start.slice(0, 9)].map(c=>c===3), [true,false,true,false,true,false,true,false,true]);
  assert.deepEqual([start[4], start[22], start[13]], [3,5,1]);
  const catalog = compileCatalog({ records: data.records.filter(record=>record.family==='OLL') });
  const direct = catalog.records.filter(({moves})=>!moveMetrics(moves).rotations && !/^U/.test(moves[0]) && isOLL(applyAlg(start,moves)));
  assert.equal(plans[0].score, Math.min(...direct.map(record=>moveMetrics(record.moves).score)));
  assert.deepEqual(plans.map(plan=>plan.moves.length),[10,11,16]);
  assert.equal(new Set(plans.map(plan=>plan.id)).size,3);
  assert.equal(plans[2].moves.join(' '), ("M' U ".repeat(4)+'M U '.repeat(4)).trim());
  for (const plan of plans) {
    assert.ok(direct.some(record=>record.id===plan.id));
    assert.deepEqual(plan.frames[0],start);
    assert.ok(isOLL(plan.frames.at(-1)));
    for (let i=0;i<plan.moves.length;i++) {
      assert.deepEqual(applyAlg(plan.frames[i+1],invertAlg([plan.moves[i]])),plan.frames[i]);
    }
  }
});

function permutations(values) {
  return values.length ? values.flatMap(x=>permutations(values.filter(y=>y!==x)).map(rest=>[x,...rest])) : [[]];
}

test('All 288 legal permutations of Snowflake work from all four sides without setup', () => {
  const indices = permutations([0,1,2,3]);
  const reference = applyAlg(SOLVED,'x2');
  let valid = 0;
  for (const cp of indices) for (const ep of indices) {
    const cube = reference.slice();
    for (let i=0;i<4;i++) {
      CORNER_FACELETS[i].forEach((facelet,j)=>cube[facelet]=reference[CORNER_FACELETS[cp[i]][j]]);
      EDGE_FACELETS[i].forEach((facelet,j)=>cube[facelet]=reference[EDGE_FACELETS[ep[i]][1-j]]);
    }
    if (!validate(cube).valid) continue;
    valid++;
    for (const y of ['', 'y', 'y2', "y'"]) {
      const start = applyAlg(cube,y);
      assert.ok(isF2L(start) && !isOLL(start));
      for (const plan of plans) assert.ok(isOLL(applyAlg(start,plan.moves)),plan.key);
    }
  }
  assert.equal(valid,288);
});

test('Switch, pause, jump, undo, repeat and leave during playback', async t => {
  const dom = new JSDOM('<div class="snowflake-preview"><div class="article-heading"><div></div></div><button class="oll-practice"></button><article></article></div>',{pretendToBeVisual:true});
  const {document,AbortController} = dom.window;
  const controller = new AbortController();
  t.after(()=>{controller.abort(); dom.window.close();});
  const lesson=JSON.parse(readFileSync(new URL('../data/lessons/oll.json',import.meta.url)))[19];
  const setup=preparation(lesson),initial=setup.frames.at(-1),plans=lessonPlans(lesson);
  const host=document.querySelector('article');
  const get=selector=>host.querySelector(selector);
  const click=name=>get(`[data-action="${name}"]`).click();
  const select=key=>get(`[data-plan="${key}"]`).click();
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  let state,disposed=false,camera=0,job;
  const errors=[];
  await mount(host,{
    icon:()=>'',toast:error=>errors.push(error),signal:controller.signal,lesson,
    renderCube(target) {
      target.append(document.createElement('canvas'));
      return {
        setEditable(value){assert.equal(value,false);},
        setState(frame){state=frame;},
        resetCamera(){camera++;},
        dispose(){disposed=true;},
        animateMove(token,{signal,duration}) {
          return new Promise((resolve,reject)=>{
            job={token,signal,duration,resolve};
            signal.addEventListener('abort',()=>reject(new Error('abort')),{once:true});
          });
        }
      };
    }
  });
  async function completeMove() {
    const expected=applyMove(state,job.token);
    job.resolve(); await tick();
    assert.deepEqual(state,expected);
  }
  assert.deepEqual(state,initial);
  assert.equal(get('[aria-pressed=true]').dataset.plan,'balance');
  click('setup');
  assert.deepEqual(state,setup.frames[0]);
  for(const token of setup.moves){
    assert.equal(job.token,token);
    await completeMove();
  }
  assert.deepEqual(state,initial);
  assert.match(get('.sf-cue').textContent,/любой вариант/);
  click('setup');
  assert.deepEqual(state,initial);
  click('play');
  assert.equal(job.token,'S');
  const first=job;
  select('memory');
  assert.ok(first.signal.aborted);
  await tick();
  assert.deepEqual(state,initial);
  assert.equal(get('.sf-copy').dataset.copyAlgorithm,plans[2].moves.join(' '));
  assert.equal(get('.oll-setup [data-copy-algorithm]').dataset.copyAlgorithm,setup.moves.join(' '));
  get('select').value='2';
  click('play');
  assert.equal(job.duration,340);
  await completeMove();
  click('play');
  assert.ok(job.signal.aborted);
  assert.deepEqual(state,plans[2].frames[1]);
  click('previous');
  assert.equal(job.token,'M');
  await completeMove();
  assert.deepEqual(state,initial);
  click('next'); await completeMove();
  select('speed');
  get('[data-jump="7"]').click();
  assert.equal(job.token,'M2');
  await completeMove();
  assert.deepEqual(state,plans[0].frames[7]);
  click('restart');
  assert.deepEqual(state,initial);
  for (const plan of plans) {
    select(plan.key);
    click('play');
    for (const move of plan.moves) {
      assert.equal(job.token,move);
      await completeMove();
    }
    assert.ok(isOLL(state));
    assert.equal(get('progress').value,1);
    assert.match(get('.sf-play').textContent,/Повторить/);
  }
  click('play');
  assert.deepEqual(state,initial);
  click('view');
  assert.ok(camera>3);
  controller.abort();
  await tick();
  assert.ok(disposed && job.signal.aborted);
  assert.deepEqual(errors,[]);
});
