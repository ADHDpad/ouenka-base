(()=>{
'use strict';
const root='https://ouenka-base-data.ninzin5600.workers.dev';
const API=root+'/stats',QUEUE='ouenkaStatsQueueV1',FAVORITES='ouenkaFavoritesV1';
const BOOK='ouenkaSongbookV1',CHORDS='ouenkaChordStatsV1';
const STATE='ouenkaNumberSwapsV1',JOURNAL='ouenkaNumberSwapsPendingV1';
const key=s=>String(s.player_name??s.name??'').normalize('NFKC').trim()+'#'+String(s.production_number??s.productionNumber??'');
let running=false,stats=null,syncing=null;
function read(storageKey,fallback){
 try{return JSON.parse(localStorage.getItem(storageKey))??fallback}catch{return fallback}
}
function put(storageKey,value){localStorage.setItem(storageKey,JSON.stringify(value))}
const queue=()=>read(QUEUE,[]);
const swapState=()=>read(STATE,{revision:0,byId:{}});
function withNumber(song,number){
 if(String(song.production_number??song.productionNumber)===String(number))return song;
 const next={...song,productionNumber:String(number)};
 if('production_number' in song)next.production_number=number;
 // Asset paths include the old production number.
 for(const field of ['audio','audioUrl','accompaniment','accompanimentUrl','garageBand','introAccompaniment']){
  if(field in next)next[field]='';
 }
 return next;
}
function currentSong(song){
 const moved=swapState().byId[song.id];
 if(!moved||key(song)!==moved.name+'#'+moved.previous)return song;
 return withNumber(song,moved.number);
}
function moveRecord(records,a,b){
 if(!Object.hasOwn(records,a)&&!Object.hasOwn(records,b))return;
 const first=records[a],second=records[b];
 delete records[a];delete records[b];
 if(first!==undefined)records[b]=first;
 if(second!==undefined)records[a]=second;
}
function finishJournal(){
 const pending=read(JOURNAL,null);
 if(!pending)return false;
 if(swapState().revision<pending.state.revision){
  for(const [storageKey,value] of Object.entries(pending.writes))put(storageKey,value);
  put(STATE,pending.state);
 }
 localStorage.removeItem(JOURNAL);
 return true;
}
function applySwaps(swaps){
 const recovered=finishJournal();
 const state=swapState();
 const favorites=read(FAVORITES,[]),book=read(BOOK,{}),chords=read(CHORDS,{}),pending=queue();
 let changed=false;
 for(const swap of swaps){
  if(swap.revision<=state.revision)continue;
  changed=true;
  const {name,from_number:from,to_number:to,from_id:fromId,to_id:toId}=swap;
  const a=name+'#'+from,b=name+'#'+to;
  state.byId[fromId]={name,previous:from,number:to};
  state.byId[toId]={name,previous:to,number:from};
  for(const [index,song] of favorites.entries()){
   const k=key(song);
   if(k!==a&&k!==b)continue;
   const id=Number(song.id);
   if(id&&id!==fromId&&id!==toId)continue;
   favorites[index]=withNumber(song,id?id===fromId?to:from:k===a?to:from);
  }
  moveRecord(book,a,b);
  moveRecord(chords,a,b);
  for(const item of pending){
   if(item.song===a||item.song===b){
    item.song=item.songId===fromId?b:item.songId===toId?a:item.song===a?b:a;
   }
  }
  state.revision=swap.revision;
 }
 if(changed){
  const unique=new Map();
  for(const song of favorites){
   const k=key(song);
   if(!unique.has(k)||song.id)unique.set(k,song);
  }
  const writes={};
  for(const [storageKey,value] of [[FAVORITES,[...unique.values()]],[BOOK,book],[CHORDS,chords],[QUEUE,pending]]){
   const previous=localStorage.getItem(storageKey);
   if(previous!==null&&previous!==JSON.stringify(value))writes[storageKey]=value;
  }
  put(JOURNAL,{state,writes});
  finishJournal();
 }
 if(changed||recovered){
  if(stats)window.OuenkaStats.load().then(()=>window.dispatchEvent(new Event('ouenka-songbook-change')));
  window.dispatchEvent(new Event('ouenka-favorites-change'));
  window.dispatchEvent(new Event('ouenka-songbook-change'));
 }
 return state.revision;
}
function syncNumberSwaps(){
 if(syncing)return syncing;
 syncing=(async()=>{
  const after=applySwaps([]);
  const response=await fetch(root+'/song-number-swaps?after='+after,{cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('制作番号の履歴を取得できませんでした。');
  const data=await response.json();
  if(!Array.isArray(data.swaps))throw Error('制作番号の履歴が不正です。');
  return applySwaps(data.swaps);
 })().finally(()=>{syncing=null});
 return syncing;
}
function client(){
 let id=localStorage.getItem('ouenkaStatsClientV1');
 if(!id){id=crypto.randomUUID();localStorage.setItem('ouenkaStatsClientV1',id)}
 return id;
}
async function flush(){
 if(running)return;
 running=true;
 try{
  let revision=await syncNumberSwaps();
  for(let remaining=queue().length;remaining>0&&queue().length;remaining--){
   const item=queue()[0];
   if(item.type==='favorite'&&item.generation!=='favorites-r296'){
    put(QUEUE,queue().filter(x=>x.event!==item.event));
    continue;
   }
   const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...item,swapRevision:revision}),signal:AbortSignal.timeout(15000)});
   if(response.status===409){
    const updated=await syncNumberSwaps();
    if(updated===revision)break;
    revision=updated;
    remaining++;
    continue;
   }
   if(response.status===400&&item.type==='quiz'&&item.kind==='chord'){
    const pending=queue();
    put(QUEUE,[...pending.filter(x=>x.event!==item.event),item]);
    continue;
   }
   if(!response.ok)break;
   put(QUEUE,queue().filter(x=>x.event!==item.event));
  }
 }catch{}finally{running=false}
}
function send(s,type,extra){
 try{
  const a=queue();
  a.push({event:crypto.randomUUID(),client:client(),song:key(currentSong(s)),songId:Number(s.id)||undefined,type,...extra});
  put(QUEUE,a);
  flush();
 }catch(e){console.warn('集計の送信待ち記録を保存できませんでした',e)}
}
window.OuenkaStats={
 key,currentSong,syncNumberSwaps,
 favorite(s,active){
  const seq=Number(localStorage.getItem('ouenkaStatsSeqV1')||0)+1;
  localStorage.setItem('ouenkaStatsSeqV1',seq);
  send(s,'favorite',{active,seq,generation:'favorites-r296'});
 },
 quiz(s,kind,correct,event,revealedAt){
  // Always allow the authoritative personal result to repair the local mark,
  // even if the aggregate event was already sent. The book deduplicates independently.
  try{window.OuenkaSongbook?.recordQuiz(s,kind,!!correct,event,revealedAt)}catch(e){console.warn(e)}
  if(event){
   const seen=read('ouenkaStatsRoomSeenV1',[]);
   if(seen.includes(event))return;
   seen.push(event);
   put('ouenkaStatsRoomSeenV1',seen.slice(-2000));
  }
  if(kind==='chord'){
   try{
    const all=read(CHORDS,{}),k=key(currentSong(s)),old=all[k]||{total:0,correct:0};
    all[k]={total:old.total+1,correct:old.correct+(correct?1:0)};
    put(CHORDS,all);
   }catch{}
  }
  send(s,'quiz',{kind,correct:!!correct,...(event?{event}:{})});
 },
 async load(){
  try{
   await syncNumberSwaps().catch(()=>{});
   const r=await fetch(API,{cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!r.ok)throw Error();
   const data=await r.json();
   if(data.generation!=='favorites-r296')throw Error('Workerの更新が必要です');
   stats=data.songs;
   return stats;
  }catch{return null}
 },
 get(s){
  const row=stats?.[key(currentSong(s))]||{favorites:0,lyrics:{total:0,correct:0},audio:{total:0,correct:0}};
  return {...row,chord:row.chord||{total:0,correct:0}};
 }
};
window.addEventListener('online',flush);
window.addEventListener('pageshow',flush);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)flush()});
setInterval(()=>{if(queue().length)flush()},30000);
flush();
})();
