const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../registration-audit-core.js');
const meta=(name,n,id,team='A')=>({player_name:name,production_number:n,id,team});
const draft=(key,name,n,ready=false,assigned=false)=>({key,meta:meta(name,n),zipReady:ready,zipNumberAssigned:assigned,files:{}});
test('groups exact names across published and draft records; detects duplicate numbers and gaps',()=>{
 const d=draft('d','選手',4,true),u=draft('u','選手',2);
 const g=core.groupSongs([meta('選手',1,1),meta('選手',3,2),meta('選手',3,3),meta('別選手',1,4)],[d,u]);
 assert.equal(g.length,1);assert.equal(g[0].rows.length,5);
 assert(g[0].issues.some(i=>i.includes('重複：3')));
 assert(g[0].issues.some(i=>i.includes('欠番：2')));
 assert(g[0].notes.some(i=>i.includes('未確定')));
 const updated=core.groupSongs([meta('選手',1,1),meta('選手',3,2),meta('選手',3,3),meta('別選手',1,4)],[{...d,meta:meta('選手',5)},u]);
 assert.notEqual(g[0].fingerprint,updated[0].fingerprint);
});
test('individual and batch ZIP generation reserve assigned numbers and repair duplicate assignments',()=>{
 const a=draft('a','選手',3,true),b=draft('b','選手',3),c=draft('c','選手',5,false,true),d=draft('d','別選手',1);
 const ns=new Map([['選手',3],['別選手',1]]);
 assert.equal(core.allocateNumbers([a,b,c,d],[b],ns).get('b'),4);
 const allocation=core.allocateNumbers([a,b,c,d],[a,b,c,d],ns);
 assert.deepEqual([...allocation.values()].sort(),[1,3,4,5]);
 assert.equal(allocation.get('c'),5);assert.equal(allocation.get('a'),3);
 const conflict=draft('x','選手',3,true);
 const repair=core.allocateNumbers([a,conflict],[a,conflict],ns);
 assert.equal(new Set(repair.values()).size,2);
});
test('ZIP metadata is not proof of an attachment; actual file bytes are required',()=>{
 assert.equal(core.hasZip({meta:{garageband_filename:'garageband.zip'},files:{}}),false);
 assert.equal(core.hasZip({files:{'garageband.zip':new Blob([])}}),false);
 assert.equal(core.hasZip({files:{'garageband.zip':new Blob(['zip'])}}),true);
 assert.equal(core.hasZip({files:{'garageband.zip':{bytes:new ArrayBuffer(6)}}}),true);
});
test('published ZIP probe checks actual path and distinguishes failure from absence',async()=>{
 const s=meta('選手 A',2,1);
 assert.match(core.zipUrl(s),/\/2\/garageband\.zip$/);
 assert(core.zipUrl(s).includes(encodeURIComponent('選手 A')));
 const response=(status,type='application/zip',length='10')=>({status,ok:status>=200&&status<300,headers:{get:key=>key==='content-type'?type:length}});
 const probe=(r)=>core.probeZip(s,{fetcher:async(url,opt)=>{assert.equal(opt.method,'HEAD');assert.equal(opt.cache,'no-store');return r;}});
 assert.equal(await probe(response(200)),'attached');assert.equal(await probe(response(404)),'missing');
 assert.equal(await probe(response(503)),'unknown');assert.equal(await probe(response(200,'text/html')),'unknown');
 assert.equal(await probe(response(200,'application/zip','0')),'unknown');
 assert.equal(await core.probeZip(s,{fetcher:async()=>{throw Error('offline')}}),'unknown');
});
test('ZIP validation rejects empty, incorrect extension, invalid archive',async()=>{
 const f={name:'band.zip',size:12};
 await assert.rejects(core.validateZip({name:'fake.txt',size:10},{}),/ZIPファイル/);
 await assert.rejects(core.validateZip(f,{loadAsync:async()=>({files:{folder:{dir:true}}})}),/空のZIP/);
 await assert.rejects(core.validateZip(f,{loadAsync:async()=>{throw Error('bad')}}),/ZIPを開けません/);
 assert.equal(await core.validateZip(f,{loadAsync:async()=>({files:{file:{dir:false}}})}),f);
});
test('attaching source ZIP updates only attachment and generated-package state in stored draft',async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),old={key:'d1',meta:{player_name:'選手',production_number:3,team:'A'},checks:[true,false,true,true,true],zipReady:true,zipBatch:100,files:{'audio.m4a':{bytes:new ArrayBuffer(4),type:'audio/mp4'}}};
 let record=old;
 const db={close(){},transaction(){
  const tx={objectStore(){return {get(){const request={};queueMicrotask(()=>{request.result=record;request.onsuccess();});return request;},put(value){record=value;queueMicrotask(()=>tx.oncomplete());}}},abort(){queueMicrotask(()=>tx.onabort());}};return tx;
 }};
 const indexedDB={open(){const request={};queueMicrotask(()=>{request.result=db;request.onsuccess();});return request;}};
 const window={};vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../review-store.js'),'utf8'),{window,indexedDB,Blob,ArrayBuffer,Error});
 const file=new Blob(['archive'],{type:'application/zip'});file.name='選手.zip';
 const result=await window.OuenkaReview.attachGarageBand('d1',file);
 assert.equal(result.meta.production_number,3);assert.equal(result.meta.team,'A');
 assert.deepEqual(Array.from(result.checks),old.checks);assert.equal(result.files['audio.m4a'].size,4);
 assert.equal(await result.files['garageband.zip'].text(),'archive');assert.equal(result.garagebandSourceName,'選手.zip');
 assert.equal(result.zipReady,false);assert.equal(result.zipNumberAssigned,true);assert.equal('zipBatch' in result,false);
});
