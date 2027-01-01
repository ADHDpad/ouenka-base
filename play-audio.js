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
  if(options.avoidMelodySongs?.length&&!options.replayExcerpt&&!options.full&&!Number.isFinite(options.start)&&!options.extendExcerpt){
   const available=Math.floor((duration+.001)/barSeconds);
   const candidates=window.OuenkaQuizRules.initialBars(available,options);
   const timeout=new AbortController(),timer=setTimeout(()=>timeout.abort(),15000);
   const abort=()=>timeout.abort();
   signal.addEventListener('abort',abort,{once:true});
   try{
    const excludedStartBars=await findAmbiguousBars(context,song,buffers[0],options.avoidMelodySongs,candidates,timeout.signal);
    if(token!==epoch)return null;
    options={...options,excludedStartBars};
   }catch(error){
    if(token!==epoch||signal.aborted)return null;
    throw Error('選択肢のメロディーを確認できませんでした。もう一度再生してください。');
   }finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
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

// Compact in-memory fingerprints of the already registered isolated melody stems.
 // Normalise the sampling grid to each song's own tempo and actual body offset.
const phraseFrames=32,phraseCache=new Map(),phraseRate=8000,phraseSamples=384;
const phraseWindow=Float32Array.from({length:phraseSamples},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(phraseSamples-1)));
const phraseCoefficients=Float64Array.from({length:60},(_,i)=>2*Math.cos(2*Math.PI*440*2**((36+i-69)/12)/phraseRate));
function melodySignature(buffer,offset,barSeconds){
 const data=buffer.getChannelData(0),length=Math.max(0,Math.floor((buffer.duration-offset+.001)/barSeconds))*phraseFrames;
 const notes=new Int16Array(length).fill(-1),samples=new Float32Array(phraseSamples),powers=new Float64Array(phraseCoefficients.length);
 notes.spectra=new Uint8Array(length*phraseCoefficients.length);
 for(let frame=0;frame<length;frame++){
  const center=offset+(frame+.5)*barSeconds/phraseFrames;
  let energy=0;
  for(let i=0;i<phraseSamples;i++){
   const index=Math.round((center+(i-phraseSamples/2)/phraseRate)*buffer.sampleRate);
   const x=(data[index]||0)*phraseWindow[i];samples[i]=x;energy+=x*x;
  }
  if(energy/phraseSamples<.000001)continue;
  let best=0,note=-1;
  for(let i=0;i<phraseCoefficients.length;i++){
   const k=phraseCoefficients[i];let a=0,b=0;
   for(let j=0;j<phraseSamples;j++){const c=samples[j]+k*a-b;b=a;a=c}
   const power=Math.max(0,a*a+b*b-k*a*b);powers[i]=power;
   if(power>best){best=power;note=i+36}
  }
  if(best>0){
   notes[frame]=note;
   for(let i=0;i<powers.length;i++)notes.spectra[frame*powers.length+i]=Math.round(255*Math.sqrt(powers[i]/best));
  }
 }
 return notes;
}
function slicePhrase(signature,start,end){
 const part=signature.slice(start,end);
 part.spectra=signature.spectra?.slice(start*phraseCoefficients.length,end*phraseCoefficients.length);
 return part;
}
function spectralSimilarity(a,i,b,j){
 if(!a.spectra||!b.spectra)return 0;
 const size=phraseCoefficients.length;let xy=0,xx=0,yy=0;
 for(let k=0;k<size;k++){const x=a.spectra[i*size+k],y=b.spectra[j*size+k];xy+=x*y;xx+=x*x;yy+=y*y}
 return xx&&yy?xy/Math.sqrt(xx*yy):0;
}
function phraseMatches(part,other){
 if(part.length<phraseFrames-2||part.filter(n=>n>=0).length<10||other.length<phraseFrames)return null;
 // Test whole-bar positions including minor attack-time differences. Permit a
 // consistent transposition, but not independently shifted individual pitches.
 for(let bar=0;bar*phraseFrames+part.length<=other.length;bar++){
  for(let shift=-2;shift<=2;shift++){
   const offsets=new Map();let simultaneous=0,silent=0,spectralMatches=0,spectralTotal=0;
   for(let i=0;i<part.length;i++){
    const x=part[i],y=other[bar*phraseFrames+i+shift]??-1;
    if(x<0&&y<0){silent++;continue}
    if(x>=0&&y>=0){
     simultaneous++;const delta=y-x;offsets.set(delta,(offsets.get(delta)||0)+1);
     const score=spectralSimilarity(part,i,other,bar*phraseFrames+i+shift);
     spectralTotal+=score;if(score>=.93)spectralMatches++;
    }
   }
   const best=Math.max(0,...offsets.values());
   if(simultaneous>=10&&(best>=simultaneous*.88&&(best+silent)>=part.length*.84||
      spectralTotal>=simultaneous*.96&&(spectralMatches+silent)>=part.length*.84))return true;
  }
 }
 return false;
}
function phraseKey(song){return JSON.stringify([song.name,String(song.productionNumber||song.production_number||1),Number(song.tempo||song.bpm)||170,Number(song.mainStartBar||song.main_start_bar)||1])}
function cachedSignature(song,buffer){
 const id=phraseKey(song);if(phraseCache.has(id)){const cached=phraseCache.get(id);phraseCache.delete(id);phraseCache.set(id,cached);return cached}
 const bar=240/(Number(song.tempo||song.bpm)||170),offset=Math.max(0,(Number(song.mainStartBar||song.main_start_bar||1)-1)*bar);
 const signature=melodySignature(buffer,offset,bar);phraseCache.set(id,signature);
 while(phraseCache.size>128)phraseCache.delete(phraseCache.keys().next().value);
 return signature;
}
async function getSignature(context,song,signal){
 song=window.OuenkaQuizMetadata?.merge(song)||song;
 return phraseCache.get(phraseKey(song))||cachedSignature(song,await decode(context,song,'melody.m4a',signal));
}
async function findAmbiguousBars(context,song,buffer,alternatives,candidates,signal){
 if(!alternatives?.length||!candidates.length)return [];
 const left=cachedSignature(song,buffer),excluded=new Set(),unique=new Map();
 for(const item of alternatives){const other=window.OuenkaQuizMetadata?.merge(item)||item;unique.set(phraseKey(other),other)}
 // At most three simultaneous audio requests; keep only small fingerprints.
 const queue=[...unique.values()];let cursor=0;
 async function inspect(){
  while(cursor<queue.length&&excluded.size<candidates.length){
   if(signal.aborted)throw new DOMException('中止','AbortError');
   const other=queue[cursor++],right=await getSignature(context,other,signal);
   for(const bar of candidates)if(!excluded.has(bar)){
    const part=slicePhrase(left,bar*phraseFrames,(bar+1)*phraseFrames);
    if(phraseMatches(part,right)!==false)excluded.add(bar);
   }
  }
 }
 await Promise.all(Array.from({length:Math.min(3,queue.length)},inspect));
 return [...excluded].sort((a,b)=>a-b);
}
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
async function sameMelodyPart(a,b,excerpt){
 let analysis;
 try{
  a=window.OuenkaQuizMetadata?.merge(a)||a;b=window.OuenkaQuizMetadata?.merge(b)||b;
  analysis=new (window.AudioContext||window.webkitAudioContext)();
  const control=new AbortController(),timeout=setTimeout(()=>control.abort(),20000);
  try{
   const [left,right]=await Promise.all([getSignature(analysis,a,control.signal),getSignature(analysis,b,control.signal)]);
   const bar=240/(Number(a.tempo||a.bpm)||170),start=Math.round(excerpt.start/bar)*phraseFrames;
   const length=Math.round(excerpt.duration/bar*phraseFrames);
   return phraseMatches(slicePhrase(left,start,start+length),right);
  }finally{clearTimeout(timeout)}
 }catch{return null}finally{analysis?.close().catch(()=>{})}
}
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
