'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','ouenka-medley-core.js'),'utf8');
const RATE=1700,BAR=240/170,frames=n=>Math.round(n*BAR*RATE);
class Buffer {
 constructor(channels,length,rate=RATE){this.numberOfChannels=channels;this.length=length;this.sampleRate=rate;this.duration=length/rate;this.data=Array.from({length:channels},()=>new Float32Array(length))}
 getChannelData(ch){return this.data[ch]}
}
const context={createBuffer:(channels,length,rate)=>new Buffer(channels,length,rate)};
function fixture(bars,value,silenceBars=2){const b=new Buffer(1,frames(bars+silenceBars));b.data[0].fill(value,0,frames(bars));return b}
function boot(enabled=true){
 const window={};vm.runInNewContext(source,{window,localStorage:{getItem:()=>enabled?'1':null},fetch:async()=>({ok:false}),AbortSignal,DOMException,console});
 const melody=fixture(9,.6),accompaniment=fixture(9,.7);
 const donor=async(item,file)=>{assert.equal(item.name,'中島大輔');return file==='melody.m4a'?melody:accompaniment};
 return {core:window.OuenkaMedleyCore,donor};
}
function assertStart(result,bars){
 const [melody,accompaniment]=result.map(b=>b.getChannelData(0));
 const start=frames(bars-3),end=frames(bars);
 // Numeric marker samples, not real song data. No actual audio is played.
 const eps=.00001;
 const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<eps,actual+' != '+expected);
 near(melody[start-100],.15);near(accompaniment[start-1],.2);
 near(melody[start],.6);near(accompaniment[start+100],.7);
 near(melody[end-100],.6);near(accompaniment[end-100],.7);
}
for(const bars of [8,9,12]){
 test('individual playback: '+bars+' bars starts on '+(bars-2),async()=>{
  const {core,donor}=boot(),original=[fixture(bars,.15),fixture(bars,.2)];
  const out=await core.applyNakajimaSingle(context,{name:'Test',productionNumber:1,tempo:170},original,donor);
  assertStart(out,bars);
  assert.equal(original[0].getChannelData(0)[frames(bars-3)],Math.fround(.15),'source unmodified');
 });
}
test('normal and opening medley both use the same three-bar starting rule',async()=>{
 const {core,donor}=boot(),items=[{name:'Opening',tempo:170,productionNumber:1,bars:8,intro_bars:1},{name:'Second',tempo:170,productionNumber:1,bars:9}];
 const load=async(item,file)=>{
  if(item.name==='中島大輔')return donor(item,file);
  const intro=file==='audio.m4a'||file==='intro_accompaniment.m4a';
  return fixture(item.bars+(intro?1:0),file==='melody.m4a'||file==='audio.m4a'?.15:.2);
 };
 const p=await core.build(context,items,{load,opening:true,render:false,nakajimaMode:true});
 assert.equal(p.openingExtraSec,BAR);
 assertStart([p.separated[0].melody,p.separated[0].accompaniment],9);
 assertStart([p.separated[1].melody,p.separated[1].accompaniment],9);
 assert.equal(p.starts[1],8*BAR,'join timing remains based on the original endpoint');
});
test('tempo 140 and mode off preserve the original tracks',async()=>{
 const enabled=boot(),off=boot(false),original=[fixture(9,.15),fixture(9,.2)];
 assert.equal(await enabled.core.applyNakajimaSingle(context,{name:'Test',tempo:140},original,enabled.donor),original);
 assert.equal(await off.core.applyNakajimaSingle(context,{name:'Test',tempo:170},original,off.donor),original);
});
test('donor itself is not replaced',async()=>{
 const {core,donor}=boot(),original=[fixture(9,.15),fixture(9,.2)];
 assert.equal(await core.applyNakajimaSingle(context,{name:'中島大輔',productionNumber:1,tempo:170},original,donor),original);
});
