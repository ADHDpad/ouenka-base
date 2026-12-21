const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','quiz-rules.js'),'utf8');
const storage=new Map();
function load(){const window={};vm.runInNewContext(source,{window,Math,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});return window.OuenkaQuizRules;}
const song={name:'テスト曲',productionNumber:1};
let rules=load();
const bars=[0,9,6,5,7,8,9,8,6,1],base={unit:'bars',bars:1,random:true,noteCounts:bars};
const options=[];
for(let i=0;i<6;i++){rules=load();options.push({...base,...rules.nextExcerptRotation(song)});}
const starts=options.map(o=>rules.excerpt(10,o,1).startBar);
assert.deepEqual([...new Set(starts)].sort((a,b)=>a-b),[2,3,5,6,7,8]);
const next={...base,...rules.nextExcerptRotation(song)};
assert.notEqual(rules.excerpt(10,next,1).startBar,starts.at(-1));
assert.equal(rules.excerpt(10,next,1).startBar,starts[0]);
for(const o of options){
 const first=rules.excerpt(10,o,1),repeat=rules.excerpt(10,o,1);
 assert.equal(first.startBar,repeat.startBar);
 const extended=rules.excerpt(10,{...o,bars:2,growFromOne:true},1);
 assert(extended.startBar<=first.startBar&&extended.startBar+extended.bars-1>=first.startBar);
 const early=rules.excerpt(10,{...o,throughEnd:true},1);
 assert.equal(early.startBar,first.startBar);assert.equal(early.duration,10-early.start);
}
assert.equal(rules.excerpt(10,{...base,random:false,excerpt:'custom',startBar:5},1).startBar,5);
assert.throws(()=>rules.excerpt(10,{...base,noteCounts:Array(10).fill(5)},1),e=>e.code==='QUIZ_NO_START_BAR');
assert.equal(rules.nextExcerptRotation({...song,productionNumber:2}).randomCycle,0);
console.log('PASS: per-song rotation across reloads, eligible bars only, no repeats before exhaustion, stable replay and extension, continuous buzz playback, explicit position');
