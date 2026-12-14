/* Shared controls; adapters retain their original decoded audio and mixing. */
(()=>{'use strict';let adapter=null,root=null,timer=0,scrubbing=false,lastState={},lastPosition=0,lastAdvance=0,sheet=null,sheetContent=null,sheetSongKey='',keyPending=null,keyAbort=null,sheetPreview=null,previewAnchor=null;
const svg=body=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+body+'</svg>';
const labels=[['previous','前の曲',svg('<path d="M5 4h3v16H5zm14 0v16L8 12z"/>')],['pause','一時停止',svg('<path d="M5 4h5v16H5zm9 0h5v16h-5z"/>')],['play','再生',svg('<path d="M6 3v18l16-9z"/>')],['stop','停止',svg('<path d="M4 4h16v16H4z"/>')],['next','次の曲',svg('<path d="M16 4h3v16h-3zM5 4v16l11-8z"/>')]];
const format=n=>{n=Math.max(0,Number(n)||0);return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')};
function state(){try{return adapter?.state?.()||{}}catch{return {}}}
function update(){if(!root||!adapter)return;const currentAdapter=adapter,s=state();if(adapter!==currentAdapter)return;lastState=s;refreshSheet(s);const time=Math.max(0,Number(s.currentTime)||0),duration=Math.max(0,Number(s.duration)||0);if(s.playing&&time>lastPosition+.005)lastAdvance=performance.now();lastPosition=time;
 const speed=s.speed||1,loading=!!s.busy,pending=keyPending===currentAdapter;if(!currentAdapter.keepVisible&&!loading&&!s.locked&&!s.paused&&(s.ended===true||(duration>0&&time>=duration))){
  // Some adapters keep playing=true after the audio clock reaches its end.
  // Stop only that completed adapter; a callback may already mount the next one.
  if(s.playing){try{const result=currentAdapter.stop?.();Promise.resolve(result).catch(()=>{})}catch{}}
  if(adapter===currentAdapter)hide();return
 }root.classList.toggle('ot-loading',loading);root.querySelector('.ot-title').textContent=loading?'音源を検索中…':(s.title||'応援歌');root.querySelector('.ot-time').textContent=format(time/speed)+' / '+format(duration/speed);const range=root.querySelector('input');range.max=String(duration/speed);if(!scrubbing)range.value=String(Math.min(time,duration)/speed);range.disabled=!duration||!!s.locked||pending||!adapter.seek;
 for(const [action]of labels){const b=root.querySelector('[data-action='+action+']');b.disabled=(!!s.busy&&action!=='stop')||(pending&&action!=='stop')||(!!s.locked&&['previous','pause','play','next'].includes(action))||!adapter[action]||(action==='previous'&&s.hasPrevious===false)||(action==='next'&&s.hasNext===false);if(action==='play')b.classList.toggle('is-playing',!!s.playing)}
 const engine=window.OuenkaPlaybackSpeed;
 const key=adapter.keyState?.() || (engine?.getKey && adapter.seek ? {steps:engine.getKey(),limit:6,available:true}:null);
 const status=root.querySelector('.ot-key');
 status.hidden=!key;
 if(key)status.textContent=pending?'キー変更中…':'キー '+(key.steps>0?'+':'')+key.steps;
 for(const button of root.querySelectorAll('[data-key-step]')){
  const step=Number(button.dataset.keyStep);
  button.hidden=!key;
  button.disabled=!key?.available||loading||!!s.locked||pending||Math.abs(key.steps+step)>key.limit;
 }
 root.dataset.playing=String(!!s.playing);
}
function cancelKey(){
 if(!keyAbort)return;
 keyAbort.abort();
 keyAbort=null;
 keyPending=null;
}
function keyStateFor(value){
 const engine=window.OuenkaPlaybackSpeed;
 return value.keyState?.() || (engine?.getKey && value.seek ? {steps:engine.getKey(),limit:6,available:true}:null);
}
function borrowedControls(value){
 const proxy={isBorrowed:true,keepVisible:true,state:()=>adapter===value?state():{ended:true}};
 for(const action of ['pause','play','previous','next','seek']){
  if(value[action])proxy[action]=(...args)=>adapter===value?value[action](...args):undefined;
 }
 if(value.stop)proxy.stop=async()=>{
  if(adapter!==value)return;
  cancelKey();
  try{await value.stop()}finally{if(adapter===value)hide()}
 };
 proxy.keyState=()=>adapter===value?keyStateFor(value):null;
 proxy.changeKey=step=>adapter===value?changeKey({disabled:false,dataset:{keyStep:String(step)}}):undefined;
 return proxy;
}
async function changeKey(button){
 const current=adapter;
 if(button.disabled||!current||keyPending===current)return;
 const cancellation=new AbortController();
 keyAbort=cancellation;keyPending=current;
 const errorMessage=root.querySelector('.ot-error');
 errorMessage.textContent='';
 let resumeAudio=null;
 update();
 try {
  if (current.changeKey) {
   await current.changeKey(Number(button.dataset.keyStep),cancellation.signal);
  } else {
   const engine=window.OuenkaPlaybackSpeed;
   const old=engine.getKey();
   const target=old+Number(button.dataset.keyStep);
   const audio=current.keyAudio?.();
   if (audio && engine.needsKeyRender(audio.entries,target)) {
    const playback=state();
    if (playback.playing && !playback.paused) {
     resumeAudio=audio;
     await current.pause();
     if (cancellation.signal.aborted || adapter!==current || current.keyAudio?.()?.context!==audio.context) return;
     if (audio.context.state==='running') throw Error('再生を一時停止できませんでした。');
    }
    await engine.prepareKey(audio.context,audio.entries,target,audio.loopStart,cancellation.signal);
   }
   if (cancellation.signal.aborted || adapter!==current) return;
   if (audio && current.keyAudio?.()?.entries!==audio.entries) return;
   const playback=state();
   const lead=playback.playing ? engine.switchLead : 0;
   const position=Math.min(Math.max(0,(playback.duration||0)-.001),(playback.currentTime||0)+lead);
   engine.setKey(target);
   try { await engine.duringSwitch(()=>current.seek(position)); }
   catch (error) { if (adapter===current) engine.setKey(old); throw error; }
  }
 }
 catch(error){if(!cancellation.signal.aborted&&adapter===current)errorMessage.textContent='キーを変更できませんでした。'}
 finally {
  if (!cancellation.signal.aborted && resumeAudio && adapter===current && current.keyAudio?.()?.context===resumeAudio.context &&
      current.keyAudio?.()?.entries===resumeAudio.entries && state().paused) {
   try { await current.play(); }
   catch { if (adapter===current) errorMessage.textContent='再生を再開できませんでした。'; }
  }
  if(keyAbort===cancellation){keyAbort=null;keyPending=null;}
  update();
 }
}
function ensureSheet(){if(sheet)return;const style=document.createElement('style');style.textContent=`
html body dialog.ot-sheet{position:fixed;inset:auto 0 0;margin:0 auto;width:min(760px,100%);max-width:100%;height:min(92dvh,1000px);max-height:92dvh;box-sizing:border-box;padding:0;border:0;border-radius:24px 24px 0 0;background:var(--site-bg,#f5f8fc);color:var(--site-text,#153451);overflow:hidden;box-shadow:0 -10px 50px #001a3333;z-index:12000}html body dialog.ot-sheet[open]{display:flex;flex-direction:column;animation:ot-sheet-in .32s cubic-bezier(.22,.7,.2,1)}.ot-sheet::backdrop{background:#00152688}.ot-sheet-head{display:flex;align-items:center;justify-content:flex-end;padding:14px 18px;gap:12px;background:var(--site-menu-background,#071d33);color:var(--site-menu-ink,#fff);flex-shrink:0}.ot-sheet-head h2{font-size:16px;margin:0;flex:1}.ot-sheet-head h2[hidden],.ot-sheet-playlist[hidden]{display:none!important}html body dialog.ot-sheet .ot-sheet-head :is(.ot-sheet-playlist > button,.ot-sheet-favorite > button,.ot-sheet-head > button){
 box-sizing:border-box!important;position:static!important;display:grid!important;place-items:center!important;flex:0 0 44px!important;
 width:44px!important;min-width:44px!important;max-width:44px!important;
 height:44px!important;min-height:44px!important;max-height:44px!important;
 margin:0!important;padding:0!important;line-height:1!important;
}.ot-sheet-favorite[hidden]{display:none!important}.ot-sheet-favorite{flex:0 0 auto}.ot-sheet-head > button{align-self:center;display:grid;place-items:center;line-height:1}html body dialog.ot-sheet .ot-sheet-head > button[hidden]{display:none!important}.ot-sheet-head button{min-width:44px;min-height:44px;border:1px solid currentColor;border-radius:8px;background:transparent;color:inherit;font-size:24px}.ot-sheet-body{overflow:auto;flex:1;min-height:0;padding:20px;overscroll-behavior:contain}.ot-song-card{box-sizing:border-box;width:100%;min-height:min-content;aspect-ratio:3/4;display:flex;flex-direction:column;justify-content:safe center;align-items:center;padding:24px 18px;border-radius:16px;background:var(--site-bar-background,linear-gradient(135deg,#0b2f55,#168ac0));color:var(--site-bar-ink,#fff);text-align:center}.ot-song-card[hidden]{display:none!important}.ot-song-card h3{font-size:clamp(20px,5vw,30px);line-height:1.5;margin:0 0 12px;color:inherit!important}.ot-song-team{font-size:14px;margin:0 0 18px;opacity:.9}.ot-song-lyrics{font-size:clamp(16px,4.2vw,22px);line-height:2;white-space:pre-wrap;overflow-wrap:anywhere;margin:0;color:inherit}html body .ot-sheet .ouenka-transport.fixed{position:static;transform:none;flex-shrink:0;width:100%;border-radius:0;box-shadow:0 -3px 18px #0002}.ot-sheet .ot-title{pointer-events:none}.ot-sheet-open{overflow:hidden!important}.ot-sheet-closing{animation:ot-sheet-out .24s ease-in forwards!important}@keyframes ot-sheet-in{from{transform:translateY(100%)}to{transform:translateY(0)}}@keyframes ot-sheet-out{to{transform:translateY(100%)}}@media(prefers-reduced-motion:reduce){html body dialog.ot-sheet[open],.ot-sheet-closing{animation:none!important}}
`;document.head.append(style);sheet=document.createElement('dialog');sheet.className='ot-sheet';sheet.setAttribute('aria-label','再生画面');sheet.innerHTML='<div class="ot-sheet-head"><h2 hidden></h2><span class="ot-sheet-playlist" hidden></span><span class="ot-sheet-favorite" hidden></span><button class="ot-report" type="button" hidden aria-label="応援歌の誤りを報告"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/></svg></button><button type="button" aria-label="再生画面を閉じる">⌄</button></div><div class="ot-sheet-body"><article class="ot-song-card"><h3></h3><p class="ot-song-team"></p><p class="ot-song-lyrics"></p></article></div>';sheetContent=sheet.querySelector('.ot-sheet-body');document.body.append(sheet);sheet.querySelector('.ot-sheet-head > button:not(.ot-report)').onclick=closeSheet;sheet.addEventListener('cancel',e=>{e.preventDefault();closeSheet()});sheet.addEventListener('click',e=>{if(e.target===sheet)closeSheet()});let touchY=null;sheet.querySelector('.ot-sheet-head').addEventListener('touchstart',e=>touchY=e.touches[0].clientY,{passive:true});sheet.querySelector('.ot-sheet-head').addEventListener('touchend',e=>{if(touchY!==null&&e.changedTouches[0].clientY-touchY>60)closeSheet();touchY=null},{passive:true});sheet.addEventListener('close',restoreSheet)}
function refreshSheet(s){if(!sheet||sheetPreview)return;const song=s.song||{},favorite=sheet.querySelector(".ot-sheet-favorite"),playlist=sheet.querySelector(".ot-sheet-playlist"),registered=!!(!s.busy&&(song.player_name||song.name)&&(song.production_number??song.productionNumber)),canFavorite=registered&&!!window.OuenkaFavorites,canAdd=registered&&!!window.OuenkaPlaylists?.button,songKey=registered?String(song.player_name||song.name)+"#"+String(song.production_number??song.productionNumber):"",key=JSON.stringify([songKey,canFavorite,canAdd,s.title,song.name,song.lyrics,song.lyric,s.lyrics,song.team,song.team_name]);if(key===sheetSongKey)return;sheetSongKey=key;
 const report=sheet.querySelector('.ot-report');
 report.hidden=!registered||!window.OuenkaSongFeedback;
 report.onclick=()=>window.OuenkaSongFeedback.open(song,'report');
 favorite.hidden=!canFavorite;favorite.replaceChildren();if(canFavorite)favorite.append(window.OuenkaFavorites.button(song));
 playlist.hidden=!canAdd;playlist.replaceChildren();
 if(canAdd){
  const add=window.OuenkaPlaylists.button(song);
  add.textContent='＋';
  add.setAttribute('aria-label','プレイリストに追加');
  add.title='プレイリストに追加';
  playlist.append(add);
 }
 const palette=window.OuenkaTeamColors;
 const teamName=song.team||song.team_name;
 const card=sheet.querySelector('.ot-song-card');
 const useBlackText=teamName==='福岡ソフトバンクホークス'||teamName==='阪神タイガース';
 card.style.background=teamName&&palette?palette.css(palette.get(teamName),palette.getWidth(teamName)):'';
 card.style.color=useBlackText?'#000000':'#ffffff';
 sheet.querySelector('.ot-song-card h3').textContent=song.name||s.title||'応援歌';sheet.querySelector('.ot-song-team').textContent=song.team||song.team_name||'';sheet.querySelector('.ot-song-lyrics').textContent=String(song.lyrics||song.lyric||s.lyrics||'歌詞は登録されていません。').replace(/<br\s*\/?\s*>/gi,'\n').replace(/\\n/g,'\n');sheetContent.scrollTop=0}
function restoreSheet(){
 document.body.classList.remove('ot-sheet-open');
 if(sheetPreview){
  previewAnchor.replaceWith(sheetPreview);
  sheetPreview=null;
  previewAnchor=null;
 }
 if(root){
  document.body.append(root);
  if(!root.hidden)root.querySelector('.ot-title').focus({preventScroll:true});
 }
}
function openSheet(){
 if(!root||root.hidden)return;
 ensureSheet();
 if(sheet.open||sheetPreview)return;
 const preview=adapter?.getSheetPreview?.();
 const label=preview?'動画プレビュー':'再生画面';
 sheet.setAttribute('aria-label',label);
 const heading=sheet.querySelector('.ot-sheet-head h2');
 heading.hidden=!preview;
 heading.textContent=preview?label:'';
 sheet.querySelector('.ot-sheet-head > button:not(.ot-report)').setAttribute('aria-label',label+'を閉じる');
 sheetContent.querySelector('.ot-song-card').hidden=!!preview;
 if(preview){
  sheet.querySelector(".ot-report").hidden=true;
  sheet.querySelector(".ot-sheet-favorite").hidden=true;
  sheet.querySelector(".ot-sheet-playlist").hidden=true;
  sheetSongKey="";
  sheetPreview=preview;
  previewAnchor=document.createComment('transport preview');
  preview.before(previewAnchor);
  sheetContent.append(preview);
  sheetContent.scrollTop=0;
 }else refreshSheet(state());
 sheet.append(root);
 sheet.showModal();
 document.body.classList.add('ot-sheet-open');
}
function closeSheet(){if(!sheet?.open||sheet.classList.contains('ot-sheet-closing'))return;sheet.classList.add('ot-sheet-closing');setTimeout(()=>{sheet.close();sheet.classList.remove('ot-sheet-closing')},matchMedia('(prefers-reduced-motion:reduce)').matches?0:240)}
function mount(value,{host=null}={}){
 if(adapter!==value)cancelKey();
 adapter=value;
 if(!value.isBorrowed)window.OuenkaNavigation?.claim(value,borrowedControls(value));lastAdvance=0;lastPosition=0;if(!root){const style=document.createElement('style');style.textContent=`.ouenka-transport[hidden]{display:none!important}html body .ouenka-transport{box-sizing:border-box;background:#071d33;color:#fff;border:1px solid #2b587e;border-radius:12px;padding:8px 10px 10px;z-index:1100;font:14px system-ui;box-shadow:0 -3px 16px #0002;text-align:center}
html body .ouenka-transport.fixed{
  position:fixed;inset:auto auto 0 50%;transform:translateX(-50%);width:min(760px,100%);
  margin:0;border-radius:12px 12px 0 0;
  padding-bottom:calc(10px + env(safe-area-inset-bottom, 0px) + var(--ot-bottom-gap, 0px));
}
html body .ouenka-transport .ot-title{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px;line-height:28px;font-weight:750;margin:0 0 5px;text-align:center;cursor:pointer}html body .ouenka-transport .ot-buttons{display:flex;flex-wrap:nowrap;justify-content:center;align-items:center;gap:6px}html body .ouenka-transport .ot-buttons button{box-sizing:border-box;display:flex;flex-direction:column;flex:0 1 54px;gap:3px;align-items:center;justify-content:center;width:54px;min-width:0;max-width:62px;height:50px;min-height:50px;margin:0;padding:4px 2px;background:#153c5d;color:#fff;border:1px solid #396184;border-radius:9px;font:20px/1 system-ui;letter-spacing:normal;cursor:pointer;overflow:hidden}html body .ouenka-transport .ot-buttons button>span{display:flex;align-items:center;justify-content:center;line-height:1}html body .ouenka-transport .ot-buttons button svg{display:block;width:20px;height:20px;fill:currentColor}html body .ouenka-transport .ot-buttons button small{display:block;font:10px/1.2 system-ui;white-space:nowrap;word-break:normal;letter-spacing:normal}html body .ouenka-transport .ot-buttons button[data-action=play]{flex-basis:62px;background:#0877d6;width:62px;height:50px;min-height:50px}html body .ouenka-transport .ot-buttons button:disabled{opacity:.4;cursor:default}html body .ouenka-transport .ot-seek{display:flex;align-items:center;gap:10px;margin-top:6px}html body .ouenka-transport .ot-seek input{box-sizing:border-box;flex:1;min-width:0;width:auto;max-width:none;margin:0;padding:0;height:26px;min-height:26px;accent-color:#4baaff}html body .ouenka-transport [hidden]{display:none!important}html body .ouenka-transport .ot-key,html body .ouenka-transport .ot-time{white-space:nowrap;font-size:12px;line-height:1.4;font-variant-numeric:tabular-nums}@media(pointer:coarse){html body{--ot-bottom-gap:12px}}body:has(> .ouenka-transport.fixed:not([hidden])){padding-bottom:calc(165px + env(safe-area-inset-bottom, 0px) + var(--ot-bottom-gap, 0px))!important}body:has(.ouenka-transport) #homeMiniPlayer,body:has(.ouenka-transport) #miniPlayer{display:none!important}`;document.head.append(style);root=document.createElement('section');root.className='ouenka-transport';root.setAttribute('aria-label','共通プレイヤー');root.innerHTML='<span class="ot-title"></span><div class="ot-buttons"><button type="button" data-key-step="-1" aria-label="キーを半音下げる" hidden><span>♭</span><small>キー −</small></button>'+labels.map(([key,label,icon])=>'<button type="button" data-action="'+key+'" aria-label="'+label+'"><span>'+icon+'</span><small>'+label+'</small></button>').join('')+'<button type="button" data-key-step="1" aria-label="キーを半音上げる" hidden><span>♯</span><small>キー ＋</small></button></div><div class="ot-seek"><span class="ot-time"></span><span class="ot-key" role="status" hidden></span><input type="range" min="0" max="0" step="0.01" value="0" aria-label="再生位置（秒）"></div><div class="ot-error" role="status"></div>';
 const title=root.querySelector('.ot-title');title.tabIndex=0;title.setAttribute('role','button');title.setAttribute('aria-label','再生画面を開く');title.onclick=openSheet;title.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openSheet()}};root.addEventListener('click',async e=>{const keyButton=e.target.closest('[data-key-step]');if(keyButton)return changeKey(keyButton);if(!e.target.closest('button,input,.ot-title'))openSheet();const action=e.target.closest('[data-action]')?.dataset.action;if(!action||!adapter?.[action]||(keyPending===adapter&&action!=='stop'))return;try{root.querySelector('.ot-error').textContent='';const current=adapter;if(action==='stop')cancelKey();await current[action]();if(action==='stop'&&adapter===current)hide();else update()}catch(error){root.querySelector('.ot-error').textContent=adapter?.errorMessage?.(error)??(error.message||'操作できませんでした')}});const range=root.querySelector('input');range.addEventListener('input',()=>{scrubbing=true;root.querySelector('.ot-time').textContent=format(range.value)+' / '+format(range.max)});range.addEventListener('change',async()=>{try{if(keyPending!==adapter)await adapter?.seek?.(Number(range.value)*(lastState.speed||1))}catch(error){root.querySelector('.ot-error').textContent=adapter?.errorMessage?.(error)??error.message}finally{scrubbing=false;update()}});
 }root.querySelector('.ot-title').setAttribute('aria-label',adapter.getSheetPreview?'動画プレビューを開く':'再生画面を開く');if(sheet?.open)sheet.append(root);else document.body.append(root);root.classList.add('fixed');root.hidden=false;if(timer)clearInterval(timer);timer=setInterval(update,200);update();return root}
function hide(){const previous=adapter;cancelKey();if(sheet?.open)sheet.close();for(const id of ['homeMiniPlayer','miniPlayer']){const legacy=document.getElementById(id);if(legacy)legacy.hidden=true}if(root)root.hidden=true;adapter=null;lastState={};lastPosition=0;lastAdvance=0;scrubbing=false;clearInterval(timer);timer=0;if(previous&&!previous.isBorrowed)window.OuenkaNavigation?.release(previous)}
window.OuenkaTransport={mount,update,hide,state,borrowed:()=>!!adapter?.isBorrowed,openSheet,closeSheet,healthy:()=>!!lastState.playing&&(performance.now()-lastAdvance<1500)&&lastPosition>0,paused:()=>!!lastState.paused,format};
})();
