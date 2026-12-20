(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  let lessonsUI;
  const lessonFilters={F2L:-1,COLL:-1};
  const lessonGroup=lesson=>lesson.group??lesson.pattern.group;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = (name, cls = '') => `<svg class="${esc(cls)}" aria-hidden="true"><use href="#i-${esc(name)}"/></svg>`;
  const read = (key, fallback) => { try { const value=localStorage.getItem(key); return value === null ? fallback : JSON.parse(value); } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const APP_VERSION='1.14.0';
  const UPDATE_RELEASE_URL='https://github.com/pro-007-m/twistforge-mobile/releases/latest';
  const updateState={status:'idle',currentVersion:APP_VERSION};
  function refreshUpdateControls(){const label=$('#app-version');if(label)label.textContent='TwistForge · Android '+APP_VERSION;}
  function updateControls(){return window.RG2Platform?.updates?.() || `<section class="settings-block app-updates"><h2>Обновления</h2><p>TwistForge · Android ${APP_VERSION}</p><p>Обновляйте приложение через его магазин или установите новый APK поверх старого.</p><a class="app-release-link" href="${UPDATE_RELEASE_URL}" target="_blank" rel="noopener noreferrer">Открыть выпуски для Android</a></section>`;}
  const MODEL_IMAGE_KEY='rg2.model.image.v1';
  const MODEL_IMAGE_FIELDS={
    contrast:{label:'Контраст',min:70,max:150,step:1,default:100},
    saturation:{label:'Насыщенность',min:0,max:180,step:1,default:100},
    brightness:{label:'Яркость',min:70,max:130,step:1,default:100},
    gamma:{label:'Гамма',min:.7,max:1.3,step:.01,default:1},
    sharpness:{label:'Резкость',min:0,max:100,step:1,default:0},
    glow:{label:'Сила свечения',min:0,max:100,step:1,default:40}
  };
  const MODEL_IMAGE_DEFAULTS=Object.fromEntries(Object.entries(MODEL_IMAGE_FIELDS).map(([key,field])=>[key,field.default]));
  function normalizeModelImageSettings(value,base=MODEL_IMAGE_DEFAULTS) {
    const input=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
    return Object.fromEntries(Object.entries(MODEL_IMAGE_FIELDS).map(([key,field])=>{
      const candidate=Object.prototype.hasOwnProperty.call(input,key)?input[key]:base[key];
      const valid=typeof candidate==='number'&&Number.isFinite(candidate)?Math.min(field.max,Math.max(field.min,candidate)):base[key];
      return [key,key==='gamma'?Math.round(valid*100)/100:Math.round(valid)];
    }));
  }
  let modelImageSettings=normalizeModelImageSettings(read(MODEL_IMAGE_KEY,{}));
  write(MODEL_IMAGE_KEY,modelImageSettings);
  let catalog = null, trainerData = null, route = null, toolDisposer = null, toastTimer = null, searchTimer = null;
  let historyIndex = 0, historyMax = 0, nativeDark, searchIndex = [], bootError = null;
  let favorites = new Set(read('rg2.favorites', []));
  if(favorites.delete('BIG_CUBES-1'))favorites.add('BEGIN_5X5-8');
  let readerSize = read('rg2.readerSize', 'normal');
  let focusedAlgorithms = read('rg2.focusedAlgorithms', {});
  if (!focusedAlgorithms || typeof focusedAlgorithms !== 'object' || Array.isArray(focusedAlgorithms)) focusedAlgorithms = {};
  let preference; try { preference=localStorage.getItem('rg2.theme') || 'system'; } catch { preference='system'; }
  if (!['system','atelier','graphite'].includes(preference)) preference='system';
  let modelNeon=read('rg2.model.neon',false)===true;
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  const phases = new Map(), items = new Map(), parents = new Map(), categories = [], extraItems = [];
  let resolveReady; const ready = new Promise(resolve => {resolveReady=resolve;});
  const fallbackIcon = 'app-icon.png';
  const toolDefinitions = [
    {id:'timer', title:'Таймер', description:'Время сборок и результаты.'},
    {id:'scramble', title:'Генератор скрамблов', description:'Новая последовательность для перемешивания.'},
    {id:'pll', title:'PLL тренажер', description:'Распознавание PLL по сторонам кубика.'},
    {id:'alphabet', title:'Тренажер азбуки', description:'Буквы элементов для слепой сборки.'},
    {id:'blind-3x3', title:'Блайнд 3×3', description:'Разбери скрамбл по азбуке Чечнева, запомни образы и проверь шаги на 3D-кубе.'},
    {id:'solver', title:'Решатель', description:'Выбери кубик 2×2, 3×3, 4×4 или 5×5 и получи пошаговое решение на 3D-модели.'},
    {id:'virtual-puzzles', title:'Виртуальные головоломки', description:'Собирай кубы 2×2–50×50, пирамиды и додекаэдры. Касания, свайпы и подсказки.'}
  ];
  function normalizeTool(id) { return ({azbuka:'alphabet',plltest:'pll',scrmbl:'scramble',scrambler:'scramble'})[String(id).toLowerCase()] || String(id).toLowerCase(); }
  function orderedTools() {
    const original=phases.get(catalog?.toolsPhase || 'GAMES')?.items.filter(item=>item.kind==='tool') || [];
    const ordered=original.length?original.map(item=>{
      const id=normalizeTool(item.tool || item.id),base=toolDefinitions.find(tool=>tool.id===id);
      return {...base,id,title:item.title,icon:item.icon || base?.icon};
    }):[...toolDefinitions];
    for(const tool of toolDefinitions)if(!ordered.some(item=>item.id===tool.id))ordered.push(tool);
    return ordered.sort((a,b)=>Number(b.id==='solver')-Number(a.id==='solver'));
  }
  function applyModelNeon(resolved=document.documentElement.dataset.theme) {
    const available=resolved==='graphite';
    document.documentElement.dataset.modelNeon=modelNeon&&available?'on':'off';
    const row=$('#model-neon-setting');if(row)row.hidden=!available;
    const toggle=$('#model-neon-toggle');if(toggle){toggle.checked=modelNeon;toggle.disabled=!available;}
    applyModelImageSettings(resolved);
  }
  function modelImageValue(key,value) {return key==='gamma'?value.toFixed(2).replace('.',','):value+'%';}
  function applyModelImageSettings(resolved=document.documentElement.dataset.theme) {
    const encoded=JSON.stringify(modelImageSettings);
    if(document.documentElement.dataset.modelImage!==encoded)document.documentElement.dataset.modelImage=encoded;
    for(const [key,field] of Object.entries(MODEL_IMAGE_FIELDS)) {
      const input=$('#model-image-'+key),output=$('#model-image-'+key+'-value');
      if(input){input.value=String(modelImageSettings[key]);input.setAttribute('aria-valuetext',modelImageValue(key,modelImageSettings[key]));}
      if(output)output.textContent=modelImageValue(key,modelImageSettings[key]);
    }
    const glowAvailable=resolved==='graphite'&&modelNeon,row=$('[data-model-image-row="glow"]'),input=$('#model-image-glow');
    if(row)row.hidden=!glowAvailable;
    if(input)input.disabled=!glowAvailable;
  }
  function setModelImageSettings(partial) {
    modelImageSettings=normalizeModelImageSettings(partial,modelImageSettings);
    write(MODEL_IMAGE_KEY,modelImageSettings);applyModelImageSettings();
    return {...modelImageSettings};
  }
  function resetModelImageSettings() {
    modelImageSettings={...MODEL_IMAGE_DEFAULTS};modelNeon=false;
    write(MODEL_IMAGE_KEY,modelImageSettings);write('rg2.model.neon',false);applyModelNeon();
  }
  function setModelNeon(value) {
    if(typeof value!=='boolean')return;
    modelNeon=value;write('rg2.model.neon',value);applyModelNeon();
  }
  function applyTheme() {
    const dark = nativeDark === undefined ? systemTheme.matches : nativeDark;
    const resolved = preference === 'system' ? (dark ? 'graphite' : 'atelier') : preference;
    document.documentElement.dataset.theme = resolved;
    applyModelNeon(resolved);
    document.documentElement.style.colorScheme = resolved === 'graphite' ? 'dark' : 'light';
    try {window.RG2Platform?.theme(resolved);window.chrome?.webview?.postMessage({type:'theme', preference, resolved});} catch {}
    document.querySelectorAll('input[name="theme"]').forEach(input => {input.checked=input.value===preference;});
    const status=$('#theme-status'); if(status) status.innerHTML=`${icon(resolved==='graphite'?'moon':'sun')} Сейчас: ${resolved==='graphite'?'Graphite':'Atelier'}`;
    return resolved;
  }
  function setTheme(value) {
    if(!['system','atelier','graphite'].includes(value)) return;
    preference=value; try {localStorage.setItem('rg2.theme',value);} catch {}
    applyTheme();
  }
  systemTheme.addEventListener('change', () => {nativeDark=undefined;applyTheme();});
  try {window.chrome?.webview?.addEventListener('message', event => {if(event.data?.type==='system-theme' && typeof event.data.dark==='boolean'){nativeDark=event.data.dark;applyTheme();}});} catch {}
  window.addEventListener('rg2:system-theme',event=>{if(typeof event.detail?.dark==='boolean'){nativeDark=event.detail.dark;applyTheme();}});
  applyTheme();

  function plain(html) {
    const textarea=document.createElement('textarea');
    textarea.innerHTML=String(html || '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<[^>]+>/g,' ');
    return textarea.value.replace(/\s+/g,' ').trim();
  }
  const norm=value=>String(value || '').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[′’]/g,"'");
  function asset(path) {
    const clean=String(path || '').replace(/^\.\//,'').replace(/^\//,'');
    return /^assets\/[a-zA-Z0-9_./\- ()]+$/.test(clean) && !clean.split('/').includes('..') ? clean : fallbackIcon;
  }
  function isFavorites(value) { return /FAVOU?RITES|ИЗБРАН/i.test(String(value)); }
  function isAboutItem(item) { return /^ABOUT(?:[-_]|$)/i.test(item?.id || ''); }
  function resolvePhase(value) {
    const id=String(value || '');if(phases.has(id))return id;
    const alias=catalog?.phaseAliases?.[id] || catalog?.phaseAliases?.[id.toUpperCase()];
    if(typeof alias==='string')return alias;
    return [...phases.keys()].find(key=>key.toUpperCase()===id.toUpperCase()) || id;
  }
  function indexCatalog(data) {
    const course=window.TwistForgeCourse?.prepare(data);
    (data.categories || []).forEach((category,index) => categories.push({...category, index}));
    (data.phases || []).forEach(phase => {
      const phaseId=String(phase.id); const normalized={...phase,id:phaseId,items:[]};
      [...(phase.items || []),...(course?.archived.get(phaseId)||[])].forEach((item,index) => {
        const itemId=String(item.id ?? `${phaseId}-${index}`);
        const normalizedItem={...item,id:itemId,index:item.index ?? index,phaseId,kind:item.kind || (item.target_phase?'submenu':'article')};
        if(item.oll)normalizedItem.lesson=item.oll;
        if(index<phase.items.length)normalized.items.push(normalizedItem);
        items.set(itemId,normalizedItem);
      });
      phases.set(phaseId,normalized);
    });
    const root=phases.get('BIG_MAIN');
    if(root){
      for(const [id,title] of [['BIG_MAIN-2','Кубик 5×5'],['BIG_MAIN-3','Чётные кубы от 6×6']])items.get(id).title=title;
      root.items=root.items.filter(it=>!['BIG_MAIN-1','BIG_MAIN-4'].includes(it.id));
      for(const id of ['BIG_MAIN-1','BIG_MAIN-4']){
        const it=items.get(id);
        it.phaseId='BEGIN_4X4';
        parents.set(it.target_phase,{phaseId:'BEGIN_4X4',itemId:id,title:it.title});
      }
      phases.get('BEGIN_5X5').title='Кубик 5×5';
    }
    // Breadth-first traversal gives a stable original path, including phases reached in more than one place.
    const queue=[]; const seen=new Set();
    categories.forEach(category => {if(category.target_phase && !isFavorites(category.target_phase)){const id=String(category.target_phase);parents.set(id,{category});queue.push(id);}});
    while(queue.length){const id=queue.shift();if(seen.has(id))continue;seen.add(id);const phase=phases.get(id);if(!phase)continue;phase.items.forEach(item=>{if(item.kind==='submenu' && item.target_phase){const target=String(item.target_phase);if(!parents.has(target))parents.set(target,{phaseId:id,itemId:item.id,title:item.title});if(!seen.has(target))queue.push(target);}});}
    (data.extraPages || []).forEach((entry,index) => {
      const item={...entry,id:String(entry.id ?? `extra-${index}`),index:entry.index ?? index,kind:entry.kind || 'article',phaseId:entry.phaseId || '__EXTRAS__',title:entry.title || `Материал ${index+1}`};
      extraItems.push(item);if(!items.has(item.id))items.set(item.id,item);
    });
    searchIndex=[...items.values()].filter(item=>!course?.hidden.has(item.id)&&item.id!=='BIG_CUBES-1').map(item=>({item,title:norm(item.title),text:plain(item.summary||item.html),path:(isAboutItem(item)?[{title:'Настройки'},{title:'О программе и авторах'}]:phaseTrail(item.phaseId)).map(p=>p.title).join(' / ')}));
    for(const entry of searchIndex.slice()){
      const it=entry.item;
      if(!it.nxn)continue;
      const odd=savedLesson('nxn:7:'+it.id);
      entry.path='Большие кубы / 6×6 · Все чётные';
      entry.title=norm('6×6 '+it.title);
      searchIndex.push({item:odd,title:norm(odd.title),text:plain(it.oddSummary),path:'Большие кубы / 7×7 · Все нечётные'});
    }
    searchIndex.forEach(entry=>{entry.normalizedText=norm(entry.text);});
  }
  function phaseTrail(phaseId) {
    if(phaseId==='COLL_CASES' && route?.source==='tools')return [{title:'Тренажеры',route:{type:'tools'}},{title:phases.get(phaseId).title,route:{type:'phase',id:phaseId}}];
    if(phaseId==='__EXTRAS__') return [{title:'Дополнительные материалы',route:{type:'extras'}}];
    const result=[],seen=new Set();let id=String(phaseId);
    while(id && !seen.has(id)){
      seen.add(id);const parent=parents.get(id);const phase=phases.get(id);
      if(parent?.category){result.unshift({title:parent.category.title,route:{type:'phase',id}});break;}
      result.unshift({title:parent?.title || phase?.title || id,route:{type:'phase',id}});
      id=parent?.phaseId;
    }
    return result;
  }
  function categoryForPhase(phaseId) {
    const trail=phaseTrail(phaseId);return trail.length?trail[0].route?.id:null;
  }
  function normalizeRoute(value) {
    const result=typeof value==='string'?{type:'phase',id:value}:{...value};
    if(result.type==='article')result.type='item';
    if(result.type==='item'&&result.id==='BIG_CUBES-1')result.id='BEGIN_5X5-8';
    const retired=result.type==='phase'?phases.get(result.id):result.type==='item'?items.get(result.id):null;
    if(retired?.redirect && phases.has(retired.redirect))return {type:'phase',id:retired.redirect};
    if(result.type==='item' && result.id==='G2F-0' && window.TwistForgeCourse)return {type:'phase',id:'G2F'};
    if(result.type==='tool'){
      result.id=normalizeTool(result.id);
      if(result.id==='cfop-solver'){result.id='solver';result.size=3;}
      if(result.id==='solver'){
        if(Number.isInteger(Number(result.size))&&Number(result.size)>=2&&Number(result.size)<=50)result.size=Number(result.size);
        else delete result.size;
      }
    }
    if(result.type==='phase' && isFavorites(result.id))return {type:'favorites'};
    if(result.type==='phase')result.id=resolvePhase(result.id);
    if(result.id!==undefined)result.id=String(result.id);
    if(!['phase','item','favorites','tools','tool','notation','search','settings','extras'].includes(result.type))return defaultRoute();
    return result;
  }
  function defaultRoute() {
    if(catalog?.defaultPhase && phases.has(catalog.defaultPhase))return {type:'phase',id:catalog.defaultPhase};
    const category=categories.find(c=>/3[XХ×]3/i.test(c.title)) || categories.find(c=>!isFavorites(c.target_phase));
    return {type:'phase',id:String(category?.target_phase || 'MAIN3X3')};
  }
  function hashFor(value) {
    const params=new URLSearchParams({view:value.type});
    for(const key of ['id','q','scramble','kind','size','source','paint'])if(value[key]!==undefined)params.set(key,String(value[key]));
    return '#'+params.toString();
  }
  function routeFromHash() {
    const params=new URLSearchParams(location.hash.slice(1));if(!params.has('view'))return null;
    const result={type:params.get('view')};for(const key of ['id','q','scramble','kind','size','source','paint'])if(params.has(key))result[key]=params.get(key);return result;
  }
  function navigate(value,{replace=false,restoreScroll=false}={}) {
    if(!catalog)return;const next=normalizeRoute(value);
    if(route?.source==='tools' && (next.id==='COLL_CASES'||items.get(next.id)?.phaseId==='COLL_CASES'))next.source='tools';
    if(route && JSON.stringify(route)===JSON.stringify(next)){if(!restoreScroll)$('#workspace').scrollTop=0;return;}
    route=next;
    if(!replace){historyIndex++;historyMax=historyIndex;}
    history[replace?'replaceState':'pushState']({rg2:true,route,index:historyIndex},'',hashFor(route));
    write('rg2.lastRoute',route);render();
    $('#sidebar').classList.remove('expanded');
    if(!restoreScroll)$('#workspace').scrollTop=0;
  }
  function dimensionTitle(item,size){
    const title=size%2?item.oddTitle:item.title;
    if(item.id==='BIG_MAIN-3')return size%2?'Все нечётные':'Все чётные';
    return title.replace(/[67]×[67]/g,`${size}×${size}`).replace(/[67]BLD/g,size+'BLD');
  }
  function savedLesson(key) {
    const match=/^nxn:([0-9]{1,2}):([\w-]+)$/.exec(key);
    if(!match)return items.get(key);
    const item=items.get(match[2]),size=bigSize(match[1]);
    if(!item?.nxn||size<7)return;
    return {...item,id:key,baseId:item.id,size,title:`${size}×${size} · ${dimensionTitle(item,size)}`};
  }
  function openItem(id) {
    const item=savedLesson(String(id));if(!item){toast('Материал не найден.');return;}
    if(item.nxn){
      const size=item.size||bigSize(route?.size);
      navigate(item.target_phase?{type:'phase',id:item.target_phase,size}:{type:'item',id:item.baseId||item.id,size});
      return;
    }
    if(item.redirect && phases.has(item.redirect))navigate({type:'phase',id:item.redirect});
    else if(item.kind==='submenu' && item.target_phase)navigate({type:'phase',id:item.target_phase});
    else if(item.kind==='tool')navigate({type:'tool',id:normalizeTool(item.tool || item.target_phase || item.id)});
    else if(item.phaseId==='BIG_CUBES')navigate({type:'item',id:item.id,size:bigSize(route?.size)});
    else navigate({type:'item',id:item.id});
  }
  function toast(message) {clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').classList.add('visible');toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),2600);}
  function setBreadcrumbs(crumbs) {
    const nodes=[{title:'Обучалки',route:defaultRoute()},...crumbs];
    // Deep source trees remain reachable while leaving room for the current page title.
    const visible=nodes.length>5?[nodes[0],{title:'…'},...nodes.slice(-3)]:nodes;
    $('#breadcrumbs').innerHTML=visible.map((crumb,index)=>(index?icon('chevron'):'')+(index===visible.length-1?`<span class="crumb-current" title="${esc(crumb.title)}">${esc(crumb.title)}</span>`:crumb.route?`<button data-route="${esc(JSON.stringify(crumb.route))}" title="${esc(crumb.title)}">${esc(crumb.title)}</button>`:`<span class="crumb-ellipsis">${esc(crumb.title)}</span>`)).join('');
  }
  function navIcon(category,index) {
    if(isFavorites(category.target_phase))return 'star';
    if(/Больши/i.test(category.title))return 'layers';
    if(/Скьюб/i.test(category.title))return 'puzzle';
    if(/Модиф|Другие/i.test(category.title))return 'diamond';
    return 'cube';
  }
  function renderNavigation() {
    const additionalItems=extraItems.filter(item=>!isAboutItem(item));
    let selectedPhase=null;
    if(route.type==='phase')selectedPhase=categoryForPhase(route.id);
    if(route.type==='item')selectedPhase=categoryForPhase(items.get(route.id)?.phaseId);
    $('#category-nav').innerHTML=categories.map((category,index)=>{
      const favorite=isFavorites(category.target_phase);
      const active=favorite?route.type==='favorites':selectedPhase===String(category.target_phase);
      const destination=favorite?{type:'favorites'}:{type:'phase',id:category.target_phase};
      return `<button class="nav-button ${active?'active':''}" data-route="${esc(JSON.stringify(destination))}" title="${esc(category.title)}" ${active?'aria-current="page"':''}>${icon(navIcon(category,index))}<span>${esc(category.title)}</span>${favorite && favorites.size?`<span class="nav-count">${favorites.size}</span>`:active?icon('chevron','nav-chevron'):''}</button>`;
    }).join('');
    $('#utility-nav').innerHTML=`${!categories.some(category=>isFavorites(category.target_phase))?`<button class="nav-button ${route.type==='favorites'?'active':''}" data-route="${esc(JSON.stringify({type:'favorites'}))}" title="Избранное">${icon('star')}<span>Избранное</span>${favorites.size?`<span class="nav-count">${favorites.size}</span>`:''}</button>`:''}<button class="nav-button ${['tools','tool'].includes(route.type)||route.source==='tools'?'active':''}" data-route="${esc(JSON.stringify({type:'tools'}))}" title="Тренажеры">${icon('timer')}<span>Тренажеры</span></button>${additionalItems.length?`<button class="nav-button ${route.type==='extras' || (route.type==='item' && items.get(route.id)?.phaseId==='__EXTRAS__' && !isAboutItem(items.get(route.id)))?'active':''}" data-route="${esc(JSON.stringify({type:'extras'}))}" title="Дополнительные материалы">${icon('book')}<span>Дополнительные материалы</span></button>`:''}`;
    $('#settings-button').classList.toggle('active',route.type==='settings' || (route.type==='item' && isAboutItem(items.get(route.id))));
    if(trainerData?.notation?.length)$('#utility-nav').insertAdjacentHTML('beforeend',`<button class="nav-button ${route.type==='notation'?'active':''}" data-route="${esc(JSON.stringify({type:'notation'}))}" title="Азбука вращений">${icon('cube')}<span>Азбука вращений</span></button>`);
    $('#history-back').disabled=historyIndex<=0;$('#history-forward').disabled=historyIndex>=historyMax;
  }
  function illustration(subject) {
    const art=window.TwistForgeArt;
    const source=art?(typeof subject==='string'?art.cover(subject):art.tile(subject)):fallbackIcon;
    return `<img class="tf-cover" src="${esc(source)}" alt="" decoding="async">`;
  }
  function trainerDiagram(record){
    const lesson=phases.get('PLL')?.items.find(i=>i.lesson?.code===record.name)?.lesson;
    if(!lesson)return null;
    const svg=lessonsUI.diagram({...lesson.pattern,arrows:[],description:''}).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ');
    return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  }
  function hero(title,subtitle,image,eyebrow='Библиотека алгоритмов') {
    return `<section class="hero"><div class="hero-copy"><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div>${image?`<div class="hero-art">${illustration(image)}</div>`:''}</section>`;
  }
  function card(item,index,{intro=false,description}={}) {
    const saved=favorites.has(item.id);
    const order=item.nxn?(item.size||6):0;
    const figure=order?illustration('SIZE_'+order):illustration(item);
    return `<article class="menu-card ${intro?'intro-card':''}"><button class="menu-open" data-open-item="${esc(item.id)}"><span class="menu-image">${item.lesson?lessonsUI.diagram(item.lesson.pattern):figure}</span><span class="menu-copy"><span class="menu-index">${item.lesson?'3×3':String(index+1).padStart(2,'0')}</span><h3 class="menu-title">${esc(item.title)}</h3>${description?`<p class="menu-description">${esc(description)}</p>`:''}</span>${icon('arrow','menu-arrow')}</button><button class="card-favorite" data-favorite="${esc(item.id)}" aria-label="${saved?'Убрать из избранного':'В избранное'}: ${esc(item.title)}" aria-pressed="${saved}" title="${saved?'Убрать из избранного':'В избранное'}">${icon('star')}</button></article>`;
  }
  function collectionFooter() {return `<div class="collection-footer"><span class="footer-text">${icon('book')} TwistForge · Библиотека алгоритмов</span><span class="footer-mark">learn. solve. repeat.</span></div>`;}
  function phaseName(phase) {return phases.get(phase.id)?.title || phaseTrail(phase.id).slice(-1)[0]?.title || phase.id;}
  function renderLargeCourse(phase,item){
    const n=phase.nxn?bigSize(route.size):phase.five?5:4;
    const size=`${n}×${n}`;
    if(phase.nxn){
      const trail=bigTrail(n);
      if(phase.id==='BLIND_NXN')trail.push({title:`Вслепую · ${n}BLD`,route:{type:'phase',id:phase.id,size:n}});
      if(item)trail.push({title:dimensionTitle(item,n)});
      setBreadcrumbs(trail);
    }
    const host=document.createElement('section'), controller=new AbortController();
    const {signal}=controller;
    toolDisposer=()=>controller.abort();
    $('#content').replaceChildren(host);
    host.textContent=`Открываю курс ${size}…`;
    (phase.nxn?import('./nxn/course.mjs'):phase.five?import('./five/course.mjs'):import('./four/course.mjs')).then(module=>{
      if(!signal.aborted&&host.isConnected)
        return module.mount(host,{phase,item,phases,size:n,signal,trainerData,icon,esc,toast,copy:copyText,openItem,navigate,favorites,source:route.source,scramble:route.scramble});
    }).catch(error=>{if(!signal.aborted)host.textContent=`Не удалось открыть курс ${size}. `+error.message;});
  }
  function renderPocket(phase,item){
    const host=document.createElement('section'), controller=new AbortController();
    const {signal}=controller;
    toolDisposer=()=>controller.abort();
    $('#content').replaceChildren(host);
    host.textContent='Открываю курс 2×2…';
    import('./pocket/course.mjs').then(module=>{
      if(!signal.aborted&&host.isConnected)
        return module.mount(host,{phase,item,phases,signal,trainerData,icon,esc,toast,copy:copyText,openItem,navigate,favorites});
    }).catch(error=>{if(!signal.aborted)host.textContent='Не удалось открыть курс 2×2. '+error.message;});
  }
  function renderBlindCourse(item){
    const host=document.createElement('section'),controller=new AbortController();
    const {signal}=controller;
    toolDisposer=()=>controller.abort();
    $('#content').replaceChildren(host);
    host.textContent='Открываю курс…';
    import('./blind/course.mjs').then(module=>{
      if(!signal.aborted&&host.isConnected)
        return module.mountCourse(host,{signal,azbuka:trainerData?.azbuka,icon,esc,toast,copy:copyText,openItem,navigate,favorites,id:item?.index});
    }).catch(error=>{if(!signal.aborted)host.textContent='Не удалось открыть курс. '+error.message;});
  }
  // Preserve catalog IDs for old links and favourites. Size context travels with a shared lesson.
  function bigSize(value) {
    const n=Number(value);
    return Number.isInteger(n)&&n>=6&&n<=50?n:6;
  }
  function bigTrail(n) {
    return [...phaseTrail('BIG_MAIN'),{title:`Кубик ${n}×${n}`,route:{type:'phase',id:'BIG_CUBES',size:n}}];
  }
  function bigFamily(n) {
    return n%2 ? 'Все нечётные' : 'Все чётные';
  }
  function renderBigMenu(){
    const choices=[
      [4,'BEGIN_4X4','Первая сборка, Яу, Hoya, паритеты и сборка вслепую.','BIG_MAIN-0'],
      [5,'BEGIN_5X5','Центры, тройные рёбра, Яу 5, Hoya и сборка вслепую.','BIG_MAIN-2'],
      [6,'SIZE_6','6×6, 8×8, 10×10 и далее','BIG_MAIN-3'],
      [7,'SIZE_7','7×7, 9×9, 11×11 и далее']
    ];
    $('#content').innerHTML=`<section class="big-sizes"><div class="eyebrow">Обучалки</div><h1>Большие кубы</h1>
      <p>Выберите размер кубика, чтобы открыть его уроки и практику.</p>
      <div class="big-grid">${choices.map(([n,art,desc,id])=>`<button class="big-size" ${id?`data-open-item="${id}"`:'data-big="7"'}>
      ${illustration(art)}<span><strong>${n}×${n}${n>=6?`<b class="big-family ${n%2?'odd':'even'}">${bigFamily(n)}</b>`:''}</strong><span>${desc}</span></span>${icon('arrow')}</button>`).join('')}</div>
      <form class="big-custom"><label for="big-order">Другой размер<span>Уроки, решатель и виртуальный куб от 8×8 до 50×50</span></label>
      <div><input id="big-order" aria-label="Размер от 8 до 50" type="number" inputmode="numeric" min="8" max="50" value="8" required><button>Открыть ${icon('arrow')}</button></div></form></section>`+collectionFooter();
    const open=n=>navigate({type:'phase',id:'BIG_CUBES',size:n});
    $('[data-big]').onclick=()=>open(7);
    $('.big-custom').onsubmit=e=>{e.preventDefault();open($('#big-order').valueAsNumber);};
  }
  function renderPhase() {
    const phase=phases.get(route.id);if(!phase){renderMissing();return;}
    const title=phaseName(phase);setBreadcrumbs(phaseTrail(phase.id));
    if(phase.id==='BIG_MAIN')return renderBigMenu();
    if(phase.four||phase.five||phase.nxn)return renderLargeCourse(phase);
    if(phase.pocket)return renderPocket(phase);
    if(phase.id==='BLIND')return renderBlindCourse();
    if(phase.id==='G2F' && window.TwistForgeCourse){
      $('#content').innerHTML=window.TwistForgeCourse.render({esc,icon,favorites});
      return;
    }
    if(lessonsUI && ['OLL','F2L_CASES','PLL','COLL_CASES'].includes(phase.id)){
      const family=phase.id.replace(/_CASES$/,''),coll=family==='COLL';
      const groups=coll?lessonsUI.collGroups:family==='F2L'?lessonsUI.pairGroups:null;
      const rows=phase.items.map(item=>{
        const {number,name,pattern}=item.lesson;
        const saved=favorites.has(item.id);
        const personal=read('rg2.'+family.toLowerCase()+'.v1.'+number,family==='OLL'?read('twistforge.oll.v1.'+number,{}):{})?.preferred;
        return `<article class="oll-tile" ${groups?'data-group="'+lessonGroup(item.lesson)+'"':''}><button class="oll-open" data-open-item="${item.id}">
          <span class="oll-id">${family} ${number}${personal?' · МОЙ ВЫБОР':''}</span>
          ${lessonsUI.diagram(pattern)}<strong>${esc(name)}</strong></button>
          <button class="card-favorite" data-favorite="${item.id}" aria-label="Избранное · ${esc(item.title)}" aria-pressed="${saved}">${icon('star')}</button></article>`;
      });
      const filters=groups?`<div class="pair-filters" role="group" aria-label="${coll?'Форма COLL':'Где находятся детали пары'}">${['Все',...groups].map((label,i)=>
        `<button type="button" data-filter="${i-1}">${label} <span>${phase.items.filter(item=>!i||lessonGroup(item.lesson)===i-1).length}</span></button>`).join('')}</div>`:'';
      const [heading,description,extraClass]={
        OLL:['Ориентация последнего слоя','57 случаев OLL. Схемы показаны сверху. Передняя грань расположена внизу.',''],
        COLL:['COLL · Углы последнего слоя','40 случаев с жёлтым крестом сверху. Сравните цвета углов на верхней и боковых гранях. Передняя грань на схеме внизу. Боковые наклейки рёбер показаны серым. Их цвет для выбора алгоритма не важен. После COLL может потребоваться перестановка рёбер (EPLL).',' coll-collection'],
        F2L:['F2L · Первые два слоя','Найдите бело-сине-красный угол и сине-красное ребро. Их место спереди справа. На схеме и 3D-кубе цветом выделены эта пара и центры. Остальные детали показаны серым.',' pair-collection'],
        PLL:['PLL · Перестановка последнего слоя','21 случай PLL. Вид сверху, передняя грань внизу. Полоски обозначают боковые наклейки. Синие стрелки показывают, куда переместятся рёбра, красные — углы.',' pll-collection']
      }[family];
      $('#content').innerHTML=`<div class="oll-collection${extraClass}"><header><div class="eyebrow">3×3 · ${coll?'Тренажёры':'CFOP'}</div>
        <h1 class="page-title">${heading}</h1>
        <p>${description} ${window.RG2Mobile?'Коснитесь схемы, чтобы открыть урок.':'Выберите схему стрелками и нажмите Enter, чтобы открыть урок.'}</p>
        </header>${filters}<div class="oll-grid">${rows.join('')}</div></div>`;
      const controller=new AbortController();
      toolDisposer=()=>controller.abort();
      if(groups){
        const filter=group=>{
          lessonFilters[family]=group;
          for(const node of document.querySelectorAll('.pair-filters button'))node.setAttribute('aria-pressed',String(+node.dataset.filter===group));
          for(const tile of document.querySelectorAll('.oll-tile'))tile.hidden=group!==-1&&+tile.dataset.group!==group;
        };
        filter(lessonFilters[family]);
        $('.pair-filters').addEventListener('click',event=>{
          const button=event.target.closest('button');
          if(button){filter(+button.dataset.filter);$('.oll-tile:not([hidden]) .oll-open').focus({preventScroll:true});}
        },{signal:controller.signal});
      }
      lessonsUI.gridKeys($('.oll-grid'),controller.signal);
      return;
    }
    const main3=/^MAIN_?3X3$/i.test(phase.id);const rootPhase=parents.get(phase.id)?.category;
    const image=phase.id;
    const sub=main3?'Выберите способ сборки.':rootPhase?'Выберите головоломку или методику сборки.':'';
    const titleToShow=main3?'Кубик 3×3':/^MAIN_?2X2$/i.test(phase.id)?'Кубик 2×2':title;
    $('#content').innerHTML=hero(titleToShow,sub,image,rootPhase?'Алгоритмы сборки для куба':'Обучалка')+`<div class="section-heading"><h2>${rootPhase?'Выберите раздел':'В этом разделе'}</h2><span>${String(phase.items.length).padStart(2,'0')} / ${phase.items.length===1?'МАТЕРИАЛ':'МАТЕРИАЛЫ'}</span></div><div class="menu-grid">${phase.items.map((item,index)=>card(item,index,{description:main3 && item.id==='MAIN3X3-3'?'Cross → F2L → OLL → PLL':null})).join('')}</div>`+(phase.items.length?collectionFooter():emptyState('Раздел пока пуст','Выберите другой раздел в меню.'));
  }
  function emptyState(title,message,action='') {return `<div class="empty-state">${icon('book')}<h2>${esc(title)}</h2><p>${esc(message)}</p>${action}</div>`;}
  function renderMissing() {
    setBreadcrumbs([{title:'Материал не найден'}]);
    $('#content').innerHTML=`<div class="page-heading"><h1 class="page-title">Материал не найден</h1></div>`+emptyState('Вернёмся к обучалкам','Этот материал сейчас недоступен. Другие разделы можно открыть в меню.',`<button class="action-button" data-route="${esc(JSON.stringify(defaultRoute()))}">${icon('back')} К обучалкам</button>`);
  }
  function renderFavorites() {
    setBreadcrumbs([{title:'Избранное'}]);const saved=[...favorites].map(savedLesson).filter(Boolean);
    $('#content').innerHTML=hero('Избранное','Любимые обучалки и алгоритмы — всегда под рукой.','favorites','Личная библиотека')+(saved.length?`<div class="section-heading"><h2>Сохранённые материалы</h2><span>${saved.length}</span></div><div class="menu-grid">${saved.map((item,index)=>card(item,index)).join('')}</div>`:emptyState('Сохраните первый алгоритм','Нажмите на звёздочку у обучалки или статьи. Сохранённые материалы появятся здесь.',`<button class="action-button" data-route="${esc(JSON.stringify(defaultRoute()))}">Открыть обучалки ${icon('arrow')}</button>`));
  }
  function renderExtras() {
    setBreadcrumbs([{title:'Дополнительные материалы'}]);
    $('#content').innerHTML=hero('Дополнительные материалы','Схемы и пояснения к урокам TwistForge.',null,'Библиотека')+`<div class="section-heading"><h2>Все материалы</h2><span>${extraItems.length}</span></div><div class="menu-grid">${extraItems.map((item,index)=>card(item,index)).join('')}</div>`;
  }
  function normalizeInternalLink(value) {
    try {
      const url=new URL(value);
      if(url.protocol==='rg2:' && url.hostname.toLowerCase()==='ytplay'){
        const video=url.searchParams.get('link') || '';
        if(!/^[\w-]{11}$/.test(video))return null;
        const time=url.searchParams.get('time') || '0';let seconds=0;
        if(time.includes(':')) seconds=time.split(':').reduce((acc,part)=>acc*60+(Number(part)||0),0);
        else if(/^\d+$/.test(time))seconds=Number(time);
        else {const m=time.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/);seconds=(Number(m?.[1])||0)*3600+(Number(m?.[2])||0)*60+(Number(m?.[3])||0);}
        return {external:`https://www.youtube.com/watch?v=${video}${seconds>0?'&t='+Math.floor(seconds)+'s':''}`,video:true};
      }
      if(url.protocol==='rg2:')return {internal:value};
      if(['http:','https:'].includes(url.protocol))return {external:url.href};
    } catch {}
    return null;
  }
  function sanitizeArticle(source) {
    const parsed=new DOMParser().parseFromString(String(source || ''),'text/html');
    const allowed=new Set(['P','B','STRONG','I','EM','A','IMG','BR','SPAN','DIV','TABLE','TBODY','THEAD','TFOOT','TR','TH','TD','UL','OL','LI','BLOCKQUOTE','H1','H2','H3','H4','H5','H6','HR','PRE','CODE','SMALL','SUB','SUP','S','DEL','U','CENTER','FONT']);
    parsed.querySelectorAll('script,style,iframe,object,embed,form,meta,link,base,svg,math,input,button,textarea,select,video,audio').forEach(el=>el.remove());
    [...parsed.body.querySelectorAll('*')].forEach(el=>{
      if(!allowed.has(el.tagName)){el.replaceWith(...el.childNodes);return;}
      const oldSrc=el.getAttribute('src'),oldHref=el.getAttribute('href');
      const oldStyle=el.getAttribute('style') || '';
      const widths={width:el.getAttribute('width'),height:el.getAttribute('height'),colspan:el.getAttribute('colspan'),rowspan:el.getAttribute('rowspan')};
      [...el.attributes].forEach(attribute=>el.removeAttribute(attribute.name));
      if(el.tagName==='IMG'){
        const safe=String(oldSrc || '').replace(/^\.\//,'').replace(/^\//,'');
        if(!safe.startsWith('assets/') || safe.split('/').includes('..') || /["'<>\\]/.test(safe)) {el.replaceWith(parsed.createTextNode(''));return;}
        el.setAttribute('src',safe);el.setAttribute('alt','Схема сборки');el.setAttribute('loading','lazy');el.setAttribute('data-zoom','');el.setAttribute('tabindex','0');
        if(/^\d{1,4}$/.test(widths.width || ''))el.setAttribute('width',widths.width);
      }
      if(['TD','TH'].includes(el.tagName))for(const key of ['colspan','rowspan'])if(/^\d{1,2}$/.test(widths[key] || ''))el.setAttribute(key,widths[key]);
      const alignment=oldStyle.match(/text-align\s*:\s*(left|right|center|justify)/i);if(alignment)el.style.textAlign=alignment[1];
      if(el.tagName==='CENTER')el.style.textAlign='center';
      if(el.tagName==='A' && oldHref){
        if(oldHref.startsWith('#')){el.setAttribute('href',oldHref);return;}
        const link=normalizeInternalLink(oldHref);
        if(link?.external){el.setAttribute('href',link.external);el.setAttribute('target','_blank');el.setAttribute('rel','noopener noreferrer');if(link.video)el.setAttribute('data-video','true');}
        else if(link?.internal){el.setAttribute('href',link.internal);el.setAttribute('data-rg2-link',link.internal);}
        else el.replaceWith(...el.childNodes);
      }
    });
    return document.importNode(parsed.body,true);
  }
  function prepareArticle(container,html) {
    const content=sanitizeArticle(html);while(content.firstChild)container.appendChild(content.firstChild);
    window.RG2Algorithms.prepare(container,{icon});
    container.dataset.algorithmFocusKey=`${route?.type || 'item'}:${route?.id || ''}`;
    applyAlgorithmFocus(container);
  }
  function lessonPath(id) {
    const item=items.get(String(id));return item?[...phaseTrail(item.phaseId).map(p=>p.title),item.title].join(' › '):'';
  }
  function applyArticlePreview({article,fragment,html,original=false}={}) {
    const current=items.get(route?.id),host=$('#article-body');
    if(route?.type!=='item'||!current||!host||article?.id!==current.id)return false;
    const scroll=$('#workspace').scrollTop;host.replaceChildren();
    if(original)prepareArticle(host,current.html||'');
    else {
      if(fragment)host.appendChild(document.importNode(fragment,true));
      else host.appendChild(sanitizeArticle(html||''));
      window.RG2Algorithms.prepare(host,{icon});
      host.dataset.algorithmFocusKey='item:'+current.id;applyAlgorithmFocus(host);
    }
    $('#workspace').scrollTop=scroll;return true;
  }
  function applyAlgorithmFocus(container) {
    const blocks=[...container.querySelectorAll('.algorithm-block')];
    const saved=focusedAlgorithms[container.dataset.algorithmFocusKey];
    let selected=saved?blocks.find(block=>block.querySelector('[data-focus-algorithm]')?.dataset.focusAlgorithm===saved.id && block.querySelector('[data-copy-algorithm]')?.dataset.copyAlgorithm===saved.formula):null;
    if(!selected && saved)selected=blocks.find(block=>block.querySelector('[data-copy-algorithm]')?.dataset.copyAlgorithm===saved.formula);
    container.classList.toggle('has-focused-algorithm',Boolean(selected));
    blocks.forEach(block=>{
      const active=block===selected,button=block.querySelector('[data-focus-algorithm]');
      block.classList.toggle('is-focused',active);
      if(!button)return;
      button.setAttribute('aria-pressed',String(active));
      button.setAttribute('aria-label',active?'Снять выделение алгоритма':'Выделить алгоритм');
      button.title=active?'Снять выделение алгоритма':'Выделить алгоритм';
      button.innerHTML=icon(active?'check':'focus')+`<span>${active?'Выделен':'Выделить'}</span>`;
    });
  }
  function toggleAlgorithmFocus(button) {
    const container=button.closest('.article-body'),block=button.closest('.algorithm-block');
    if(!container || !block)return;
    const key=container.dataset.algorithmFocusKey;
    if(block.classList.contains('is-focused'))delete focusedAlgorithms[key];
    else focusedAlgorithms[key]={id:button.dataset.focusAlgorithm,formula:block.querySelector('[data-copy-algorithm]')?.dataset.copyAlgorithm || ''};
    write('rg2.focusedAlgorithms',focusedAlgorithms);
    applyAlgorithmFocus(container);
    if(block.classList.contains('is-focused'))block.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  function videoLink(item) {
    const id=item.videoId || item.source_videoId || item.source_video_id;
    return typeof id==='string' && /^[\w-]{11}$/.test(id)?`https://www.youtube.com/watch?v=${id}`:null;
  }
  function renderArticle() {
    const item=items.get(route.id);if(!item){renderMissing();return;}
    const trail=isAboutItem(item)?[{title:'Настройки',route:{type:'settings'}}]:phaseTrail(item.phaseId);setBreadcrumbs([...trail,{title:item.title}]);
    if(item.four||item.five||item.nxn)return renderLargeCourse(phases.get(item.target_phase||item.phaseId),item.target_phase?undefined:item);
    if(item.pocket)return renderPocket(phases.get(item.phaseId),item);
    if(item.phaseId==='BLIND')return renderBlindCourse(item);
    const backRoute=isAboutItem(item)?{type:'settings'}:item.phaseId==='__EXTRAS__'?{type:'extras'}:{type:'phase',id:item.phaseId};
    const saved=favorites.has(item.id),video=videoLink(item);
    $('#content').innerHTML=`<div class="article-layout"><button class="back-link" data-route="${esc(JSON.stringify(backRoute))}">${icon('back')} ${esc(trail.slice(-1)[0]?.title || 'К разделу')}</button><header class="page-heading article-heading"><div><div class="eyebrow">${esc(trail.slice(-1)[0]?.title || 'Обучалка')}</div><h1 class="page-title">${esc(item.title)}</h1></div><div class="article-actions"><div class="page-size-controls" aria-label="Размер текста"><button class="icon-button" data-reader="small" title="Мелкий текст" aria-label="Мелкий текст">A−</button><button class="icon-button" data-reader="normal" title="Обычный текст" aria-label="Обычный текст">A</button><button class="icon-button" data-reader="large" title="Крупный текст" aria-label="Крупный текст">A+</button></div><button class="action-button ${saved?'saved':''}" data-favorite="${esc(item.id)}" aria-pressed="${saved}">${icon(saved?'check':'star')}<span>${saved?'В избранном':'В избранное'}</span></button></div></header>${video?`<div class="article-video"><a class="action-button" href="${esc(video)}" target="_blank" rel="noopener noreferrer">${icon('play')} Открыть видеоурок ${icon('arrow')}</a></div>`:''}<article class="article-body reader-${esc(readerSize)}" id="article-body"></article><div id="article-pagination"></div><div class="article-source">${icon('book')} ${isAboutItem(item)?'Исходная библиотека · RG2 / RubicsGuide. Автор гайда TwistForge · Павел':'Материалы · RubicsGuide'}</div></div>`;
    if(item.lesson && lessonsUI){
      const {lesson}=item, family=lesson.family??'OLL',links=phases.get(item.phaseId).items;
      if(family in lessonFilters && lessonFilters[family]!==lessonGroup(lesson))lessonFilters[family]=-1;
      const host=$('#article-body'),layout=host.closest('.article-layout');
      layout.classList.add('snowflake-preview');
      layout.querySelectorAll('.article-video,.article-source').forEach(node=>node.remove());
      layout.querySelector('.eyebrow').textContent='3×3  /  '+family+' '+lesson.number;
      layout.querySelector('.page-title').textContent=lesson.name;
      layout.querySelector('.back-link').innerHTML=icon('back')+` Все ${links.length} ${family}`;
      const go=dir=>{const target=links[lesson.number-1+dir];if(target)openItem(target.id);};
      const adjacent=(dir,label)=>{const entry=links[lesson.number-1+dir];
        return `<button type="button" class="oll-adjacent" ${entry?'data-open-item="'+entry.id+'"':'disabled'} title="${esc(entry?.title??label)}" aria-label="${label}">${icon(dir<0?'back':'forward')}</button>`;};
      const nav=document.createElement('nav');
      nav.className='oll-nav';
      nav.setAttribute('aria-label','Переход между уроками');
      nav.append(layout.querySelector('.back-link'));
      nav.insertAdjacentHTML('beforeend',`<div>${adjacent(-1,'Предыдущий '+family)} <span>${lesson.number} / ${links.length}</span> ${adjacent(1,'Следующий '+family)}</div>
        <small>← → уроки　 ↑ ↓ варианты　 Shift + ← → ходы</small>`);
      layout.prepend(nav);
      layout.querySelector('.article-actions').insertAdjacentHTML('afterbegin',
        `<button type="button" class="action-button oll-practice">${icon('timer')}Мои замеры</button>`);
      host.classList.replace('article-body','snowflake-lesson');
      host.textContent='Подбираем алгоритмы…';
      const controller=new AbortController();
      toolDisposer=()=>controller.abort();
      import('./lessons/snowflake.mjs').then(module=>module.mount(host,{icon,toast,lesson,navigate:go,signal:controller.signal})).catch(error=>{
        if(controller.signal.aborted)return;
        console.error(error);
        host.textContent='Не удалось загрузить урок. Вернись в раздел '+family+' и открой его ещё раз.';
      });
    }else if(item.html)prepareArticle($('#article-body'),item.html);
    else $('#article-body').innerHTML=`<p>${video?'К этому разделу доступен видеоурок. Откройте его по ссылке выше.':'В этом разделе нет текстового описания.'}</p>`;
    const siblings=phases.get(item.phaseId)?.items || extraItems;
    const index=siblings.findIndex(other=>other.id===item.id),previous=index>0?siblings[index-1]:null,next=index>=0?siblings[index+1]:null;
    if(previous || next)$('#article-pagination').innerHTML=`<nav class="article-pagination" aria-label="Соседние материалы">${previous?`<button data-open-item="${esc(previous.id)}">${icon('back')}<span><small>ПРЕДЫДУЩИЙ МАТЕРИАЛ</small><strong>${esc(previous.title)}</strong></span></button>`:'<span></span>'}${next?`<button data-open-item="${esc(next.id)}"><span><small>СЛЕДУЮЩИЙ МАТЕРИАЛ</small><strong>${esc(next.title)}</strong></span>${icon('arrow')}</button>`:''}</nav>`;
  }
  function toggleFavorite(id) {
    if(!savedLesson(id))return;const adding=!favorites.has(id);if(adding)favorites.add(id);else favorites.delete(id);
    write('rg2.favorites',[...favorites]);toast(adding?'Добавлено в избранное':'Удалено из избранного');
    if(route.type==='favorites'){render();return;}
    renderNavigation();document.querySelectorAll('[data-favorite]').forEach(button=>{
      if(button.dataset.favorite!==id)return;button.setAttribute('aria-pressed',String(adding));
      if(button.closest('.cfop-stage')){button.setAttribute('aria-label',(adding?'Убрать из избранного · ':'В избранное · ')+items.get(id).title);button.innerHTML=icon(adding?'check':'star');}
      else if(button.classList.contains('card-favorite')){button.title=adding?'Убрать из избранного':'В избранное';button.setAttribute('aria-label',`${button.title}: ${savedLesson(id).title}`);}
      else {button.classList.toggle('saved',adding);button.innerHTML=icon(adding?'check':'star')+`<span>${adding?'В избранном':'В избранное'}</span>`;}
    });
  }
  function highlighter(text,terms) {
    let result=esc(text);const sorted=[...new Set(terms)].filter(Boolean).sort((a,b)=>b.length-a.length);
    if(!sorted.length)return result;
    const pattern=sorted.map(term=>term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
    try {return result.replace(new RegExp(pattern,'giu'),match=>`<mark>${match}</mark>`);}catch{return result;}
  }
  function renderSearch() {
    const q=String(route.q || '').trim();setBreadcrumbs([{title:'Поиск'}]);const tokens=norm(q).split(/\s+/).filter(Boolean);
    const results=tokens.length?searchIndex.map(entry=>{
      const titleMatch=tokens.every(token=>entry.title.includes(token));const allMatch=tokens.every(token=>entry.title.includes(token)||entry.normalizedText.includes(token));
      return {...entry,score:allMatch?(titleMatch?100:20)+(entry.title===norm(q)?100:0)+(entry.normalizedText.includes(tokens.join(' '))?60:0):0};
    }).filter(entry=>entry.score>0).sort((a,b)=>b.score-a.score || a.item.title.localeCompare(b.item.title,'ru')):[];
    $('#content').innerHTML=`<div class="page-heading"><div class="eyebrow">По всей библиотеке</div><h1 class="page-title">Поиск</h1><p>Названия разделов, алгоритмы и текст обучалок.</p></div>`+(q?`<div class="search-meta"><span>«${esc(q)}» · найдено ${results.length}</span>${results.length>120?'<span>Показаны первые 120</span>':''}</div>`:'')+(results.length?`<div class="search-results">${results.slice(0,120).map(entry=>{
      let start=tokens.map(token=>entry.normalizedText.indexOf(token)).filter(index=>index>=0).sort((a,b)=>a-b)[0] || 0;start=Math.max(0,start-65);
      const snippet=(start?'…':'')+entry.text.slice(start,start+240)+(entry.text.length>start+240?'…':'');
      return `<article class="search-result"><button class="result-open" data-open-item="${esc(entry.item.id)}"><span class="result-icon">${entry.item.lesson?lessonsUI.diagram(entry.item.lesson.pattern):illustration(entry.item)}</span><span class="result-copy"><span class="result-path">${esc(entry.path || 'Дополнительные материалы')}</span><strong class="result-title">${highlighter(entry.item.title,tokens)}</strong>${snippet?`<p class="result-snippet">${highlighter(snippet,tokens)}</p>`:''}</span></button><button class="card-favorite" data-favorite="${esc(entry.item.id)}" aria-pressed="${favorites.has(entry.item.id)}" title="В избранное" aria-label="В избранное: ${esc(entry.item.title)}">${icon('star')}</button></article>`;
    }).join('')}</div>`:emptyState(q?'Ничего не найдено':'Что будем искать?',q?'Попробуйте другое название, формулу или короткую фразу.':'Введите название головоломки, алгоритм или фразу в строке поиска.'));
  }
  function modelImageControls() {
    return `<section class="model-image-settings" aria-labelledby="model-image-heading"><div class="model-image-heading"><h3 id="model-image-heading">Изображение 3D-куба</h3><button type="button" class="action-button" id="model-image-reset">Как в развёртке</button></div><div class="model-image-layout"><div><div class="model-image-preview" id="model-image-preview"></div><p class="model-image-preview-note">Предпросмотр · перетащи куб для поворота</p></div><div class="model-image-grid">${Object.entries(MODEL_IMAGE_FIELDS).map(([key,field])=>`<div class="model-image-control" data-model-image-row="${key}" ${key==='glow'?'hidden':''}><div class="model-image-label"><label for="model-image-${key}">${field.label}</label><output id="model-image-${key}-value" for="model-image-${key}">${modelImageValue(key,modelImageSettings[key])}</output></div><input type="range" id="model-image-${key}" data-model-image-key="${key}" data-model-image="${key}" min="${field.min}" max="${field.max}" step="${field.step}" value="${modelImageSettings[key]}" aria-valuetext="${modelImageValue(key,modelImageSettings[key])}"></div>`).join('')}</div></div></section>`;
  }
  function mountModelImagePreview() {
    const host=$('#model-image-preview');let cancelled=false,renderer=null;
    toolDisposer=()=>{cancelled=true;renderer?.dispose();};
    Promise.all([import('./solver/renderer.mjs'),import('./solver/core.mjs')]).then(([model,core])=>{
      if(cancelled||!host.isConnected)return;
      renderer=model.createRenderer(host);renderer.setEditable(false);
      renderer.setState(core.applyAlg(core.SOLVED,"R U R' F2 D L2 B' U2"));
    }).catch(()=>{if(!cancelled&&host.isConnected)host.textContent='Предпросмотр 3D недоступен.';});
  }
  function renderSettings() {
    setBreadcrumbs([{title:'Настройки'}]);
    $('#content').innerHTML=`<div class="settings-layout"><div class="page-heading"><div class="eyebrow">Рабочее пространство</div><h1 class="page-title">Настройки</h1></div><section class="settings-block"><h2>Оформление</h2><p>Выберите свой стиль или доверьте выбор системе.</p><div class="theme-options">${[
      ['system','Как в системе','По умолчанию'],['atelier','Atelier','Светлая · тёплая и спокойная'],['graphite','Graphite','Тёмная · графит и синий']
    ].map(([value,title,subtitle])=>`<label class="theme-choice"><span class="theme-swatch ${value}" aria-hidden="true"></span><input type="radio" name="theme" value="${value}" ${preference===value?'checked':''}><strong>${title}</strong><small>${subtitle}</small></label>`).join('')}</div><div class="settings-note" id="theme-status"></div><label class="settings-row model-neon-setting" id="model-neon-setting" for="model-neon-toggle" hidden><span><strong id="model-neon-label">Неоновое свечение деталей</strong><small id="model-neon-help">Цветные элементы 3D-куба светятся в тёмной теме.</small></span><input type="checkbox" id="model-neon-toggle" aria-labelledby="model-neon-label" aria-describedby="model-neon-help"></label>${modelImageControls()}</section><details class="settings-block"><summary>Физическая клавиатура</summary><h2>Горячие клавиши</h2><div class="keyboard-grid"><div class="keyboard-item"><span>Поиск по библиотеке</span><kbd>/</kbd></div><div class="keyboard-item"><span>Назад</span><kbd>Alt + ←</kbd></div><div class="keyboard-item"><span>Вперёд</span><kbd>Alt + →</kbd></div><div class="keyboard-item"><span>Закрыть изображение / вернуться</span><kbd>Esc</kbd></div></div></details>${window.RG2Platform?.mobileSettings?.() || ''}<section class="settings-block"><h2>О приложении</h2><button type="button" class="build-number" id="app-version" aria-label="Версия и номер сборки">TwistForge · Android ${esc(updateState.currentVersion)}</button><div class="settings-row"><span><strong>Библиотека доступна без интернета</strong><small>Видео и внешние ссылки открываются в браузере.</small></span>${icon('book')}</div><div class="settings-row"><span><strong>Избранное и настройки сохраняются на этом устройстве</strong><small>Можно продолжить с того раздела, на котором вы остановились.</small></span>${icon('star')}</div></section>${updateControls()}</div>`;
    applyTheme();refreshUpdateControls();mountModelImagePreview();
  }
  function renderTools() {
    setBreadcrumbs([{title:'Тренажеры'}]);
    $('#content').innerHTML=hero('Тренажеры','Практика, распознавание алгоритмов и время сборок.','tools','Практика')+`<div class="menu-grid">${orderedTools().map((tool,index)=>`<article class="menu-card${tool.id==='solver'?' solver-entry':''}"><button class="menu-open" data-tool="${esc(tool.id)}"><span class="menu-image">${illustration(tool.id)}</span><span class="menu-copy"><span class="menu-index">${String(index+1).padStart(2,'0')}</span><h3 class="menu-title">${esc(tool.title)}</h3><p class="menu-description">${esc(tool.description || '')}</p></span>${icon('arrow','menu-arrow')}</button></article>`).join('')}</div>`+collectionFooter();
    const coll=phases.get('COLL_CASES');
    if(coll)$('#content .menu-grid').insertAdjacentHTML('beforeend',`<article class="menu-card"><button class="menu-open" data-route="${esc(JSON.stringify({type:'phase',id:coll.id,source:'tools'}))}">
      <span class="menu-image">${lessonsUI.diagram(coll.items[0].lesson.pattern)}</span>
      <span class="menu-copy"><span class="menu-index">3×3</span><h3 class="menu-title">COLL · 40 случаев</h3><p class="menu-description">Распознавание углов, 3D и замеры.</p></span>${icon('arrow','menu-arrow')}</button></article>`);
  }
  function notationName(group) {
    if(group.title)return group.title;
    const size=group.id.match(/^BASIC_(\dX\d)$/i);
    if(size)return 'Кубик '+size[1].replace(/X/i,'×');
    const phaseId=String(group.id).replace(/^BASIC_/,'');
    if(phaseId==='PYRAMINX')return 'Пирамидка Мефферта (Pyraminx)';
    return phases.get(phaseId)?.title || phaseId;
  }
  function renderNotation() {
    const groups=trainerData?.notation || [];
    if(!groups.length){setBreadcrumbs([{title:'Азбука вращений'}]);$('#content').innerHTML=emptyState('Азбука вращений','Справочник вращений сейчас недоступен.');return;}
    const group=groups.find(entry=>entry.id===route.id) || groups[0];
    setBreadcrumbs([{title:'Азбука вращений',route:{type:'notation'}},{title:notationName(group)}]);
    const hint=matchMedia('(pointer:coarse)').matches?'Коснитесь плитки, чтобы посмотреть ход и повернуть модель.':'Наведите курсор на плитку для показа хода. Нажмите, чтобы открыть модель на весь экран.';
    $('#content').innerHTML=`<div class="notation-layout"><div class="page-heading"><div class="eyebrow">Язык вращений</div><h1 class="page-title">Азбука вращений</h1><p>${hint}</p></div>
      <div class="notation-toolbar"><label for="notation-group"><span>Головоломка</span><select id="notation-group">${groups.map(entry=>`<option value="${esc(entry.id)}" ${entry.id===group.id?'selected':''}>${esc(notationName(entry))}</option>`).join('')}</select></label>
      <span class="notation-count">ХОДОВ · ${group.items.length}</span></div><div class="notation-grid">Загрузка моделей…</div></div>`;
    const host=$('.notation-layout');
    let dispose;
    toolDisposer=()=>dispose?.();
    import('./notation/view.mjs').then(({mount})=>{
      if(host.isConnected)dispose=mount(host,{group,title:notationName(group),esc,icon,copyText,image:modelImageSettings});
    }).catch(error=>{
      if(!host.isConnected)return;
      console.error(error);
      host.querySelector('.notation-grid').textContent='Не удалось загрузить модели. Откройте азбуку ещё раз.';
    });
  }
  function renderTool() {
    const tool=toolDefinitions.find(t=>t.id===route.id);if(!tool){renderMissing();return;}
    const selected=tool.id==='solver'&&route.size;
    setBreadcrumbs([{title:'Тренажеры',route:{type:'tools'}},{title:tool.title,route:{type:'tool',id:tool.id}},...(selected?[{title:selected+'×'+selected}]:[])]);
    if(tool.id==='blind-3x3'){
      const host=document.createElement('div');
      host.id='tool-host';
      host.textContent='Открываю тренажёр блайнда…';
      $('#content').replaceChildren(host);
      let cancelled=false,dispose=null;
      toolDisposer=()=>{cancelled=true;dispose?.();};
      const initialScramble=route.scramble;
      import('./blind/tool.mjs').then(module=>{
        if(!cancelled&&host.isConnected)dispose=module.mount(host,{trainerData,initialScramble,openItem,toast,openCourse:()=>navigate({type:'phase',id:'BLIND'})});
      }).catch(error=>{
        if(!cancelled)host.textContent='Не удалось открыть блайнд: '+error.message;
      });
      return;
    }
    if(tool.id==='virtual-puzzles'){
      const host=document.createElement('div');host.id='tool-host';$('#content').replaceChildren(host);host.textContent='Готовлю виртуальную головоломку…';
      let cancelled=false,dispose=null;toolDisposer=()=>{cancelled=true;dispose?.();};
      const initialSpec=route.kind||route.size?{kind:route.kind||'cube',size:Number(route.size)||3}:route.source==='cfop'?{kind:'cube',size:3}:null;
      const initialState=route.source==='cfop'?read('rg2.cfop.input',null):null;
      import('./puzzles/tool.mjs').then(module=>{if(!cancelled&&host.isConnected)dispose=module.mount(host,{initialSpec,initialState,lesson:route.source==='nxn'&&initialSpec?.size>=6&&initialSpec.size<=50?{setup:route.scramble,paint:route.paint,method:'reduction'}:((route.source==='four'&&initialSpec?.size===4)||(route.source==='five'&&initialSpec?.size===5))?{setup:route.scramble,method:'reduction'}:route.source?.startsWith('pocket-')&&initialSpec?.size===2?{setup:route.scramble,method:route.source.slice(7)}:null,onOpenSolver:()=>navigate({type:'tool',id:'cfop-solver'})});}).catch(error=>{if(!cancelled)host.textContent='Не удалось открыть головоломку: '+error.message;});
      return;
    }
    if(tool.id==='solver'){
      const host=document.createElement('div'),controller=new AbortController();
      const {signal}=controller,size=route.size;
      host.id='tool-host';$('#content').replaceChildren(host);host.textContent='Открываю решатель…';
      toolDisposer=()=>controller.abort();
      import('./solver/entry.mjs').then(module=>{
        if(!signal.aborted)return module.mount(host,{size,signal,esc,icon,copy:copyText,navigate,toast,source:route.source,scramble:route.scramble});
      }).catch(error=>{if(!signal.aborted)host.textContent='Не удалось открыть решатель. '+error.message;});
      return;
    }
    $('#content').innerHTML=`<button class="back-link" data-route="${esc(JSON.stringify({type:'tools'}))}">${icon('back')} Тренажеры</button><div class="page-heading"><div class="eyebrow">Практика</div><h1 class="page-title">${tool.title}</h1></div><div id="tool-host" class="tool-host"></div><div id="tool-help"></div>`;
    if(window.RG2Tools?.mount){
      toolDisposer=window.RG2Tools.mount($('#tool-host'),tool.id,{catalog,trainerData,assetRoot:'',trainerDiagram,hideSourceHelp:true,initialScramble:route.scramble,navigatePhase:id=>navigate({type:'phase',id}),openItem,toast});
      const sourceItem=[...items.values()].find(item=>item.kind==='tool' && normalizeTool(item.tool || '')===tool.id);
      const help=sourceItem?.html || trainerData?.help?.[tool.id] || trainerData?.help?.[tool.id==='alphabet'?'azbuka':tool.id];
      const helpHtml=typeof help==='string'?help:help?.html;
      if(helpHtml){$('#tool-help').innerHTML='<details class="tool-help"><summary>Обучалка и помощь</summary><div class="article-body"></div></details>';prepareArticle($('#tool-help .article-body'),helpHtml);}
    } else $('#tool-host').innerHTML=emptyState('Не удалось открыть тренажер','Откройте другой раздел и попробуйте ещё раз.');
  }
  function render() {
    if(typeof toolDisposer==='function'){toolDisposer();toolDisposer=null;}
    renderNavigation();$('#global-search').value=route.type==='search'?route.q || '':'';
    document.title='TwistForge · Android';
    ({phase:renderPhase,item:renderArticle,favorites:renderFavorites,search:renderSearch,settings:renderSettings,tools:renderTools,tool:renderTool,notation:renderNotation,extras:renderExtras}[route.type] || renderMissing)();
    if(route.type==='phase' && window.TwistForgeCourse && route.source!=='tools'){
      $('#content').insertAdjacentHTML('beforeend',window.TwistForgeCourse.navigation(route.id,esc,icon));
    }
    document.dispatchEvent(new CustomEvent('rg2:navigation',{detail:{route:{...route}}}));
    document.querySelectorAll('#content img').forEach(image=>image.addEventListener('error',()=>{image.dataset.loadError='true';image.alt='Не удалось открыть схему';},{once:true}));
  }
  async function copyText(value,label='Алгоритм скопирован') {
    try {await navigator.clipboard.writeText(value);toast(label);return true;}
    catch {
      const input=document.createElement('textarea');input.value=value;input.style.position='fixed';input.style.opacity='0';(document.querySelector('dialog[open]')||document.body).appendChild(input);input.select();const success=document.execCommand('copy');input.remove();toast(success?label:'Не удалось скопировать. Выделите текст и нажмите Ctrl+C.');return success;
    }
  }
  function handleRG2Link(value) {
    let url;try{url=new URL(value);}catch{return;}
    const action=url.hostname.toLowerCase();
    if(action==='pager'){
      const phaseId=resolvePhase(url.searchParams.get('phase') || ''),index=Number(url.searchParams.get('item') || 0),phase=phases.get(phaseId);
      const item=phase?.items.find(entry=>Number(entry.index)===index) || items.get(phaseId+'-'+index) || phase?.items[index];
      if(item)openItem(item.id);else toast('Не удалось открыть связанный материал.');
    }else if(action==='scrmbl')navigate({type:'tool',id:'scramble',scramble:(url.searchParams.get('scram') || '').replace(/_/g,' ')});
    else if(action==='plltest')navigate({type:'tool',id:'pll'});
    else if(action==='ytplay'){
      const link=normalizeInternalLink(value);if(link?.external){const a=document.createElement('a');a.href=link.external;a.target='_blank';a.rel='noopener noreferrer';a.click();}
    }else toast('Этот переход сейчас недоступен.');
  }
  document.addEventListener('click',event=>{
    if(event.defaultPrevented)return;
    const button=event.target.closest('button,a,label');if(!button)return;
    if(button.dataset.tfLessonId){event.preventDefault();openItem(button.dataset.tfLessonId);return;}
    if(button.id==='model-image-reset'){resetModelImageSettings();return;}
    if(button.matches('[data-home]')){event.preventDefault();navigate(defaultRoute());return;}
    if(button.dataset.route){event.preventDefault();try{navigate(JSON.parse(button.dataset.route));}catch{}return;}
    if(button.dataset.openItem){event.preventDefault();openItem(button.dataset.openItem);return;}
    if(button.dataset.favorite){event.preventDefault();toggleFavorite(button.dataset.favorite);return;}
    if(button.matches('[data-focus-algorithm]')){event.preventDefault();toggleAlgorithmFocus(button);return;}
    if(button.dataset.copyAlgorithm){event.preventDefault();copyText(button.dataset.copyAlgorithm,button.dataset.copyLabel);return;}
    if(button.dataset.tool){navigate({type:'tool',id:button.dataset.tool});return;}
    if(button.dataset.reader){readerSize=button.dataset.reader;write('rg2.readerSize',readerSize);const article=$('#article-body');if(article){article.classList.remove('reader-small','reader-normal','reader-large');article.classList.add(`reader-${readerSize}`);}return;}
    if(button.dataset.rg2Link){event.preventDefault();handleRG2Link(button.dataset.rg2Link);return;}
  });
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||document.documentElement.dataset.reviewMode==='on')return;
    const image=event.target.closest('img[data-zoom]');if(!image)return;
    $('#zoom-image').src=image.src;$('#zoom-image').alt=image.alt;$('#image-dialog').showModal();
  });
  document.addEventListener('keydown',event=>{if(event.key==='Enter' && event.target.matches('img[data-zoom]'))event.target.click();});
  document.addEventListener('change',event=>{if(event.target.matches('input[name="theme"]'))setTheme(event.target.value);if(event.target.id==='notation-group')navigate({type:'notation',id:event.target.value});if(event.target.id==='model-neon-toggle')setModelNeon(event.target.checked);});
  document.addEventListener('input',event=>{const key=event.target.dataset.modelImageKey;if(Object.prototype.hasOwnProperty.call(MODEL_IMAGE_FIELDS,key))setModelImageSettings({[key]:Number(event.target.value)});});
  $('#settings-button').addEventListener('click',()=>navigate({type:'settings'}));
  $('#history-back').addEventListener('click',()=>{if(historyIndex>0)history.back();});
  $('#history-forward').addEventListener('click',()=>{if(historyIndex<historyMax)history.forward();});
  $('#sidebar-toggle').addEventListener('click',()=>$('#sidebar').classList.toggle('expanded'));
  $('#zoom-close').addEventListener('click',()=>$('#image-dialog').close());
  $('#image-dialog').addEventListener('click',event=>{if(event.target===$('#image-dialog'))$('#image-dialog').close();});
  $('#global-search').addEventListener('input',event=>{
    const value=event.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{navigate({type:'search',q:value},{replace:route?.type==='search'});$('#global-search').focus();},160);
  });
  document.addEventListener('keydown',event=>{
    const editable=/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
    if(event.key==='/' && !editable && !event.ctrlKey && !event.altKey){event.preventDefault();$('#global-search').focus();$('#global-search').select();return;}
    if(event.altKey && event.key==='ArrowLeft'){event.preventDefault();if(historyIndex>0)history.back();return;}
    if(event.altKey && event.key==='ArrowRight'){event.preventDefault();if(historyIndex<historyMax)history.forward();return;}
    if(event.key==='Escape'){
      if(window.TwistForgeReview?.handleBack?.()){event.preventDefault();return;}
      if($('#image-dialog').open)return;
      if($('#sidebar').classList.contains('expanded')){$('#sidebar').classList.remove('expanded');return;}
      if(editable){document.activeElement.blur();return;}
      if(route?.type==='item'){const item=items.get(route.id);navigate(isAboutItem(item)?{type:'settings'}:item?.phaseId==='__EXTRAS__'?{type:'extras'}:{type:'phase',id:item?.phaseId || defaultRoute().id});}
      else if(route?.type==='tool')navigate(route.id==='solver'&&route.size?{type:'tool',id:'solver'}:{type:'tools'});
      else if(historyIndex>0)history.back();
    }
  });
  window.addEventListener('popstate',event=>{
    if(!catalog)return;route=normalizeRoute(event.state?.route || routeFromHash() || defaultRoute());historyIndex=event.state?.index ?? 0;write('rg2.lastRoute',route);render();$('#workspace').scrollTop=0;
  });
  window.RG2App={ready,navigate,openItem,setTheme,setModelNeon,setModelImageSettings,toast,get catalog(){return catalog;},get trainerData(){return trainerData;},get state(){return {route,themePreference:preference,effectiveTheme:document.documentElement.dataset.theme,modelNeonPreference:modelNeon,modelNeonActive:document.documentElement.dataset.modelNeon==='on',modelImageSettings:{...modelImageSettings},updateStatus:{...updateState},favorites:[...favorites],historyIndex,historyMax,bootError};},get items(){return items;},get phases(){return phases;},sanitizeArticle,handleRG2Link,lessonPath,applyArticlePreview,get version(){return APP_VERSION;}};
  async function initialize() {
    try {
      const [catalogResult,trainerResult]=await Promise.allSettled([fetch('catalog.json').then(response=>{if(!response.ok)throw new Error('catalog '+response.status);return response.json();}),fetch('trainer-data.json').then(response=>response.ok?response.json():null)]);
      if(catalogResult.status!=='fulfilled')throw catalogResult.reason;
      catalog=catalogResult.value;trainerData=trainerResult.status==='fulfilled'?trainerResult.value:null;
      if(window.TwistForgeLessons)lessonsUI=await window.TwistForgeLessons(catalog);
      indexCatalog(catalog);
      route=normalizeRoute(routeFromHash() || read('rg2.lastRoute',null) || defaultRoute());
      if(route.type==='phase' && !phases.has(route.id))route=defaultRoute();
      if(route.type==='item' && !items.has(route.id))route=defaultRoute();
      history.replaceState({rg2:true,route,index:0},'',hashFor(route));render();resolveReady(true);
    }catch(error){
      bootError=String(error);console.error('TwistForge library could not load',error);
      $('#content').innerHTML=`<div class="error-state"><div class="page-heading"><div class="eyebrow">TwistForge · Android</div><h1 class="page-title">Не удалось открыть библиотеку</h1><p>Закройте приложение и откройте его снова. Если это не поможет, восстановите папку приложения из исходного архива.</p></div><button class="action-button" id="retry-load">Попробовать снова ${icon('arrow')}</button></div>`;
      $('#retry-load').addEventListener('click',()=>location.reload());resolveReady(false);
    }
  }
  initialize();
})();
