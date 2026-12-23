(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OuenkaRegistrationAudit=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const name=s=>String(s?.player_name??s?.name??'').trim();
 const number=s=>{const n=Number(s?.production_number??s?.productionNumber);return Number.isSafeInteger(n)&&n>0?n:null};
 const hasZip=d=>{const f=d?.files?.['garageband.zip'];return !!f&&Number(f.size??f.bytes?.byteLength)>0};
 const assigned=d=>!!(d.zipReady||d.zipNumberAssigned);
 function groupSongs(published,drafts){
  const groups=new Map();
  function add(meta,kind,draft){
   const player=name(meta);if(!player)return;
   if(!groups.has(player))groups.set(player,[]);
   groups.get(player).push({meta,kind,draft,number:number(meta),confirmed:kind==='published'||assigned(draft),key:kind==='published'?'p:'+String(meta.id??''):'d:'+String(draft.key)});
  }
  for(const s of published||[])add(s,'published');
  for(const d of drafts||[])add(d.meta,'draft',d);
  return [...groups].filter(([,rows])=>rows.length>1).map(([player,rows])=>{
   rows.sort((a,b)=>(a.number??Infinity)-(b.number??Infinity)||a.kind.localeCompare(b.kind)||a.key.localeCompare(b.key));
   const confirmed=rows.filter(r=>r.confirmed), counts=new Map(),issues=[],notes=[];
   for(const r of confirmed)if(r.number!==null)counts.set(r.number,(counts.get(r.number)||0)+1);
   const duplicates=[...counts].filter(([,n])=>n>1).map(([n])=>n);
   if(duplicates.length)issues.push('制作番号の重複：'+duplicates.join('、'));
   if(confirmed.some(r=>r.number===null))issues.push('制作番号が未設定・不正な曲があります');
   const pub=[...new Set(rows.filter(r=>r.kind==='published'&&r.number!==null).map(r=>r.number))].sort((a,b)=>a-b);
   let last=0;const gaps=[];for(const n of pub){if(n>last+1)gaps.push(n===last+2?String(last+1):String(last+1)+'〜'+String(n-1));last=n;}
   if(gaps.length)issues.push('公開済み番号の欠番：'+gaps.join('、'));
   const pending=rows.filter(r=>r.kind==='draft'&&r.confirmed&&r.number!==null).map(r=>r.number).sort((a,b)=>a-b);
   for(const n of pending){if(n!==last+1){issues.push('未公開曲の確定番号が公開順と一致していません');break;}last=n;}
   if(rows.some(r=>!r.confirmed))notes.push('未確定の制作番号はZIP作成時に確定します');
   const fingerprint=JSON.stringify(rows.map(r=>[r.key,r.kind,r.number,r.confirmed,r.meta.team,r.meta.player_type,r.draft?.createdAt??null]));
   return {player,rows,issues,notes,fingerprint};
  }).sort((a,b)=>Number(!!b.issues.length)-Number(!!a.issues.length)||a.player.localeCompare(b.player,'ja'));
 }
 // Reserve numbers already assigned to other drafts, even when a new ZIP
 // must be generated after adding the GarageBand source archive.
 function allocateNumbers(all,selected,nextByName){
  const output=new Map(), selectedKeys=new Set(selected.map(d=>d.key)), reserved=new Map();
  for(const d of all){
   const n=number(d.meta),p=name(d.meta),next=Number(nextByName.get(p));
   if(selectedKeys.has(d.key)||!assigned(d)||n===null||!Number.isSafeInteger(next)||n<next)continue;
   if(!reserved.has(p))reserved.set(p,new Set());reserved.get(p).add(n);
  }
  for(const d of selected){
   const p=name(d.meta),next=Number(nextByName.get(p));
   if(!Number.isSafeInteger(next)||next<1)throw Error(p+' の次の制作番号が取得できません');
   if(!reserved.has(p))reserved.set(p,new Set());
   const used=reserved.get(p),n=number(d.meta);
   if(assigned(d)&&n!==null&&n>=next&&!used.has(n)){used.add(n);output.set(d.key,n);}
  }
  for(const d of selected){
   if(output.has(d.key))continue;
   const p=name(d.meta),used=reserved.get(p);let n=Number(nextByName.get(p));
   while(used.has(n))n++;
   used.add(n);output.set(d.key,n);
  }
  return output;
 }
 function zipUrl(song){
  const p=name(song),n=number(song);
  const f=String(song?.garageband_filename||song?.garageBandFilename||'garageband.zip').trim();
  if(!p||n===null||!f||/[\\/]/.test(f)||!f.toLowerCase().endsWith('.zip'))return null;
  return 'https://adhdpad.github.io/ouenka-base/%E3%83%87%E3%83%BC%E3%82%BF/'+encodeURIComponent(p)+'/'+n+'/'+encodeURIComponent(f);
 }
 async function probeZip(song,{fetcher=fetch,signal,timeout=12000}={}){
  const url=zipUrl(song);if(!url)return 'unknown';
  const ctl=new AbortController(),abort=()=>ctl.abort();
  if(signal?.aborted)return 'unknown';
  signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,timeout);
  try{
   const r=await fetcher(url,{method:'HEAD',cache:'no-store',signal:ctl.signal});
   if(r.status===404||r.status===410)return 'missing';
   if(!r.ok||/text\/html/i.test(r.headers.get('content-type')||'')||r.headers.get('content-length')==='0')return 'unknown';
   return 'attached';
  }catch{return 'unknown'}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 async function validateZip(file,Zip){
  if(!file||!file.size||!String(file.name||'').toLowerCase().endsWith('.zip'))throw Error('ZIPファイルを選択してください。');
  if(!Zip?.loadAsync)throw Error('ZIP確認機能を読み込めませんでした。サイトを更新してください。');
  let archive;try{archive=await Zip.loadAsync(file);}catch{throw Error('ZIPを開けません。壊れていないファイルを選択してください。');}
  if(!Object.values(archive.files).some(f=>!f.dir))throw Error('空のZIPは添付できません。');
  return file;
 }
 return {name,number,hasZip,assigned,groupSongs,allocateNumbers,zipUrl,probeZip,validateZip};
});
