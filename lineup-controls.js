(()=>{'use strict';let session=null,offset=0,epoch=0,lastRow=null,userPaused=false,lastTimeline=null;
const editor=()=>document.getElementById('lineupTitle').value||(/medley/.test(location.pathname)?'メドレー':'1-9');
function elapsed(){return session&&session.ctx.state!=='closed'?(session.startOffset||0)+Math.max(0,session.ctx.currentTime-session.startedAt)*(session.speed||1):offset}
function view(){const t=session?.timeline||lastTimeline;return t?window.OuenkaMedleyLoop?.view(t,elapsed())||{time:Math.min(t.duration,elapsed()),duration:t.duration,starts:t.starts,rowIndices:t.rowIndices}:null}
function position(){return view()?.time??offset}
function boundaries(){return view()?.starts||preparedOneNineAudio?.timeline?.starts||[]}
function index(){const starts=boundaries(),time=position();let i=0;while(i+1<starts.length&&time>=starts[i+1])i++;return i}
function rowQueue(){return [...document.querySelectorAll('.player-row')].filter(r=>r.querySelector('.player-search').value.trim())}
function trackSession(){const active=session;if(!active)return;const songs=currentRows().map(s=>({...s}));window.OuenkaSongbook?.watch(()=>{if(session!==active||active.ctx.state==='closed')return null;const v=view();return {playing:active.ctx.state==='running'&&!userPaused,clock:active.ctx.currentTime*(active.speed||1),position:v.time,entries:v.starts.map((start,i)=>({song:songs[v.rowIndices?.[i]??i],start,end:v.starts[i+1]??v.duration}))}})}
function hydrateLyrics(){if(typeof illustrationLineupData!=='function')return;illustrationLineupData().then(data=>{const elements=[...document.querySelectorAll('.player-row')];data.rows.forEach((song,i)=>{const row=elements[i];if(row&&row.querySelector('.player-search').value.trim()===song.name&&song.lyrics)row.dataset.lyrics=song.lyrics})}).catch(()=>{})}
function attach(ctx,timeline,base){window.OuenkaPlaybackSpeed.clearTempo(singleBufferEntries(timeline));hydrateLyrics();lastTimeline=timeline;epoch++;userPaused=false;lastRow=null;session={ctx,timeline,startedAt:base};offset=0;watchPlayback();trackSession();mount()}
function attachRow(ctx,entries,base,rowIndex){hydrateLyrics();epoch++;userPaused=false;if(liveMedleyStopTimer){clearTimeout(liveMedleyStopTimer);liveMedleyStopTimer=null}lastRow=document.querySelectorAll('.player-row')[rowIndex];session={ctx,timeline:{entries,starts:[0],rowIndices:[rowIndex],duration:Math.max(...entries.map(x=>x.start+x.buffer.duration))},startedAt:base};offset=0;lastTimeline=session.timeline;const token=epoch;let pending=liveMedleySources.length;liveMedleySources.forEach(source=>source.addEventListener('ended',()=>{if(token!==epoch||!session||--pending>0)return;finish(ctx)}, {once:true}));watchPlayback();trackSession();mount()}
function releaseMedleyAudio(){if(lastTimeline&&!lastRow){const {buffer,...display}=lastTimeline;lastTimeline=display}}
function finish(ctx){if(lastRow&&session&&window.OuenkaTransport?.shouldRepeat(session.timeline.entries)){seek(0,true);return}if(!lastRow&&session&&window.OuenkaMedleyLoop?.repeat(ctx,session.timeline))return;offset=session?.timeline.duration||offset;session=null;releaseMedleyAudio();liveMedleyContext=null;liveMedleySources=[];ctx.close().catch(()=>{});resetPlayIcons();document.getElementById('medleyPlayButton').textContent=/medley/.test(location.pathname)?'▶ メドレーを作成・再生':'▶ 1-9を作成・再生'}
function move(direction){if(lastRow){const queue=rowQueue(),at=queue.indexOf(lastRow),row=queue[at+direction];if(row)return playSelectedRow(row);return}const starts=boundaries();return seek(starts[Math.max(0,Math.min(starts.length-1,index()+direction))]||0)}
function watchPlayback(){
 const ctx=session.ctx;
 window.ouenkaAudioRecovery?.watchPlayback(ctx,()=>session?.ctx===ctx&&!userPaused&&liveMedleySources.length>0,(fresh,clock)=>{
  const elapsed=(session.startOffset||0)+Math.max(0,clock-session.startedAt)*(session.speed||1);
  const at=window.OuenkaMedleyLoop?.view(session.timeline,elapsed)?.time??elapsed;
  liveMedleyContext=fresh;session.ctx=fresh;session.startOffset=elapsed;session.startedAt=fresh.currentTime;
  seek(at,true);watchPlayback();trackSession();
 });
}
const packedEntries=new WeakMap();
function singleBufferEntries(timeline){
 if(!packedEntries.has(timeline))packedEntries.set(timeline,[{buffer:timeline.buffer,start:0}]);
 return packedEntries.get(timeline);
}
function mount(){window.OuenkaTransport?.mount({
errorMessage:()=>"再生操作ができませんでした。",
state:()=>{const time=position(),starts=boundaries(),i=index(),snapshot=currentRows(),rowIndex=view()?.rowIndices?.[i],queue=rowQueue(),at=lastRow?queue.indexOf(lastRow):-1;const song=snapshot[rowIndex??(lastRow?[...document.querySelectorAll('.player-row')].indexOf(lastRow):snapshot.findIndex(r=>r.name))]||{};return {speed:session?.speed||1,song,allowLoop:!!lastRow,trackStart:starts[i]||0,modeTitle:lastRow?"個人再生":editor(),lyrics:song.lyrics,title:editor()+(rowIndex!==undefined?' ／ '+(snapshot[rowIndex]?.name||''):''),duration:view()?.duration||preparedOneNineAudio?.timeline.duration||0,currentTime:time,playing:!!session&&session.ctx.state==='running',paused:!!session&&userPaused,hasPrevious:lastRow?at>0:time>.1,hasNext:lastRow?at>=0&&at<queue.length-1:starts.length>1&&i<starts.length-1}},previous:()=>move(-1),next:()=>move(1),pause:()=>{if(session){userPaused=true;return session.ctx.suspend()}},play:async()=>{if(session){userPaused=false;await session.ctx.resume();return}const at=offset;if(lastRow)await playSelectedRow(lastRow);else await buildAndPlayOneNineMedley();if(at>0)seek(at,true)},stop:()=>{stopOneNineMedley();stopRowAudio()},tempoSupported:true,keyAudio:()=>{
 const active=session;
 if(!active)return null;
 const timeline=active.timeline;
 
 return {context:active.ctx,entries:timeline.entries||singleBufferEntries(timeline),loopStart:timeline.loopStart};
},seek:time=>seek(time)})}
function seek(time,forcePlay=false){const timeline=session?.timeline||lastTimeline||preparedOneNineAudio?.timeline;if(!timeline)return;const shownDuration=view()?.duration||timeline.duration;const target=Math.min(shownDuration,Math.max(0,time));const at=window.OuenkaMedleyLoop?.packedTime(timeline,target,elapsed())??target;offset=at;if(!session){mount();return}const ctx=session.ctx,wasPaused=userPaused;
 const reachedEnd=at>=timeline.duration&&!timeline.isSeamlessLoop;
 const timelineEntries=timeline.entries||singleBufferEntries(timeline);
 const engine=window.OuenkaPlaybackSpeed,plan=!reachedEnd?engine.playbackPlan(ctx,timelineEntries,!!timeline.entries):null;
 const token=++epoch;const base=window.OuenkaPlaybackSpeed.startTime(ctx,.035);window.OuenkaPlaybackSpeed.retire(liveMedleySources,ctx,base);liveMedleySources=[];if(reachedEnd){finish(ctx);return}const {output,speed,scale}=plan;session.speed=speed;session.startedAt=base;session.startOffset=at;const entries=plan.entries.filter(x=>x.start+x.duration>at);let pending=entries.length;for(const item of entries){const src=engine.plannedSource(ctx,item);window.OuenkaMedleyLoop?.configure(src,timeline,scale);window.OuenkaPlaybackSpeed.connect(src,ctx,output,base+Math.max(0,item.start-at)/speed);src.start(base+Math.max(0,item.start-at)/speed,Math.max(0,at-item.start)*scale);liveMedleySources.push(src);src.onended=()=>{if(token!==epoch||!session||--pending>0)return;finish(ctx)}}if(forcePlay||!wasPaused)window.ouenkaAudioRecovery?.unlock(ctx)}
window.OuenkaLineupTransport={attach,attachRow,stopped:()=>{epoch++;session=null;releaseMedleyAudio();offset=0},ended:()=>{offset=session?.timeline.duration||offset;session=null;releaseMedleyAudio()},position};document.getElementById('lineupSettingsButton')?.addEventListener('click',()=>{saveDraft();window.OuenkaNavigation.href='./reuse-register.html?mode='+(/medley\.html$/.test(location.pathname)?'medley':'lineup')});
})();

