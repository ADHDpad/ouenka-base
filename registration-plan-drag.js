/* Reorder the registration plan without changing hidden rows or player data. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.OuenkaRegistrationPlanDrag=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const idOf=row=>String(row.id);
 function reorderVisibleRows(rows,visibleIds,orderedIds){
  const old=visibleIds.map(String),next=orderedIds.map(String),set=new Set(old);
  if(old.length!==next.length||set.size!==old.length||new Set(next).size!==old.length||next.some(id=>!set.has(id)))throw Error('表示中の選手が変更されています。');
  const map=new Map(rows.map(row=>[idOf(row),row]));
  if(map.size!==rows.length||old.some(id=>!map.has(id)))throw Error('対象の選手を確認できませんでした。');
  if(old.every((id,i)=>id===next[i]))return null;
  let i=0;
  return rows.map(row=>set.has(idOf(row))?map.get(next[i++]):row);
 }
 function install(list,{canDrag,commit}){
  let drag=null;
  const cards=()=>Array.from(list.children).filter(el=>el.classList.contains('plan-card')&&!el.classList.contains('plan-drag-ghost'));
  function place(){
   if(!drag?.ghost)return;
   const d=drag;
   d.ghost.style.top=(d.y-d.offset)+'px';
   const center=d.y-d.offset+d.height/2;
   const target=cards().find(card=>{
    if(card===d.source)return false;
    const rect=card.getBoundingClientRect();
    return center<rect.top+rect.height/2;
   })||d.ghost;
   if(d.placeholder.nextElementSibling!==target)list.insertBefore(d.placeholder,target);
  }
  function tick(){
   if(!drag?.ghost)return;
   const d=drag,edge=90,head=document.querySelector('.top-menu'),top=Math.max(0,head?.getBoundingClientRect().bottom||0),bottom=window.innerHeight;
   let dy=0;
   if(d.y<top+edge)dy=-Math.min(24,Math.max(0,(top+edge-d.y)/3));
   else if(d.y>bottom-edge)dy=Math.min(24,Math.max(0,(d.y-bottom+edge)/3));
   if(dy){
    const old=window.scrollY;
    window.scrollBy(0,dy);
    if(old!==window.scrollY)place();
   }
   d.raf=window.requestAnimationFrame(tick);
  }
  function begin(){
   const d=drag;if(!d||d.ghost||!d.source.isConnected)return;
   const r=d.source.getBoundingClientRect();
   d.height=r.height;d.offset=d.startY-r.top;
   const placeholder=document.createElement('div');
   placeholder.className='plan-drag-placeholder';
   placeholder.setAttribute('aria-hidden','true');
   placeholder.style.height=r.height+'px';
   list.insertBefore(placeholder,d.source);
   const ghost=d.source.cloneNode(true);
   ghost.classList.add('plan-drag-ghost');
   ghost.removeAttribute('data-id');
   ghost.setAttribute('aria-hidden','true');
   ghost.setAttribute('inert','');
   ghost.querySelectorAll('button,input,select,textarea,a').forEach(el=>el.tabIndex=-1);
   Object.assign(ghost.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
   list.append(ghost);
   d.ghost=ghost;d.placeholder=placeholder;d.oldDisplay=d.source.style.display;
   d.source.style.display='none';
   list.classList.add('plan-drag-active');
   document.body.classList.add('plan-reordering');
   place();d.raf=window.requestAnimationFrame(tick);
  }
  function finish(shouldCommit){
   if(!drag)return;
   const d=drag;drag=null;
   let ordered=null;
   if(d.ghost){
    if(shouldCommit&&canDrag()){
     ordered=Array.from(list.children).flatMap(el=>el===d.placeholder?[d.id]:el!==d.source&&el!==d.ghost&&el.classList.contains('plan-card')?[el.dataset.id]:[]);
    }
    if(d.raf!==undefined)window.cancelAnimationFrame(d.raf);
    d.ghost.remove();d.placeholder.remove();
    d.source.style.display=d.oldDisplay;
    list.classList.remove('plan-drag-active');
    document.body.classList.remove('plan-reordering');
   }
   try{if(list.hasPointerCapture(d.pointerId))list.releasePointerCapture(d.pointerId)}catch{}
   if(ordered&&ordered.length===d.ids.length&&ordered.some((id,i)=>id!==d.ids[i]))commit(d.ids,ordered,d.id);
  }
  list.addEventListener('pointerdown',event=>{
   if(drag||!canDrag()||event.isPrimary===false||event.button!==0)return;
   const handle=event.target.closest?.('.plan-drag-handle');
   if(!handle||handle.disabled||!list.contains(handle))return;
   const source=handle.closest('.plan-card'),ids=cards().map(card=>card.dataset.id);
   if(!source||ids.length<2)return;
   event.preventDefault();
   drag={source,id:source.dataset.id,ids,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,y:event.clientY,ghost:null};
   try{list.setPointerCapture(event.pointerId)}catch{}
  },{passive:false});
  window.addEventListener('pointermove',event=>{
   if(!drag||event.pointerId!==drag.pointerId)return;
   if(!canDrag()||!drag.source.isConnected){finish(false);return;}
   drag.y=event.clientY;
   if(!drag.ghost&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<5)return;
   event.preventDefault();
   if(!drag.ghost)begin();
   place();
  },{passive:false});
  window.addEventListener('pointerup',event=>{if(drag&&event.pointerId===drag.pointerId){if(drag.ghost){drag.y=event.clientY;place();}finish(true)}});
  window.addEventListener('pointercancel',event=>{if(drag&&event.pointerId===drag.pointerId)finish(false)});
  list.addEventListener('lostpointercapture',event=>{if(drag&&event.pointerId===drag.pointerId)finish(false)});
  window.addEventListener('keydown',event=>{if(drag&&event.key==='Escape'){event.preventDefault();finish(false)}});
  window.addEventListener('blur',()=>finish(false));
  window.addEventListener('pagehide',()=>finish(false));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish(false)});
  return {cancel:()=>finish(false)};
 }
 return {reorderVisibleRows,install};
});
