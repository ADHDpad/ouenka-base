(() => {
  'use strict';
  const ID='analysisSongDetail';
  const states=new WeakMap();
  let note,heading,body,active=null;
  function el(tag,cls,text) {
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function close(restoreFocus=false) {
    const previous=active;
    if(active)active.setAttribute('aria-expanded','false');
    active=null;
    if(note)note.hidden=true;
    if(restoreFocus)previous?.focus?.({preventScroll:true});
  }
  function createNote() {
    if(note)return;
    note=el('div','analysis-song-detail');note.id=ID;note.hidden=true;
    note.setAttribute('role','region');note.setAttribute('aria-labelledby',ID+'Heading');
    const top=el('div','analysis-song-detail-top');
    heading=el('strong','analysis-song-detail-heading');heading.id=ID+'Heading';
    const dismiss=el('button','analysis-song-detail-dismiss','×');dismiss.type='button';
    dismiss.setAttribute('aria-label','該当曲を閉じる');
    dismiss.addEventListener('click',()=>close(true));
    top.append(heading,dismiss);
    body=el('div','analysis-song-detail-body');body.setAttribute('aria-live','polite');
    note.append(top,body);document.body.append(note);
    document.addEventListener('pointerdown',event=>{
      if(active&&!note.contains(event.target)&&!active.contains(event.target))close();
    },true);
    document.addEventListener('keydown',event=>{
      if(active&&event.key==='Escape'){event.preventDefault();close(true)}
    });
    window.addEventListener('resize',()=>close());
    window.addEventListener('scroll',event=>{if(!note?.contains(event.target))close()},{capture:true,passive:true});
  }
  function show(target,data) {
    if(!target.isConnected)return;
    createNote();
    if(active&&active!==target)active.setAttribute('aria-expanded','false');
    active=target;active.setAttribute('aria-expanded','true');
    heading.textContent=data.title;
    const rows=typeof data.rows==='function'?data.rows():data.rows;
    const unique=new Map();
    for(const song of rows||[]){
      const key=String(song.name??song.player_name??'').normalize('NFKC').trim()+'#'+String(song.productionNumber??song.production_number??'');
      if(!unique.has(key))unique.set(key,song);
    }
    const matches=[...unique.values()];
    const total=matches.length;
    body.replaceChildren(el('p','analysis-song-detail-count',total?'該当 '+total.toLocaleString('ja-JP')+'曲'+(total>3?'（うち3曲）':''):'該当する応援歌はありません。'));
    if(total){
      const list=el('ol','analysis-song-detail-list');
      for(const song of matches.slice(0,3)){
        const item=el('li');
        const name=el('strong','',String(song.name??song.player_name??''));
        const number=song.productionNumber??song.production_number;
        const registeredKey=window.OuenkaKeyFilter?.keyOf(song);
        const description=[song.team||'球団未設定',number!=null?'制作番号 '+number:'',registeredKey?window.OuenkaKeyFilter.label(registeredKey):''].filter(Boolean).join(' ／ ');
        item.append(name,el('small','',description));list.append(item);
      }
      body.append(list);
    }
    if(data.hint)body.append(el('p','analysis-song-detail-hint',data.hint));
    note.style.left='0px';note.style.top='0px';note.hidden=false;
    const anchor=target.getBoundingClientRect(),box=note.getBoundingClientRect(),viewport=window.visualViewport;
    const leftEdge=viewport?.offsetLeft||0,topEdge=viewport?.offsetTop||0;
    const rightEdge=leftEdge+(viewport?.width||window.innerWidth),bottomEdge=topEdge+(viewport?.height||window.innerHeight);
    const pad=8,gap=6;
    const left=Math.max(leftEdge+pad,Math.min(anchor.left+(anchor.width-box.width)/2,rightEdge-box.width-pad));
    let top=anchor.top-box.height-gap;
    if(top<topEdge+pad)top=anchor.bottom+gap;
    top=Math.max(topEdge+pad,Math.min(top,bottomEdge-box.height-pad));
    note.style.left=left+'px';note.style.top=top+'px';
  }
  function attach(target,data,options={}) {
    if(!target)return;
    // Stable dashboard nodes are updated on each render without duplicating listeners.
    const previous=states.get(target);
    if(previous){previous.data=data;if(!options.preserveClick&&!options.pointerOnly)target.setAttribute('aria-label',data.title+'：該当曲を表示');return}
    createNote();
    const state={data};states.set(target,state);
    let timer=null,origin=null,moved=false,held=false;
    const cancel=()=>{if(timer!==null)clearTimeout(timer);timer=null;origin=null};
    const open=()=>show(target,state.data);
    target.classList.add('analysis-detail-trigger');
    if(!options.preserveClick&&!options.pointerOnly){
      target.setAttribute('tabindex','0');
      if(target.tagName!=='TR')target.setAttribute('role','button');
      target.setAttribute('aria-label',data.title+'：該当曲を表示');
    }
    target.setAttribute('aria-expanded','false');target.setAttribute('aria-controls',ID);
    target.addEventListener('pointerdown',event=>{
      if(event.isPrimary===false||event.button!==0)return;
      cancel();moved=false;held=false;
      origin={x:event.clientX,y:event.clientY,id:event.pointerId};
      timer=setTimeout(()=>{timer=null;held=true;open()},450);
    },{passive:true});
    target.addEventListener('pointermove',event=>{
      if(origin&&event.pointerId===origin.id&&Math.hypot(event.clientX-origin.x,event.clientY-origin.y)>10){moved=true;cancel()}
    },{passive:true});
    for(const type of ['pointerup','pointercancel','pointerleave','lostpointercapture'])target.addEventListener(type,cancel);
    target.addEventListener('contextmenu',event=>{
      event.preventDefault();cancel();
      if(!moved){held=true;if(active!==target)open()}
    });
    target.addEventListener('click',event=>{
      if(held){held=false;event.preventDefault();event.stopImmediatePropagation();return}
      if(!options.preserveClick&&(!moved||event.detail===0))open();
    },true);
    if(!options.preserveClick&&!options.pointerOnly)target.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();open()}
    });
    if(options.preserveClick)target.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' ')held=false;
      if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();open()}
    });
  }
  window.OuenkaAnalysisDetails={attach,close};
})();
