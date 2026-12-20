// Each course keeps its own choices, personal algorithms and physical timings.
export function studyFor(prefix){
  function readStudy(key){
    try{return JSON.parse(localStorage.getItem(prefix+key))||{};}catch{return {};}
  }
  function writeStudy(key,value){
    localStorage.setItem(prefix+key,JSON.stringify(value));
  }
  const time=s=>(s/1000).toFixed(2).replace('.',',')+' с';
  function bindTimer(host,key,variant,signal){
    const ac=new AbortController();
    const id=[variant.grip||'',variant.alg].join('|');
    let started=null,raf;
    host.innerHTML=`<p>Нажмите на таймер или пробел, чтобы начать и остановить замер на своём кубе.</p>
      <button class="fc-time">Старт</button><div class="fc-results"></div>
      <button class="fc-undo">Убрать последний замер</button>`;
    const btn=host.querySelector('.fc-time'),undo=host.querySelector('.fc-undo'),stats=host.querySelector('.fc-results');
    function update(){
      const a=readStudy(key).times?.[id]||[],n=a.length;
      undo.hidden=!n;
      stats.textContent=n?`Попыток · ${n}   /   Лучшее · ${time(Math.min(...a))}   /   Среднее · ${time(a.reduce((p,q)=>p+q,0)/n)}`:'Здесь появятся результаты для этого варианта.';
    }
    function record(ms){
      const data=readStudy(key);data.times??={};const a=data.times[id]??=[];
      if(ms===null)a.pop();else a.push(ms);
      data.times[id]=a.slice(-100);writeStudy(key,data);update();
    }
    const frame=()=>{btn.textContent=time(performance.now()-started);raf=requestAnimationFrame(frame);};
    function press(){
      if(started===null){started=performance.now();undo.disabled=true;frame();}
      else{
        const ms=performance.now()-started;cancelAnimationFrame(raf);
        btn.textContent=time(ms);started=null;record(ms);undo.disabled=false;
      }
    }
    btn.onclick=press;undo.onclick=()=>{record(null);btn.textContent='Старт';};
    window.addEventListener('keydown',e=>{
      if(e.code!=='Space'||e.target.closest?.('input,textarea,select,[contenteditable]')||e.ctrlKey||e.altKey||e.metaKey)return;
      e.preventDefault();if(!e.repeat)press();
    },{signal:ac.signal});
    function destroy(){cancelAnimationFrame(raf);ac.abort();signal.removeEventListener('abort',destroy);}
    signal.addEventListener('abort',destroy,{once:true});update();
    return {destroy};
  }
  return {bindTimer,readStudy,writeStudy};
}
