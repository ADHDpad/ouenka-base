'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {RubberBandInterface}=require('../vendor/rubberband/index.umd.js');
const {renderR3}=require('../tempo-r3-worker.js');
(async()=>{
 const module=await WebAssembly.compile(fs.readFileSync(path.join(__dirname,'../vendor/rubberband/rubberband.wasm')));
 const rb=await RubberBandInterface.initialize(module);
 const rate=44100,length=rate*3;
 const tone=Float32Array.from({length},(_,i)=>.4*Math.sin(2*Math.PI*440*i/rate));
 const anti=Float32Array.from(tone,x=>-x);
 for(const [speed,pitch] of [[125/170,1],[110/170,1],[200/170,1],[125/170,2**(1/12)]]){
  let final=0;
  const [a,b]=renderR3(rb,[tone,anti],rate,speed,pitch,0,p=>{assert.ok(p>=final);final=p;});
  assert.equal(a.length,Math.round(length/speed));
  assert.equal(b.length,a.length);
  let crossing=0,phase=0,peak=0;
  for(let i=rate;i<2*rate;i++){
   if(a[i-1]<=0&&a[i]>0)crossing++;
   phase=Math.max(phase,Math.abs(a[i]+b[i]));
  }
  for(const ch of [a,b])for(const v of ch){assert.ok(Number.isFinite(v));peak=Math.max(peak,Math.abs(v));}
  assert.ok(Math.abs(crossing-440*pitch)<=3,`pitch ${crossing} Hz`);
  assert.ok(phase<.01,`stereo phase: ${phase}`);
  assert.ok(peak<=.981);
  assert.equal(final,1);
 }
 const [loop]=renderR3(rb,[tone],rate,125/170,1,1.25);
 const split=Math.round(1.25*rate/(125/170));
 assert.equal(loop.length,Math.round(length/(125/170)));
 assert.ok(Math.abs(loop[split]-loop[split-1])<1e-5);
 assert.ok(Math.abs(loop[split]-loop[loop.length-1])<1e-5);
 const silence=new Float32Array(rate);
 const [silent]=renderR3(rb,[silence],rate,125/170);
 assert.ok(silent.every(v=>Math.abs(v)<1e-7));
 assert.throws(()=>renderR3(rb,[tone],rate,0),/不正/);
 console.log('R3 WASM tests passed: 110/125/200 BPM, combined pitch, stereo phase, length, progress, silence, headroom and seamless loop.');
})().catch(e=>{console.error(e);process.exitCode=1;});
