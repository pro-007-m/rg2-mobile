// Choose the puzzle before importing either solving engine or creating a WebGL context.
export async function mount(host,ctx){
  const {size,icon,esc,signal,navigate}=ctx;
  if(!size){
    const cards=[
      [2,'MAIN_2X2','Камера, раскраска или скрамбл','Начальный метод, LBL, Ortega, CLL и EG'],
      [3,'MAIN3X3','Камера или раскраска','CFOP с поддержкой COLL'],
      [4,'BEGIN_4X4','Раскраска или скрамбл','Редукция, Яу и Hoya'],
      [5,'BEGIN_5X5','Раскраска или скрамбл','Редукция, Яу 5 и Hoya']
    ];
    host.innerHTML=`<section class="tf-chooser" aria-labelledby="tf-solver-title">
      <div class="tf-solve-intro"><div class="eyebrow">Решатель</div><h1 id="tf-solver-title">Какой кубик решаем?</h1>
      <p>Выбери размер, затем укажи, как перемешан кубик.</p></div>
      <div class="tf-choices">${cards.map(([n,art,input,methods])=>`
        <button type="button" class="tf-pick" data-solve-size="${n}">
          <span class="tf-pick-art"><img alt="" src="${esc(window.TwistForgeArt.cover(art))}"></span>
          <span class="tf-pick-info"><strong>${n}×${n}</strong><b>${input}</b>
          <span>${methods}</span></span><span class="tf-pick-go">Выбрать ${n}×${n} ${icon('arrow')}</span>
        </button>`).join('')}</div>
    </section>`;
    for(const button of host.querySelectorAll('[data-solve-size]')){
      button.onclick=()=>navigate({type:'tool',id:'solver',size:Number(button.dataset.solveSize)});
    }
    return;
  }
  const swap=document.createElement('button');
  swap.type='button';
  swap.className='tf-solve-switch';
  swap.innerHTML=icon('back')+' Выбрать другой кубик';
  swap.onclick=()=>navigate({type:'tool',id:'solver'});
  host.before(swap);
  signal.addEventListener('abort',()=>swap.remove(),{once:true});
  if(size===4||size===5){
    const [{mount:solve},{player}]=await (size===5
      ?Promise.all([import('../five/solver.mjs'),import('../five/player.mjs')])
      :Promise.all([import('../four/solver.mjs'),import('../four/player.mjs')]));
    if(signal.aborted)return;
    const dispose=await solve(host,{...ctx,player,method:ctx.source||'reduction',crossColor:0,
      back:()=>navigate({type:'tool',id:'solver'}),
      virtual:scramble=>navigate({type:'tool',id:'virtual-puzzles',kind:'cube',size,source:size===5?'five':'four',scramble})});
    if(typeof dispose==='function'){if(signal.aborted)dispose();else signal.addEventListener('abort',dispose,{once:true});}
    return;
  }
  if(size===3){
    const cfop=await import('./tool.mjs');
    if(signal.aborted)return;
    const dispose=cfop.mount(host);
    signal.addEventListener('abort',dispose,{once:true});
    return;
  }
  const pocket=await import('../pocket/solver.mjs');
  if(!signal.aborted)await pocket.mountSolver(host,ctx);
}
