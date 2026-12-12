function available(e) {
  return !e.defaultPrevented && !e.isComposing && !e.altKey && !e.metaKey && !e.ctrlKey &&
    !e.target.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"],[role="slider"],dialog') &&
    !e.currentTarget.querySelector('dialog[open],[aria-modal="true"]');
}

export function lessonKeys(doc,{signal,navigate,step,variant}) {
  doc.addEventListener('keydown',e=>{
    if(!available(e) || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    const horizontal=e.key==='ArrowRight'||e.key==='ArrowLeft';
    const direction=e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1;
    if(!horizontal && e.shiftKey)return;
    e.preventDefault();
    if(e.repeat)return;
    if(!horizontal)variant(direction);
    else if(e.shiftKey)step(direction);
    else navigate(direction);
  },{signal});
}

export function gridKeys(grid,signal) {
  grid.ownerDocument.addEventListener('keydown',e=>{
    const tiles=[...grid.querySelectorAll('.oll-open')].filter(tile=>!tile.closest('[hidden]'));
    if(!available(e) || e.shiftKey || !tiles.length)return;
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    if(!grid.contains(e.target) && !['BODY','MAIN','DIV'].includes(e.target.tagName))return;
    const current=tiles.indexOf(e.target.closest?.('.oll-open'));
    const columns=tiles.findIndex(tile=>tile.parentElement.offsetTop!==tiles[0].parentElement.offsetTop);
    const stride=columns>0?columns:tiles.length;
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-stride,ArrowDown:stride}[e.key];
    e.preventDefault();
    const next=current<0?0:Math.min(tiles.length-1,Math.max(0,current+delta));
    tiles[next].focus({preventScroll:true});
    tiles[next].scrollIntoView({block:'nearest'});
  },{signal});
}
