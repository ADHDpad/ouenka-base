'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {RubberBandInterface}=require('../vendor/rubberband/index.umd.js');
const {renderR3}=require('../tempo-r3-worker.js');
const r3Module=WebAssembly.compile(fs.readFileSync(path.join(__dirname,'../vendor/rubberband/rubberband.wasm')));
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
class AudioBuffer {
 constructor(channels,length,sampleRate){this.numberOfChannels=channels;this.length=length;this.sampleRate=sampleRate;this.duration=length/sampleRate;this.data=Array.from({length:channels},()=>new Float32Array(length));}
 getChannelData(i){return this.data[i];}
 copyToChannel(data,i){this.data[i].set(data);}
}
const scheduled=[];
class Context {
 constructor(){this.state='running';this.currentTime=0;this.destination={};}
 createBuffer(...args){return new AudioBuffer(...args);}
 createBufferSource(){return {connect(){},disconnect(){},addEventListener(){},stop(){},start(when,offset=0,duration){scheduled.push({when,offset,duration,buffer:this.buffer});}};}
 createGain(){return {gain:{value:1,setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};}
 async suspend(){this.state='suspended';}
 async resume(){this.state='running';}
 async close(){this.state='closed';}
 async decodeAudioData(){const b=this.createBuffer(2,44100*4,44100);for(let i=0;i<b.length;i++){const x=.15*Math.sin(i*2*Math.PI*440/44100);b.data[0][i]=b.data[1][i]=x;}return b;}
}
class Worker {
 constructor(url){this.name=String(url).includes('tempo-r3-worker')?'tempo-r3-worker.js':'pitch-worker.js';}
 postMessage(data){setImmediate(async()=>{
  if(this.ended)return;
  try{
   if(this.name==='tempo-r3-worker.js'){
    const rb=await RubberBandInterface.initialize(await r3Module);
    if(this.ended)return;
    const {input,rate,speed,pitch,loopStart}=data;
    const output=renderR3(rb,input,rate,speed,pitch,loopStart,p=>{if(!this.ended)this.onmessage({data:{progress:Math.floor(p*100)}});});
    if(!this.ended)this.onmessage({data:{output}});
    return;
   }
   const s={postMessage:message=>{if(!this.ended)this.onmessage({data:message});}};
   vm.runInNewContext(read(this.name),{self:s,Float32Array,Float64Array,Uint32Array,Math,Number,Error,Array});
   s.onmessage({data});
  }catch(error){this.onerror(error);}
 });}
 terminate(){this.ended=true;}
}
let adapter;
const global={console,URL,Worker,AbortController,DOMException,Float32Array,Float64Array,Uint32Array,Math,Array,Number,WeakMap,Map,Set,Error,
 document:{currentScript:{src:'https://example.test/playback-speed.js'},getElementById(){return null;}},
 navigator:{},fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}),
 addEventListener(){},ouenkaAudioRecovery:{consumeGestureContext:async()=>new Context(),watchPlayback(){}},
 OuenkaTransport:{mount(value){adapter=value;},hide(){adapter=null;}}
};
global.window=global;
const sandbox=vm.createContext(global);
vm.runInContext(read('pitch-worker.js'),sandbox);
vm.runInContext(read('playback-speed.js'),sandbox);
vm.runInContext(read('play-audio.js'),sandbox);
(async()=>{
 const engine=global.OuenkaPlaybackSpeed,player=global.OuenkaPlayAudio;
 const song={name:'test',productionNumber:1,tempo:170};
 await player.play(song,{full:true});
 const audio=adapter.keyAudio(),c=audio.context;
 assert.equal(adapter.state().speed,1);
 await adapter.pause();
 await engine.prepareTempo(c,audio.entries,125/170,0,0);
 engine.setTempo(audio.entries,125/170);
 await adapter.seek(1.7);
 assert.equal(adapter.state().speed,125/170);
 assert.equal(adapter.state().paused,true);
 const last=scheduled.at(-1);
 assert.ok(Math.abs(last.offset-1.7/(125/170))<1e-8);
 assert.ok(Math.abs(last.buffer.duration-4/(125/170))<.001);
 assert.equal(last.buffer.numberOfChannels,2);
 await adapter.play();c.currentTime=last.when+1;
 assert.ok(Math.abs(adapter.state().currentTime-(1.7+125/170))<1e-8);
 await adapter.pause();
 await engine.prepareTempo(c,audio.entries,125/170,1,0);
 engine.setKey(1);await adapter.seek(2);
 assert.equal(adapter.state().speed,125/170);
 await engine.prepareTempo(c,audio.entries,1,1,0);
 engine.setTempo(audio.entries,1);await adapter.seek(2);
 assert.equal(adapter.state().speed,1);
 assert.equal(engine.getKey(),1);
 assert.ok(Math.abs(scheduled.at(-1).offset-2)<1e-8);
 engine.setKey(0);
 await player.play(song,{full:true});
 assert.equal(adapter.state().speed,1);
 global.OuenkaMedleyCore={resolveSongs:async songs=>songs,build:async ctx=>{
  const buffer=ctx.createBuffer(2,44100*8,44100);
  return {buffer,starts:[0,4],duration:8,callPlan:{starts:[0,4]}};
 }};
 await player.playMedley([song,{...song,name:'second',tempo:140}]);
 const medley=adapter.keyAudio();
 await adapter.pause();
 await engine.prepareTempo(medley.context,medley.entries,125/170,0,0);
 engine.setTempo(medley.entries,125/170);
 await adapter.seek(0);await adapter.next();
 assert.ok(Math.abs(scheduled.at(-1).offset-4/(125/170))<1e-8);
 assert.equal(adapter.state().song.name,'second');
 assert.ok(Math.abs(adapter.state().duration/adapter.state().speed-8/(125/170))<1e-8);
 const abort=new AbortController();
 const work=engine.prepareTempo(medley.context,medley.entries,110/170,0,0,abort.signal);
 abort.abort();
 await assert.rejects(work,{name:'AbortError'});
 assert.equal(engine.getTempo(medley.entries),125/170);
 // Exercise the actual shared 1-9/medley adapter with the existing packed-loop logic.
 global.document.getElementById=id=>id==='lineupTitle'?{value:'メドレー'}:null;
 global.document.querySelectorAll=()=>[];
 global.location={pathname:'/medley.html'};
 global.currentRows=()=>[song,{...song,name:'second',tempo:140}];
 global.liveMedleySources=[];global.liveMedleyContext=null;
 global.preparedOneNineAudio=null;global.resetPlayIcons=()=>{};
 global.ouenkaAudioRecovery.unlock=()=>{};
 const html=read('medley.html');
 const from=html.indexOf('window.OuenkaMedleyLoop={');
 const to=html.indexOf('\n}};',from)+4;
 vm.runInContext(html.slice(from,to),sandbox);
 vm.runInContext(read('lineup-controls.js'),sandbox);
 const lc=new Context();
 const packed={buffer:lc.createBuffer(2,44100*12,44100),starts:[0,2,4,6],rowIndices:[0,1,0,1],duration:12,
 isSeamlessLoop:true,prefixDuration:4,loopStart:4,loopEnd:12,normalDuration:8,
 firstTimeline:{starts:[0,2],rowIndices:[0,1]},normalStarts:[0,4],normalRowIndices:[0,1]};
 global.OuenkaLineupTransport.attach(lc,packed,0);
 let la=adapter.keyAudio();
 await adapter.pause();
 await engine.prepareTempo(lc,la.entries,125/170,0,la.loopStart);
 engine.setTempo(la.entries,125/170);
 adapter.seek(2);
 assert.equal(adapter.state().speed,125/170);
 assert.ok(Math.abs(scheduled.at(-1).offset-2/(125/170))<1e-8);
 const loopSource=global.liveMedleySources[0];
 assert.equal(loopSource.loop,true);
 assert.ok(Math.abs(loopSource.loopStart-4/(125/170))<1e-8);
 assert.ok(Math.abs(loopSource.loopEnd-12/(125/170))<1e-8);
 global.OuenkaLineupTransport.attach(lc,packed,0);
 assert.equal(engine.getTempo(adapter.keyAudio().entries),1);
 console.log('Playback integration tests passed: individual mix, original clock, seek, pause/resume, key, reset, next song, fresh session, cancellation, and packed medley loop.');
})().catch(e=>{console.error(e);process.exitCode=1;});
