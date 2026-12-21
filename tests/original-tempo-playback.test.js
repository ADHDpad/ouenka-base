'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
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
 createBufferSource(){return {connect(){},disconnect(){},addEventListener(){},stop(){},start(when,offset=0,duration){scheduled.push({when,offset,duration,buffer:this.buffer,node:this});}};}
 createGain(){return {gain:{value:1,setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};}
 async suspend(){this.state='suspended';}
 async resume(){this.state='running';}
 async close(){this.state='closed';}
 async decodeAudioData(){const b=this.createBuffer(2,44100*4,44100);for(let i=0;i<b.length;i++){const x=.15*Math.sin(i*2*Math.PI*440/44100);b.data[0][i]=b.data[1][i]=x;}return b;}
}
class Worker {
 constructor(url){assert.ok(String(url).includes('pitch-worker.js'),'only the key-change worker may start');this.name='pitch-worker.js';}
 postMessage(data){setImmediate(()=>{
  if(this.ended)return;
  try{
   const s={postMessage:message=>{if(!this.ended)this.onmessage({data:message});}};
   vm.runInNewContext(read(this.name),{self:s,Float32Array,Float64Array,Uint32Array,Math,Number,Error,Array});
   s.onmessage({data});
  }catch(error){this.onerror(error);}
 });}
 terminate(){this.ended=true;}
}
let adapter, repeat=false;
const global={console,performance,URL,Worker,AbortController,DOMException,Float32Array,Float64Array,Uint32Array,Math,Array,Number,WeakMap,Map,Set,Error,
 document:{currentScript:{src:'https://example.test/playback-speed.js'},getElementById(){return null;}},
 navigator:{},fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}),
 addEventListener(){},ouenkaAudioRecovery:{consumeGestureContext:async()=>new Context(),watchPlayback(){}},
 OuenkaTransport:{mount(value){adapter=value;},hide(){adapter=null;},shouldRepeat:()=>repeat}
};
global.window=global;
const sandbox=vm.createContext(global);
vm.runInContext(read('pitch-worker.js'),sandbox);
vm.runInContext(read('playback-speed.js'),sandbox);
vm.runInContext(read('play-audio.js'),sandbox);

(async()=>{
 const engine=global.OuenkaPlaybackSpeed,player=global.OuenkaPlayAudio;
 assert.equal(engine.prepareTempo,undefined);
 assert.equal(engine.setTempo,undefined);
 assert.equal(engine.getTempo,undefined);
 assert.equal(engine.bufferScale(),1);
 assert.ok(!/ot-tempo-row|changeTempo|prepareTempo/.test(read('ouenka-transport.js')));
 const song={name:'test',productionNumber:1,tempo:170};
 let notified=false;
 await player.play(song,{full:true,onScheduled:({startAt})=>{notified=Number.isFinite(startAt);}});
 assert.equal(notified,true,'early-buzz timing hook is preserved');
 const audio=adapter.keyAudio(),c=audio.context;
 assert.equal(adapter.state().song.tempo,170);
 assert.equal(adapter.state().duration,4);
 await adapter.pause();
 await engine.prepareKey(c,audio.entries,1,0);
 engine.setKey(1);await adapter.seek(1.7);
 assert.equal(adapter.state().paused,true);
 assert.equal(engine.getKey(),1);
 const last=scheduled.at(-1);
 assert.ok(Math.abs(last.offset-1.7)<1e-8);
 assert.equal(last.buffer.duration,4);
 await adapter.play();c.currentTime=last.when+1;
 assert.ok(Math.abs(adapter.state().currentTime-2.7)<1e-8);
 repeat=true;
 const initial=scheduled.length;
 for(const item of scheduled.slice(-2))item.node.onended?.();
 assert.ok(scheduled.length>initial,'individual loop keeps playing');
 repeat=false;
 engine.setKey(0);
 global.OuenkaMedleyCore={resolveSongs:async songs=>songs,build:async ctx=>{
  const buffer=ctx.createBuffer(2,44100*8,44100);
  return {buffer,starts:[0,4],duration:8,callPlan:{starts:[0,4]}};
 }};
 await player.playMedley([song,{...song,name:'second',tempo:140}]);
 assert.equal(adapter.state().duration,8);
 await adapter.pause();await adapter.next();
 assert.ok(Math.abs(scheduled.at(-1).offset-4)<1e-8);
 assert.equal(adapter.state().song.name,'second');
 assert.equal(adapter.state().song.tempo,140);
 // The actual shared 1-9/medley adapter and packed-loop configuration.
 global.document.getElementById=id=>id==='lineupTitle'?{value:'メドレー'}:null;
 global.document.querySelectorAll=()=>[];
 global.location={pathname:'/medley.html'};
 global.currentRows=()=>[song,{...song,name:'second',tempo:140}];
 global.liveMedleySources=[];global.liveMedleyContext=null;
 global.preparedOneNineAudio=null;global.resetPlayIcons=()=>{};
 global.ouenkaAudioRecovery.unlock=()=>{};
 const html=read('medley.html');
 assert.ok(html.includes('id="medleyLoop"'));
 const from=html.indexOf('window.OuenkaMedleyLoop={');
 const to=html.indexOf('\n}};',from)+4;
 vm.runInContext(html.slice(from,to),sandbox);
 vm.runInContext(read('lineup-controls.js'),sandbox);
 const lc=new Context();
 const packed={buffer:lc.createBuffer(2,44100*12,44100),starts:[0,2,4,6],rowIndices:[0,1,0,1],duration:12,
 isSeamlessLoop:true,prefixDuration:4,loopStart:4,loopEnd:12,normalDuration:8,
 firstTimeline:{starts:[0,2],rowIndices:[0,1]},normalStarts:[0,4],normalRowIndices:[0,1]};
 global.OuenkaLineupTransport.attach(lc,packed,0);
 const la=adapter.keyAudio();
 await adapter.pause();await engine.prepareKey(lc,la.entries,1,la.loopStart);engine.setKey(1);
 adapter.seek(2);
 assert.ok(Math.abs(scheduled.at(-1).offset-2)<1e-8);
 const loopSource=global.liveMedleySources[0];
 assert.equal(loopSource.loop,true);
 assert.equal(loopSource.loopStart,4);
 assert.equal(loopSource.loopEnd,12);
 assert.equal(loopSource.buffer.duration,12);
 console.log('Original-tempo playback tests passed: tempo controls removed, key change, original duration, seek, individual loop, medley loop, mixed native BPM and quiz timing.');
})().catch(e=>{console.error(e);process.exitCode=1;});
