(() => {
  'use strict';
  const {stages, intro, videos, cross}=window.TwistForgeCFOP;
  const ids=['MAIN3X3-3','MAIN3X3-4'];
  const name='КФОП (CFOP)';
  const destinations=['CROSS','F2L_CASES','OLL','PLL','COLL_CASES','ROUX'];
  const practice=['Cross · Уроки креста','41 случай F2L','57 случаев OLL','21 случай PLL','40 случаев COLL','Уроки Roux'];
  const sections=[...stages,{
    id:'G2F-6',code:'COLL',title:'Углы последнего слоя',
    goal:'После F2L проверьте верхнюю грань. Если уже виден жёлтый крест, можно за один алгоритм развернуть и расставить все четыре угла.',
    steps:['Найдите жёлтые наклейки углов. По их положению выберите группу схем.',
      'Сравните цвета углов на боковых гранях со схемой. Боковые цвета рёбер при выборе алгоритма не учитываются.',
      'Выполните формулу. При необходимости поверните верхний слой, чтобы углы совпали с боковыми центрами.'],
    check:'Верхняя грань жёлтая, все углы на своих местах, первые два слоя сохранены. Если остались несобранные рёбра, выберите перестановку Ua, Ub, H или Z в PLL.',
    tip:'Если жёлтый крест ещё не собран, используйте обычный этап OLL.'
  },{
    id:'G2F-7',code:'Roux',title:'Сборка блоками',
    goal:'В методе Жиля Ру сборку начинают с двух блоков 1×2×3. Средний вертикальный слой между ними остаётся свободным для работы с рёбрами.',
    steps:['Соберите блок в двух нижних рядах левой грани. Постройте такой же блок справа, сохранив левый.',
      'На этапе CMLL разверните и расставьте четыре верхних угла. Положение оставшихся рёбер пока не важно.',
      'На этапе LSE ориентируйте шесть рёбер, установите верхнее левое и верхнее правое, затем расставьте последние четыре ребра.'],
    check:'Оба блока и углы сохранены. Цвета всех рёбер и центров совпадают с цветами своих граней.',
    tip:'Roux можно изучать с первого блока. Предварительно собирать крест CFOP не требуется.'
  }];
  const byId=(phase,id)=>{
    const item=phase.items.find(item=>item.id===id);
    if(!item)throw Error('Не найден урок '+id);
    return item;
  };

  // Keep the original article IDs and indices for bookmarks, review notes and rg2://pager.
  // Only reachable items belong in the 3×3 course and its search results.
  function prepare(catalog){
    const phases=new Map(catalog.phases.map(p=>[p.id,p]));
    const main=phases.get('MAIN3X3'), guide=phases.get('G2F');
    const archived=new Map(), hidden=new Set();
    function reachable(root){
      const seen=new Set(),pending=[root];
      while(pending.length){
        const id=pending.pop();
        if(seen.has(id))continue;
        seen.add(id);
        for(const child of phases.get(id)?.items||[])if(child.target_phase)pending.push(child.target_phase);
      }
      return seen;
    }
    const before=reachable(main.id);
    function select(phase,visible){
      const removed=phase.items.filter(item=>!visible.includes(item.id));
      for(const item of removed)hidden.add(item.id);
      archived.set(phase.id,removed);
      phase.items=visible.map(id=>byId(phase,id));
    }
    const overview=byId(guide,'G2F-0');
    Object.assign(overview,{title:name,html:intro,kind:'submenu',target_phase:'G2F'});
    select(main,ids);
    Object.assign(main.items[0],{title:name,html:intro,kind:'submenu'});
    select(guide,sections.map(stage=>stage.id));
    guide.title=name;
    sections.forEach(({code,title,goal,steps,check},i)=>{
      const target=phases.get(destinations[i]);
      const label=code+' · '+title;
      target.title=label;
      Object.assign(guide.items[i],{title:label,target_phase:target.id,html:[goal,...steps,check].join(' '),kind:'submenu'});
    });
    cross.forEach((article,i)=>Object.assign(byId(phases.get('CROSS'),'CROSS-'+i),article,{cfopText:true}));
    window.TwistForgeRoux.forEach((article,i)=>Object.assign(byId(phases.get('ROUX'),'ROUX-'+i),article,{cfopText:true}));
    for(const category of catalog.categories)for(const id of reachable(category.target_phase))before.delete(id);
    for(const id of before)for(const item of phases.get(id)?.items||[])hidden.add(item.id);
    return {archived,hidden};
  }

  function render({esc,icon,normalizeInternalLink,favorites}){
    const cards=sections.map(({id,code,title,goal,steps,check,tip},i)=>{
      const saved=favorites.has(id);
      return `<section class="cfop-stage" aria-labelledby="cfop-${code}">
        <header><span class="cfop-number">${i<4?'0'+(i+1):icon('cube')}</span><h2 id="cfop-${code}">${code} <span>${esc(title)}</span></h2>
          <button type="button" class="icon-button" data-favorite="${id}" aria-label="${saved?'Убрать из избранного':'В избранное'} · ${code}" aria-pressed="${saved}">${icon(saved?'check':'star')}</button></header>
        <p><strong>Цель.</strong> ${esc(goal)}</p>
        <details><summary>Как выполнить ${code}</summary><ol>${steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
        <p>${esc(tip)}</p></details>
        <p class="cfop-check"><strong>Проверка</strong>${esc(check)}</p>
        <button type="button" class="action-button" data-open-item="${id}">${practice[i]} ${icon('arrow')}</button>
      </section>`;
    });
    const links=videos.map(({href,title})=>{
      const url=normalizeInternalLink(href)?.external;
      return url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)} ${icon('arrow')}</a>`:'';
    });
    return `<div class="cfop-course"><header><div class="eyebrow">Кубик 3×3 · 4 этапа</div><h1 class="page-title">${name}</h1>
      <p>${esc(intro)}</p></header><div class="cfop-steps">${cards.slice(0,4).join('')}</div>
      <h2>Дополнительно</h2><div class="cfop-steps">${cards.slice(4).join('')}</div>
      <footer><span>Видео к уроку</span>${links.join('')}</footer></div>`;
  }
  function navigation(id,esc,icon){
    const i=destinations.indexOf(id);
    if(i===-1)return '';
    const button=(to,text,arrow)=>`<button class="action-button" type="button" data-route="${esc(JSON.stringify({type:'phase',id:to}))}">${arrow==='back'?icon('back'):''}${esc(text)}${arrow==='next'?icon('arrow'):''}</button>`;
    const next=i<3?button(destinations[i+1],'Далее · '+stages[i+1].code,'next'):'';
    return `<nav class="cfop-navigation" aria-label="Этапы сборки">${button('G2F','К гайду CFOP','back')}${next}</nav>`;
  }
  window.TwistForgeCourse={prepare,render,navigation};
})();
