const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'..','worker.js'),'utf8');
const code=src.slice(src.indexOf('async function handleQuizRoom('),src.indexOf('// Embedded in worker.js.',src.indexOf('async function handleQuizRoom(')));
const rooms=new Map();const db={prepare(sql){return {bind(...args){this.args=args;return this},async first(){const r=rooms.get(this.args[0]);return r&&{...r}},async run(){const a=this.args||[];if(sql.startsWith('INSERT')){if(rooms.has(a[0]))return {meta:{changes:0}};rooms.set(a[0],{data:a[1],revision:0,expires:a[2]});return {meta:{changes:1}}}if(sql.startsWith('UPDATE')){const r=rooms.get(a[1]);if(r.revision!==a[2])return {meta:{changes:0}};rooms.set(a[1],{...r,data:a[0],revision:r.revision+1});return {meta:{changes:1}}}return {meta:{changes:0}}}}}};
const sandbox=vm.createContext({URL,Response,TextEncoder,Date,crypto,Math,CORS_HEADERS:{},console});vm.runInContext(code,sandbox);
const call=async(path,body)=>{const r=await sandbox.handleQuizRoom(new Request('https://test.local/quiz/rooms'+path,{method:'POST',body:JSON.stringify(body)}),{DB:db});return {status:r.status,...await r.json()}};
const q={song:{name:'A',team:'T',productionNumber:'1',tempo:140},choices:['A','B','C','D'],correct:0};
(async()=>{
 let d=await call('',{name:'host',settings:{version:2,kind:'audio',buzz:true},questions:[q,q,q]});assert(d.ok);assert(d.settings.buzz);const host=d.token,code=d.code;const req=(act,token,at,extra={})=>call('/'+code+'/'+act,{token,at,...extra});
 const b=(await req('join',null,0,{name:'b'})).token,c=(await req('join',null,0,{name:'c'})).token;assert(b&&c);
 d=await req('start',host,0);assert.equal(d.stage,'question');assert.equal(d.question.song.tempo,140);
 assert.equal((await req('answer',host,0,{choice:0})).status,400);
 d=await req('buzz',host,0,{elapsedMs:1700});assert.equal(d.members.find(m=>m.id===d.me).buzzMs,1700);
 d=await req('buzz',host,0,{elapsedMs:100});assert.equal(d.members.find(m=>m.id===d.me).buzzMs,1700);
 d=await req('buzz',b,0,{elapsedMs:1200});assert.equal(d.members.find(m=>m.name==='host').buzzMs,undefined);
 d=await req('buzz',c,0,{elapsedMs:800});
 await req('answer',host,0,{choice:0});await req('answer',b,0,{choice:0});d=await req('answer',c,0,{choice:1});
 assert.equal(d.stage,'reveal');assert.deepEqual(d.members.map(m=>[m.name,m.score,m.awarded,m.buzzMs]),[['host',0,0,1700],['b',1,1,1200],['c',0,0,800]]);
 d=await req('reveal',host,0);assert.equal(d.members.find(m=>m.name==='b').score,1);
 d=await req('next',host,0);assert.equal(d.at,1);assert.equal(d.members.find(m=>m.id===d.me).buzzMs,null);
 assert.equal((await req('buzz',host,0,{elapsedMs:5})).status,409);
 await req('buzz',host,1,{elapsedMs:900});await req('buzz',b,1,{elapsedMs:900});await req('answer',host,1,{choice:0});await req('answer',b,1,{choice:0});d=await req('answer',c,1,{choice:-1});
 assert.deepEqual(d.members.map(m=>m.score),[1,2,0]);
 await req('next',host,1);d=await req('reveal',host,2);assert.deepEqual(d.members.map(m=>m.score),[1,2,0]);
 let single=await call('',{name:'solo',settings:{version:2,kind:'audio',buzz:true},questions:[q]});let r=await call('/'+single.code+'/start',{token:single.token,at:0});assert.equal(r.stage,'question');
 await call('/'+single.code+'/buzz',{token:single.token,at:0,elapsedMs:2345});r=await call('/'+single.code+'/answer',{token:single.token,at:0,choice:0});assert.equal(r.members[0].score,1);
 const old=await call('',{name:'host',settings:{version:2,kind:'audio'},questions:[q]});assert(!old.settings.buzz);assert.equal((await call('/'+old.code+'/start',{token:old.token,at:0})).status,400);
 const old2=await call('/'+old.code+'/join',{name:'other'});await call('/'+old.code+'/start',{token:old.token,at:0});await call('/'+old.code+'/answer',{token:old.token,at:0,choice:0});r=await call('/'+old.code+'/answer',{token:old2.token,at:0,choice:0});assert.deepEqual(r.members.map(m=>m.score),[4,4]);
 for(const kind of ['lyrics','chord']){
  const question={...q,lyricLines:2,hints:[{prompt:'歌詞の出題',accepted:['別名']},{prompt:'追加の歌詞',accepted:['A']}]};
  for(const buzz of [true,false]){
   const a=await call('',{name:'host',settings:{version:2,kind,buzz,lyricLines:2,answerMode:kind==='lyrics'?'search':'choices'},questions:[question]});assert.equal(a.settings.buzz,buzz);assert.equal(a.settings.kind,kind);
   const b=await call('/'+a.code+'/join',{name:'other'});const req=(act,token,extra={})=>call('/'+a.code+'/'+act,{token,at:0,...extra});
   let state=await req('start',a.token);assert.equal(state.stage,'question');if(kind==='lyrics'){assert.equal(state.question.prompt,'歌詞の出題');assert.equal(state.question.canExtendLyrics,!buzz);}
   const answer=kind==='lyrics'?{answer:'別名'}:{choice:0};
   if(buzz){
    assert.equal((await req('answer',a.token,answer)).status,400);
    await req('buzz',a.token,{elapsedMs:1000});await req('buzz',b.token,{elapsedMs:500});
    state=await req('hint',a.token,{level:2});assert.equal(state.hintLevel,1);
   }else assert.equal((await req('buzz',a.token,{elapsedMs:100})).status,400);
   await req('answer',a.token,answer);state=await req('answer',b.token,answer);
   assert.deepEqual(state.members.map(m=>m.score),buzz?[0,1]:kind==='lyrics'?[3,3]:[4,4]);
  }
 }
 // Extending a hint affects only this member and this question.
 for(const kind of ['audio','lyrics']){
  const initial=q=>({...q,prompt:'初期の歌詞',lyricLines:1,hints:[{prompt:'初期の歌詞',accepted:[]},{prompt:'追加の歌詞',accepted:[]},{prompt:'さらに追加',accepted:[]}]});
  const questions=[initial(q),{...initial(q),prompt:'次の初期の歌詞',hints:[{prompt:'次の初期の歌詞',accepted:[]},{prompt:'次の追加の歌詞',accepted:[]}]}];
  const a=await call('',{name:'host',settings:{version:2,kind,lyricLines:1},questions});
  const b=await call('/'+a.code+'/join',{name:'other'});
  const req=(act,token,at,extra={})=>call('/'+a.code+'/'+act,{token,at,...extra});
  let state=await req('start',a.token,0);assert.equal(state.hintLevel,1);
  state=await req('hint',a.token,0,{level:2});assert.equal(state.hintLevel,2);
  state=await req('hint',a.token,0,{level:3});assert.equal(state.hintLevel,3);
  assert.equal((await req('state',b.token,0)).hintLevel,1);
  state=await req('hint',b.token,0,{level:2});assert.equal(state.hintLevel,2);
  if(kind==='lyrics')assert.equal(state.question.prompt,'追加の歌詞');
  await req('answer',a.token,0,{choice:0});state=await req('answer',b.token,0,{choice:0});
  assert.deepEqual(state.members.map(m=>m.score),[2,3]);
  state=await req('next',a.token,0);assert.equal(state.at,1);assert.equal(state.hintLevel,1);
  if(kind==='lyrics'){assert.equal(state.question.prompt,'次の初期の歌詞');assert.equal(state.question.canExtendLyrics,true);}
  assert.equal((await req('state',b.token,1)).hintLevel,1);
  assert.equal((await req('hint',a.token,0,{level:2})).status,409);
  await req('answer',a.token,1,{choice:0});state=await req('answer',b.token,1,{choice:0});
  assert.deepEqual(state.members.map(m=>m.score),[6,7]);
 }
 // Every participant receives the host's rotation seed, cycle and audio grid for each question.
 const seeded=await call('',{name:'host',settings:{version:2,kind:'audio'},questions:[{...q,randomValue:.42,randomCycle:3,song:{...q.song,mainStartBar:2}},{...q,randomValue:.42,randomCycle:4}]});
 const member=await call('/'+seeded.code+'/join',{name:'member'});
 const seededReq=(act,token,at,extra={})=>call('/'+seeded.code+'/'+act,{token,at,...extra});
 let seededState=await seededReq('start',seeded.token,0);
 assert.equal(seededState.question.randomValue,.42);assert.equal(seededState.question.randomCycle,3);
 assert.equal(seededState.question.song.tempo,140);assert.equal(seededState.question.song.mainStartBar,2);
 assert.deepEqual((await seededReq('state',member.token,0)).question,seededState.question);
 await seededReq('answer',seeded.token,0,{choice:0});await seededReq('answer',member.token,0,{choice:0});
 seededState=await seededReq('next',seeded.token,0);assert.equal(seededState.question.randomCycle,4);
 console.log('PASS Worker: fastest correct, faster wrong, one-shot, hidden other times, ties, skip, reset, one player, old quiz scoring');
})().catch(e=>{console.error(e);process.exitCode=1});
