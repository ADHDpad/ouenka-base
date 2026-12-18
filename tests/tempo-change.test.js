'use strict';
const assert=require('node:assert/strict');
const {stretch}=require('../tempo-worker.js');
const rate=44100, length=rate*3;
const signal=Float32Array.from({length},(_,i)=>.4*Math.sin(2*Math.PI*440*i/rate));
const inverse=Float32Array.from(signal,x=>-x);
for (const speed of [110/170,125/170,200/170]){
  const [a,b]=stretch([signal,inverse],rate,speed);
  assert.equal(a.length,Math.round(length/speed));
  assert.equal(b.length,a.length);
  let crossing=0,error=0;
  for(let i=rate;i<2*rate;i++){
    if(a[i-1]<=0&&a[i]>0)crossing++;
    error=Math.max(error,Math.abs(a[i]+b[i]));
  }
  assert.ok(Math.abs(crossing-440)<=2,`frequency ${crossing} Hz`);
  assert.ok(error<1e-6,'stereo phase is preserved');
  assert.ok(a.every(Number.isFinite));
}
assert.equal(stretch([signal],rate,1)[0],signal);
const [loop]=stretch([signal],rate,125/170,1.25);
const boundary=Math.round(1.25*rate/(125/170));
assert.equal(loop.length,Math.round(length/(125/170)));
assert.ok(Math.abs(loop[loop.length-1]-loop[boundary])<1e-6,'seamless loop boundary');
assert.throws(()=>stretch([signal],rate,0),/テンポ/);
console.log('Tempo tests passed: 110/125/200 BPM, exact duration, pitch, stereo phase, loop boundary and invalid rate.');
