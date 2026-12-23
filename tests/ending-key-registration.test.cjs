const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
function context(overrides={}){
 const c=vm.createContext({AbortSignal,console,...overrides});c.window=c;
 for(const file of ['humming-match.js','key-analysis.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),c,{filename:file});
 return c;
}
function audio(notes,rate=44100,tail=.4){
 const length=Math.round((notes.reduce((s,n)=>s+n.duration,0)+tail)*rate),samples=new Float32Array(length);
 let start=0;
 for(const note of notes){
  const len=Math.round(note.duration*rate);
  for(let i=0;i<len;i++) {
   const ramp=Math.min(1,(i+1)/120,(len-i)/120);
   const hz=440*2**((note.pitch-69)/12);
   samples[start+i]=ramp*(note.amplitude??.3)*(Math.sin(2*Math.PI*hz*i/rate)+.22*Math.sin(4*Math.PI*hz*i/rate));
  }
  start+=len;
 }
 return {sampleRate:rate,getChannelData:()=>samples,length};
}
test('terminal note overrides the whole melody and ignores trailing silence',()=>{
 const c=context(),buffer=audio([{pitch:60,duration:.7},{pitch:64,duration:.5},{pitch:67,duration:.5},{pitch:66,duration:.27}]);
 const result=c.OuenkaKeys.analyzeBuffer(buffer);
 assert.equal(result.endingNote,'F♯');assert.match(result.key,/^F♯ (major|minor)$/);
});
test('short B♭ ending follows a different pitch and isolated final click does not shift it',()=>{
 const c=context(),buffer=audio([{pitch:64,duration:.5},{pitch:70,duration:.14}]);
 const samples=buffer.getChannelData(0);samples[samples.length-10]=.8;
 assert.equal(c.OuenkaKeys.endingNote(buffer),10);
});
test('silent or undetectable ending is not registered from whole-song key',()=>{
 const c=context();
 assert.equal(c.OuenkaKeys.analyzeBuffer(audio([{pitch:60,duration:.4,amplitude:0}])).key,'unknown');
 assert.equal(c.OuenkaKeys.estimate([5,0,1,0,4,0,0,3,0,0,0,0],Array(12).fill(0),null).key,'unknown');
});
test('major/minor choice can never choose a different tonic',()=>{
 const c=context(),whole=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
 assert.match(c.OuenkaKeys.estimate(whole,Array(12).fill(0),3).key,/^E♭ (major|minor)$/);
});
test('registered and uploaded file analysis both use playback samples, never a MIDI index',async()=>{
 const playback=audio([{pitch:60,duration:.4},{pitch:68,duration:.25}]),requests=[];
 let closed=0;
 const c=context({fetch:async(url,options)=>{requests.push([url,options.cache]);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)}},
  OuenkaMedleyCore:{registeredAudioUrls:()=>({audioUrl:'https://example.test/audio.m4a',melodyUrl:'https://example.test/melody.m4a'})},
  AudioContext:class {decodeAudioData(){return Promise.resolve(playback)}close(){closed++;return Promise.resolve()}}
 });
 const registered=await c.OuenkaKeys.analyze({id:1,musical_key:'C major'},new c.AudioContext());
 const file=await c.OuenkaKeys.analyzeFile({arrayBuffer:async()=>new ArrayBuffer(1)});
 assert.equal(registered.endingNote,'A♭');assert.equal(file.endingNote,'A♭');
 assert.match(registered.key,/^A♭ (major|minor)$/);assert.match(file.key,/^A♭ (major|minor)$/);
 assert.deepEqual(requests,[['https://example.test/audio.m4a','no-store']]);assert.equal(closed,1);
});
test('unregistered-only and all-song scans call the identical ending-note analyzer',async()=>{
 class Node {
  constructor(){this.children=[];this.value='';this.textContent='';this.disabled=false;this.hidden=false;}
  append(...n){this.children.push(...n)} add(n){this.children.push(n)} replaceChildren(...n){this.children=n}
  querySelectorAll(){return []}
 }
 const ids=Object.fromEntries(['status','search','keyFilter','rows','keyCount','gate','content','scan','scanAllEndings','save','stop','login'].map(id=>[id,new Node()]));
 ids.keyFilter.value='all';
 const songs=[{id:1,player_name:'登録済',musical_key:'C major',production_number:1},{id:2,player_name:'未登録',musical_key:null,production_number:1},{id:3,player_name:'未確定',musical_key:'unknown',production_number:1}];
 const calls=[],saves=[],storage=new Map([['ouenkaAllEndingKeysCompletedV1','1']]);
 const c=vm.createContext({AbortSignal,console,
  document:{getElementById:id=>ids[id],createElement:()=>new Node(),createDocumentFragment:()=>new Node()},
  Option:class{constructor(text,value){this.text=text;this.value=value}},
  localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},
  fetch:async()=>({ok:true,json:async()=>({songs})}),
  OuenkaKeyFilter:{label:k=>k},
  OuenkaCreatorPassword:{unlocked:()=>true,fetch:async(url,opt)=>{saves.push(JSON.parse(opt.body).rows);return {ok:true,json:async()=>({saved:JSON.parse(opt.body).rows.map(row=>row.id)})}}},
  OuenkaKeys:{keys:['C major','F major'],analyze:async(...args)=>{calls.push(args);return args[0].id===3?{key:'unknown',endingNote:null}:{key:'F major',endingNote:'F'}}},
  AudioContext:class{close(){return Promise.resolve()}},
  confirm:()=>true,addEventListener(){},
 });
 c.window=c;vm.runInContext(fs.readFileSync(path.join(root,'key-manager.js'),'utf8'),c);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(ids.scanAllEndings.disabled,false);
 await ids.scan.onclick();
 assert.deepEqual(calls.map(args=>args[0].id),[2,3]);assert(calls.every(args=>args.length===2));
 assert.deepEqual(saves[0].map(row=>row.id),[2]);
 assert.equal(songs[2].musical_key,'unknown');
 calls.length=0;
 await ids.scanAllEndings.onclick();
 assert.deepEqual(calls.map(args=>args[0].id),[1,2,3]);assert(calls.every(args=>args.length===2));
 assert.deepEqual(saves[1].map(row=>row.id),[1]);
 assert.equal(storage.get('ouenkaAllEndingKeysPlaybackV2'),undefined); // can retry undetected endings
});
