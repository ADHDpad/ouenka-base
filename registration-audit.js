(()=>{
 'use strict';
 const $=id=>document.getElementById(id),core=window.OuenkaRegistrationAudit,api='https://ouenka-base-data.ninzin5600.workers.dev';
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b};
 const link=(text,href)=>{const a=el('a',text,'audit-button secondary');a.href=href;return a};
 const draftLink=d=>'publication-review.html?draft='+encodeURIComponent(d.key);
 const editLink=(s,t)=>'save.html?editSong='+encodeURIComponent(s.id)+'&returnTo=audit-'+t;
 const key='ouenkaProductionNumberDoubleCheckV1',pageSize=40;
 let songs=[],drafts=[],groups=[],checks={},zipResults=new Map(),loading=false,completeData=false,scan=null,zipLimit=pageSize,numberLimit=pageSize;
 let mode=new URLSearchParams(location.search).get('tab')==='numbers'?'numbers':'zip';
 try{const stored=JSON.parse(localStorage.getItem(key)||'{}');if(stored&&typeof stored==='object'&&!Array.isArray(stored))checks=stored;}catch{}
 const identity=(song,i)=>String(song.id??'row'+i)+'\u0000'+core.name(song)+'\u0000'+core.number(song);
 const match=row=>{const q=$('auditQuery').value.normalize('NFKC').toLowerCase().trim();return !q||[core.name(row),row.team,row.reading,row.production_number].some(v=>String(v??'').normalize('NFKC').toLowerCase().includes(q));};
 const zipRows=()=>[...drafts.map(d=>({kind:'draft',meta:d.meta,d,state:core.hasZip(d)?'attached':'missing'})),...songs.map((s,i)=>({kind:'published',meta:s,id:identity(s,i),state:zipResults.get(identity(s,i))||'unchecked'}))];
 const labels={attached:'添付あり',missing:'未添付・なし',unchecked:'未確認',unknown:'確認不能'};
 function metrics(host,values){host.replaceChildren(...values.map(([label,n])=>{const d=el('div',undefined,'audit-metric');d.append(el('small',label),el('strong',String(n)));return d;}));}
 function badge(text,state){const b=el('span',text,'audit-badge');b.dataset.state=state;return b;}
 function displayMode(next){mode=next;$('tabZip').setAttribute('aria-pressed',String(mode==='zip'));$('tabNumbers').setAttribute('aria-pressed',String(mode==='numbers'));$('zipPanel').hidden=mode!=='zip';$('numberPanel').hidden=mode!=='numbers';$('pageTitle').textContent=mode==='zip'?'ZIP添付確認':'制作番号チェック';render();}
 $('tabZip').onclick=()=>displayMode('zip');$('tabNumbers').onclick=()=>displayMode('numbers');
 function renderZip(){
  const rows=zipRows();
  metrics($('zipCounts'),[['対象曲',rows.length],['添付あり',rows.filter(r=>r.state==='attached').length],['未添付・なし',rows.filter(r=>r.state==='missing').length],['未確認',rows.filter(r=>r.state==='unchecked').length],['確認不能',rows.filter(r=>r.state==='unknown').length]]);
  const scope=$('zipScope').value,filter=$('zipFilter').value;
  const selected=rows.filter(r=>(scope==='all'||scope===r.kind)&&(filter==='all'||filter===r.state)&&match(r.meta));
  const host=$('zipList');host.replaceChildren();
  for(const r of selected.slice(0,zipLimit)){
   const card=el('article',undefined,'audit-card'),line=el('div',undefined,'audit-row'),n=el('div',undefined,'audit-name');
   n.append(el('h3',core.name(r.meta)),el('small',[r.meta.team,'制作番号 '+(core.number(r.meta)??'未設定')+(r.kind==='draft'&&!core.assigned(r.d)?'（仮）':''),r.kind==='draft'?'未公開':'公開済み'].filter(Boolean).join(' ／ '),'audit-meta'));
   line.append(n,badge(labels[r.state],r.state));card.append(line);
   const actions=el('div',undefined,'audit-actions');
   if(r.kind==='draft')actions.append(link(r.state==='missing'?'チェックリストでZIP追加':'チェックリストを開く',draftLink(r.d)));
   else{
    const check=button('個別確認',async()=>{
     if(scan||loading)return;check.disabled=true;check.textContent='確認中…';
     zipResults.set(r.id,await core.probeZip(r.meta));renderZip();
    });check.disabled=!!scan||loading;actions.append(check);
    if(r.meta.id!=null)actions.append(link('登録編集',editLink(r.meta,'zip')));
    const url=core.zipUrl(r.meta);if(url&&r.state==='attached')actions.append(link('ZIPを開く',url));
   }
   card.append(actions);host.append(card);
  }
  if(!selected.length)host.append(el('p','該当する応援歌はありません。'));
  $('zipMore').hidden=selected.length<=zipLimit;$('zipMore').textContent='残り'+Math.max(0,selected.length-zipLimit)+'件を表示';
  $('scanZip').disabled=loading||!!scan||!songs.length;$('cancelScan').hidden=!scan;
 }
 function readCheck(group){const c=Object.hasOwn(checks,group.player)?checks[group.player]:null;return c?.fingerprint===group.fingerprint?{first:!!c.first,second:!!c.second&&!!c.first}:{first:false,second:false};}
 function saveCheck(group,data){
  const updated={...checks,[group.player]:{fingerprint:group.fingerprint,first:data.first,second:data.first&&data.second}};
  try{localStorage.setItem(key,JSON.stringify(updated));checks=updated;return true;}catch{$('dataStatus').textContent='確認チェックを端末に保存できませんでした。';return false;}
 }
 function renderNumbers(){
  metrics($('numberCounts'),[['複数曲の選手',groups.length],['重複・欠番等',groups.filter(g=>g.issues.length).length],['二重チェック済',groups.filter(g=>readCheck(g).second).length]]);
  const f=$('numberFilter').value,selected=groups.filter(g=>g.rows.some(r=>match(r.meta))&&(f==='all'||f==='issues'&&g.issues.length||f==='pending'&&!readCheck(g).second||f==='complete'&&readCheck(g).second));
  const host=$('numberList');host.replaceChildren();
  for(const group of selected.slice(0,numberLimit)){
   const card=el('article',undefined,'audit-card'),header=el('div',undefined,'audit-row'),n=el('div',undefined,'audit-name'),saved=readCheck(group);
   n.append(el('h3',group.player),el('small',group.rows.length+'曲（公開済み '+group.rows.filter(r=>r.kind==='published').length+'／未公開 '+group.rows.filter(r=>r.kind==='draft').length+'）','audit-meta'));
   header.append(n,badge(group.issues.length?'要確認':saved.second?'確認済み':'未確認',group.issues.length?'issue':saved.second?'complete':'unchecked'));card.append(header);
   for(const issue of group.issues)card.append(el('p',issue,'audit-warning'));
   for(const note of group.notes)card.append(el('p',note,'audit-meta'));
   for(const row of group.rows){
    const line=el('div',undefined,'audit-subrow audit-row'),copy=el('div',undefined,'audit-name');
    copy.append(el('div','制作番号 '+(row.number??'未設定')+(row.confirmed?'':'（仮）'),'audit-number'),el('small',[row.meta.team,row.kind==='published'?'公開済み':'未公開',row.meta.player_type].filter(Boolean).join(' ／ '),'audit-meta'));
    // Lyrics are useful for distinguishing multiple versions of one player's song.
    const lyric=String(row.meta.lyrics||'').replace(/<br\s*\/?\s*>/gi,' ').replace(/\\n|[\r\n]+/g,' ').trim();
    if(lyric)copy.append(el('small',lyric.slice(0,85)+(lyric.length>85?'…':''),'audit-meta'));
    line.append(copy);
    if(row.kind==='draft')line.append(link('確認',draftLink(row.draft)));
    else if(row.meta.id!=null)line.append(link('編集',editLink(row.meta,'numbers')));
    card.append(line);
   }
   const controls=el('div',undefined,'audit-checks');
   for(const [stage,text] of [['first','1回目：登録内容確認'],['second','2回目：制作番号・対応曲確認']]){
    const label=el('label'),input=el('input');input.type='checkbox';input.checked=saved[stage];
    input.disabled=!completeData||(stage==='second'&&!saved.first);
    input.onchange=()=>{const next=readCheck(group);next[stage]=input.checked;if(stage==='first'&&!input.checked)next.second=false;saveCheck(group,next);renderNumbers();};
    label.append(input,el('span',text));controls.append(label);
   }
   card.append(controls);host.append(card);
  }
  if(!selected.length)host.append(el('p','該当する選手はいません。'));
  $('numberMore').hidden=selected.length<=numberLimit;$('numberMore').textContent='残り'+Math.max(0,selected.length-numberLimit)+'人を表示';
 }
 function render(){renderZip();renderNumbers();}
 async function load(){
  if(loading||scan)return;
  loading=true;$('reloadAudit').disabled=true;$('dataStatus').textContent='登録データを読み込んでいます…';
  try{
   const result=await Promise.allSettled([fetch(api+'/songs',{cache:'no-store',signal:AbortSignal.timeout(20000)}).then(async r=>{const d=await r.json();if(!r.ok||!Array.isArray(d.songs))throw Error('公開済み曲取得失敗');return d.songs;}),OuenkaReview.all()]);
   completeData=result.every(r=>r.status==='fulfilled');
   songs=result[0].status==='fulfilled'?result[0].value:[];drafts=result[1].status==='fulfilled'?result[1].value:[];
   zipResults=new Map();groups=core.groupSongs(songs,drafts);
   $('dataStatus').textContent=completeData?'公開済み '+songs.length+'曲 ／ 未公開 '+drafts.length+'曲':(result[0].status==='rejected'?'公開済み曲を読み込めませんでした。':'')+(result[1].status==='rejected'?' 未公開曲を読み込めませんでした。':'')+' 再読込してください。制作番号のチェックは全件取得後に有効になります。';
  }finally{loading=false;$('reloadAudit').disabled=false;render();}
 }
 $('scanZip').onclick=async()=>{
  if(scan||loading||!songs.length)return;
  const controller=new AbortController();scan=controller;let done=0,next=0;const total=songs.length;
  $('reloadAudit').disabled=true;$('scanProgress').hidden=false;$('scanProgress').max=total;$('scanProgress').value=0;
  $('scanStatus').textContent='確認中 0 / '+total;renderZip();
  async function worker(){
   while(!controller.signal.aborted&&next<total){
    const i=next++,s=songs[i],result=await core.probeZip(s,{signal:controller.signal});
    if(controller.signal.aborted)break;
    zipResults.set(identity(s,i),result);done++;
    $('scanProgress').value=done;$('scanStatus').textContent='確認中 '+done+' / '+total;
    if(done%12===0)renderZip();
   }
  }
  try{await Promise.all(Array.from({length:Math.min(total,5)},worker));}
  finally{scan=null;$('reloadAudit').disabled=false;$('scanStatus').textContent=(controller.signal.aborted?'中断：':'確認完了：')+done+' / '+total+'曲。確認不能は通信等の理由で、ZIPなしとは断定できません。';renderZip();}
 };
 $('cancelScan').onclick=()=>scan?.abort();
 $('reloadAudit').onclick=load;
 $('auditQuery').oninput=()=>{zipLimit=numberLimit=pageSize;render();};
 for(const id of ['zipScope','zipFilter'])$(id).onchange=()=>{zipLimit=pageSize;renderZip();};
 $('numberFilter').onchange=()=>{numberLimit=pageSize;renderNumbers();};
 $('zipMore').onclick=()=>{zipLimit+=pageSize;renderZip();};
 $('numberMore').onclick=()=>{numberLimit+=pageSize;renderNumbers();};
 async function unlock(event){
  event?.preventDefault();const input=$('gate').querySelector('input');if(input.disabled)return;input.disabled=true;
  try{if(!OuenkaCreatorPassword.unlocked()){await OuenkaCreatorPassword.login(input.value);input.value='';}$('gate').hidden=true;$('auditContent').hidden=false;displayMode(mode);await load();}
  catch(e){$('gateError').textContent=e.message;}finally{input.disabled=false;}
 }
 $('gate').querySelector('form').onsubmit=unlock;if(OuenkaCreatorPassword.unlocked())unlock();
 window.addEventListener('pagehide',()=>scan?.abort());
})();
