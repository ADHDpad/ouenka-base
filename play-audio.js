(()=>{'use strict';
const BASE='https://adhdpad.github.io/ouenka-base/';let ctx=null,sources=[],epoch=0,controller=null,timeline=null,started=0,paused=false,position=0,label='',onTick=null,replay=null,endCallback=null;const cache=new Map();
function urls(song,file){const n=encodeURIComponent(song.name),p=encodeURIComponent(song.productionNumber||'1'),root=BASE+'%E3%83%87%E3%83%BC%E3%82%BF/';return [...new Set([root+n+'/'+p+'/'+file,root+n+'_'+p+'/'+file,root+n+'/'+file,root+n+'/'+p+'_'+file])]}
async function decode(context,song,file,signal,candidates=urls(song,file)){
 let last;
 for(const url of candidates){
  if(signal.aborted)throw new DOMException('中止','AbortError');
  if(cache.has(url)){const buffer=cache.get(url);cache.delete(url);cache.set(url,buffer);return buffer}
  try{const r=await fetch(url,{signal,credentials:'omit',cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);const buffer=await context.decodeAudioData(await r.arrayBuffer());cache.set(url,buffer);while(cache.size>16)cache.delete(cache.keys().next().value);return buffer}catch(error){if(signal.aborted)throw error;last=error}
 }
 throw Error(song.name+' の '+file+' を読み込めませんでした。');
}
async function playlistBuffers(context,song,signal){
 const optional=(file,candidates)=>decode(context,song,file,signal,candidates).catch(error=>{
  if(signal.aborted)throw error;
  return null;
 });
 const filename=String(song.audio_filename??song.audioFilename??'').trim();
 const registered=filename&&filename!=='audio.m4a'?urls(song,encodeURIComponent(filename)):[];
 const [melody,accompaniment]=await Promise.all([
  optional('audio.m4a',[...registered,...urls(song,'audio.m4a')]).then(buffer=>buffer||decode(context,song,'melody.m4a',signal)),
  optional('intro_accompaniment.m4a').then(buffer=>buffer||optional('accompaniment.m4a'))
 ]);
 if(!accompaniment)return [melody];
 return [melody,window.OuenkaPlaybackSpeed.tuneAccompaniment(context,song,accompaniment)];
}
function state(){const time=ctx?Math.min(timeline?.duration||0,Math.max(position,ctx.currentTime-started)):position;if(onTick)onTick(time);let i=0;const starts=timeline?.starts||[];while(i+1<starts.length&&time>=starts[i+1])i++;return {song:timeline?.songs?.[i],trackStart:starts[i]||0,modeTitle:starts.length>1?label:"個人再生",title:label,duration:timeline?.duration||0,currentTime:time,playing:!!ctx&&!paused&&ctx.state==='running',paused,hasPrevious:!!timeline?.starts&&time>timeline.starts[0]+.1,hasNext:!!timeline?.starts&&time<timeline.starts[timeline.starts.length-1]}}
function stop(){epoch++;controller?.abort();controller=null;for(const s of sources){s.onended=null;try{s.stop()}catch{}}sources=[];if(ctx)ctx.close().catch(()=>{});ctx=null;paused=false;position=0;onTick=null;endCallback=null;if(navigator.mediaSession)navigator.mediaSession.playbackState='none';window.OuenkaTransport?.hide()}
function schedule(offset=0){
 const context=ctx,token=epoch;
 const output=timeline.starts?context.destination:window.OuenkaPlaybackSpeed.mixOutput(context,timeline.entries);
 window.OuenkaPlaybackSpeed.prepare(context,timeline.entries);
 const base=window.OuenkaPlaybackSpeed.startTime(context,.04);
 for(const s of sources)s.onended=null;
 window.OuenkaPlaybackSpeed.retire(sources,context,base);sources=[];
 started=base-offset;position=offset;
 const scale=window.OuenkaPlaybackSpeed.bufferScale(context);
 let pending=0;for(const item of timeline.entries){if(offset>=item.start+item.buffer.duration)continue;const source=window.OuenkaPlaybackSpeed.source(context,item.buffer);window.OuenkaPlaybackSpeed.connect(source,context,output,base+Math.max(0,item.start-offset));source.start(base+Math.max(0,item.start-offset),Math.max(0,offset-item.start)*scale,Math.max(0,Math.min(item.buffer.duration-Math.max(0,offset-item.start),timeline.duration-Math.max(offset,item.start)))*scale);sources.push(source);pending++;source.onended=()=>{if(token!==epoch||context!==ctx||!sources.includes(source)||--pending>0)return;if(window.OuenkaTransport?.shouldRepeat(timeline.entries)){schedule(0);return}position=timeline.duration;context.close().catch(()=>{});ctx=null;paused=false;onTick?.(position);const callback=endCallback;endCallback=null;callback?.();if(navigator.mediaSession)navigator.mediaSession.playbackState='none'}}
 window.ouenkaAudioRecovery?.watchPlayback(context,()=>ctx===context&&!paused&&sources.length>0,(fresh,clock)=>{
  const at=Math.min(timeline.duration,Math.max(position,clock-started));
  ctx=fresh;schedule(at);trackPlayback(timeline.trackSongs||timeline.songs,timeline.starts||[0],fresh,token);
 });

}
function mount(options={}){window.OuenkaTransport?.mount({
 state,pause:async()=>{if(ctx){paused=true;await ctx.suspend()}},play:async()=>{if(ctx){paused=false;await ctx.resume()}else await replay?.()},stop:options.onStop||stop,previous:timeline?.starts?.length>1?()=>jump(-1):undefined,next:timeline?.starts?.length>1?()=>jump(1):undefined,keyAudio:()=>ctx&&({context:ctx,entries:timeline.entries}),seek:value=>{if(!ctx)return;const at=Math.max(0,Math.min(timeline.duration-.001,Number(value)||0));schedule(at)}},{host:document.getElementById('playTransport')})}
async function play(song,options={}){
 stop();const token=epoch;timeline=null;controller=new AbortController();const signal=controller.signal;label=options.mask?'応援歌クイズ':song.name;let context;if(!options.mask)window.OuenkaTransport?.mount({state:()=>({busy:true,title:'音源を検索中…'}),stop:options.onStop||stop},{host:document.getElementById('playTransport')});
 try{
  context=await window.ouenkaAudioRecovery.consumeGestureContext();if(token!==epoch){context.close().catch(()=>{});return null}ctx=context;
  const suppliedSong=song;song=window.OuenkaQuizMetadata?.merge(song)||song;
  // For shared questions, every device must use the host's timing metadata.
  if(options.sharedQuestion){song={...song,...(Number(suppliedSong.tempo)>0?{tempo:Number(suppliedSong.tempo)}:{}),...(Number(suppliedSong.mainStartBar)>0?{mainStartBar:Number(suppliedSong.mainStartBar)}:{})}}
  const normal=!!options.mask;
  let buffers=options.registeredSingle?await playlistBuffers(context,song,signal):options.chordOnly?[await decode(context,song,'accompaniment.m4a',signal)]:await Promise.all([
   decode(context,song,normal?'melody.m4a':'audio.m4a',signal),
   normal?decode(context,song,'accompaniment.m4a',signal):decode(context,song,'intro_accompaniment.m4a',signal).catch(()=>decode(context,song,'accompaniment.m4a',signal))
  ]);
  if(token!==epoch)return null;
  const accompanimentIndex=buffers.length-1;
  if(!options.registeredSingle)buffers[accompanimentIndex]=window.OuenkaPlaybackSpeed.tuneAccompaniment(context,song,buffers[accompanimentIndex]);
  if(options.full&&!options.mask&&!options.chordOnly&&window.OuenkaMedleyCore?.applyNakajimaSingle){
   buffers=await window.OuenkaMedleyCore.applyNakajimaSingle(context,song,buffers,
    (item,file)=>decode(context,item,file,signal).catch(()=>null));
   if(token!==epoch)return null;
  }
  const barSeconds=60/(Number(song.tempo||song.bpm)||170)*4;
  const bodyOffset=normal&&!options.chordOnly?Math.max(0,(Number(song.mainStartBar||song.main_start_bar||1)-1)*barSeconds):0;
  const duration=Math.max(...buffers.map(b=>b.duration))-bodyOffset;
  if(options.minStartNotes&&!options.replayExcerpt&&!options.full&&!Number.isFinite(options.start)&&!options.extendExcerpt){
   options={...options,noteCounts:noteCountsByBar(buffers[0],bodyOffset,barSeconds)};
  }
  if(options.fixedRandomStart&&options.random&&!Number.isFinite(options.start)&&!options.noteCounts){
   options={...options,start:window.OuenkaQuizRules.excerpt(duration,{...options,bars:1},barSeconds).start};
  }
  const excerpt=options.replayExcerpt?{...options.replayExcerpt}:options.full?{start:0,duration}:window.OuenkaQuizRules.excerpt(duration,options,barSeconds),clip=excerpt.duration,start=excerpt.start+bodyOffset;excerpt.bodyOffset=bodyOffset;
  const entries=buffers.filter(b=>b.duration>start).map(buffer=>({buffer,start:-start}));
  timeline={duration:clip,songs:options.mask?[]:[song],trackSongs:[song],entries};
  label=options.mask?'応援歌クイズ':song.name;replay=()=>play(song,options);endCallback=options.onEnded||null;schedule(0);if(typeof options.onScheduled==='function')options.onScheduled({startAt:performance.now()+Math.max(0,started-context.currentTime)*1000});trackPlayback([song],[0],context,token);if(!options.mask)mount(options);
  if(navigator.mediaSession){navigator.mediaSession.metadata=new MediaMetadata({title:label,artist:options.mask?'応援歌BASE':song.team||'応援歌BASE'});navigator.mediaSession.playbackState='playing'}
  return excerpt;
 }catch(error){if(token!==epoch||signal.aborted)return null;stop();throw error}
}

function jump(direction){if(!ctx||!timeline?.starts)return;const at=state().currentTime;let i=0;while(i+1<timeline.starts.length&&at>=timeline.starts[i+1])i++;schedule(timeline.starts[Math.max(0,Math.min(timeline.starts.length-1,i+direction))])}
function trackPlayback(songs,starts,context,token){window.OuenkaSongbook?.watch(()=>token!==epoch||ctx!==context||context.state==='closed'?null:{playing:!paused&&context.state==='running',clock:context.currentTime,position:(context.currentTime-started),entries:starts.map((start,i)=>({song:songs[i],start,end:starts[i+1]??timeline.duration}))})}
async function playMedley(input,options={}){
 stop();let songs=input.map(s=>({...s}));if(!songs.length)return null;
 const token=epoch;timeline=null;controller=new AbortController();const signal=controller.signal;label=options.title||'応援歌メドレー';
 window.OuenkaTransport?.mount({state:()=>({busy:true,title:'音源を検索中…'}),stop:options.onStop||stop});
 try{
  const context=await window.ouenkaAudioRecovery.consumeGestureContext();if(token!==epoch){context.close().catch(()=>{});return null}ctx=context;
  const cancelled=()=>{if(signal.aborted||token!==epoch)throw new DOMException('中止','AbortError')};
  songs=await window.OuenkaMedleyCore.resolveSongs(songs,{signal});cancelled();
  const built=await window.OuenkaMedleyCore.build(context,songs,{
   nakajimaMode:true,
   load:async(song,file,optional)=>{try{return await decode(context,song,file,signal)}catch(error){cancelled();if(optional)return null;throw error}},
   cancelled,callsRows:songs
  });cancelled();
  const {buffer,callPlan:plan}=built;
  timeline={...built,entries:[{buffer,start:0}],songs};
  replay=()=>playMedley(songs,options);endCallback=options.onEnded||null;let last=-1;
  onTick=time=>{let i=0;while(i+1<plan.starts.length&&time>=plan.starts[i+1])i++;if(i!==last){last=i;label=(options.title?options.title+' ／ ':'')+songs[i].name;options.onSong?.(songs[i],i)}};
  schedule(0);trackPlayback(songs,plan.starts,context,token);mount(options);
  if(navigator.mediaSession){navigator.mediaSession.metadata=new MediaMetadata({title:label,artist:'応援歌BASE'});navigator.mediaSession.playbackState='playing'}
  return {starts:plan.starts,duration:buffer.duration};
 }catch(error){if(token!==epoch||signal.aborted)return null;stop();throw error}
}

function melodyNotes(buffer){const data=buffer.getChannelData(0),step=.14,rate=8000,notes=[];for(let t=0;t<buffer.duration;t+=step){let energy=0;const samples=new Float32Array(560);for(let i=0;i<samples.length;i++){samples[i]=data[Math.min(data.length-1,Math.floor((t+i/rate)*buffer.sampleRate))]||0;energy+=samples[i]*samples[i]}if(energy/samples.length<.000025){notes.push(null);continue}let best=0,note=null;for(let midi=43;midi<=90;midi++){const omega=2*Math.PI*440*Math.pow(2,(midi-69)/12)/rate,coeff=2*Math.cos(omega);let a=0,b=0;for(const sample of samples){const c=sample+coeff*a-b;b=a;a=c}const score=a*a+b*b-coeff*a*b;if(score>best){best=score;note=midi}}notes.push(note)}return notes}
// Count attacks and sustained pitch changes in the isolated melody stem.
const attackCache=new WeakMap();
function noteCountsByBar(buffer, offset, barSeconds){
 let attacks=attackCache.get(buffer);
 if(!attacks){
  attacks=[];
  const data=buffer.getChannelData(0),rate=buffer.sampleRate,step=.016;
  const levels=[];
  for(let time=0;time<buffer.duration;time+=step){
   let power=0,samples=0;
   for(let i=Math.floor(time*rate),end=Math.min(data.length,Math.floor((time+step)*rate));i<end;i+=4){
    power+=data[i]*data[i];samples++;
   }
   levels.push(Math.sqrt(power/Math.max(1,samples)));
  }
  const peak=levels.reduce((max,value)=>Math.max(max,value),0),floor=Math.max(.0008,peak*.035);
  let previousPitch=null,candidate=null,candidateFrame=0,last=-100;
  for(let frame=0;frame<levels.length;frame++){
   const level=levels[frame],before=levels[frame-1]||0;
   if(level<floor){previousPitch=null;candidate=null;continue}
   let attack=level>floor*1.4&&(before<floor||level>before*1.65)&&levels[frame+1]>floor;
   const at=Math.floor(frame*step*rate),stride=Math.max(1,Math.floor(rate/8000)),length=Math.round(.042*rate/stride);
   let best=0,pitch=null;
   for(let midi=43;midi<=90;midi++){
    const coefficient=2*Math.cos(2*Math.PI*440*2**((midi-69)/12)*stride/rate);
    let a=0,b=0;
    for(let i=0;i<length;i++){const value=(data[at+i*stride]||0)+coefficient*a-b;b=a;a=value}
    const energy=a*a+b*b-coefficient*a*b;
    if(energy>best){best=energy;pitch=midi}
   }
   if(pitch===null)continue;
   if(pitch!==candidate){candidate=pitch;candidateFrame=frame}
   const stable=frame-candidateFrame>=2;
   if(stable&&candidate!==previousPitch){
    if(candidateFrame-last>=4){attacks.push(candidateFrame*step);last=candidateFrame}
    previousPitch=candidate;
    attack=false;
   }
   if(attack&&frame-last>=4){attacks.push(frame*step);last=frame}
  }
  attackCache.set(buffer,attacks);
 }
 const counts=[];
 for(const time of attacks){
  const bar=Math.floor((time-offset+.022)/barSeconds);
  if(bar>=0)counts[bar]=(counts[bar]||0)+1;
 }
 return counts;
}
async function sameMelodyPart(a,b,excerpt){let analysis;try{a=window.OuenkaQuizMetadata?.merge(a)||a;b=window.OuenkaQuizMetadata?.merge(b)||b;analysis=new (window.AudioContext||window.webkitAudioContext)();const control=new AbortController(),timeout=setTimeout(()=>control.abort(),20000);let buffers;try{buffers=await Promise.all([decode(analysis,a,'melody.m4a',control.signal),decode(analysis,b,'melody.m4a',control.signal)])}finally{clearTimeout(timeout)}const left=melodyNotes(buffers[0]),right=melodyNotes(buffers[1]),start=Math.round((excerpt.start+(excerpt.bodyOffset||0))/.14),length=Math.floor(excerpt.duration/.14),part=left.slice(start,start+length);if(part.length<8||part.filter(n=>n!==null).length<6)return null;const from=Math.max(0,Math.round(((Number(b.mainStartBar||b.main_start_bar||1)-1)*window.OuenkaMedleyCore.barSeconds)/.14));for(let at=from;at+part.length<=right.length;at++){const offsets=new Map();let valid=0,voiced=0;for(let i=0;i<part.length;i++){const x=part[i],y=right[at+i];if(x===null&&y===null){valid++;continue}if(x!==null&&y!==null){voiced++;const delta=y-x;offsets.set(delta,(offsets.get(delta)||0)+1)}}const best=Math.max(0,...offsets.values());if(voiced>=6&&best>=voiced*.96&&(best+valid)/part.length>=.94)return true}return false}catch{return null}finally{analysis?.close().catch(()=>{})}}
const chordLengths=new Map();
function chordSongKey(song){
 return String(song.name??song.player_name).normalize('NFKC')+'#'+String(song.productionNumber??song.production_number??1);
}
function chordBodyBars(duration,song){
 const tempo=window.OuenkaMedleyCore.tempo(song);
 // The separated exports carry two extra bars used at the splice.
 return Math.max(0,Math.round(duration/(240/tempo))-2);
}
async function verifyChordLengths(songs,{limit=64,milliseconds=16000}={}){
 const pending=songs.filter(song=>!chordLengths.has(chordSongKey(song))).slice(0,limit);
 if(!pending.length)return chordLengths;
 const context=new (window.AudioContext||window.webkitAudioContext)();
 const control=new AbortController(),timer=setTimeout(()=>control.abort(),milliseconds);
 let cursor=0;
 async function inspect(){
  while(!control.signal.aborted&&cursor<pending.length){
   const song=pending[cursor++],signal=AbortSignal.any([control.signal,AbortSignal.timeout(5000)]);
   try{
    const buffer=await decode(context,song,'accompaniment.m4a',signal);
    const bars=chordBodyBars(buffer.duration,song);
    if(bars>0)chordLengths.set(chordSongKey(song),bars);
   }catch{}
  }
 }
 try{await Promise.all(Array.from({length:Math.min(6,pending.length)},inspect))}
 finally{clearTimeout(timer);context.close().catch(()=>{})}
 return chordLengths;
}
async function sameAccompaniment(a,b){let analysis;try{
 a=window.OuenkaQuizMetadata?.merge(a)||a;b=window.OuenkaQuizMetadata?.merge(b)||b;
 if(window.OuenkaQuizRules.sameBody(a,b)){
  const source=s=>String(s.reuseName||s.reuse_name||s.audioSource?.name||s.name)+'#'+String(s.reuseProductionNumber||s.reuse_production_number||s.audioSource?.productionNumber||s.productionNumber||1);
  if(source(a)===source(b))return true;
 }
 analysis=new (window.AudioContext||window.webkitAudioContext)();const control=new AbortController(),timeout=setTimeout(()=>control.abort(),20000);let buffers;try{buffers=await Promise.all([decode(analysis,a,'accompaniment.m4a',control.signal),decode(analysis,b,'accompaniment.m4a',control.signal)])}finally{clearTimeout(timeout)}
 const [x,y]=buffers;if(Math.abs(x.duration-y.duration)>.08)return false;const left=x.getChannelData(0),right=y.getChannelData(0);let energy=0,error=0;for(let t=0;t<Math.min(x.duration,y.duration);t+=.007){const l=left[Math.floor(t*x.sampleRate)]||0,r=right[Math.floor(t*y.sampleRate)]||0;energy+=l*l+r*r;error+=(l-r)**2}return energy>.0001&&error/energy<.002;
 }catch{return null}finally{analysis?.close().catch(()=>{})}}
window.OuenkaPlayAudio={verifyChordLengths,chordSongKey,play,playMedley,stop,state,sameMelodyPart,sameAccompaniment};window.addEventListener('pagehide',stop);
})();
