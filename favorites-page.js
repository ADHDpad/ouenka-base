(()=>{'use strict';
const input=document.getElementById('favoriteSearch'),suggestions=document.getElementById('favoriteSuggestions');
let matches=[],active=-1,catalog=null,loading=false,attempted=false,selectedSongKey=null;
let sortMode='kana',filterMode='all';
const sortComparator=()=>window.OuenkaSongListOrder.compare(sortMode);
function currentState(song){const v=[song.player_type,song.playerType,song.active,song.isActive,song.is_active].find(v=>v!==undefined&&v!==null&&String(v).trim()!=='');if(v===undefined)return null;return ['現在使用','現役','active','current','1','true'].includes(String(v).toLowerCase())}
function sourceSong(song){return catalog?.find(s=>window.OuenkaFavorites.key(s)===window.OuenkaFavorites.key(song))||song}
function setupToolbar(){const header=document.querySelector('body>header'),bar=document.getElementById('sharedNavigation');if(!bar)return;const menu=document.getElementById('sharedMenuButton');const actions=document.createElement('div');actions.id='favoriteTopActions';for(const [mode,label] of [['kana','ふりがな順'],['team','球団順']]){const b=document.createElement('button');b.type='button';b.innerHTML='<span class="top-button-icon" aria-hidden="true">'+(mode==='kana'?'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4"/></svg>':'<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M4 2h2v20H4zm3 1c5-3 7 4 13 0v11c-6 4-8-3-13 0z"/></svg>')+'</span><span>'+label+'</span>';b.dataset.sort=mode;b.setAttribute('aria-pressed',String(mode===sortMode));b.onclick=()=>{sortMode=mode;actions.querySelectorAll('[data-sort]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.sort===mode)));renderFavorites(false)};actions.append(b)}const medley=document.createElement('button');medley.type='button';medley.innerHTML='<span class="top-button-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M9 4v12a4 4 0 1 0 2 3V8l9-2v8a4 4 0 1 0 2 3V1z"/></svg></span><span>メドレーを作成</span>';medley.onclick=()=>{if(!matches.length){alert('メドレーにするお気に入りがありません。');return}try{sessionStorage.setItem('ouenkaFavoriteMedleyImportV1',JSON.stringify(matches.map(sourceSong)));window.OuenkaNavigation.href='medley.html?from=favorites'}catch{alert('曲順を保存できませんでした。')}};actions.append(medley);bar.after(actions)}
window.addEventListener('load',setupToolbar,{once:true});
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filterMode=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderFavorites(false)});
const normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('ja').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
const lyricLine=s=>String(s||'').replace(/<br\s*\/?\s*>/gi,' ').replace(/\\n/g,' ').replace(/\s+/g,' ').trim()||'歌詞未登録';
function closeSuggestions(){suggestions.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1}
function select(song){selectedSongKey=window.OuenkaFavorites.key(song);input.value=song.name;renderFavorites(false);input.focus();closeSuggestions()}
function renderSuggestions(show){suggestions.replaceChildren();active=-1;input.removeAttribute('aria-activedescendant');if(!show||!input.value.trim()||!matches.length){closeSuggestions();return}matches.slice(0,10).forEach((song,i)=>{const option=document.createElement('button');option.type='button';option.className='favorite-suggestion';option.id='favoriteOption'+i;option.tabIndex=-1;option.setAttribute('role','option');option.setAttribute('aria-selected','false');const name=document.createElement('strong');name.textContent=song.name;const detail=document.createElement('small');detail.textContent=song.team||'';const lyric=document.createElement('small');lyric.textContent=String(song.lyrics||'歌詞未登録').replace(/<br\s*\/?\s*>/gi,' ').replace(/\\n/g,' ').replace(/\s+/g,' ').trim()||'歌詞未登録';option.style.setProperty('--candidate-team',window.OuenkaTeamColors?.get(song.team)?.[0]||'#52788e');option.append(name,detail,lyric);option.addEventListener('pointerdown',e=>e.preventDefault());option.addEventListener('click',()=>select(song));suggestions.append(option)});suggestions.hidden=false;input.setAttribute('aria-expanded','true')}
function renderFavorites(show=document.activeElement===input){
 const list=document.getElementById('favoriteList');list.replaceChildren();
 const all=window.OuenkaFavorites.list().sort(sortComparator()),terms=normalize(input.value).trim().split(/\s+/).filter(Boolean);
 matches=all.filter(song=>{
  const text=normalize([song.name,song.reading,song.team].join(' ')),state=currentState(sourceSong(song));
  return (selectedSongKey===null?terms.every(term=>text.includes(term)):window.OuenkaFavorites.key(song)===selectedSongKey)&&(filterMode==='all'||(filterMode==='active'?state===true:state===false));
 });
 document.getElementById('favoriteCount').textContent=terms.length||filterMode!=='all'||selectedSongKey!==null?matches.length+'曲 / 全'+all.length+'曲':all.length+'曲';
 window.ouenkaHomeQueue=matches;
 if(!matches.length){
  const text=document.createElement('p');text.className='favorite-empty';
  text.textContent=all.length?'条件に一致するお気に入りはありません。':'お気に入りはまだありません。個人検索・球団別ページで☆を押してください。';list.append(text);
 }
 for(const song of matches){
  const source=sourceSong(song),team=source.team||song.team||'その他',state=currentState(source);
  const row=document.createElement('article');row.className='favorite-row';
  const palette=window.OuenkaTeamColors.get(team),accent=palette[0];
  row.style.setProperty('--favorite-accent',accent);
  row.style.setProperty('--favorite-accent-ink',window.OuenkaTeamColors.ink([accent,accent,accent]));
  const info=document.createElement('div');info.className='info favorite-song-info';
  const name=document.createElement('strong');name.className='favorite-name';name.textContent=song.name;
  const meta=document.createElement('div');meta.className='favorite-meta';
  const detail=document.createElement('span');detail.className='favorite-team-label';detail.textContent=team;meta.append(detail);
  if(state!==null){const status=document.createElement('span');status.className='favorite-status';status.textContent=state?'使用中':'未使用';status.dataset.active=String(state);meta.append(status)}
  const lyric=document.createElement('small');lyric.className='favorite-lyric';lyric.textContent=lyricLine(source.lyrics||song.lyrics);lyric.title=lyric.textContent;
  info.append(name,meta,lyric);
  const play=document.createElement('button');play.type='button';play.className='favorite-play';play.textContent='▶';play.setAttribute('aria-label',song.name+'を再生');play.title='再生';play.onclick=()=>playSongData(song);
  row.append(window.OuenkaFavorites.button(song),info,play);list.append(row);
 }
 renderSuggestions(show);
}
async function ensureReadings(){if(catalog){try{window.OuenkaFavorites.updateReadings(catalog)}catch{}return}if(loading||attempted)return;attempted=true;loading=true;try{const response=await fetch('https://ouenka-base-data.ninzin5600.workers.dev/songs',{cache:'no-store',signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('読み込み失敗');const data=await response.json();if(!Array.isArray(data.songs))throw Error('形式不明');catalog=data.songs;window.OuenkaFavorites.updateReadings(catalog);renderFavorites(false)}catch{/* 保存済みの情報で検索を続ける。 */}finally{loading=false}}
input.addEventListener('input',()=>{selectedSongKey=null;renderFavorites()});input.addEventListener('focus',()=>renderSuggestions(true));input.addEventListener('blur',closeSuggestions);
input.addEventListener('keydown',event=>{if(event.isComposing)return;if(event.key==='Escape'){closeSuggestions();return}if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(suggestions.hidden)renderSuggestions(true);const options=[...suggestions.children];if(!options.length)return;active=(active+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;options.forEach((option,i)=>option.setAttribute('aria-selected',String(i===active)));input.setAttribute('aria-activedescendant',options[active].id);options[active].scrollIntoView({block:'nearest'})}else if(event.key==='Enter'&&!suggestions.hidden&&active>=0){event.preventDefault();select(matches[active])}});
window.addEventListener('ouenka-favorites-change',()=>{renderFavorites();ensureReadings()});renderFavorites();ensureReadings();
})();
