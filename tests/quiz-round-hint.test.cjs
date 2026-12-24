const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
function makeServer(file){
 const text=read(file),start=text.indexOf('async function handleQuizRoom(');
 const end=text.indexOf('\n}',start)+2;
 const handler=vm.runInNewContext(text.slice(start,end)+'\nhandleQuizRoom',{URL,Response,TextEncoder,crypto:webcrypto,CORS_HEADERS:{}});
 const rows=new Map();
 const DB={prepare(sql){
  let args=[];
  return {bind(...a){args=a;return this},async first(){return rows.get(args[0])},async run(){
   if(sql.startsWith('INSERT')){const [code,data,expires]=args;if(rows.has(code))return {meta:{changes:0}};rows.set(code,{data,expires,revision:0});}
   if(sql.startsWith('UPDATE')){const [data,code,revision]=args;const row=rows.get(code);if(row.revision!==revision)return {meta:{changes:0}};rows.set(code,{...row,data,revision:revision+1});}
   return {meta:{changes:1}};
  }};
 }};
 async function post(suffix,body){const response=await handler(new Request('https://example.test/quiz/rooms'+suffix,{method:'POST',body:JSON.stringify(body)}),{DB});return {status:response.status,...await response.json()};}
 return {rows,post};
}
for(const file of ['worker.js','quiz-room-handler.js'])for(const kind of ['audio','lyrics']){
 test(file+' '+kind+' hints and scores reset for both members',async()=>{
  const {rows,post}=makeServer(file);
  const questions=[0,1].map(i=>({song:{name:'Synthetic '+i,team:'Test'},choices:['A','B','C','D'],correct:0,prompt:'BASE-'+i,hints:[{prompt:'BASE-'+i},{prompt:'MORE-'+i}],lyricLines:1}));
  let host=await post('',{name:'Test A',settings:{version:2,kind},questions});assert.equal(host.status,201,host.error);
  const code=host.code,ht=host.token,call=(action,token,at,extra={})=>post('/'+code+'/'+action,{token,at,...extra});
  const guest=await call('join','',0,{name:'Test B'}),gt=guest.token;
  host=await call('start',ht,0);assert.equal(host.hintLevel,1);
  host=await call('hint',ht,0,{level:2});assert.equal(host.hintLevel,2);
  assert.equal((await call('state',gt,0)).hintLevel,1);
  if(kind==='lyrics')assert.equal(host.question.prompt,'MORE-0');
  await call('answer',ht,0,{choice:0});
  host=await call('answer',gt,0,{choice:0});assert.equal(host.stage,'reveal');
  host=await call('next',ht,0);assert.equal(host.at,1);assert.equal(host.hintAt,1);assert.equal(host.hintLevel,1);assert.equal(host.question.prompt,'BASE-1');
  assert.equal((await call('state',gt,1)).hintLevel,1);
  // Late packets cannot change the next question.
  assert.equal((await call('hint',ht,0,{level:2})).status,409);
  // Even rooms with stale persisted hint state must start at one.
  const row=rows.get(code),room=JSON.parse(row.data);room.hintAt=0;room.hints={[host.me]:5};row.data=JSON.stringify(room);
  host=await call('state',ht,1);assert.equal(host.hintLevel,1);assert.equal(host.question.prompt,'BASE-1');
  await call('answer',ht,1,{choice:0});host=await call('answer',gt,1,{choice:0});
  assert.equal(host.members[0].score,7);assert.equal(host.members[1].score,8);
 });
}
test('client ignores stale hints and obsolete acknowledgements',()=>{
 const src=read('quiz-room.js'),store=new Map(),sessionStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
 const scope=vm.runInNewContext(src.slice(src.indexOf(' const hintStorageKey'),src.indexOf(' const status=text'))+'\nscopeHint',{sessionStorage});
 const input=(at,hintLevel,other={})=>({code:'TESTROOM',expires:123,me:'host',at,settings:{version:2,kind:'audio'},question:{prompt:'MORE',basePrompt:'BASE'},hintLevel,...other});
 assert.equal(scope(input(0,1)).hintLevel,1);
 let r=scope(input(0,2),{id:'TESTROOM:123:host:0',level:2});assert.equal(r.hintLevel,2);assert.equal(scope(r).hintLevel,2);
 r=scope(input(1,2),{id:'TESTROOM:123:host:0',level:2});assert.equal(r.hintLevel,1);assert.equal(r.question.prompt,'BASE');assert.equal(r.hintMismatch,true);
 assert.equal(scope(r).hintLevel,1);
 assert.equal(scope(input(1,2),{id:'TESTROOM:123:host:1',level:2}).hintLevel,2);
 assert.equal(scope(input(2,1,{hintAt:2})).hintLevel,1);
 // Even a supposedly current server response cannot introduce an unsolicited hint.
 assert.equal(scope(input(2,2,{hintAt:2})).hintLevel,1);
 assert.equal(scope(input(2,2,{hintAt:2}),{id:'TESTROOM:123:host:2',level:2}).hintLevel,2);
 assert.equal(scope(input(3,2,{hintAt:3})).hintLevel,1);
 assert.equal(scope(input(3,2,{hintAt:3})).hintLevel,1);
});

test('actual listen uses one bar on the new round after two bars in the previous round',async()=>{
 const src=read('quiz-room.js'),store=new Map(),sessionStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
 const snippet=src.slice(src.indexOf(' const hintStorageKey'),src.indexOf(' const status=text'));
 const listening=src.slice(src.indexOf(' async function listen('),src.indexOf(' async function reviewExcerpt('));
 const calls=[];
 const context=vm.createContext({sessionStorage,calls});
 vm.runInContext(snippet+listening+String.raw`
 let current=null,hearing=false,busy=false,played=null,audioEpoch=0,buzzStartedAt=null,buzzLocalElapsed=null;
 const meOf=d=>d.members[0],$=()=>({textContent:''}),render=()=>{};
 const audio={play:async(song,options)=>{calls.push(options.bars);return {bars:options.bars,maxBars:8}}};
 const input=(at,hintLevel)=>({code:'TESTROOM',expires:123,me:'host',at,hintAt:at,stage:'question',members:[{id:'host',answered:false}],settings:{version:2,kind:'audio',excerpt:'random'},question:{song:{name:'Test'},basePrompt:'BASE',prompt:'BASE'},hintLevel});
 async function act(action,body){current=scopeHint(input(current.at,body.level),{id:hintId(current),level:body.level})}
 async function run(){current=scopeHint(input(0,1));await listen();await listen(true);
 // The old round's delayed level must not change the next round.
 current=scopeHint(input(1,2));played=null;await listen();
 current=scopeHint(input(1,1));await listen(true);
 }`,context);
 await vm.runInContext('run()',context);
 assert.deepEqual(calls,[1,2,1,2]);
});
