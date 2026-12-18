const assert=require('node:assert/strict');
require('../humming-match.js');
const {extract,rank}=globalThis.OuenkaHummingMatch;
const target={id:'target',notes:[[62,0],[59,96],[65,192],[67,240],[67,336],[64,432],[69,480],[71,576],[66,672],[61,768],[58,864]]};
const sameContourWrongRhythm={id:'rhythm',notes:[[65,0],[67,96],[67,128],[64,256],[69,280],[71,440],[66,500]]};
const unrelated={id:'other',notes:[[60,0],[60,48],[60,96],[61,144],[62,192],[63,240],[64,288],[65,336]]};
const songs=[sameContourWrongRhythm,unrelated,target];
const notes=target.notes.slice(2,9);
const query=notes.map(([p,t],i)=>[p+3.35+(i%2?.19:-.13),(t-192)*.005]);
assert.equal(rank(query,songs)[0].song.id,'target','short fragment is found at an arbitrary in-song offset, transposed and slowed');
assert.equal(rank(query.filter((_,i)=>i!==2),songs)[0].song.id,'target','missed repeated pitch');
const extra=query.slice();extra.splice(3,0,[query[2][0]-1,(query[2][1]+query[3][1])/2]);
assert.equal(rank(extra,songs)[0].song.id,'target','extra pitch detection');
assert(rank([[60,0],[62,.24],[67,.72]],songs).length>0,'three-note phrases are searchable');
assert.deepEqual(rank(query.slice(0,2),songs),[],'insufficient pitch information');
// Synthetic audible phrase: breath gaps, vibrato, fractional key shift, and harmonics.
// This exercises actual pitch extraction rather than only supplying note arrays.
const sr=24000,first=.18,scale=.0039,span=(notes.at(-1)[1]-notes[0][1])*scale+.48;
const samples=new Float32Array(Math.ceil((first+span+.15)*sr));
for(let n=0;n<notes.length;n++){
 const [pitch,tick]=notes[n],start=first+(tick-notes[0][1])*scale;
 const end=n+1<notes.length?first+(notes[n+1][1]-notes[0][1])*scale:start+.32;
 for(let i=Math.ceil(start*sr);i<Math.min(samples.length,Math.floor((end-.04)*sr));i++){
  const t=i/sr-start,env=Math.min(1,t/.018,Math.max(0,(end-.04-i/sr)/.022));
  const f=440*2**((pitch-2.3-69)/12),phase=2*Math.PI*(f*t+.35*Math.sin(2*Math.PI*5*t));
  samples[i]=.13*env*(Math.sin(phase)+.24*Math.sin(2*phase)+.13*Math.sin(3*phase));
 }
}
const extracted=extract(samples,sr);
assert(extracted.length>=5,'short audible phrase yields enough pitch events');
assert.equal(rank(extracted,songs)[0].song.id,'target','audio-to-candidate ranking');
assert.equal(extract(new Float32Array(sr),sr).length,0,'silence is not treated as melody');
console.log('PASS short humming: transposition, rhythm, arbitrary offset, missed/extra pitch, three notes, synthetic audio and silence');
