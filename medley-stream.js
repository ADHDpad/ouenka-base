/* Long medleys: render one song-sized range at a time, using the same
   transition mixer as the short medley. Only a few decoded songs and
   scheduled ranges can be resident, regardless of playlist length. */
(() => {
 'use strict';
 const LOOKAHEAD=3;
 const core=()=>window.OuenkaMedleyCore;
 const speed=()=>window.OuenkaPlaybackSpeed;
 const abort=signal=>signal.throwIfAborted();
 const estimate=item=>8*core().barSecondsForSong(item);

 function renderer(ctx,items,loop,load,signal){
  const cache=new Map();
  const n=items.length,rate=ctx.sampleRate;
  const frame=value=>Math.round(value*rate);
  function song(ordinal){
   abort(signal);
   const i=ordinal%n,opening=ordinal===0,key=opening?'opening':String(i);
   if(!cache.has(key)){
    const pending=core().build(ctx,[items[i]],{
     opening,render:false,nakajimaMode:true,concurrency:1,load,showLoadingDialog:false,
     cancelled:()=>abort(signal)
    }).then(t=>({song:t.separated[0],extra:t.openingExtraSec}));
    cache.set(key,pending);
   }
   return cache.get(key);
  }
  async function render(ordinal){
   abort(signal);
   const previous=ordinal>0?await song(ordinal-1):null;
   const current=await song(ordinal);
   const next=loop||ordinal+1<n?await song(ordinal+1):null;
   abort(signal);
   const offset=(a,b)=>Math.max(1,frame(core().getTransitionOffsetSec(a.song,b.song,a.extra)));
   const prevFrames=previous?offset(previous,current):0;
   const length=s=>Math.max(s.melody.length,s.accompaniment.length);
   const frames=next?offset(current,next):Math.max(length(current.song),previous?length(previous.song)-prevFrames:0);
   const songs=[],starts=[];
   if(previous){songs.push(previous.song);starts.push(-prevFrames/rate);}
   songs.push(current.song);starts.push(0);
   if(next){songs.push(next.song);starts.push(frames/rate);}
   const buffer=core().mix(ctx,songs,null,starts,[0,frames/rate]);
   // Keep just current and next. No decoded cache grows with the playlist.
   const keep=new Set([ordinal===0?'opening':String(ordinal%n)]);
   if(next)keep.add(String((ordinal+1)%n));
   for(const key of cache.keys())if(!keep.has(key))cache.delete(key);
   return {buffer,ordinal};
  }
  return {render};
 }

 function create(options){
  let ctx=options.context;
  const {items,rows,loop,load}=options,n=items.length;
  const firstLengths=items.map(estimate),repeatLengths=items.map(estimate);
  const firstKnown=new Set(),repeatKnown=new Set();
  const queue=[];
  let anchor={ordinal:0,within:0},cursor=0,firstOffset=0;
  let controller=null,pending=null,paused=false,stopped=false,finished=false,renderRanges=null;
  let initialReady=null;
  const notify=()=>options.onChange?.();
  function lengths(ordinal){return ordinal<n?firstLengths:repeatLengths}
  function locate(clock=ctx.currentTime){
   const active=queue.find(e=>e.when<=clock&&clock<e.end);
   if(active)return {ordinal:active.ordinal,within:active.offset+clock-active.when};
   const next=queue.find(e=>e.when>clock);
   if(next)return {ordinal:next.ordinal,within:next.offset};
   const last=queue.at(-1);
   if(last)return {ordinal:last.ordinal,within:last.duration};
   return anchor;
  }
  function view(clock=ctx.currentTime){
   const at=locate(clock),durations=lengths(at.ordinal),starts=[];
   let duration=0;
   for(const len of durations){starts.push(duration);duration+=len;}
   const i=at.ordinal%n;
   return {time:Math.min(duration,starts[i]+Math.max(0,Math.min(durations[i],at.within))),duration,starts,rowIndices:rows,index:i,ordinal:at.ordinal,estimated:(at.ordinal<n?firstKnown:repeatKnown).size<n};
  }
  function disposeQueue(){
   controller?.abort();
   initialReady?.resolve(false);initialReady=null;
   for(const e of queue.splice(0)){try{e.node.stop();e.node.disconnect()}catch{}}
  }
  function fail(error){
   if(stopped||finished)return;
   stop();options.onError?.(error);
  }
  function stop(){stopped=true;disposeQueue();renderRanges=null;notify()}
  function fill(){
   if(stopped||finished||pending||queue.length>=LOOKAHEAD)return;
   const signal=controller.signal, ranges=renderRanges;
   const job=(async()=>{
    try{
     while(!signal.aborted&&!stopped&&queue.length<LOOKAHEAD&&(loop||cursor<n)){
      const ordinal=cursor,part=await ranges.render(ordinal);
      abort(signal);
      const buffer=part.buffer,duration=buffer.duration,i=ordinal%n;
      lengths(ordinal)[i]=duration;
      (ordinal<n?firstKnown:repeatKnown).add(i);
      // Except for opening and the first/last seam, body lengths are shared.
      if(i!==0){firstLengths[i]=duration;repeatLengths[i]=duration;firstKnown.add(i);repeatKnown.add(i);}
      const offset=Math.min(Math.max(0,firstOffset),Math.max(0,duration-1/buffer.sampleRate));
      firstOffset=0;
      const steps=speed().getKey();
      if(steps)await speed().prepareKey(ctx,[{buffer,start:0}],steps,undefined,signal);
      abort(signal);
      const node=speed().source(ctx,buffer);
      const when=Math.max(queue.at(-1)?.end??0,ctx.currentTime+.06);
      const entry={ordinal,node,when,offset,duration,end:when+duration-offset};
      speed().connect(node,ctx,ctx.destination);
      node.addEventListener('ended',()=>{
       if(signal.aborted||stopped)return;
       const found=queue.indexOf(entry);if(found<0)return;
       queue.splice(found,1);
       if(!queue.length)anchor={ordinal:loop||ordinal+1<n?ordinal+1:ordinal,within:loop||ordinal+1<n?0:duration};
       if(!loop&&ordinal===n-1){finished=true;notify();options.onEnd?.();return;}
       notify();fill();
      },{once:true});
      queue.push(entry);cursor++;
      node.start(when,offset);
      initialReady?.resolve(true);initialReady=null;
      notify();
     }
    }catch(error){if(!signal.aborted){initialReady?.reject(error);initialReady=null;fail(error)}}
   })();
   pending=job;
   job.finally(()=>{if(pending===job){pending=null;if(!signal.aborted)fillIfNeeded()}}).catch(()=>{});
  }
  function fillIfNeeded(){if(!stopped&&!finished&&(loop||cursor<n)&&queue.length<LOOKAHEAD)fill()}
  async function jump(ordinal,within){
   if(stopped)return false;
   disposeQueue();
   const request=new AbortController();controller=request;
   // A cancelled decode may still complete. Wait for it before starting another
   // batch so rapid seek/next taps never create an unbounded decode backlog.
   const prior=pending;
   anchor={ordinal,within};cursor=ordinal;firstOffset=within;finished=false;
   if(prior)await prior;
   if(request.signal.aborted||stopped)return false;
   renderRanges=renderer(ctx,items,loop,(item,file,optional)=>load(ctx,item,file,optional,request.signal),request.signal);
   const ready=new Promise((resolve,reject)=>{initialReady={resolve,reject}});
   fill();return ready;
  }
  function seek(seconds){
   const v=view(),target=Math.max(0,Math.min(v.duration-.001,Number(seconds)||0));
   let i=0;while(i+1<n&&target>=v.starts[i+1])i++;
   return jump(Math.floor(v.ordinal/n)*n+i,target-v.starts[i]);
  }
  function move(delta){
   const at=locate();let ordinal=at.ordinal+delta;
   if(!loop)ordinal=Math.min(n-1,ordinal);
   return jump(Math.max(0,ordinal),0);
  }
  async function pause(){paused=true;await ctx.suspend();notify()}
  async function play(){paused=false;await ctx.resume();notify()}
  async function changeKey(delta,signal){
   if(stopped)return;
   const at=locate(),wasPaused=paused,old=speed().getKey();
   if(!wasPaused)await pause();
   try{
    abort(signal);speed().setKey(old+delta);
    await jump(at.ordinal,at.within);abort(signal);
   }catch(error){if(!stopped)speed().setKey(old);throw error}
   finally{if(!wasPaused&&!stopped)await play()}
  }
  async function recover(fresh,clock){
   const at=locate(clock);
   disposeQueue();const prior=pending;
   if(prior)await prior;
   if(stopped){await fresh.close().catch(()=>{});return;}
   ctx=fresh;options.onContext?.(ctx);
   return jump(at.ordinal,at.within);
  }
  return {start:()=>jump(0,0),seek,move,pause,play,stop,changeKey,recover,view,
   get context(){return ctx},get paused(){return paused},get playing(){return !stopped&&!finished&&!paused&&ctx.state==='running'},get stopped(){return stopped}};
 }
 window.OuenkaLongMedley={create,renderer,LOOKAHEAD};
})();
