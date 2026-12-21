(() => {
  'use strict';
  const NOTE_ID = 'songbookQuizRateDetail';
  let active = null, note = null, heading, body;
  function node(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function close() {
    if (active) active.setAttribute('aria-expanded', 'false');
    active = null;
    if (note) note.hidden = true;
  }
  function createNote() {
    if (note) return note;
    note = node('div', 'songbook-rate-detail');
    note.id = NOTE_ID;
    note.hidden = true;
    note.setAttribute('role', 'region');
    note.setAttribute('aria-labelledby', NOTE_ID + '-heading');
    const top = node('div', 'songbook-rate-detail-top');
    heading = node('strong', 'songbook-rate-detail-heading');
    heading.id = NOTE_ID + '-heading';
    const dismiss = node('button', 'songbook-rate-detail-dismiss', '×');
    dismiss.type = 'button';
    dismiss.setAttribute('aria-label', '正答率の内訳を閉じる');
    dismiss.addEventListener('click', () => {
      const previous = active;
      close();
      previous?.focus?.({preventScroll:true});
    });
    top.append(heading, dismiss);
    body = node('div', 'songbook-rate-detail-counts');
    body.setAttribute('aria-live', 'polite');
    note.append(top, body);
    document.body.append(note);
    document.addEventListener('pointerdown', event => {
      if (active && !note.contains(event.target) && !active.contains(event.target)) close();
    }, true);
    document.addEventListener('keydown', event => {
      if (active && event.key === 'Escape') {event.preventDefault();close();}
    });
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, {capture:true,passive:true});
    return note;
  }
  function show(row, bar, data) {
    if (!row.isConnected) return;
    createNote();
    if (active && active !== row) active.setAttribute('aria-expanded', 'false');
    active = row;
    row.setAttribute('aria-expanded', 'true');
    heading.textContent = data.songName + '｜' + data.title + 'クイズ';
    body.replaceChildren();
    if (!data.available) {
      body.append(node('p', 'songbook-rate-detail-unavailable', '集計データを取得できていません。'));
    } else {
      for (const [label, number] of [['正答数', data.correct], ['出題数', data.total]]) {
        const item = node('div','songbook-rate-detail-line');
        item.append(node('span', '', label),node('strong', '', String(number) + ' 回'));
        body.append(item);
      }
    }
    note.style.left = '0px';
    note.style.top = '0px';
    note.hidden = false;
    const anchor = bar.getBoundingClientRect(), box = note.getBoundingClientRect();
    const viewport = window.visualViewport;
    const leftEdge = viewport?.offsetLeft || 0, topEdge = viewport?.offsetTop || 0;
    const rightEdge = leftEdge + (viewport?.width || window.innerWidth), bottomEdge = topEdge + (viewport?.height || window.innerHeight);
    const pad = 8, gap = 6;
    const left = Math.max(leftEdge+pad, Math.min(anchor.left+(anchor.width-box.width)/2,rightEdge-box.width-pad));
    let top = anchor.top-box.height-gap;
    if (top<topEdge+pad) top=anchor.bottom+gap;
    top = Math.max(topEdge+pad,Math.min(top,bottomEdge-box.height-pad));
    note.style.left = left+'px';
    note.style.top = top+'px';
  }
  function attach(row, bar, data) {
    createNote();
    let timer = null, origin = null, moved = false;
    const cancel = () => {
      if (timer!==null) clearTimeout(timer);
      timer=null;origin=null;
    };
    const open = () => show(row,bar,data);
    row.classList.add('songbook-rate-detail-trigger');
    row.setAttribute('tabindex', '0');
    row.setAttribute('role', 'button');
    row.setAttribute('aria-label', (row.title || data.title) + '、正答数と出題数を表示');
    row.setAttribute('aria-expanded','false');
    row.setAttribute('aria-controls',NOTE_ID);
    row.addEventListener('pointerdown', event => {
      if (event.isPrimary===false || event.button!==0) return;
      cancel();
      moved=false;
      origin={x:event.clientX,y:event.clientY,id:event.pointerId};
      timer=setTimeout(()=>{timer=null;open()},450);
    }, {passive:true});
    row.addEventListener('pointermove', event => {
      if (origin && event.pointerId===origin.id && Math.hypot(event.clientX-origin.x,event.clientY-origin.y)>10) {moved=true;cancel();}
    }, {passive:true});
    for (const type of ['pointerup','pointercancel','pointerleave','lostpointercapture']) row.addEventListener(type,cancel);
    row.addEventListener('click', event => {if (!moved || event.detail===0) open();});
    row.addEventListener('contextmenu', event => {event.preventDefault();cancel();open()});
    row.addEventListener('keydown', event => {
      if (event.key==='Enter'||event.key===' ') {event.preventDefault();open();}
    });
  }
  window.OuenkaSongbookRateDetails = {attach,close};
})();
