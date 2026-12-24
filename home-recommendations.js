(()=>{'use strict';
 const $=id=>document.getElementById(id),section=$('homeRecommendations');
 if(!section)return;
 const list=$('homeRecommendationList'),status=$('homeRecommendationStatus'),more=$('homeRecommendationMore'),medley=$('homeRecommendationMedley'),refresh=$('homeRecommendationRefresh'),core=window.OuenkaRecommendations;
 let catalog=null,items=[],expanded=false,nonce=0,loading=false,timer=null;
 // iPadOS can identify itself as a Mac; touch points distinguish it from macOS.
 const isIPad=/iPad/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const tabletViewport=window.matchMedia('(min-width: 720px) and (min-height: 600px) and (pointer: coarse)');
 const previewCount=()=>isIPad||tabletViewport.matches?4:3;
 const shortTeams={'読売ジャイアンツ':'巨人','阪神タイガース':'阪神','横浜DeNAベイスターズ':'DeNA','広島東洋カープ':'広島','中日ドラゴンズ':'中日','東京ヤクルトスワローズ':'ヤクルト','北海道日本ハムファイターズ':'日本ハム','東北楽天ゴールデンイーグルス':'楽天','埼玉西武ライオンズ':'西武','千葉ロッテマリーンズ':'ロッテ','オリックス・バファローズ':'オリックス','福岡ソフトバンクホークス':'ソフトバンク'};
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 function events(){try{const data=JSON.parse(localStorage.getItem('ouenkaReviewEventsV1')||'[]');return Array.isArray(data)?data:[]}catch{return []}}
 function readRecommendations(){
  const favorites=window.OuenkaFavorites?.list()||[],records=window.OuenkaSongbook?.all()||{};
  const {items:picks,hasHistory}=core.recommend(catalog,{events:events(),favorites,records,seed:new Date().toISOString().slice(0,10)+':'+nonce});
  items=picks;
  $('homeRecommendationIntro').textContent=hasHistory?'再生履歴から選んだ'+items.length+'曲':'いろいろな球団から選んだ'+items.length+'曲';
  status.textContent=items.length?(hasHistory?'':'再生履歴が増えると、あなたの好みに合わせて更新されます。'):'おすすめできる登録曲がありません。';
  render();
 }
 function render(){
  list.replaceChildren();
  const limit=previewCount();
  section.classList.toggle('recommendation-tablet',limit===4);
  const visible=expanded?items:items.slice(0,limit);
  for(const {song,category} of visible){
   const row=el('article',undefined,'recommendation-row'),color=window.OuenkaTeamColors?.get(song.team)?.[0];
   if(/^#[0-9a-f]{6}$/i.test(color||''))row.style.setProperty('--recommendation-team-color',color);
   const content=el('div',undefined,'recommendation-song');
   const title=el('strong',song.name,'recommendation-name');
   const meta=[shortTeams[song.team]||song.team,core.musicalKey(song),core.tempo(song)?'♩ '+core.tempo(song):''].filter(Boolean).join(' ・ ');
   const lyrics=String(song.lyrics??'').trim();
   content.append(title,el('span',meta,'recommendation-meta'),el('p',lyrics||'歌詞未登録','recommendation-lyrics'));
   const play=el('button','▶','recommendation-play');play.type='button';play.setAttribute('aria-label',song.name+'を再生');play.title='再生';
   play.onclick=()=>{window.ouenkaHomeQueue=items.map(item=>item.song);try{const result=window.playSongData(song);Promise.resolve(result).catch(()=>{status.textContent='音源を再生できませんでした。'})}catch{status.textContent='音源を再生できませんでした。'}};
   row.dataset.category=category;row.append(content,play);list.append(row);
  }
  more.hidden=items.length<=limit;more.setAttribute('aria-expanded',String(expanded));more.textContent=expanded?'閉じる':'残り'+Math.max(0,items.length-limit)+'曲を見る';
  medley.hidden=!items.length;medley.textContent='♫ '+items.length+'曲をメドレーへ';
 }
 async function load(){
  if(loading)return;loading=true;refresh.disabled=true;
  if(!catalog)status.textContent='おすすめを読み込み中…';
  try{if(!catalog)catalog=await window.OuenkaCatalog.load();readRecommendations()}
  catch{status.textContent='おすすめを読み込めませんでした。更新を押して再試行してください。';items=[];render()}
  finally{loading=false;refresh.disabled=false}
 }
 function schedule(){if(!catalog)return;clearTimeout(timer);timer=setTimeout(()=>{try{readRecommendations()}catch{}},250)}
 more.onclick=()=>{expanded=!expanded;render()};
 refresh.onclick=()=>{nonce++;load()};
 medley.onclick=()=>{
  if(!items.length)return;
  if(!confirm('現在のメドレー編集内容を、おすすめ'+items.length+'曲に入れ替えますか？'))return;
  try{
   sessionStorage.setItem('ouenkaPlaylistImportV1',JSON.stringify({title:'あなたへのおすすめ'+items.length+'選',color:'theme',rows:items.map(({song})=>({name:song.name,productionNumber:String(song.productionNumber),team:song.team,lyrics:song.lyrics,songId:String(song.id??'')}))}));
   window.OuenkaNavigation.href='medley.html?from=playlist';
  }catch{status.textContent='メドレーに曲を送れませんでした。'}
 };
 const updatePreview=()=>{if(catalog)render()};
 if(tabletViewport.addEventListener)tabletViewport.addEventListener('change',updatePreview);else tabletViewport.addListener?.(updatePreview);
 window.addEventListener('ouenka-favorites-change',schedule);
 window.addEventListener('ouenka-songbook-change',schedule);
 window.addEventListener('ouenka-play-history-change',schedule);
 window.addEventListener('pageshow',e=>{if(e.persisted)schedule()});
 window.addEventListener('storage',e=>{if(['ouenkaReviewEventsV1','ouenkaFavoritesV1','ouenkaSongbookV1'].includes(e.key))schedule()});
 load();
})();
