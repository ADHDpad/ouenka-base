const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const window={};
vm.runInNewContext(read('quiz-rules.js'),{window});
const rules=window.OuenkaQuizRules;
const source=read('play-audio.js');
const helpers=source.slice(source.indexOf('const phraseFrames='),source.indexOf('// Count attacks'));
const api=vm.runInNewContext(helpers+';({melodySignature,phraseMatches})',{window});
const bar=240/170,notes=Array(12).fill(8);
const opts={unit:'bars',random:true,bars:1,noteCounts:notes,randomValue:.39};
test('initial random and manual starts never use bar 5',()=>{
 const starts=new Set();
 for(let i=0;i<100;i++){const e=rules.excerpt(10*bar,{...opts,randomCycle:i},bar);assert.notEqual(e.startBar,5);starts.add(e.startBar)}
 assert.deepEqual([...starts].sort((a,b)=>a-b),[2,3,4,6,7,8]);
 assert.throws(()=>rules.excerpt(10*bar,{unit:'bars',excerpt:'custom',startBar:5,noteCounts:notes},bar),{code:'QUIZ_NO_START_BAR'});
});
test('similarity exclusion and note-count requirements are applied before rotation',()=>{
 const allowed=Array.from(rules.initialBars(10,{...opts,noteCounts:[0,6,2,6,6,6,6,0],excludedStartBars:[1,5]}));
 assert.deepEqual(allowed,[3,6]);
 assert.throws(()=>rules.excerpt(8*bar,{...opts,excludedStartBars:[1,2,3,5,6]},bar),{code:'QUIZ_NO_START_BAR'});
});
test('hints can extend through bar 5, and room replay reconstructs the same initial bar',()=>{
 const first=rules.excerpt(10*bar,{...opts,randomCycle:3,growFromOne:true,excludedStartBars:[1,2,5,6,7]},bar);
 assert.equal(first.startBar,4);
 for(let count=2;count<=6;count++){
  const hint=rules.excerpt(10*bar,{...opts,randomCycle:3,growFromOne:true,excludedStartBars:[1,2,5,6,7],bars:count},bar);
  assert.ok(hint.startBar<=4&&hint.startBar+hint.bars-1>=4);
 }
 const replay=rules.excerpt(10*bar,{...opts,start:4*bar},bar);assert.equal(replay.startBar,5);
});
// Artificial signal only: test generic pitch and rhythm comparison independently of song assets.
function synthetic(pattern,bpm=170,offset=0,transpose=1){
 const rate=8000,bar=240/bpm,duration=offset+bar*pattern.length/8;
 const data=Float32Array.from({length:Math.round(duration*rate)},(_,i)=>{
  const t=i/rate-offset;if(t<0)return 0;
  const beat=t/(bar/8),index=Math.floor(beat),hz=pattern[index];if(!hz)return 0;
  const local=beat-index,env=Math.min(1,local*15,(1-local)*15);
  return .4*env*Math.sin(2*Math.PI*hz*transpose*t);
 });
 return {buffer:{duration:data.length/rate,sampleRate:rate,getChannelData:()=>data},offset,bar};
}
function fingerprint(p,bpm,offset,transpose){const a=synthetic(p,bpm,offset,transpose);return api.melodySignature(a.buffer,a.offset,a.bar)}
test('same phrase at another bar/time/key is detected; different note order is not',()=>{
 const p=[220,260,330,0,250,440,330,290],q=[440,330,220,260,0,290,250,220];
 const left=fingerprint(p,170,0);
 assert.equal(api.phraseMatches(left,fingerprint([...q,...p],140,.7,2**(2/12))),true);
 assert.equal(api.phraseMatches(left,fingerprint(q,170,0)),false);
 assert.equal(api.phraseMatches(left,new Int16Array(0)),null);
});
