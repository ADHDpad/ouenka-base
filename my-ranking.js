(() => {
 'use strict';
 if(typeof IS_MY_RANKING==='undefined'||!IS_MY_RANKING)return;
 const policy=window.OuenkaMyRankingPolicy,view=window.OuenkaMyRankingView,$=id=>document.getElementById(id);
 const list=$('lineup'), status=$('status'), play=$('medleyPlayButton');
 const insertButton=$('myRankingInsert'),favoriteButton=$('myRankingFavorites'),playButton=$('myRankingPlay');
 const dialog=$('myRankingInsertDialog'),rankInput=$('myRankingInsertRank'),searchInput=$('myRankingSearch'),results=$('myRankingResults'),notice=$('myRankingNotice');
 const tabSearch=$('myRankingTabSearch'),tabFavorites=$('myRankingTabFavorites');
 const listTeam=$('myRankingListTeam'),listSearch=$('myRankingListSearch'),insertTeam=$('myRankingInsertTeam');
 const moveDialog=$('myRankingMoveDialog'),moveInput=$('myRankingMoveRank'),moveNotice=$('myRankingMoveNotice');
 let mode='search',controller=null,timer=0,version=0,moveFrom=0,catalogByKey=null,catalogPending=null;
 const displayName=s=>String(s?.player_name??s?.name??'').trim();
 const number=s=>String(s?.production_number??s?.productionNumber??'').trim();
 const sourceSong=s=>catalogByKey?.get(policy.key(s))||s;
 function fillTeams(select,songs){
  const ordered=policy.teamOptions(songs,window.OUENKA_TEAM_ORDER?.get?.()||[]);
  const signature=ordered.join('|');if(select.dataset.rankTeamOptions===signature)return;
  const previous=select.value;select.replaceChildren();
  for(const team of ['',...ordered]){
   const option=document.createElement('option');option.value=team;option.textContent=team?policy.teamLabel(team):'全球団';select.append(option);
  }
  select.dataset.rankTeamOptions=signature;select.value=ordered.includes(previous)?previous:'';
 }
 function filterList(){
  if(document.body.classList.contains('row-dragging'))return;
  const rows=currentRows(),team=listTeam.value,term=listSearch.value,filtering=!!(team||term.trim());
  let visible=0;
  rows.forEach((song,i)=>{const row=list.children[i];if(!row)return;const match=policy.matches({...song,...sourceSong(song)},team,term);row.hidden=!match;if(match)visible++;});
  const count=$('myRankingFilterCount');count.hidden=!filtering;count.textContent=visible+' / '+rows.length+'曲を表示（全体の順位・連続再生は全曲）';
  $('myRankingFilterEmpty').hidden=!filtering||visible!==0||rows.length===0;
 }
 function refreshFilters(){
  const rows=currentRows(),favorites=window.OuenkaFavorites?.list?.()||[];
  const sources=[...rows,...favorites,...(catalogByKey?.values()||[])];
  fillTeams(listTeam,sources);fillTeams(insertTeam,sources);filterList();
 }

 function beginEdit(){
  if(medleyBuilding||document.body.classList.contains('row-dragging')){setStatus('音源の準備が終わってからランキングを編集してください。','error');return false;}
  if(liveMedleyContext){stopOneNineMedley();stopRowAudio();}
  return true;
 }
 function update(){
  const count=policy.normalize(currentRows()).length;
  $('myRankingCount').textContent=count+'曲';
  filterList();
  $('myRankingEmpty').hidden=count!==0;
  $('myRankingAppend').textContent='＋ '+(count+1)+'位に追加';
  $('myRankingAppend').disabled=medleyBuilding;
  const playing=!!liveMedleyContext&&currentPlayingRow===null;
  playButton.disabled=play.disabled||(!count&&!playing);
  playButton.querySelector('.rank-action-icon').textContent=playing?'■':'▶';
  playButton.querySelector('.rank-action-label').textContent=play.disabled?'準備中':playing?'停止':'連続再生';
  playButton.setAttribute('aria-label',playing?'連続再生を停止':'ランキング全曲を1位から連続再生');
 }
 function apply(rows){renderRows(rows);saveDraft();checkDuplicates();refreshFilters();update();updateAllInputFieldColors();}
 function remove(row){
  if(!beginEdit())return;
  const index=[...list.children].indexOf(row);
  if(index<0)return;
  const rows=currentRows();rows.splice(index,1);apply(rows);
 }
 function openMove(row){
  const rows=currentRows(),index=[...list.children].indexOf(row);
  if(index<0||rows.length<2)return;
  moveFrom=index+1;
  $('myRankingMoveName').textContent=rows[index].name+'（現在 '+moveFrom+'位）';
  moveInput.max=String(rows.length);moveInput.value=String(moveFrom);moveNotice.textContent='';
  moveDialog.showModal();
 }
 function commitMove(){
  try{
   const target=Number(moveInput.value),rows=policy.move(currentRows(),moveFrom,target);
   if(!beginEdit())return;
   apply(rows);moveDialog.close();list.children[target-1]?.scrollIntoView({block:'nearest'});
  }catch(error){moveNotice.textContent=error.message;}
 }
 function moveBy(row,delta){
  const from=[...list.children].indexOf(row)+1;
  const target=from+delta;
  if(from<1||target<1||target>list.children.length||!beginEdit())return;
  apply(policy.move(currentRows(),from,target));list.children[target-1]?.querySelector('.move-handle')?.focus();
 }
 function makeRow(song){
  const name=displayName(song),productionNumber=number(song),urls=registeredSongUrls(song,name,productionNumber);
  if(!urls)throw Error('この曲の登録情報を確認できませんでした。');
  return {...urls,name,productionNumber,team:String(song.team||''),usageStatus:view.status(song),reading:String(song.reading||song.furigana||song.kana||song.name_kana||song.player_reading||''),songId:String(song.id??song.songId??''),lyrics:String(song.lyrics||song.lyric||'').replace(/<br\s*\/?\s*>/gi,'\n'),tempo:window.OuenkaLineupTempo.tempo(song),jerseyNumber:String(song.uniform_number??song.uniformNumber??'')};
 }
 function choose(song){
  notice.textContent='';
  try{
   const rows=currentRows(),rank=Number(rankInput.value),row=makeRow(song);
   const existing=rows.findIndex(s=>policy.key(s)===policy.key(row));
   if(existing>=0)throw Error('この応援歌はすでに'+(existing+1)+'位に登録されています。');
   if(!Number.isInteger(rank)||rank<1||rank>rows.length+1)throw Error('有効な挿入順位を入力してください。');
   const changed=policy.insert(rows,row,rank);
   if(!beginEdit())return;
   // Show the inserted song even if the current list was filtered by another name.
   if(!policy.matches(row,listTeam.value,listSearch.value)){listTeam.value='';listSearch.value='';}
   hideStatus();apply(changed.rows);dialog.close();
   list.children[rank-1]?.scrollIntoView({block:'nearest'});
  }catch(error){notice.textContent=error.message;}
 }
 function renderSongs(songs,emptyMessage){
  results.replaceChildren();
  const rows=currentRows(),existing=new Map(rows.map((row,i)=>[policy.key(row),i+1]));
  const unique=new Map();for(const song of songs){const key=policy.key(song);if(key&&!unique.has(key))unique.set(key,song)}
  const valid=[...unique.values()];
  if(!valid.length){const p=document.createElement('p');p.className='rank-empty-results';p.textContent=emptyMessage;results.append(p);return;}
  for(const song of valid){
   results.append(view.candidate(song,existing.get(policy.key(song)),choose));
  }
 }
 function cancelSearch(){version++;clearTimeout(timer);controller?.abort();controller=null;}
 function query(){
  cancelSearch();const id=version,q=searchInput.value.trim(),team=insertTeam.value;
  notice.textContent='';
  const empty='条件に合う登録済みの応援歌が見つかりません。';
  if(mode==='favorites'){
   const songs=(window.OuenkaFavorites?.list()||[]).map(sourceSong);
   renderSongs(songs.filter(s=>policy.matches(s,team,q)),'条件に合うお気に入りがありません。');return;
  }
  if(!q&&!team){renderSongs([],'球団を選ぶか、選手名・よみがなを入力してください。');return;}
  if(catalogByKey){renderSongs([...catalogByKey.values()].filter(s=>policy.matches(s,team,q)),empty);return;}
  results.replaceChildren();const p=document.createElement('p');p.className='rank-empty-results';p.textContent='検索中…';results.append(p);
  timer=setTimeout(async()=>{
   const c=new AbortController();controller=c;
   try{
    const catalog=await ensureMetadata();
    if(version!==id||!dialog.open)return;
    if(catalog){renderSongs([...catalog.values()].filter(s=>policy.matches(s,team,q)),empty);return;}
    // A name query can still work if the full catalog is temporarily unavailable.
    if(!q)throw Error('catalog unavailable');
    const timeout=setTimeout(()=>c.abort(),12000);
    try{
     const r=await fetch(DATA_API+'/songs/search?q='+encodeURIComponent(q),{cache:'no-store',signal:c.signal});
     if(!r.ok)throw Error('HTTP '+r.status);
     const json=await r.json();
     if(version===id&&dialog.open)renderSongs((Array.isArray(json.songs)?json.songs:[]).filter(s=>policy.matches(s,team,q)),empty);
    }finally{clearTimeout(timeout);}
   }catch(error){if(version===id&&dialog.open)renderSongs([],'検索できませんでした。通信状態を確認して再入力してください。');}
  },150);
 }
 function setMode(value){
  mode=value;tabSearch.setAttribute('aria-pressed',String(value==='search'));tabFavorites.setAttribute('aria-pressed',String(value==='favorites'));
  searchInput.placeholder=value==='favorites'?'お気に入りを絞り込み':'選手名・よみがなを検索';
  query();
 }
 function openInsert(value='search'){
  if(medleyBuilding)return;
  const count=currentRows().length,max=count+1;
  rankInput.min='1';rankInput.max=String(max);rankInput.value=String(max);
  $('myRankingInsertRange').textContent='1〜'+max+'位に挿入できます';
  refreshFilters();insertTeam.value=listTeam.value;searchInput.value='';notice.textContent='';
  if(!dialog.open)dialog.showModal();setMode(value);if(value==='favorites')void ensureMetadata().then(()=>{if(dialog.open&&mode==='favorites')query();});
 }
 // Like the favorites page, enrich saved songs from the registered catalog
 // without blocking the editor or changing the user's ordering.
 function paintCards(){
  if(document.body.classList.contains('row-dragging'))return;
  const rows=currentRows();
  rows.forEach((song,i)=>{const row=list.children[i];if(row?.querySelector('.search-wrap'))view.card(row,song)});
 }
 async function ensureMetadata(){
  if(catalogByKey)return catalogByKey;
  if(catalogPending)return catalogPending;
  catalogPending=(async()=>{
   try{
    const response=await fetch(DATA_API+'/songs',{cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('登録情報を取得できませんでした。');
    const data=await response.json();if(!Array.isArray(data.songs))throw Error('登録情報を確認できませんでした。');
    catalogByKey=new Map(data.songs.filter(song=>policy.key(song)).map(song=>[policy.key(song),song]));
    if(!document.body.classList.contains('row-dragging')){
     let changed=false;
     currentRows().forEach((song,i)=>{
      const row=list.children[i],source=catalogByKey.get(policy.key(song));
      if(row&&source)changed=view.refresh(row,source)||changed;
     });
     if(changed)saveDraft({skipPrefetch:true});
    }
    refreshFilters();return catalogByKey;
   }catch{return null;/* Saved song information remains available offline. */}
   finally{catalogPending=null;}
  })();
  return catalogPending;
 }
 for(const button of [insertButton,favoriteButton,playButton])button.hidden=false;
 $('myRankingOverview').hidden=false;$('myRankingAppend').hidden=false;
 insertButton.onclick=()=>openInsert();
 favoriteButton.onclick=()=>openInsert('favorites');
 $('myRankingAppend').onclick=()=>openInsert();
 playButton.onclick=()=>{if(playButton.disabled||document.body.classList.contains('row-dragging'))return;if(currentPlayingRow!==null){stopOneNineMedley();stopRowAudio()}play.click();};
 tabSearch.onclick=()=>setMode('search');tabFavorites.onclick=()=>setMode('favorites');
 searchInput.addEventListener('input',query);insertTeam.addEventListener('change',query);
 listTeam.addEventListener('change',filterList);listSearch.addEventListener('input',filterList);
 $('myRankingCloseInsert').onclick=()=>dialog.close();
 dialog.addEventListener('close',cancelSearch);
 $('myRankingMoveConfirm').onclick=commitMove;$('myRankingMoveCancel').onclick=()=>moveDialog.close();
 $('myRankingMoveForm').addEventListener('submit',event=>{event.preventDefault();commitMove();});
 // Move the non-modal status and the existing loop switch to the overview.
 $('myRankingOverview').after(status);
 $('myRankingLoopSlot').append(document.querySelector('label[for="medleyLoop"]'));
 document.querySelector('.hero h1').textContent='MYランキング';
 document.querySelector('.hero p').textContent='好きな応援歌を集めて、自分だけのランキングを作ろう。';
 document.querySelector('#lineupTopActions').setAttribute('aria-label','MYランキングの操作');
 const observer=new MutationObserver(update);
 observer.observe(play,{attributes:true,childList:true,characterData:true,subtree:true});
 window.OuenkaMyRanking={beginEdit,remove,openMove,moveBy,update,openInsert};
 refreshFilters();update();paintCards();
 const loadMetadata=()=>{const back=$('sharedBackButton');if(back)document.querySelector('.topbar').append(back);if(currentRows().length)void ensureMetadata();};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',loadMetadata,{once:true});else loadMetadata();
})();
