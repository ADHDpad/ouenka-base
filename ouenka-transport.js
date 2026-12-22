/* Shared controls; adapters retain their original decoded audio and mixing. */
(()=>{'use strict';let adapter=null,root=null,timer=0,scrubbing=false,lastState={},lastPosition=0,lastAdvance=0,sheet=null,sheetContent=null,sheetSongKey='',keyPending=null,keyAbort=null,sheetPreview=null,previewAnchor=null,loop=false,looping=false;
let displayedSong='',songSlide=null;
const svg=body=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+body+'</svg>';
const labels=[['previous','前の曲',svg('<path d="M12 4v16L2 12zm10 0v16l-10-8z"/>')],['pause','一時停止',svg('<path d="M5 4h5v16H5zm9 0h5v16h-5z"/>')],['play','再生',svg('<path d="M6 3v18l16-9z"/>')],['stop','停止',svg('<path d="M4 4h16v16H4z"/>')],['next','次の曲',svg('<path d="M2 4v16l10-8zm10 0v16l10-8z"/>')]];
const format=n=>{n=Math.max(0,Number(n)||0);return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')};
function state(){try{return adapter?.state?.()||{}}catch{return {}}}
function update(){if(!root||!adapter)return;const currentAdapter=adapter,s=state();if(adapter!==currentAdapter)return;lastState=s;const noLoop=s.allowLoop===false;if(noLoop)loop=false;root.querySelector("[data-loop]").disabled=noLoop;refreshSheet(s);const time=Math.max(0,Number(s.currentTime)||0),duration=Math.max(0,Number(s.duration)||0);if(s.playing&&time>lastPosition+.005)lastAdvance=performance.now();lastPosition=time;
 const speed=s.speed||1,loading=!!s.busy,pending=keyPending===currentAdapter||!!s.transformPending;if(!currentAdapter.keepVisible&&!loading&&!pending&&!s.locked&&!s.paused&&(s.ended===true||(duration>0&&time>=duration))){
  // Some adapters keep playing=true after the audio clock reaches its end.
  // Stop only that completed adapter; a callback may already mount the next one.
  if(loop&&!looping&&currentAdapter.play){looping=true;Promise.resolve().then(async()=>{await currentAdapter.seek?.(0);await currentAdapter.play();}).catch(()=>{loop=false}).finally(()=>{looping=false});return}if(looping)return;
 if(s.playing){try{const result=currentAdapter.stop?.();Promise.resolve(result).catch(()=>{})}catch{}}
  if(adapter===currentAdapter)hide();return
 }root.classList.toggle('ot-loading',loading);root.querySelector('.ot-title-name').textContent=loading?'音源を検索中…':(s.song?.name||s.song?.player_name||s.title||'応援歌');root.querySelector('.ot-title-team').textContent=s.song?.team||s.song?.team_name||'';const miniFav=root.querySelector('.ot-mini-fav');const fk=JSON.stringify([s.song?.name,s.song?.player_name,s.song?.production_number,s.song?.productionNumber]);if(miniFav.dataset.key!==fk){miniFav.dataset.key=fk;miniFav.replaceChildren();if(s.song&&(s.song.production_number??s.song.productionNumber)!=null&&window.OuenkaFavorites)miniFav.append(window.OuenkaFavorites.button(s.song));}root.querySelector('.ot-time').textContent=format(time/speed)+' / '+format(duration/speed);const range=root.querySelector('input');range.max=String(duration/speed);if(!scrubbing)range.value=String(Math.min(time,duration)/speed);range.disabled=!duration||!!s.locked||pending||!adapter.seek;
 for(const [action]of labels.filter(x=>x[0]!=='pause')){const b=root.querySelector('[data-action='+action+']');b.disabled=!!s.busy||(pending&&action!=='stop')||(!!s.locked&&['previous','pause','play','next'].includes(action))||(!adapter[action]&&!(action==='previous'&&adapter.seek))||(action==='next'&&s.hasNext===false);if(action==='play'){b.classList.toggle('is-playing',!!s.playing);b.querySelector('span').innerHTML=labels.find(x=>x[0]===(s.playing?'pause':'play'))[2];b.querySelector('small').textContent=s.playing?'一時停止':'再生'}}
 const engine=window.OuenkaPlaybackSpeed;
 const key=adapter.keyState?.() || (engine?.getKey && adapter.seek ? {steps:engine.getKey(),limit:6,available:true}:null);
 const status=root.querySelector('.ot-key');
 status.hidden=!key;
 if(key)status.textContent=pending?'キー変更中…':'KEY '+(key.steps>0?'+':'')+key.steps;
 for(const button of root.querySelectorAll('[data-key-step]')){
  const step=Number(button.dataset.keyStep);
  button.hidden=false;
  button.disabled=!key?.available||loading||!!s.locked||pending||Math.abs(key.steps+step)>key.limit;
 }
 root.dataset.playing=String(!!s.playing);
 const song=s.song||{};
 applyTransportPalette(root,song);
 if(sheet)applyTransportPalette(sheet,song,true);
 root.querySelector('.ot-bpm').textContent='BPM '+(song.tempo||song.bpm||'—');root.querySelector('.ot-loop').textContent='LOOP '+(loop?'ON':'OFF');root.querySelector('[data-loop]').setAttribute('aria-pressed',String(loop));root.querySelector('.ot-mode').textContent=s.modeTitle||'個人再生';root.querySelector('.ot-elapsed').textContent=format(time/speed);root.querySelector('.ot-duration').textContent=format(duration/speed);
}
function applyTransportPalette(element,song,isSheet=false){
 const team=song.team||song.team_name||'その他';
 element.classList.toggle('ot-yellow-controls',['阪神タイガース','福岡ソフトバンクホークス'].includes(team));
 const palette=window.OuenkaTeamColors;
 if(!palette)return;
 const colors=palette.get(team);
 const gradient=palette.css(colors,palette.getWidth(team));
 const theme=window.OuenkaSiteTheme;
 const settings=theme?.read?.()||theme?.defaults||{};
 const useGradient=settings.buttonBackground==='gradient'||
  (settings.buttonBackground==='titlebar'&&settings.gradient&&settings.menuBar!=='white');
 const buttonBackground=useGradient?gradient:colors[0];
 if(isSheet){
  element.style.setProperty('--ot-sheet-bg',gradient);
  element.classList.toggle('ot-yellow-sheet',['阪神タイガース','福岡ソフトバンクホークス'].includes(team));
 }else{
  element.style.setProperty('--ot-gradient',gradient);
 }
 element.style.setProperty('--ot-button-bg',buttonBackground);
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
 const proxy={isBorrowed:true,keepVisible:true,state:()=>adapter===value?{...state(),transformPending:keyPending===value}:{ended:true}};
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
}.ot-sheet-favorite[hidden]{display:none!important}.ot-sheet-favorite{flex:0 0 auto}.ot-sheet-head button{min-width:44px;min-height:44px;border:1px solid currentColor;border-radius:8px;background:transparent;color:inherit;font-size:24px}.ot-sheet-body{overflow:auto;flex:1;min-height:0;padding:20px;overscroll-behavior:contain}.ot-song-card{box-sizing:border-box;width:100%;min-height:min-content;aspect-ratio:3/4;display:flex;flex-direction:column;justify-content:safe center;align-items:center;padding:24px 18px;border-radius:16px;background:var(--site-bar-background,linear-gradient(135deg,#0b2f55,#168ac0));color:var(--site-bar-ink,#fff);text-align:center}.ot-song-card[hidden]{display:none!important}.ot-song-card.ot-outlined-lyrics{text-shadow:-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000,1px 1px 0 #000,0 0 2px #000}.ot-song-card h3{font-size:clamp(20px,5vw,30px);line-height:1.5;margin:0 0 12px;color:inherit!important}.ot-song-team{font-size:14px;margin:0 0 18px;opacity:.9}.ot-song-lyrics{font-size:clamp(16px,4.2vw,22px);line-height:2;white-space:pre-wrap;overflow-wrap:anywhere;margin:0;color:inherit}html body .ot-sheet .ouenka-transport.fixed{position:static;transform:none;flex-shrink:0;width:100%;border-radius:0;box-shadow:0 -3px 18px #0002}.ot-sheet .ot-title{pointer-events:none}.ot-sheet-open{overflow:hidden!important}.ot-sheet-closing{animation:ot-sheet-out .24s ease-in forwards!important}@keyframes ot-sheet-in{from{transform:translateY(100%)}to{transform:translateY(0)}}@keyframes ot-sheet-out{to{transform:translateY(100%)}}@media(prefers-reduced-motion:reduce){html body dialog.ot-sheet[open],.ot-sheet-closing{animation:none!important}}
`;document.head.append(style);sheet=document.createElement('dialog');sheet.className='ot-sheet';sheet.setAttribute('aria-label','再生画面');sheet.innerHTML='<div class="ot-sheet-head"><h2 hidden></h2><span class="ot-sheet-favorite" hidden></span><span class="ot-sheet-playlist" hidden></span><span class="ot-top"><button type="button" data-share aria-label="共有"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2"/></svg></button><small>共有</small></span><span class="ot-top"><button type="button" data-report aria-label="報告"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 22V3c6-5 10 5 16 0v12c-6 5-10-5-16 0"/></svg></button><small>報告</small></span><span class="ot-top"><button type="button" data-export aria-label="出力"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg></button><small>出力</small></span><span class="ot-top"><button type="button" data-explain aria-label="解説"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path transform="rotate(0 12 12)" d="M12 3a5 5 0 0 1 5 5v5l-5 3-5-3V8"/><path transform="rotate(60 12 12)" d="M12 3a5 5 0 0 1 5 5v5l-5 3-5-3V8"/><path transform="rotate(120 12 12)" d="M12 3a5 5 0 0 1 5 5v5l-5 3-5-3V8"/><path transform="rotate(180 12 12)" d="M12 3a5 5 0 0 1 5 5v5l-5 3-5-3V8"/><path transform="rotate(240 12 12)" d="M12 3a5 5 0 0 1 5 5v5l-5 3-5-3V8"/><path transform="rotate(300 12 12)" d="M12 3a5 5 0 0 1 5 5v5l-5 3-5-3V8"/></svg></button><small>解説</small></span></div><div class="ot-sheet-body"><article class="ot-song-card"><p class="ot-song-team"></p><div class="ot-name"><span class="ot-number"></span><h3></h3></div><div class="ot-lyrics-label">LYRICS</div><p class="ot-song-lyrics"></p></article></div>';sheetContent=sheet.querySelector('.ot-sheet-body');document.body.append(sheet);sheet.querySelector('[data-explain]').onclick=()=>explainSong(state().song||{});sheet.addEventListener('cancel',e=>{e.preventDefault();closeSheet()});sheet.addEventListener('click',e=>{if(e.target===sheet)closeSheet()});let gesture=null;sheet.addEventListener('touchstart',e=>{if(e.touches.length!==1||e.target.closest('button,input,textarea,select'))return;const sc=e.target.closest('.ot-song-lyrics,.ot-sheet-body');if(sc&&sc.scrollTop>0)return;gesture={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:true});sheet.addEventListener('touchmove',e=>{if(!gesture)return;const t=e.touches[0],dy=t.clientY-gesture.y;if(dy>12&&dy>Math.abs(t.clientX-gesture.x)){if(e.cancelable)e.preventDefault();sheet.style.transform=`translateY(${dy}px)`;}},{passive:false});sheet.addEventListener('touchend',e=>{if(!gesture)return;const t=e.changedTouches[0],dy=t.clientY-gesture.y;sheet.style.transform='';if(dy>70&&dy>Math.abs(t.clientX-gesture.x))closeSheet();gesture=null;},{passive:true});sheet.addEventListener('touchcancel',()=>{gesture=null;sheet.style.transform='';});sheet.addEventListener('close',restoreSheet);sheet.querySelector('[data-share]').onclick=()=>choose('share');sheet.querySelector('[data-export]').onclick=()=>choose('export');sheet.querySelector('[data-report]').onclick=()=>choose('report')}
function outlinedLyrics(team){
 return team==='福岡ソフトバンクホークス'||team==='阪神タイガース';
}
function refreshSheet(s){if(!sheet||sheetPreview||(s.busy&&displayedSong))return;const song=s.song||{},favorite=sheet.querySelector(".ot-sheet-favorite"),playlist=sheet.querySelector(".ot-sheet-playlist"),registered=!!(!s.busy&&(song.player_name||song.name)&&(song.production_number??song.productionNumber)),canFavorite=registered&&!!window.OuenkaFavorites,canAdd=registered&&!!window.OuenkaPlaylists?.button,songKey=registered?String(song.player_name||song.name)+"#"+String(song.production_number??song.productionNumber):"",key=JSON.stringify([songKey,canFavorite,canAdd,s.title,song.name,song.lyrics,song.lyric,s.lyrics,song.team,song.team_name]);if(key===sheetSongKey)return;sheetSongKey=key;favorite.hidden=!canFavorite;favorite.replaceChildren();if(canFavorite){const b=window.OuenkaFavorites.button(song);const draw=()=>{b.innerHTML="<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><polygon points=\"12 3 14.8 8.7 21 9.6 16.5 14 17.6 20.2 12 17.3 6.4 20.2 7.5 14 3 9.6 9.2 8.7 12 3\"/></svg>";};draw();b.addEventListener("click",draw);favorite.append(b);}if(canFavorite)favorite.insertAdjacentHTML("beforeend","<small>お気に入り</small>");
 playlist.hidden=!canAdd;playlist.replaceChildren();
 if(canAdd){
  const add=window.OuenkaPlaylists.button(song);
  add.innerHTML="<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 6h16M4 12h16M4 18h10M18 15v6m-3-3h6\"/></svg>";
  add.setAttribute('aria-label','プレイリストに追加');
  add.title='プレイリストに追加';
  playlist.append(add);playlist.insertAdjacentHTML("beforeend","<small>リスト追加</small>");
 }
 const teamName=song.team||song.team_name;
 const card=sheet.querySelector('.ot-song-card');
 card.style.color=teamName?'#fff':'';
 card.classList.toggle('ot-outlined-lyrics',outlinedLyrics(teamName));sheet.querySelector('.ot-number').textContent=song.uniform_number??song.uniformNumber??song.jerseyNumber??'';sheet.querySelector('.ot-song-card h3').textContent=song.name||s.title||'応援歌';sheet.querySelector('.ot-song-team').textContent=song.team||song.team_name||'';sheet.querySelector('.ot-song-lyrics').textContent=String(song.lyrics||song.lyric||s.lyrics||'歌詞は登録されていません。').replace(/<br\s*\/?\s*>/gi,'\n').replace(/\\n/g,'\n');sheetContent.scrollTop=0;
 card.querySelector('.ot-song-lyrics').scrollTop=0;
 const name=song.player_name||song.name||s.title;
 if(s.busy||!name)return;
 const identity=JSON.stringify([teamName,name,song.production_number??song.productionNumber??null]);
 const changed=displayedSong&&displayedSong!==identity;
 displayedSong=identity;
 if(!changed||!sheet.open||sheet.classList.contains('ot-sheet-closing'))return;
 songSlide?.cancel();
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 songSlide=card.animate?.(
  [{transform:'translateY(100%)'},{transform:'translateY(0)'}],
  {duration:320,easing:'cubic-bezier(.22,.7,.2,1)'}
 );
}
async function download(url,name){const r=await fetch(url);if(!r.ok)throw Error('ファイルが見つかりません。');saveBlob(await r.blob(),name)}
function saveBlob(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},10000)}
async function audioBlob(song,urls){const special=urls.audioUrl.replace(/[^/]+$/,'special_audio.m4a');const r=await fetch(special);if(r.ok)return {blob:await r.blob(),ext:'m4a'};if(r.status!==404)throw Error('特別再生用音源を確認できません。');const ctx=new AudioContext();try{const files=await Promise.all([urls.audioUrl,urls.introAccompanimentUrl,urls.accompanimentUrl].map(async u=>{const r=await fetch(u);return r.ok?ctx.decodeAudioData(await r.arrayBuffer()):null}));if(!files[0])throw Error('音源がありません。');const parts=[files[0],files[1]||files[2]].filter(Boolean),rate=44100,n=Math.ceil(Math.max(...parts.map(b=>b.duration))*rate),off=new OfflineAudioContext(2,n,rate);for(const b of parts){const src=off.createBufferSource();src.buffer=b;src.connect(off.destination);src.start()}const b=await off.startRendering(),a=new ArrayBuffer(44+n*4),v=new DataView(a);const str=(o,t)=>[...t].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));str(0,'RIFF');v.setUint32(4,a.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,rate,true);v.setUint32(28,rate*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*4,true);const l=b.getChannelData(0),rr=b.getChannelData(1);for(let i=0;i<n;i++){v.setInt16(44+i*4,Math.max(-1,Math.min(1,l[i]))*32767,true);v.setInt16(46+i*4,Math.max(-1,Math.min(1,rr[i]))*32767,true)}return {blob:new Blob([a],{type:'audio/wav'}),ext:'wav'}}finally{ctx.close()}}
function loadScript(src){return new Promise((resolve,reject)=>{const e=document.createElement('script');e.src=src;e.onload=resolve;e.onerror=reject;document.head.append(e)})}
async function explainSong(song) {
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 if(document.querySelector('dialog.oe-dialog[open]'))return;
 if(!document.getElementById('oe-dialog-style')){
  const css=node('style');css.id='oe-dialog-style';css.textContent=`
  html body dialog.oe-dialog{box-sizing:border-box;width:min(820px,calc(100% - 24px))!important;max-width:none!important;max-height:calc(100% - 32px);max-height:calc(100dvh - 32px);padding:0!important;border:0!important;border-radius:18px!important;background:#f2f6fa!important;color:#18334b!important;overflow:auto;overscroll-behavior:contain;box-shadow:0 16px 48px #0005;font-family:system-ui,sans-serif;text-align:left}
  html body dialog.oe-dialog::backdrop{background:#071d3399}
  .oe-dialog .oe-header{position:sticky;top:0;z-index:2;padding:12px 16px 16px;background:var(--oe-team,#095b96);color:var(--oe-ink,#fff);border-radius:18px 18px 0 0}
  .oe-dialog .oe-headline,.oe-dialog .oe-player,.oe-dialog .oe-meta{display:flex;align-items:center;gap:12px;justify-content:space-between;min-width:0}
  html body .oe-dialog .oe-header :is(h2,h3,p,span,strong){color:inherit!important;margin:0;line-height:1.45;overflow-wrap:anywhere}
  .oe-dialog .oe-headline{border-bottom:1px solid currentColor;padding-bottom:8px;margin-bottom:12px}
  .oe-dialog .oe-headline h2{font-size:16px;font-weight:650}
  html body .oe-dialog .oe-close{width:40px!important;min-width:40px!important;height:40px!important;min-height:40px!important;padding:0!important;border:1px solid currentColor!important;border-radius:50%!important;color:inherit!important;background:transparent!important;font-size:24px!important;line-height:1!important}
  .oe-dialog .oe-player h3{font-size:clamp(22px,5vw,34px);font-weight:800}
  .oe-dialog .oe-player strong{font-size:clamp(24px,6vw,38px);font-style:italic;flex-shrink:0}
  .oe-dialog .oe-team{font-size:13px}
  .oe-dialog .oe-meta{justify-content:flex-start;flex-wrap:wrap;font-size:13px;margin-top:8px}
  .oe-dialog .oe-meta span{border:1px solid currentColor;border-radius:6px;padding:3px 8px}
  .oe-dialog .oe-body{padding:14px;display:grid;gap:10px}
  .oe-dialog .oe-section{background:#fff;border:1px solid #d6e1ea;border-radius:12px;padding:0 14px;color:#18334b!important;min-width:0}
  .oe-dialog .oe-section summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px;padding:13px 0;font-size:16px;font-weight:750;color:#18334b!important}
  .oe-dialog .oe-section summary::-webkit-details-marker{display:none}
  .oe-dialog .oe-section summary::after{content:'＋';margin-left:auto;font-weight:400;color:#496580}
  .oe-dialog .oe-section[open] summary::after{content:'−'}
  .oe-dialog .oe-section summary:focus-visible,.oe-dialog button:focus-visible{outline:3px solid #3482d1;outline-offset:2px}
  .oe-dialog .oe-icon{display:inline-grid;place-items:center;width:28px;height:28px;flex-shrink:0;background:#edf4fa;color:#15598e;border-radius:7px;font-size:16px}
  html body .oe-dialog .oe-text{white-space:pre-wrap;overflow-wrap:anywhere;color:#18334b!important;font-size:16px;line-height:1.85;margin:0;padding:0 0 15px;text-align:left;font-weight:400}
  .oe-dialog .oe-rating{padding:6px 0 14px}
  .oe-dialog .oe-rating-label{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:14px;font-weight:650;overflow-wrap:anywhere}
  .oe-dialog progress{appearance:none;width:100%;height:9px;border:0;border-radius:99px;background:#dfe9f1;overflow:hidden}
  .oe-dialog progress::-webkit-progress-bar{background:#dfe9f1;border-radius:99px}
  .oe-dialog progress::-webkit-progress-value{background:#176baf;border-radius:99px}
  .oe-dialog progress::-moz-progress-bar{background:#176baf}
  html body .oe-dialog .oe-reason,.oe-dialog .oe-note{margin:5px 0;color:#496580!important;font-size:13px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}
  .oe-dialog .oe-note{padding:8px 3px}
  @media(min-width:700px){.oe-dialog .oe-body{padding:20px 26px;gap:13px}.oe-dialog .oe-header{padding:15px 26px 20px}.oe-dialog .oe-section{padding:0 20px}}
  @media(max-height:420px){.oe-dialog .oe-header{position:static}}
  `;document.head.append(css);
 }
 const dialog=node('dialog',undefined,'oe-dialog');dialog.setAttribute('aria-label','AI応援歌解説');
 const header=node('div',undefined,'oe-header'),head=node('div',undefined,'oe-headline'),close=node('button','×','oe-close');close.type='button';close.setAttribute('aria-label','解説を閉じる');close.onclick=()=>dialog.close();
 head.append(node('h2','✦ AI応援歌解説'),close); header.append(head);
 const team=song.team||song.team_name||'',name=song.player_name||song.name||'応援歌';
 try{
  const color=window.OuenkaTeamColors?.get(team)?.[0]||'#095b96';
  if(/^#[\da-f]{6}$/i.test(color)){
   const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
   const lum=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
   header.style.setProperty('--oe-team',color);header.style.setProperty('--oe-ink',lum>.179?'#000':'#fff');
  }
 }catch{}
 header.append(node('p',team,'oe-team'));
 const player=node('div',undefined,'oe-player');player.append(node('h3',name),node('strong',String(song.uniform_number??song.uniformNumber??song.jerseyNumber??'')));header.append(player);
 const meta=node('div',undefined,'oe-meta');const k=song.musical_key??song.musicalKey??(typeof song.key==='string'&&/^[A-G](?:[#♯b♭])?(?: (?:major|minor))?$/.test(song.key)?song.key:'');const bpm=song.tempo??song.bpm;
 meta.append(node('span','KEY：'+(k||'未登録')),node('span','BPM：'+(bpm||'未登録')));header.append(meta);
 const body=node('div',undefined,'oe-body');body.append(node('p','解説を読み込み中…','oe-text'));dialog.append(header,body);
 dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();close.focus();
 const key=name.trim()+'#'+String(song.production_number??song.productionNumber??1);
 function textValue(value){
  if(value==null)return '';
  if(Array.isArray(value))return value.map(textValue).filter(Boolean).join('\n\n');
  if(typeof value==='object')return Object.entries(value).map(([k,v])=>k+'：'+textValue(v)).join('\n');
  return String(value);
 }
 function section(icon,label,value,open=false){
  const details=node('details',undefined,'oe-section');details.open=open;
  const summary=node('summary'),symbol=node('span',icon,'oe-icon');symbol.setAttribute('aria-hidden','true');summary.append(symbol,node('span',label));details.append(summary);
  if(value!==undefined)details.append(node('p',textValue(value)||'未確認・未登録','oe-text'));
  body.append(details);return details;
 }
 try{
  const local=JSON.parse(localStorage.getItem('ouenka-explanations')||'{}');
  let entry=local&&Object.prototype.hasOwnProperty.call(local,key)?local[key]:null;
  if(!entry){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);try{const r=await fetch('song-explanations.json',{cache:'no-store',signal:controller.signal});if(!r.ok)throw Error('取得失敗');const p=await r.json();entry=p&&Object.prototype.hasOwnProperty.call(p,key)?p[key]:null;}finally{clearTimeout(timer)}}
  if(!dialog.isConnected)return;
  body.replaceChildren();
  if(!entry){body.append(node('p','この応援歌の解説は準備中です。','oe-text'));return;}
  section('✦','応援歌の魅力・総評',entry.summary||'総評は未登録です。',true);
  section('文','歌詞の解説',entry.lyrics||'歌詞解説は未登録です。');
  section('♫','音楽的特徴',entry.music||'音楽分析は未確認です。');
  section('♪','メロディーの解説',entry.melody||'詳細な旋律分析は未確認・未登録です。');
  section('♬','コード進行の解説',entry.chords||'コード進行の詳細は未確認・未登録です。');
  section('♩','テンポ・リズム',entry.rhythm||(bpm?'登録テンポ：'+bpm+' BPM。実際のリズムの詳細は未確認・未登録です。':'詳細は未確認・未登録です。'));
  section('★','応援歌の個性',entry.character||'個性の詳細解説は未登録です。');
  section('＋','おすすめ応援歌',textValue(entry.recommendations)||'確認済みのおすすめ曲はありません。');
  const rating=section('▥','AI評価');
  let count=0;
  for(const [label,value] of Object.entries(entry.ratings||{})){
   if(value===null||value===''||!Number.isFinite(Number(value))||typeof value==='object')continue;
   const score=Math.max(0,Math.min(100,Number(value))),block=node('div',undefined,'oe-rating'),line=node('div',undefined,'oe-rating-label'),bar=node('progress');bar.max=100;bar.value=score;bar.setAttribute('aria-label',label);
   line.append(node('span',label),node('strong',score+' / 100'));block.append(line,bar);
   const reason=entry.ratingReasons?.[label];if(reason)block.append(node('p',textValue(reason),'oe-reason'));rating.append(block);count++;
  }
  if(!count)rating.append(node('p','評価は未登録です。','oe-text'));
  section('↗','出典・分析根拠',textValue(entry.sources)||'出典未登録');
  body.append(node('p','AI解説には主観的な解釈・評価が含まれます。未確認の項目は確認後に更新します。','oe-note'));
 }catch(e){body.replaceChildren(node('p','解説を読み込めませんでした。通信状態を確認して、もう一度開いてください。','oe-text'));}
}
function choose(kind){const song=state().song||{},name=song.name||song.player_name||'応援歌',urls=window.OuenkaMedleyCore?.registeredAudioUrls(song);const d=document.createElement('dialog');d.className='ot-choice ot-approved-choice';d.style.setProperty('--ot-button-bg',sheet.style.getPropertyValue('--ot-button-bg'));const h=document.createElement('h3');h.textContent=kind==='share'?'共有方法':kind==='export'?'出力形式':'報告内容';const handle=document.createElement('div');handle.className='ot-handle';const x=document.createElement('button');x.className='ot-x';x.textContent='×';x.setAttribute('aria-label','閉じる');x.onclick=()=>d.close();const desc=document.createElement('p');desc.className='ot-desc';desc.textContent=kind==='share'?'応援歌の共有方法を選択してください。':kind==='export'?'保存するファイル形式を選択してください。':'該当する報告内容を選択してください。';d.append(handle,h,x,desc);const status=document.createElement('p');let cancelVideo=null;const add=(label,fn)=>{const b=document.createElement('button');const meta={"ファイルで共有": ["<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6\"/></svg>", "応援歌を音声ファイルとして共有"], "動画で共有": ["<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"13\" height=\"14\" rx=\"2\"/><path d=\"m16 10 5-3v10l-5-3\"/></svg>", "歌詞画面付きの動画として共有"], "MIDI": ["<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9 18V5l12-2v13M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0m12-2a3 2 0 1 1-6 0 3 2 0 0 1 6 0\"/></svg>", "音楽制作ソフトで編集できる形式"], "GarageBand": ["<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 7V4h7l2 3h9v14H3zM12 8v3m0 2v3m0 2v2\"/></svg>", "GarageBandプロジェクト形式"], "音源の誤り": ["<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9 18V5l12-2v13M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0m12-2a3 2 0 1 1-6 0 3 2 0 0 1 6 0\"/></svg>", "メロディー・テンポなど"], "歌詞の誤り": ["<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6\"/></svg>", "誤字・脱字・歌詞変更など"], "選手情報の誤り": ["<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"7\" r=\"4\"/><path d=\"M4 21v-3a8 8 0 0 1 16 0v3\"/></svg>", "球団・背番号・使用年度など"], "その他": ["<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 3h18v14H9l-6 4z\"/></svg>", "その他の不具合や修正依頼"]}[label];b.className="ot-option";b.innerHTML=`<span class="ot-option-icon">${meta[0]}</span><span>${label}<small>${meta[1]}</small></span><span class="ot-chevron">›</span>`;b.onclick=async()=>{b.disabled=true;try{await fn();if(d.open)status.textContent='処理が完了しました。'}catch(e){status.textContent=e.message||'処理できませんでした。'}finally{b.disabled=false}};d.append(b)};if(kind==='share'){add('ファイルで共有',async()=>{if(!urls)throw Error('登録情報がありません。');const a=await audioBlob(song,urls);saveBlob(a.blob,name+'.'+a.ext)});add('動画で共有',async()=>{if(!urls)throw Error('登録情報がありません。');if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error('この端末は動画出力に対応していません。');let cancelled=false,stopRecording=null;const progress=document.createElement('dialog');progress.className='ot-choice ot-saving';progress.innerHTML='<h3>動画を保存中…</h3><progress></progress><p>しばらくお待ちください。</p><button type=button>中断する</button>';cancelVideo=()=>{cancelled=true;stopRecording?.();progress.close()};progress.querySelector('button').onclick=cancelVideo;progress.oncancel=e=>{e.preventDefault();cancelVideo()};document.body.append(progress);progress.showModal();let ctx;try{const a=await audioBlob(song,urls);if(cancelled)return;ctx=new AudioContext();await ctx.resume();const b=await ctx.decodeAudioData(await a.blob.arrayBuffer()),c=document.createElement('canvas');c.width=720;c.height=1280;const g=c.getContext('2d'),grad=g.createLinearGradient(0,0,720,1280),colors=window.OuenkaTeamColors?.get(song.team)||['#003c85','#1683ce','#1683ce'];grad.addColorStop(0,colors[2]);grad.addColorStop(1,colors[0]);g.fillStyle=grad;g.fillRect(0,0,720,1280);g.fillStyle='white';g.textAlign='center';g.font='bold 44px sans-serif';g.fillText(name,360,200,650);g.font='30px sans-serif';String(song.lyrics||song.lyric||'').split(/\n|<br\s*\/?\s*>/).forEach((line,i)=>g.fillText(line,360,300+i*48,650));const dest=ctx.createMediaStreamDestination(),src=ctx.createBufferSource();src.buffer=b;src.connect(dest);const stream=c.captureStream(25);dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));const mime=['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));if(!mime)throw Error('動画形式に対応していません。');const rec=new MediaRecorder(stream,{mimeType:mime}),chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};const done=new Promise((resolve,reject)=>{rec.onstop=resolve;rec.onerror=reject});stopRecording=()=>{try{src.stop()}catch{}if(rec.state!=='inactive')rec.stop();};if(cancelled){stream.getTracks().forEach(t=>t.stop());return}rec.start();src.start();const started=performance.now(),meter=progress.querySelector('progress');meter.max=b.duration;const timer=setInterval(()=>{meter.value=Math.min(b.duration,(performance.now()-started)/1000)},100);src.onended=()=>{if(rec.state!=='inactive')rec.stop()};try{await done}finally{clearInterval(timer);stream.getTracks().forEach(t=>t.stop())}if(cancelled){d.close();return}saveBlob(new Blob(chunks,{type:mime}),name+(mime.includes('mp4')?'.mp4':'.webm'))}finally{if(ctx)ctx.close();progress.remove();cancelVideo=null;if(cancelled&&d.open)d.close()}})}else if(kind==='export'){add('MIDI',async()=>{if(!window.JSZip)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');if(!window.OuenkaGarageBandMidi)await loadScript('garageband-midi.js');await window.OuenkaGarageBandMidi.exportSong(song)});add('GarageBand',()=>download(song.garageBand||urls?.garageBandUrl,name+'.zip')) }else{for(const [label,category] of [['音源の誤り','melody'],['歌詞の誤り','lyrics'],['選手情報の誤り','other'],['その他','other']])add(label,async()=>{if(!window.OuenkaSongFeedback)await loadScript('song-feedback.js');d.close();window.OuenkaSongFeedback.open(song,'report',category,label);});}d.append(status);const close=document.createElement('button');close.textContent='キャンセル';close.className='ot-cancel';close.onclick=()=>d.close();d.append(close);let y;d.addEventListener('touchstart',e=>{y=e.touches[0].clientY},{passive:true});d.addEventListener('touchend',e=>{if(e.changedTouches[0].clientY-y>70)d.close()},{passive:true});d.onclose=()=>d.remove();document.body.append(d);d.showModal()}
function restoreSheet(){
 songSlide?.cancel();
 songSlide=null;
 displayedSong='';
 sheetSongKey='';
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
 
 sheetContent.querySelector('.ot-song-card').hidden=!!preview;
 if(preview){
  sheet.querySelector(".ot-sheet-favorite").hidden=true;
  sheet.querySelector(".ot-sheet-playlist").hidden=true;
  sheetSongKey="";
  sheetPreview=preview;
  previewAnchor=document.createComment('transport preview');
  preview.before(previewAnchor);
  sheetContent.append(preview);
  sheetContent.scrollTop=0;
 }else refreshSheet(state());
 applyTransportPalette(sheet,state().song||{},true);
 sheet.append(root);
 sheet.showModal();
 document.body.classList.add('ot-sheet-open');
}
function closeSheet(){if(!sheet?.open||sheet.classList.contains('ot-sheet-closing'))return;sheet.classList.add('ot-sheet-closing');setTimeout(()=>{sheet.close();sheet.classList.remove('ot-sheet-closing')},matchMedia('(prefers-reduced-motion:reduce)').matches?0:240)}
function mount(value,{host=null}={}){if(adapter!==value){cancelKey();loop=false;}adapter=value;if(!value.isBorrowed)window.OuenkaNavigation?.claim(value,borrowedControls(value));lastAdvance=0;lastPosition=0;if(!root){const style=document.createElement('style');style.textContent=`.ouenka-transport[hidden]{display:none!important}html body .ouenka-transport{box-sizing:border-box;background:#071d33;color:#fff;border:1px solid #2b587e;border-radius:12px;padding:8px 10px 10px;z-index:1100;font:14px system-ui;box-shadow:0 -3px 16px #0002;text-align:center}
html body .ouenka-transport.fixed{
  position:fixed;inset:auto auto 0 50%;transform:translateX(-50%);width:min(760px,100%);
  margin:0;border-radius:12px 12px 0 0;
  padding-bottom:calc(10px + env(safe-area-inset-bottom, 0px) + var(--ot-bottom-gap, 0px));
}
html body .ouenka-transport .ot-title{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px;line-height:28px;font-weight:750;margin:0 0 5px;text-align:center;cursor:pointer}html body .ouenka-transport .ot-buttons{display:flex;flex-wrap:nowrap;justify-content:center;align-items:center;gap:6px}html body .ouenka-transport .ot-buttons button{box-sizing:border-box;display:flex;flex-direction:column;flex:0 1 54px;gap:3px;align-items:center;justify-content:center;width:54px;min-width:0;max-width:62px;height:50px;min-height:50px;margin:0;padding:4px 2px;background:#153c5d;color:#fff;border:1px solid #396184;border-radius:9px;font:20px/1 system-ui;letter-spacing:normal;cursor:pointer;overflow:hidden}html body .ouenka-transport .ot-buttons button>span{display:flex;align-items:center;justify-content:center;line-height:1}html body .ouenka-transport .ot-buttons button svg{display:block;width:20px;height:20px;fill:currentColor}html body .ouenka-transport .ot-buttons button small{display:block;font:10px/1.2 system-ui;white-space:nowrap;word-break:normal;letter-spacing:normal}html body .ouenka-transport .ot-buttons button[data-action=play]{flex-basis:62px;background:#0877d6;width:62px;height:50px;min-height:50px}html body .ouenka-transport .ot-buttons button:disabled{opacity:.4;cursor:default}html body .ouenka-transport .ot-seek{display:flex;align-items:center;gap:10px;margin-top:6px}html body .ouenka-transport .ot-seek input{box-sizing:border-box;flex:1;min-width:0;width:auto;max-width:none;margin:0;padding:0;height:26px;min-height:26px;accent-color:#4baaff}html body .ouenka-transport [hidden]{display:none!important}html body .ouenka-transport .ot-key,html body .ouenka-transport .ot-time{white-space:nowrap;font-size:12px;line-height:1.4;font-variant-numeric:tabular-nums}@media(pointer:coarse){html body{--ot-bottom-gap:12px}}body:has(> .ouenka-transport.fixed:not([hidden])){padding-bottom:calc(165px + env(safe-area-inset-bottom, 0px) + var(--ot-bottom-gap, 0px))!important}body:has(.ouenka-transport) #homeMiniPlayer,body:has(.ouenka-transport) #miniPlayer{display:none!important}`;style.textContent+=`html body .ouenka-transport{background:var(--ot-gradient,#003c85);display:flex;flex-direction:column;gap:4px;color:white}.ot-title{order:0}.ot-seek{order:1;flex-direction:column;gap:0!important;margin:0!important}.ot-seek input{width:100%!important;flex:auto!important;accent-color:white!important}.ot-times{display:flex;justify-content:space-between;width:100%;font-size:11px}.ot-buttons{order:2;display:grid!important;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px!important}.ot-buttons button{width:100%!important;max-width:none!important;height:42px!important;min-height:42px!important;border-color:#ffffff80!important}.ot-buttons button[data-action=play]{border-radius:50%!important;}.ot-info{order:3;font-size:11px;border:1px solid #ffffff99;border-radius:10px;padding:5px}.ot-info>div{display:grid;grid-template-columns:repeat(3,1fr)}.ot-info>div>span+span{border-left:1px solid #ffffff80}.ot-mode{margin:5px 0 0;padding-top:5px;border-top:1px solid #ffffff99}.ot-error{order:4}.ot-error:empty{display:none}html body dialog.ot-sheet{background:var(--ot-gradient,#003c85);color:white;height:100dvh;max-height:100dvh;border-radius:0;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}.ot-sheet-head{justify-content:space-between!important;background:transparent!important;padding:12px 10px!important;gap:4px!important}.ot-sheet-head>span{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;flex:1!important}.ot-sheet-head small{font-size:clamp(8px,2.6vw,12px);white-space:nowrap}.ot-sheet-head button{width:clamp(36px,12vw,50px)!important;height:clamp(36px,12vw,50px)!important;min-width:0!important;min-height:0!important;border:1px solid #ffffffaa!important;border-radius:7px!important;margin:0!important;padding:0!important}.ot-sheet-body{padding:4px 10px!important;display:flex;flex-direction:column}.ot-song-card{aspect-ratio:auto!important;flex:1;justify-content:flex-start!important;padding:14px 12px!important;min-height:0!important;overflow:auto}.ot-song-team{margin:0!important;font-weight:bold}.ot-name{position:relative;min-height:110px;width:100%;display:grid;place-items:center}.ot-number{position:absolute;font-size:100px;font-weight:900;font-style:italic;opacity:.22;line-height:1}.ot-name h3{z-index:1;margin:30px 0 0!important;font-size:clamp(26px,7vw,38px)!important}.ot-lyrics-label{border-top:1px solid #fff;width:100%;padding:12px 0 8px;letter-spacing:5px;font-size:12px}.ot-song-lyrics{width:100%;line-height:2.05!important;font-size:clamp(16px,4.3vw,23px)!important;font-weight:650;flex:1;overflow:auto;min-height:0}.ot-sheet .ouenka-transport{background:transparent!important;border:0!important;padding:8px 12px 12px!important;box-shadow:none!important}.ot-sheet .ot-title{display:none!important}.ot-sheet .ot-buttons button{height:50px!important;min-height:50px!important}.ot-sheet .ot-info{padding:10px;font-size:14px}.ot-sheet .ot-mode{font-size:17px;font-weight:bold;padding-top:9px}.ot-choice{border:0;border-radius:16px;padding:20px;width:min(90vw,420px);color:#123;background:white}.ot-choice button{display:block;width:100%;padding:14px;margin:8px 0;border:1px solid #aab;border-radius:8px;background:white;color:#123}.ot-choice::backdrop{background:#0008}`;style.textContent+=`
html body .ouenka-transport.fixed{box-sizing:border-box!important;padding:10px 16px calc(12px + env(safe-area-inset-bottom,0px))!important;border-radius:16px 16px 0 0!important;gap:5px!important;background:linear-gradient(110deg,#0003,#0001),var(--ot-gradient,#064b91)!important;color:white!important}
html body .ouenka-transport .ot-mini-head{display:flex;align-items:center;gap:12px;min-height:36px}.ot-mini-fav{flex:none}.ot-mini-fav:empty{display:none}.ot-mini-fav button,.ot-expand{border:1px solid #ffffffbd!important;border-radius:7px!important;width:38px!important;height:34px!important;min-height:0!important;padding:0!important;font-size:24px!important}.ot-expand{border:0!important;font-size:32px!important;margin-left:auto!important}.ot-mini-head .ot-title{flex:1;text-align:left!important;line-height:1.2!important;margin:0!important;min-width:0;display:flex!important;flex-direction:column;gap:3px}.ot-title-name{font-size:17px;overflow:hidden;text-overflow:ellipsis}.ot-title-team{font-size:11px;overflow:hidden;text-overflow:ellipsis}.ouenka-transport:not(.ot-sheet .ouenka-transport) .ot-info{display:none!important}
html body .ouenka-transport .ot-seek input{height:18px!important;min-height:18px!important}.ot-times{font-size:12px!important;font-weight:650}.ouenka-transport .ot-buttons{align-items:center!important;gap:clamp(4px,1.5vw,10px)!important}.ouenka-transport .ot-buttons button{position:relative!important;overflow:visible!important;aspect-ratio:1.15!important;height:auto!important;min-height:0!important;max-height:48px!important;border:1px solid #ffffffbf!important;border-radius:8px!important;font-size:22px!important}.ouenka-transport .ot-buttons button[data-action=play]{aspect-ratio:1!important;max-height:54px!important;border-radius:50%!important}.ouenka-transport:not(.ot-sheet .ouenka-transport) .ot-buttons small{display:none!important}
html body dialog.ot-sheet{width:min(760px,calc(100% - 20px))!important;inset:auto 0 max(8px,env(safe-area-inset-bottom))!important;height:calc(100dvh - max(12px,env(safe-area-inset-top)) - max(12px,env(safe-area-inset-bottom)))!important;max-height:96dvh!important;border-radius:16px!important;padding:10px!important;background:var(--ot-sheet-bg,linear-gradient(110deg,#062e55,#1392c6,#07549a))!important;gap:8px!important}.ot-sheet .ot-sheet-head{display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr))!important;padding:0!important;gap:6px!important}.ot-sheet .ot-sheet-head>span{display:flex!important;align-items:center!important;gap:4px!important}.ot-sheet .ot-sheet-head>span[hidden]{visibility:hidden!important;display:flex!important}.ot-sheet .ot-sheet-head button{width:100%!important;max-width:58px!important;height:auto!important;aspect-ratio:1.15!important;flex:none!important;font-size:25px!important}.ot-sheet .ot-sheet-head small{font-size:clamp(8px,2.65vw,13px)!important;font-weight:700}.ot-sheet .ot-sheet-body{padding:0!important;overflow:hidden!important}.ot-sheet .ot-song-card{border-radius:12px!important;padding:9px 16px 12px!important;background:transparent!important}.ot-sheet .ot-song-team{font-size:clamp(12px,3.3vw,19px)!important}.ot-sheet .ot-name{min-height:clamp(70px,13dvh,120px)!important}.ot-sheet .ot-number{font-size:clamp(76px,21vw,150px)!important;transform:skewX(-12deg);opacity:.28!important}.ot-sheet .ot-name h3{font-size:clamp(28px,8vw,48px)!important;margin:24px 0 0!important}.ot-sheet .ot-lyrics-label{padding:8px 0 5px!important;font-weight:bold}.ot-sheet .ot-song-lyrics{font-size:clamp(14px,3.8vw,24px)!important;line-height:1.8!important;letter-spacing:.025em;text-align:center!important}.ot-sheet .ouenka-transport.fixed{padding:0 2px 4px!important;background:transparent!important;border-radius:0!important;gap:7px!important}.ot-sheet .ot-mini-head{display:none!important}.ot-sheet .ot-buttons{padding-bottom:18px!important}.ot-sheet .ot-buttons button small{position:absolute;top:calc(100% + 5px);font-size:clamp(8px,2.6vw,13px)!important;font-weight:700!important;color:white!important}.ot-sheet .ot-info{display:block!important;border:1px solid white!important;text-align:center;padding:10px 8px!important;font-weight:700;font-size:clamp(12px,3.5vw,18px)!important}.ot-sheet .ot-mode{margin:8px 0 0!important;font-size:clamp(16px,4.5vw,23px)!important}
`;style.textContent+=`html body dialog.ot-sheet .ot-sheet-head>span>button{box-sizing:border-box!important;position:static!important;display:grid!important;place-items:center!important;width:min(100%,48px)!important;height:auto!important;aspect-ratio:1 / 1!important;min-width:0!important;min-height:0!important;max-width:48px!important;max-height:none!important;flex:none!important;margin:0!important;padding:0!important;line-height:1!important;border-radius:8px!important;font-size:24px!important}html body dialog.ot-sheet .ot-sheet-head>span{min-width:0!important;justify-content:flex-start!important}html body dialog.ot-sheet .ot-sheet-head>span>small{height:16px;line-height:16px!important;white-space:nowrap}html body .ouenka-transport.fixed:not(.ot-sheet .ouenka-transport){width:min(760px,100%)!important;box-sizing:border-box!important;padding:8px 10px calc(10px + env(safe-area-inset-bottom,0px))!important;gap:5px!important;font-family:system-ui,sans-serif!important}html body .ouenka-transport .ot-buttons button{position:relative!important;box-sizing:border-box!important;min-width:0!important;flex:none!important;line-height:1!important}html body .ouenka-transport .ot-buttons button:disabled{opacity:.35!important;cursor:default!important}html body .ouenka-transport .ot-buttons button>span{color:inherit!important}html body .ouenka-transport .ot-buttons button svg{fill:currentColor!important}html body .ouenka-transport .ot-mini-head .ot-title{color:white!important}html body .ouenka-transport .ot-times{color:white!important}html body .ouenka-transport .ot-buttons button small{white-space:nowrap!important}html body .ouenka-transport .ot-mini-fav button{position:static!important;margin:0!important}html body .ouenka-transport .ot-buttons{grid-template-columns:repeat(7,minmax(0,1fr))!important}`;document.head.append(style);root=document.createElement('section');root.className='ouenka-transport';root.setAttribute('aria-label','共通プレイヤー');root.innerHTML='<div class="ot-mini-head"><span class="ot-mini-fav"></span><span class="ot-title"><strong class="ot-title-name"></strong><small class="ot-title-team"></small></span><button type="button" class="ot-expand" aria-label="再生画面を開く">⌃</button></div><div class="ot-buttons"><button type="button" data-key-step="-1" aria-label="キーを半音下げる" hidden><span>−1</span><small>キー↓</small></button>'+labels.filter(x=>x[0]!=='pause').map(([key,label,icon])=>(key==='play'?'<button type="button" data-loop aria-label="ループ"><span>⟳</span><small>ループ</small></button>':'')+'<button type="button" data-action="'+key+'" aria-label="'+label+'"><span>'+icon+'</span><small>'+label+'</small></button>').join('')+'<button type="button" data-key-step="1" aria-label="キーを半音上げる" hidden><span>＋1</span><small>キー↑</small></button></div><div class="ot-seek"><span class="ot-time" hidden></span><input type="range" min="0" max="0" step="0.01" value="0" aria-label="再生位置（秒）"><div class="ot-times"><span class="ot-elapsed"></span><span class="ot-duration"></span></div></div><div class="ot-info"><div><span class="ot-bpm"></span><span class="ot-key"></span><span class="ot-loop"></span></div><p class="ot-mode"></p></div><div class="ot-error" role="status"></div>';
 const title=root.querySelector('.ot-title');title.tabIndex=0;title.setAttribute('role','button');title.setAttribute('aria-label','再生画面を開く');title.onclick=openSheet;root.querySelector('.ot-expand').onclick=openSheet;title.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openSheet()}};root.addEventListener('click',async e=>{const keyButton=e.target.closest('[data-key-step]');if(keyButton)return changeKey(keyButton);if(!e.target.closest('button,input,.ot-title,.ot-mini-fav'))openSheet();if(e.target.closest('[data-loop]')){if(state().allowLoop===false)return;loop=!loop;update();return}let action=e.target.closest('[data-action]')?.dataset.action;if(action==='play'&&state().playing)action='pause';if(!action||(!adapter?.[action]&&action!=='previous')||((keyPending===adapter||state().transformPending)&&action!=='stop'))return;try{root.querySelector('.ot-error').textContent='';if(action==='previous'){const s=state(),start=s.trackStart||0;if(s.currentTime-start>=3||s.hasPrevious===false||!adapter.previous)await adapter.seek?.(start);else await adapter.previous()}else if(action==='stop'){loop=false;cancelKey();window.OuenkaPlaybackSpeed?.setKey(0);await adapter.stop()}else await adapter[action]();update()}catch(error){root.querySelector('.ot-error').textContent=adapter?.errorMessage?.(error)??(error.message||'操作できませんでした')}});const range=root.querySelector('input');range.addEventListener('input',()=>{scrubbing=true;root.querySelector('.ot-time').textContent=format(range.value)+' / '+format(range.max)});range.addEventListener('change',async()=>{try{if(keyPending!==adapter&&!state().transformPending)await adapter?.seek?.(Number(range.value)*(lastState.speed||1))}catch(error){root.querySelector('.ot-error').textContent=adapter?.errorMessage?.(error)??error.message}finally{scrubbing=false;update()}});
 }root.querySelector('.ot-title').setAttribute('aria-label',adapter.getSheetPreview?'動画プレビューを開く':'再生画面を開く');if(sheet?.open)sheet.append(root);else document.body.append(root);root.classList.add('fixed');root.hidden=false;if(timer)clearInterval(timer);timer=setInterval(update,200);update();return root}
function shouldRepeat(entries){return loop&&!keyPending&&adapter?.keyAudio?.()?.entries===entries&&state().allowLoop!==false}
function hide(){const previous=adapter;cancelKey();if(sheet?.open)sheet.close();for(const id of ['homeMiniPlayer','miniPlayer']){const legacy=document.getElementById(id);if(legacy)legacy.hidden=true}if(root)root.hidden=true;adapter=null;lastState={};lastPosition=0;lastAdvance=0;scrubbing=false;clearInterval(timer);timer=0;if(previous&&!previous.isBorrowed)window.OuenkaNavigation?.release(previous)}
window.OuenkaTransport={mount,update,hide,state,shouldRepeat,borrowed:()=>!!adapter?.isBorrowed,openSheet,closeSheet,healthy:()=>!!lastState.playing&&(performance.now()-lastAdvance<1500)&&lastPosition>0,paused:()=>!!lastState.paused,format};
})();


;(()=>{const s=document.createElement("style");s.textContent='html body .ouenka-transport .ot-buttons button,html body .ouenka-transport .ot-buttons button>span,html body dialog.ot-sheet .ot-sheet-head>span>button,html body dialog.ot-sheet .ot-sheet-head>span>button>span,html body .ouenka-transport .ot-mini-fav button,html body .ouenka-transport button.ot-expand{font-size:20px!important;line-height:1!important;font-family:system-ui,sans-serif!important}html body .ouenka-transport .ot-buttons button small,html body dialog.ot-sheet .ot-sheet-head>span>small{font-size:10px!important;line-height:1.2!important;font-weight:700!important}html body .ouenka-transport .ot-buttons button svg,html body dialog.ot-sheet .ot-sheet-head>span>button svg,html body .ouenka-transport .ot-mini-fav button svg{width:20px!important;height:20px!important}';document.head.appendChild(s)})();

;(()=>{const s=document.createElement("style");s.textContent="html body dialog.ot-sheet .ot-song-lyrics{flex:1 1 0!important;min-height:0!important;overflow:auto!important;align-content:safe center!important;text-align:center!important}html body dialog.ot-sheet .ot-song-card>.ot-lyrics-label{flex-shrink:0!important}";document.head.appendChild(s)})();

;(()=>{
 const style=document.createElement('style');
 style.textContent='html body dialog.ot-sheet .ot-song-lyrics{font-size:var(--ot-lyrics-fit,24px)!important;white-space:pre!important;overflow-wrap:normal!important;word-break:normal!important;letter-spacing:normal!important;line-height:1.8!important;overflow:auto!important;scrollbar-gutter:stable both-edges}';
 document.head.appendChild(style);
 let target, observer, pending=false, last='';
 const probe=document.createElement('span');probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;white-space:pre;width:max-content;max-width:none;left:0;top:0;';
 function fit(){pending=false;if(!target||!target.clientWidth)return;const cs=getComputedStyle(target),width=target.clientWidth-parseFloat(cs.paddingLeft||0)-parseFloat(cs.paddingRight||0)-4;const maxSize=parseFloat(cs.getPropertyValue('--ot-lyrics-max'))||24;const key=[target.textContent,width,cs.fontFamily,cs.fontWeight,maxSize].join('|');if(key===last)return;last=key;probe.style.fontFamily=cs.fontFamily;probe.style.fontWeight=cs.fontWeight;probe.style.letterSpacing='normal';probe.style.fontSize=maxSize+'px';document.body.appendChild(probe);let longest=0;for(const line of target.textContent.split(/\r?\n/)){probe.textContent=line;longest=Math.max(longest,probe.getBoundingClientRect().width)}probe.remove();const size=Math.max(1,Math.min(maxSize,Math.floor(maxSize*width/Math.max(1,longest)*10)/10));target.style.setProperty('--ot-lyrics-fit',size+'px');}
 function schedule(){if(!pending){pending=true;requestAnimationFrame(fit)}}
 function attach(){const el=document.querySelector('dialog.ot-sheet .ot-song-lyrics');if(!el||el===target)return;target=el;last='';observer?.disconnect();observer=new ResizeObserver(schedule);observer.observe(el);new MutationObserver(schedule).observe(el,{childList:true,characterData:true,subtree:true});schedule()}
 new MutationObserver(attach).observe(document.documentElement,{childList:true,subtree:true});window.addEventListener('resize',schedule);document.fonts?.ready.then(()=>{last='';schedule()});attach();
})();

;(()=>{const css=document.createElement('style');css.textContent=`html body dialog.ot-choice{width:min(420px,calc(100% - 32px))!important;max-width:100%;padding:20px!important;background:#fff!important;color:#163350!important;border:1px solid #d5e0ea!important;border-radius:18px!important;box-shadow:0 12px 40px #0003!important}html body dialog.ot-choice h3{font-size:19px;margin:0 0 16px}html body dialog.ot-choice button{display:block;width:100%;min-height:48px;margin:0 0 6px;background:#fff!important;color:#163350!important;border:1px solid #d5e0ea!important;border-radius:9px;text-align:left;padding:12px;font-size:15px}html body dialog.ot-saving{text-align:center}html body dialog.ot-saving progress{width:100%;height:14px;accent-color:#0075d8}html body dialog.ot-saving button{text-align:center;color:#0075d8!important}html body dialog.ot-sheet .ot-buttons button,html body dialog.ot-sheet .ouenka-transport .ot-buttons button,html body .ouenka-transport .ot-buttons button{background:var(--ot-button-bg,#064b91)!important;color:#fff!important}`;document.head.append(css)})();

;(()=>{
 const style=document.createElement('style');
 style.textContent=`
 html body .ouenka-transport :is(.ot-buttons button,.ot-mini-fav button,button.ot-expand),
 html body dialog.ot-sheet .ot-sheet-head>span>button,
 html body dialog.ot-choice button{
  background:var(--ot-button-bg,#064b91)!important;
  color:#fff!important;
  -webkit-text-fill-color:currentColor;
  text-shadow:0 1px 2px #0009;
 }
 html body :is(.ouenka-transport .ot-buttons,.ouenka-transport .ot-mini-fav,dialog.ot-sheet .ot-sheet-head) button[aria-pressed=true]{
  box-shadow:inset 0 0 0 2px currentColor!important;
 }
 @media (min-width:700px) and (pointer:coarse), (min-width:760px) and (hover:hover) and (pointer:fine){
  html body dialog.ot-sheet{
   --sheet-width:min(calc(100vw - 24px), calc((100dvh - 24px) * .724));
   inset:0!important;
   margin:auto!important;
   width:var(--sheet-width)!important;
   height:calc(var(--sheet-width) * 1.38)!important;
   max-height:none!important;
   padding:12px!important;
   border-radius:20px!important;
   gap:10px!important;
   container-type:inline-size;
  }
  html body dialog.ot-sheet .ot-sheet-head{
   width:min(100%,444px);
   margin-inline:auto;
   gap:4px!important;
  }
  html body dialog.ot-sheet .ot-sheet-head>span>button{
   width:min(46px,100%)!important;
  }
  html body dialog.ot-sheet .ot-sheet-head>span>small{
   font-size:12px!important;
  }
  html body dialog.ot-sheet .ot-sheet-body{flex:1 1 0;min-height:0}
  html body dialog.ot-sheet .ot-song-card:not([hidden]){
   display:grid!important;
   grid-template-columns:minmax(0,1fr);
   grid-template-rows:auto clamp(85px,20cqw,104px) auto minmax(0,1fr);
   align-items:center;
   height:100%;
   min-height:0;
   aspect-ratio:auto;
   padding:12px 18px 16px!important;
  }
  html body dialog.ot-sheet .ot-song-team{
   margin:0;
   font-size:16px!important;
   line-height:1.35;
   color:inherit;
  }
  html body dialog.ot-sheet .ot-name{
   display:grid;
   place-items:center;
   position:relative;
   min-height:0!important;
   padding:6px 0;
   isolation:isolate;
  }
  html body dialog.ot-sheet .ot-number{
   position:absolute;
   z-index:-1;
   inset:50% auto auto 50%;
   transform:translate(-50%,-50%) skewX(-12deg);
   font-size:clamp(64px,18cqw,98px)!important;
   line-height:1;
  }
  html body dialog.ot-sheet .ot-name h3{
   font-size:clamp(22px,6.4cqw,32px)!important;
   margin:26px 0 0!important;
   overflow-wrap:anywhere;
  }
  html body dialog.ot-sheet .ot-lyrics-label{
   width:100%;
   border-top:1px solid #ffffffb3;
   letter-spacing:.22em;
   padding:10px 0 5px!important;
   font-size:14px;
  }
  html body dialog.ot-sheet .ot-song-lyrics{
   height:100%;
   width:100%;
   margin:0;
   display:block;
   line-height:1.52!important;
   font-weight:750;
   align-content:safe center!important;
  }
  html body dialog.ot-sheet .ouenka-transport:not([hidden]){
   display:flex!important;
   flex-direction:column;
   width:100%!important;
   margin-inline:auto!important;
   padding:0 4px 4px!important;
  }
  html body dialog.ot-sheet .ot-seek{order:-1}
  html body dialog.ot-sheet .ot-buttons{
   width:min(100%,480px);
   margin-inline:auto;
   justify-items:center;
   padding-bottom:17px!important;
  }
  html body dialog.ot-sheet .ot-buttons button{
   width:44px!important;
   height:44px!important;
   max-width:44px!important;
   max-height:44px!important;
   aspect-ratio:1!important;
  }
  html body dialog.ot-sheet .ot-info{padding:6px 8px!important;font-size:13px!important}
  html body dialog.ot-sheet .ot-mode{margin:4px 0 0!important;font-size:16px!important}
 }
 @media (min-width:700px) and (pointer:coarse) and (orientation:landscape), (min-width:760px) and (hover:hover) and (pointer:fine){
  html body dialog.ot-sheet{
   --sheet-width:min(calc(100vw - 24px), calc((100dvh - 24px) * 1.43));
   height:calc(var(--sheet-width) * .699)!important;
  }
  html body dialog.ot-sheet .ot-song-card:not([hidden]){
   grid-template-columns:minmax(0,37fr) minmax(0,63fr);
   grid-template-rows:auto minmax(0,1fr);
   column-gap:12px;
   padding:20px 22px 16px 12px!important;
  }
  html body dialog.ot-sheet .ot-song-team{grid-area:1 / 1;align-self:start}
  html body dialog.ot-sheet .ot-name{grid-area:2 / 1}
  html body dialog.ot-sheet .ot-lyrics-label{grid-area:1 / 2;align-self:start;margin-top:10px}
  html body dialog.ot-sheet .ot-song-lyrics{grid-area:2 / 2}
  html body dialog.ot-sheet .ouenka-transport:not([hidden]){width:76%!important}
 }
 @media (min-width:700px) and (pointer:coarse){
  html body .ouenka-transport.fixed:not(.ot-sheet .ouenka-transport){
   width:min(620px,calc(100% - 32px))!important;
  }
  html body .ouenka-transport.fixed:not(.ot-sheet .ouenka-transport) .ot-buttons{
   width:min(100%,480px);
   margin-inline:auto;
   justify-items:center;
  }
  html body .ouenka-transport.fixed:not(.ot-sheet .ouenka-transport) .ot-buttons button{
   width:56px!important;
   height:56px!important;
   max-width:56px!important;
   max-height:56px!important;
   aspect-ratio:1!important;
  }
  html body .ouenka-transport.fixed:not(.ot-sheet .ouenka-transport) :is(.ot-mini-fav button,button.ot-expand){
   width:56px!important;
   height:56px!important;
  }
  html body dialog.ot-sheet[open] .ot-sheet-head>span>button{
   width:min(58px,100%)!important;
   height:58px!important;
   min-height:58px!important;
   max-height:58px!important;
   max-width:58px!important;
  }
  html body dialog.ot-sheet[open] .ot-buttons button{
   width:56px!important;
   height:56px!important;
   max-width:56px!important;
   max-height:56px!important;
  }
 }
 @media (min-width:700px) and (pointer:coarse){
  html body dialog.ot-sheet .ot-song-card:not([hidden]){
   background:rgba(0,20,40,.16)!important;
   box-shadow:inset 0 0 0 1px #ffffff40;
  }
  html body dialog.ot-sheet .ot-song-lyrics{
   --ot-lyrics-max:30;
   min-height:0;
   text-shadow:0 1px 3px #0008;
  }
 }
 @media (min-width:700px) and (pointer:coarse) and (orientation:portrait){
  html body dialog.ot-sheet{
   --sheet-width:min(560px,calc(100vw - 32px));
   height:min(770px,calc(100dvh - 32px))!important;
  }
  html body dialog.ot-sheet .ot-song-lyrics{
   box-sizing:border-box;
   padding-block:0!important;
   align-content:center!important;
   align-content:safe center!important;
   text-align:center!important;
  }
 }
 @media (min-width:760px) and (hover:hover) and (pointer:fine){
  html body dialog.ot-sheet{
   --sheet-width:min(1100px,calc(100vw - 48px));
   height:min(760px,calc(100dvh - 32px))!important;
   padding:14px clamp(16px,2vw,30px)!important;
   gap:12px!important;
  }
  html body dialog.ot-sheet .ot-song-card:not([hidden]){
   grid-template-columns:minmax(0,35fr) minmax(0,65fr);
   column-gap:24px;
   padding:16px 16px 12px!important;
  }
  html body dialog.ot-sheet .ot-song-team{
   align-self:center;
   font-size:clamp(14px,1.5vw,18px)!important;
  }
  html body dialog.ot-sheet .ot-name h3{
   font-size:clamp(24px,3.6cqw,38px)!important;
  }
  html body dialog.ot-sheet .ot-lyrics-label{
   margin-top:0;
  }
  html body dialog.ot-sheet .ot-song-lyrics{
   min-height:0;
   overflow-y:auto!important;
   overscroll-behavior:contain;
  }
  html body dialog.ot-sheet .ouenka-transport:not([hidden]){
   width:min(720px,100%)!important;
  }
  html body .ouenka-transport.fixed:not(.ot-sheet .ouenka-transport){
   width:min(720px,calc(100vw - 48px))!important;
   bottom:calc(16px + var(--ot-bottom-gap,0px));
   border-radius:16px!important;
  }
  html body .ouenka-transport.fixed:not(.ot-sheet .ouenka-transport) .ot-buttons{
   width:min(100%,480px);
   margin-inline:auto;
   justify-items:center;
  }
  html body .ouenka-transport.fixed:not(.ot-sheet .ouenka-transport) .ot-buttons button{
   width:44px!important;
   height:44px!important;
  }
 }
 `;
 document.head.append(style);
})();

;(()=>{const style=document.createElement('style');style.textContent=`html body dialog.ot-sheet .ot-sheet-head button svg{width:60%;height:60%;pointer-events:none}html body dialog.ot-sheet .ot-sheet-head button[aria-pressed=true] svg{fill:currentColor}html body dialog.ot-approved-choice{position:fixed!important;inset:auto 0 0!important;margin:0 auto!important;width:min(100%,480px)!important;box-sizing:border-box;border:0!important;border-radius:20px 20px 0 0!important;padding:16px 16px max(16px,env(safe-area-inset-bottom))!important;color:#222!important;max-height:85dvh;overflow:auto;animation:ot-sheet-in .25s ease-out}html body dialog.ot-approved-choice .ot-handle{width:34px;height:4px;border-radius:4px;background:#ccc;margin:0 auto 18px}html body dialog.ot-approved-choice h3{color:#222!important;margin:0 0 14px!important}html body dialog.ot-approved-choice .ot-desc{font-size:13px;color:#666;margin:0 0 16px}html body dialog.ot-approved-choice button.ot-x{position:absolute;right:14px;top:24px;width:32px!important;min-height:32px!important;padding:0!important;border:0!important;text-align:center;font-size:24px;color:#888!important}html body dialog.ot-approved-choice button.ot-option{display:flex!important;align-items:center;gap:12px;padding:12px!important;border:1px solid #e5e5e5!important;border-radius:12px!important;margin:0 0 12px!important;color:#222!important;background:#fff!important;text-align:left!important}html body dialog.ot-approved-choice .ot-option-icon{width:42px;height:42px;flex:none;display:grid;place-items:center;border-radius:10px;background:#fff5cd;color:#655000}html body dialog.ot-approved-choice .ot-option small{display:block;color:#666;font-size:12px;margin-top:4px}html body dialog.ot-approved-choice .ot-chevron{margin-left:auto;color:#999;font-size:22px}html body dialog.ot-approved-choice button.ot-cancel{background:#f3f3f3!important;color:#444!important;text-align:center!important;border:0!important} @media(min-width:700px){html body dialog.ot-approved-choice{inset:0!important;margin:auto!important;border-radius:20px!important;height:fit-content}}`;document.head.append(style)})();

;(()=>{const style=document.createElement('style');style.textContent=`html body dialog.ot-sheet.ot-yellow-sheet :is(.ot-song-card,.ot-song-card h3,.ot-name,.ot-song-team,.ot-song-lyrics,.ot-number,.ot-lyrics-label){color:#111!important;text-shadow:none!important;-webkit-text-stroke:0!important}html body dialog.ot-sheet.ot-yellow-sheet .ot-sheet-head{background:transparent!important;color:#111!important}html body dialog.ot-sheet.ot-yellow-sheet .ot-sheet-head small{color:#111!important;text-shadow:none!important}html body dialog.ot-sheet.ot-yellow-sheet .ot-sheet-head button,html body dialog.ot-sheet.ot-yellow-sheet .ouenka-transport .ot-buttons button{background:#fff8!important;color:#111!important;border:1px solid #655c20!important;text-shadow:none!important}html body dialog.ot-sheet.ot-yellow-sheet .ot-sheet-head button svg{color:#111!important}`;document.head.append(style)})();

;(()=>{const style=document.createElement('style');style.textContent=`html body .ouenka-transport.ot-yellow-controls,html body dialog.ot-sheet.ot-yellow-controls .ouenka-transport{color:#111!important;text-shadow:none!important}html body .ouenka-transport.ot-yellow-controls :is(.ot-title,.ot-title-name,.ot-title-team,.ot-time,.ot-times,.ot-elapsed,.ot-duration,.ot-info,.ot-bpm,.ot-key,.ot-loop,.ot-mode,.ot-buttons small,.ot-buttons button,.ot-mini-fav,.ot-expand),html body dialog.ot-sheet.ot-yellow-controls :is(.ot-title,.ot-title-name,.ot-title-team,.ot-time,.ot-times,.ot-elapsed,.ot-duration,.ot-info,.ot-bpm,.ot-key,.ot-loop,.ot-mode,.ot-buttons small,.ot-buttons button,.ot-mini-fav,.ot-expand){color:#111!important;text-shadow:none!important;-webkit-text-stroke:0!important}html body .ouenka-transport.ot-yellow-controls :is(.ot-buttons button,.ot-mini-fav,.ot-expand){border-color:#655c20!important}html body .ouenka-transport.ot-yellow-controls .ot-seek input,html body dialog.ot-sheet.ot-yellow-controls .ot-seek input{accent-color:#655c20}`;document.head.append(style)})();
