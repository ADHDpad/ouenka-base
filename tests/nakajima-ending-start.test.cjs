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
 // Different numeric markers before and after the established donor slice.
 // The wrong three-bar crop must not slip through these checks.
 melody.data[0].fill(.35,0,frames(6.75));
 accompaniment.data[0].fill(.45,0,frames(7));
 melody.data[0].fill(.61,frames(6.75),frames(7));
 melody.data[0].fill(.08,frames(9),frames(9.1));
 accompaniment.data[0].fill(.09,frames(9),frames(9.1));
 const donor=async(item,file)=>{assert.equal(item.name,'中島大輔');return file==='melody.m4a'?melody:accompaniment};
 return {core:window.OuenkaMedleyCore,donor};
}
function assertStart(result,bars){
 const [melody,accompaniment]=result.map(b=>b.getChannelData(0));
 const start=frames(bars-3.25),chordStart=frames(bars-3),end=frames(bars-1);
 // Numeric marker samples, not real song data. No actual audio is played.
 const eps=.00001;
 const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<eps,actual+' != '+expected);
 near(melody[frames(bars-4)],.15);near(accompaniment[frames(bars-4)],.2);
 near(melody[start-100],.15);near(accompaniment[start-1],.2);
 near(melody[start],.61);near(melody[chordStart-1],.61);
 near(accompaniment[chordStart-1],.2);
 near(melody[chordStart],.6);near(accompaniment[chordStart],.2);
 near(accompaniment[chordStart+100],.7);
 near(melody[end-100],.6);near(accompaniment[end-100],.7);
 near(melody[end+20],.08);near(accompaniment[end+20],.09);
 near(melody[end+frames(.2)],0);near(accompaniment[end+frames(.2)],0);
}
for(const bars of [8,9,12]){
 test('individual playback: '+bars+' bars uses the original donor crop exactly one bar earlier',async()=>{
  const {core,donor}=boot(),original=[fixture(bars,.15),fixture(bars,.2)];
  const out=await core.applyNakajimaSingle(context,{name:'Test',productionNumber:1,tempo:170},original,donor);
  assertStart(out,bars);
  assert.equal(out[0].length,original[0].length-frames(1),'destination ends one bar earlier');
  assert.equal(original[0].getChannelData(0)[frames(bars-3)],Math.fround(.15),'source unmodified');
 });
}
test('normal and opening medley both use the same one-bar-earlier placement',async()=>{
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
 assert.ok(Math.abs(p.starts[1]-7*BAR)<.000001,'next song starts exactly one bar earlier');
 assert.equal(p.separated[0].nakajimaEndSec,8*BAR);
 assert.equal(p.separated[1].nakajimaEndSec,8*BAR);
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


test('mixed tempo join uses the new end, preserving the established half-bar gap',async()=>{
 const {core,donor}=boot(),items=[{name:'Fast',tempo:170,bars:9},{name:'Slow',tempo:140,bars:9}];
 const load=async(item,file)=>item.name==='中島大輔'?donor(item,file):fixture(item.bars,file==='melody.m4a'?.15:.2);
 const p=await core.build(context,items,{load,opening:false,render:false,nakajimaMode:true});
 assert.ok(Math.abs(p.starts[1]-8.5*BAR)<.000001);
 assert.equal(p.separated[1].nakajimaEndSec,undefined);
});
test('short tracks are not clipped or reconstructed to fit the advanced ending',async()=>{
 const {core,donor}=boot(),original=[fixture(3,.15),fixture(3,.2)];
 assert.equal(await core.applyNakajimaSingle(context,{name:'Short',tempo:170},original,donor),original);
});
