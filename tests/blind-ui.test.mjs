import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import {BLIND_ALGORITHMS} from '../data/blind/core.mjs';
import {mount} from '../data/blind/tool.mjs';
import {applyMove,SOLVED} from '../data/solver/core.mjs';

const trainerData=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url)));
const setupScramble=BLIND_ALGORITHMS.west.join(' ');
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));

function fixture({initialScramble=setupScramble,storage,webgl=true}={}){
  const dom=new JSDOM('<main></main>',{url:'https://twistforge.test'});
  const {window}=dom,{document}=window;
  window.matchMedia=()=>({matches:true});
  if(storage)for(const [key,value] of Object.entries(storage))window.localStorage.setItem(key,JSON.stringify(value));
  const container=document.querySelector('main'),animations=[],opened=[],copies=[];
  let state,markers,disposed=false;
  Object.defineProperty(window.navigator,'clipboard',{value:{async writeText(text){copies.push(text);}}});
  const unmount=mount(container,{
    trainerData,initialScramble,openItem:id=>opened.push(id),
    createRenderer:canvasHost=>{
      if(!webgl)throw new Error('No WebGL');
      canvasHost.append(document.createElement('canvas'));
      return {
        setState(value){state=[...value];},
        setHighlights(value){markers=value;},
        animateMove:async token=>{animations.push(token);},
        dispose(){disposed=true;},
      };
    },
  });
  const $=selector=>container.querySelector(selector);
  const click=name=>$(`[data-action="${name}"]`).click();
  const submit=name=>$(`[data-form="${name}"]`).dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  return {window,container,$,click,submit,unmount,animations,opened,copies,ready:container.blindTool.ready,
    debug:()=>container.blindTool.debug(), get state(){return state;},get markers(){return markers;},get disposed(){return disposed;},
    close(){unmount();window.close();},
  };
}

test('odd edge and corner blocks have separate last letters, a single literal equator, synchronized moves and lesson links',async()=>{
  const app=fixture();
  try{
    assert.equal(await app.ready,true);
    assert.equal(app.$('h1').textContent,'Блайнд 3×3');
    assert.equal(app.$('[data-kind=edge] .blind-pairs').textContent,'Г');
    assert.equal(app.$('[data-kind=corner] .blind-pairs').textContent,'ВБВ');
    assert.equal(app.$('.blind-equator').textContent,'экватор');
    assert.equal(app.container.querySelectorAll('.blind-single').length,2);
    const first=app.debug().result.edges[0];
    assert.deepEqual(app.markers,[{index:first.buffer,role:'buffer'},{index:first.target,role:'target'}]);
    app.click('next');await tick();
    assert.equal(app.debug().moveIndex,1);
    assert.deepEqual(app.animations,[first.moves[0]]);
    assert.deepEqual(app.state,[...applyMove(first.before,first.moves[0])]);
    assert.deepEqual(app.markers,[]);
    app.click('back');
    assert.deepEqual(app.state,[...first.before]);
    assert.equal(app.markers.length,2);
    app.$('.blind-equator').click();
    assert.equal(app.debug().stepIndex,1);
    assert.equal(app.$('.blind-shot h3').textContent,'экватор');
    app.$('[data-lesson]').click();
    assert.deepEqual(app.opened,['BLIND-18']);
    app.click('play');await tick();await tick();
    assert.equal(app.$('[data-part=progress]').textContent,'Куб собран');
    assert.deepEqual(app.state,[...SOLVED]);
  }finally{app.close();}
  assert.equal(app.disposed,true);
});

test('training renders no answer or marked stickers until reveal, adds one letter and can hide all again',async()=>{
  const app=fixture({storage:{'rg2.blind.training.v1':true}});
  try{
    await app.ready;
    assert.equal(app.debug().visible,0);
    assert.equal(app.$('.blind-letter'),null);
    assert.equal(app.$('.blind-equator'),null);
    assert.equal(app.$('[data-part=playback]').hidden,true);
    assert.deepEqual(app.markers,[]);
    app.click('reveal-one');
    assert.equal(app.container.querySelectorAll('.blind-letter').length,1);
    assert.equal(app.$('[data-kind=corner]'),null);
    assert.equal(app.$('[data-part=copy-result]').hidden,true);
    app.click('reveal-all');
    assert.equal(app.container.querySelectorAll('.blind-letter').length,4);
    assert.equal(app.$('[data-part=copy-result]').hidden,false);
    app.click('conceal');
    assert.equal(app.debug().visible,0);
    assert.equal(app.$('.blind-letter'),null);
  }finally{app.close();}
});

test('the image pair opens its letters, supports persistent local words and validates a transfer before writing',async()=>{
  const app=fixture();
  try{
    await app.ready;
    app.$('[data-tab=images]').click();app.$('[data-image="ВБ"]').click();
    assert.match(app.$('.blind-image-detail strong').textContent,/^ВБ — /);
    app.$('[data-edit-pair="ВБ"]').click();
    assert.equal(app.$('[data-field=pair]').value,'ВБ');
    app.$('[data-field=word]').value='вбивает';app.submit('word');
    assert.equal(app.$('[data-image="ВБ"]').textContent,'вбивает');
    assert.deepEqual(JSON.parse(app.window.localStorage.getItem('rg2.blind.words.v1')),{ВБ:'вбивает'});
    app.click('export-words');await tick();
    assert.deepEqual(JSON.parse(app.copies.at(-1)),{format:'twistforge-blind-words',version:1,words:{ВБ:'вбивает'}});
    app.$('[data-field=dictionary]').value=JSON.stringify({format:'twistforge-blind-words',version:1,words:{КР:'крокодил',ЭК:'экватор'}});
    app.click('import-words');
    assert.deepEqual(app.debug().overrides,{ВБ:'вбивает'});
    app.$('[data-field=dictionary]').value=JSON.stringify({format:'twistforge-blind-words',version:1,words:{КР:'крокодил'}});
    app.click('import-words');
    assert.deepEqual(app.debug().overrides,{ВБ:'вбивает',КР:'крокодил'});
  }finally{app.close();}
});

test('a WebGL failure leaves the net and corrected center orientation usable, invalid inputs clear the answer',async()=>{
  const app=fixture({webgl:false,initialScramble:'R u'});
  try{
    assert.equal(await app.ready,false);
    assert.equal(app.$('[data-part=net]').hidden,false);
    assert.equal(app.$('[data-part=orientation]').hidden,false);
    const initial=app.debug().result.initial;
    app.click('orientation');await tick();
    assert.deepEqual(app.debug().visualState,[...initial]);
    assert.equal(app.$('[data-part=net]').querySelectorAll('[data-marker=buffer]').length,1);
    app.$('[data-field=scramble]').value='X3 ???';app.submit('scramble');
    assert.equal(app.$('[data-part=error]').hidden,false);
    assert.equal(app.$('.blind-letter'),null);
  }finally{app.close();}
});
