const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;
global.localStorage={getItem:()=>null};
class Buffer {
 constructor(channels,length,sampleRate){this.numberOfChannels=channels;this.length=length;this.sampleRate=sampleRate;this.duration=length/sampleRate;this.data=Array.from({length:channels},()=>new Float32Array(length));}
 getChannelData(channel){return this.data[channel]}
}
class Context {
 constructor(){this.sampleRate=1000;this.currentTime=0;this.state='running';this.destination={};this.nodes=[];this.maxNodes=0;this.maxBufferFrames=0;}
 createBuffer(channels,length,rate){this.maxBufferFrames=Math.max(this.maxBufferFrames,length);return new Buffer(channels,length,rate);}
 createBufferSource(){
  const ctx=this;const handlers=[];
  return {buffer:null,addEventListener(type,handler){if(type==='ended')handlers.push(handler)},connect(){},disconnect(){},start(when,offset=0){this.when=when;this.end=when+this.buffer.duration-offset;ctx.nodes.push(this);ctx.maxNodes=Math.max(ctx.maxNodes,ctx.nodes.length)},stop(){const i=ctx.nodes.indexOf(this);if(i>=0)ctx.nodes.splice(i,1)},finish(){this.stop();handlers.forEach(f=>f())}};
 }
 async suspend(){this.state='suspended'}
 async resume(){this.state='running'}
 async close(){this.state='closed'}
}
let key=0;
window.OuenkaPlaybackSpeed={source:(ctx,buffer)=>{const node=ctx.createBufferSource();node.buffer=buffer;return node;},connect(){},getKey:()=>key,setKey:value=>{key=value},prepareKey:async()=>{}};
require('../ouenka-medley-core.js');
// Exercise the actual UI wrapper, including the dialog serial/cancellation logic.
let opens=0,dialog;
global.location={pathname:'/ouenka-base/medley.html'};
global.document={
 getElementById:()=>dialog,
 createElement:()=>{
  const button={},status={};
  return {style:{},open:false,querySelector:selector=>selector==='button'?button:status,
   addEventListener(){},removeEventListener(){},showModal(){this.open=true;opens++},close(){this.open=false}};
 },
 body:{append:element=>{dialog=element}}
};
require('../audio-loading-dialog.js');
require('../medley-stream.js');
const items=Array.from({length:201},(_,i)=>({name:'Song '+i,tempo:i%3===1?140:170,bars:i%3===0?12:10,i}));
function loader(ctx,counts){
 return async(item,file,optional)=>{
  if(file==='intro_accompaniment.m4a')return null;
  const bar=240/item.tempo,extra=file==='audio.m4a'?bar:0;
  const buf=new Buffer(1,Math.round((item.bars*bar+extra)*ctx.sampleRate),ctx.sampleRate);
  const data=buf.getChannelData(0);
  // Silence at each end exercises the mixed-tempo boundary calculation.
  for(let i=100;i<data.length-100;i++)data[i]=Math.sin(i*.1+item.i)*.1;
  if(counts)counts.calls++;
  return buf;
 };
}
const flush=async()=>{for(let i=0;i<40;i++)await new Promise(resolve=>setImmediate(resolve))};
function endOne(ctx){const node=ctx.nodes[0];assert.ok(node);ctx.currentTime=node.end;node.finish();}
test('ranges preserve mixed-tempo timing and two-track transition waveform',async()=>{
 const ctx=new Context(),songs=items.slice(0,6),load=loader(ctx);
 const before=opens;
 const full=await OuenkaMedleyCore.build(ctx,songs,{load,opening:true,render:true});
 assert.equal(opens,before+1,'ordinary build still shows one loading dialog');
 const r=OuenkaLongMedley.renderer(ctx,songs,false,load,new AbortController().signal);
 let total=0;
 for(let i=0;i<songs.length;i++){
  const {buffer}=await r.render(i);
  const expected=i+1<songs.length?full.starts[i+1]-full.starts[i]:full.duration-full.starts[i];
  assert.ok(Math.abs(buffer.duration-expected)<.004,'same boundary '+i);
  // Exact comparison near the middle, allowing only frame rounding.
  const local=Math.floor(buffer.length/2),global=Math.round(full.starts[i]*ctx.sampleRate)+local;
  assert.ok(Math.abs(buffer.getChannelData(0)[local]-full.buffer.getChannelData(0)[global])<.03);
  total+=buffer.duration;
 }
 assert.ok(Math.abs(total-full.duration)<.01);
 assert.equal(opens,before+1,'streaming decode never opens a loading dialog');
});
test('201 songs start after a few loads and play to completion with at most 3 ranges',async()=>{
 const ctx=new Context(),counts={calls:0};let ended=0,error;const before=opens;
 const load=loader(ctx,counts);
 const player=OuenkaLongMedley.create({context:ctx,items,rows:items.map(x=>x.i),loop:false,load:(_,item,file,optional,signal)=>{signal.throwIfAborted();return load(item,file,optional)},onEnd:()=>ended++,onError:e=>error=e});
 assert.equal(await player.start(),true);
 assert.ok(counts.calls<15);
 await flush();
 for(let i=0;i<items.length;i++){
  assert.equal(player.view().index,i);
  endOne(ctx);await flush();
 }
 assert.equal(error,undefined);
 assert.equal(ended,1);
 assert.equal(opens,before,'no dialogs during playback of 201 tracks');
 assert.equal(ctx.nodes.length,0);
 assert.ok(ctx.maxNodes<=OuenkaLongMedley.LOOKAHEAD);
 assert.ok(ctx.maxBufferFrames<25000);
 assert.ok(counts.calls<items.length*3);
 player.stop();
});
test('loop wraps, seek and key changes replace scheduled nodes, stop releases them',async()=>{
 const ctx=new Context(),songs=items.slice(0,16),load=loader(ctx);
 let ended=0,error;
 const player=OuenkaLongMedley.create({context:ctx,items:songs,rows:songs.map(x=>x.i),loop:true,load:(_,item,file,optional)=>load(item,file,optional),onEnd:()=>ended++,onError:e=>error=e});
 await player.start();await flush();
 for(let i=0;i<songs.length+2;i++){assert.equal(player.view().index,i%songs.length);endOne(ctx);await flush();}
 assert.equal(ended,0);
 assert.equal(player.view().index,2);
 await player.move(1);await flush();assert.equal(player.view().index,3);
 await player.seek(player.view().starts[11]+1);await flush();assert.equal(player.view().index,11);
 await player.pause();assert.equal(player.paused,true);
 await player.changeKey(1,new AbortController().signal);await flush();assert.equal(key,1);assert.equal(player.paused,true);
 await player.play();assert.equal(player.playing,true);
 player.stop();await flush();
 assert.equal(ctx.nodes.length,0);assert.equal(error,undefined);assert.ok(ctx.maxNodes<=3);
 key=0;
});
test('startup shows one dialog while initial streaming and all later ranges and loop steps are silent',async()=>{
 const ctx=new Context(),songs=items.slice(0,16),load=loader(ctx);
 const before=opens;
 const player=OuenkaLongMedley.create({context:ctx,items:songs,rows:songs.map(x=>x.i),loop:true,load:(_,item,file,optional)=>load(item,file,optional)});
 await OuenkaMedleyCore.withLoadingDialog(async()=>{assert.equal(dialog.open,true);return player.start();});
 assert.equal(dialog.open,false);assert.equal(opens,before+1);
 await flush();for(let i=0;i<18;i++){endOne(ctx);await flush();}
 await player.move(1);await flush();
 assert.equal(opens,before+1);
 player.stop();
});
test('short loop preparation performs both builds behind one startup dialog',async()=>{
 const ctx=new Context(),songs=items.slice(0,2),load=loader(ctx),before=opens;
 await OuenkaMedleyCore.withLoadingDialog(async loading=>{
  await OuenkaMedleyCore.build(ctx,songs,{load,showLoadingDialog:false,cancelled:()=>loading.check()});
  assert.equal(dialog.open,true);
  await OuenkaMedleyCore.build(ctx,songs,{load,showLoadingDialog:false,cancelled:()=>loading.check()});
 });
 assert.equal(opens,before+1);assert.equal(dialog.open,false);
});
