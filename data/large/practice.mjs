import {applyAlg} from '../puzzles/core.mjs';
export function practice(kit,host,ctx){
  const {size,lessons,caseSetup,start,masked,bindTimer,readStudy,writeStudy}=kit;
  const dimension=`${size}×${size}`;
  const {signal,hub,player,icon,esc,topics,virtual}=ctx;
  let mode='quiz',filter='parity',round,view,timer;
  const pool=lessons.flatMap(l=>l.cases.map((c,i)=>({l,c,i,key:l.id+'-'+i})));
  const $=s=>host.querySelector(s);
  function show(again=true){
    timer?.destroy();view?.destroy();
    const available=pool.filter(x=>filter==='all'||x.l.group===filter);
    if(again||!round){
      const bag=available.length>1?available.filter(v=>v!==round):available;
      round=bag[Math.floor(Math.random()*bag.length)];
    }
    const {l,c,i,key}=round,setup=caseSetup(c),data=readStudy(key),score=readStudy('score.'+filter);
    const variant=data.personal&&data.choice===c.algorithms.length?data.personal:{alg:c.algorithms[data.choice]||c.algorithms[0],grip:''};
    const quiz=mode==='quiz',position=[setup,quiz?'':variant.grip].filter(Boolean).join(' ');
    host.innerHTML=`<button class="back-link" data-up>${icon('back')} Кубик ${dimension}</button>
    <header class="fc-heading"><div class="eyebrow">Практика · ${dimension}</div><h1>Тренировки</h1></header>
    <div class="fc-actions fc-case"><button data-mode="quiz" aria-pressed="${quiz}">Распознавание</button><button data-mode="time" aria-pressed="${!quiz}">На время</button>
      <select aria-label="Раздел тренировки">${[['all','Все разделы'],...topics.filter(([g])=>pool.some(x=>x.l.group===g))].filter(([g])=>!quiz||g==='all'||pool.filter(x=>x.l.group===g).length>1).map(([v,n])=>`<option value="${v}" ${v===filter?'selected':''}>${n}</option>`).join('')}</select></div>
    <div class="fc-pair"><section class="fc-page"><div data-player></div></section>
    <section class="fc-page fc-drill">${quiz?`<h2>Какой случай показан?</h2>${kit.recognition?.(l,c)||''}<p data-score>Верно · ${score.hits||0} из ${score.total||0}</p><div data-answers></div>`:
    `<h2>${esc(c.title)}</h2><small>Смоделировать</small><code>${esc(position||'Собранный куб')}</code><div data-timer></div>`}
    <div data-answer ${quiz?'hidden':''}><p>${esc(c.recognize)}</p><code>${esc(quiz?c.algorithms[0]:variant.alg)}</code></div>
    <div class="fc-actions"><button data-more class="fc-primary">Следующий случай</button><button data-lesson>В урок</button><button data-virtual>На кубе</button></div>
    </section></div>`;
    $('[data-up]').onclick=hub;
    $('[data-lesson]').onclick=()=>ctx.navigate({type:'item',id:l.id,source:'case-'+i});
    for(const b of host.querySelectorAll('[data-mode]'))b.onclick=()=>{
      mode=b.dataset.mode;if(mode==='quiz'&&available.length<2){filter='parity';show();}else show(false);
    };
    $('select').onchange=e=>{filter=e.target.value;show();};
    $('[data-more]').onclick=()=>show();$('[data-virtual]').onclick=()=>virtual(position);
    const mask=!quiz&&variant.grip&&c.mask&&c.mask!=='all'
      ?Array.from(applyAlg(masked(start(setup),c.mask),size,variant.grip),v=>v!==6):c.mask;
    const draw=alg=>{view?.destroy();view=player($('[data-player]'),{state:start(position),mask,algorithm:alg,signal});};
    draw(quiz?'':variant.alg);
    if(!quiz){timer=bindTimer($('[data-timer]'),key,variant,signal);return;}
    const visible=item=>masked(start(caseSetup(item)),item.mask).join('');
    const shown=visible(c);
    const answers=[c.title],bag=available.filter(x=>x.c!==c);
    while(answers.length<4&&bag.length){
      const other=bag.splice(Math.floor(Math.random()*bag.length),1)[0].c,title=other.title;
      if(!answers.includes(title)&&visible(other)!==shown)answers.splice(Math.floor(Math.random()*(answers.length+1)),0,title);
    }
    for(const title of answers){
      const b=document.createElement('button');b.textContent=title;
      b.onclick=()=>{
        for(const v of $('[data-answers]').children){
          v.disabled=true;if(v.textContent===c.title)v.className='fc-primary';
        }
        score.total=(score.total||0)+1;score.hits=(score.hits||0)+Number(title===c.title);
        writeStudy('score.'+filter,score);
        $('[data-score]').textContent=(title===c.title?'Верно! ':'Ответ · '+c.title+'. ')+score.hits+' из '+score.total;
        $('[data-answer]').hidden=false;draw(c.algorithms[0]);
      };
      $('[data-answers]').append(b);
    }
  }
  show();
}
