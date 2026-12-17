import {mountPlayer} from './player.mjs';

export function mountSolution(host,{rows,moves},{signal,esc}){
  const $=selector=>host.querySelector(selector);
  let player;
  host.innerHTML=`<div class="pk-layout"><div class="pk-panel pk-left" data-player></div><div class="pk-panel pk-stack">
    <h2>Порядок сборки</h2>
    ${rows.map((r,i)=>`<div><button class="pk-step" data-stage="${i}"><strong>${i+1} · ${esc(r.title)}</strong><code>${esc(r.moves.join(' '))}</code></button>
      ${r.lessonId?`<button class="pk-btn pk-back" data-open-item="${esc(r.lessonId)}">Открыть урок →</button>`:''}</div>`).join('')}
    <div class="pk-bar"><button class="pk-btn pk-primary" data-all>Все ходы</button><button class="pk-btn" data-copy-algorithm="${esc(moves.join(' '))}">Копировать решение</button></div>
    <p>Нажмите на этап, чтобы увидеть исходное положение и разобрать только его. Первый показ начинается с перемешанного куба.</p>
  </div></div>`;
  function show(i=-1){
    player?.destroy();
    host.querySelectorAll('[data-stage]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.stage===i)));
    player=mountPlayer($('[data-player]'),{state:rows[i]?.start||rows[0].start,moves:(rows[i]?.moves||moves).join(' '),signal});
  }
  host.querySelectorAll('[data-stage]').forEach(b=>b.onclick=()=>show(+b.dataset.stage));
  $('[data-all]').onclick=()=>show();show();
  return {seek:i=>player.seek(i),get index(){return player.index;},destroy:()=>player?.destroy()};
}
