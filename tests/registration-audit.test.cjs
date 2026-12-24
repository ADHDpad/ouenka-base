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
test('all physical data folders are scanned, including orphan folders, legacy archive names and missing ZIP',async()=>{
 const dir=path=>({path,type:'tree'}),file=(path,size=5)=>({path,type:'blob',size});
 const tree={truncated:false,tree:[dir('選手'),dir('選手/1'),file('選手/1/audio.m4a'),file('選手/1/garageband.zip'),dir('選手/2'),file('選手/2/audio.m4a'),dir('未登録選手'),dir('未登録選手/1'),file('未登録選手/1/source.ZIP'),dir('空ZIP'),dir('空ZIP/1'),file('空ZIP/1/garageband.zip',0),dir('1'),file('1/melody.m4a')]};
 const calls=[];
 const result=await core.scanFolders({fetcher:async url=>{calls.push(url);return {ok:true,json:async()=>url.endsWith('/main')?{truncated:false,tree:[{path:'データ',type:'tree',sha:'test-sha'}]}:tree};}});
 assert.equal(calls.length,2);assert.match(calls[1],/test-sha\?recursive=1$/);
 assert.equal(result.folders.length,5);
 const byPath=new Map(result.folders.map(folder=>[folder.path,folder]));
 assert.equal(byPath.get('選手/1').state,'attached');
 assert.equal(byPath.get('選手/2').state,'missing');
 assert.equal(byPath.get('未登録選手/1').zipPath,'未登録選手/1/source.ZIP');
 assert.equal(byPath.get('空ZIP/1').state,'missing');assert.equal(byPath.get('1').state,'missing');
 assert.match(core.fileUrl(byPath.get('未登録選手/1').zipPath),/source.ZIP$/);
 assert.equal(core.folderPath(meta('選手',2,5)),'選手/2');
});
test('truncated or failed folder listing never reports missing archives',async()=>{
 assert.throws(()=>core.inventoryFromTree({truncated:true,tree:[]}),/不完全/);
 await assert.rejects(core.scanFolders({fetcher:async()=>({ok:false,status:403})}),/403/);
 await assert.rejects(core.scanFolders({fetcher:async()=>({ok:true,json:async()=>({truncated:false,tree:[]})})}),/フォルダ/);
});
test('ZIP selection never edits player fields; new registration refuses missing ZIP',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(require('node:path').join(__dirname,'../save.html'),'utf8');
 const handler=html.slice(html.indexOf('$("zipFile").addEventListener("change"'),html.indexOf('/* =========================================\n   m4a',html.indexOf('$("zipFile").addEventListener("change"')));
 const controls=Object.fromEntries(['zipFile','selectedFileName','fileResult','playerName','reading','team','playerType','number','lyrics','productionNumberEdit'].map(id=>[id,{value:'',style:{},files:[]}]));
 Object.assign(controls.playerName,{value:'手入力の選手名'});controls.reading.value='てにゅうりょく';controls.team.value='球団';controls.productionNumberEdit.value='1';controls.playerType.value='現在使用';
 let onChange,error;
 controls.zipFile.addEventListener=(event,fn)=>onChange=fn;
 const fakeZip={name:'別選手.zip',size:12};const other={name:'invalid.zip',size:2};
 const c=vm.createContext({$:id=>controls[id],selectedZipFile:null,editingSong:null,window:{JSZip:{}},OuenkaRegistrationAudit:{validateZip:async f=>{if(f===other)throw Error('invalid ZIP');}},showError:msg=>error=msg});
 vm.runInContext(handler,c);controls.zipFile.files=[fakeZip];await onChange();
 assert.equal(c.selectedZipFile,fakeZip);assert.equal(controls.playerName.value,'手入力の選手名');assert.equal(controls.reading.value,'てにゅうりょく');assert.equal(controls.team.value,'球団');
 controls.zipFile.files=[other];await onChange();assert.equal(c.selectedZipFile,null);
 const start=html.indexOf('async function registerPlayer(){'),end=html.indexOf('  $("registerButton")\n    .disabled',start);
 vm.runInContext(html.slice(start,end)+'}',c);await c.registerPlayer();assert.match(error,/ZIP.*必須/);
});
test('legacy drafts without a ZIP cannot be included in batch publication',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const script=fs.readFileSync(require('node:path').join(__dirname,'../publication-review.js'),'utf8');
 const start=script.indexOf('function batchPublishCandidates(){'),end=script.indexOf("$('batchPublish').onclick",start);
 const good={key:'good',meta:meta('A',1),zipReady:true,checks:[true],files:{'garageband.zip':new Blob(['zip'])}};
 const bad={...good,key:'bad',files:{}};
 const c=vm.createContext({drafts:[good,bad],audit:core,numberConflict:()=>false});
 vm.runInContext(script.slice(start,end),c);
 assert.deepEqual(Array.from(c.batchPublishCandidates(),d=>d.key),['good']);
 assert(script.includes("if(await audit.probeZip(d.meta)!=='attached')"));
});
