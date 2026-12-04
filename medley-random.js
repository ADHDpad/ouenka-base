(()=>{'use strict';
const button=document.getElementById('randomSelectButton'),storage='ouenkaMedleyRandomV1';
button.textContent='ランダム再生';
const dialog=document.createElement('dialog');dialog.id='randomMedleyDialog';
dialog.setAttribute('aria-labelledby','randomMedleyTitle');
dialog.innerHTML=`
 <form method="dialog" class="random-heading">
  <h2 id="randomMedleyTitle">メドレーのランダム再生</h2>
  <button value="cancel" aria-label="閉じる">✕</button>
 </form>
 <div class="random-options">
  <fieldset>
   <legend>球団</legend>
   <label class="random-check"><input id="randomTeamsAll" type="checkbox">球団を一括チェック</label>
   <div style="display:flex;gap:12px"><label><input type="checkbox" id="randomCentral">セ・リーグのみ</label><label><input type="checkbox" id="randomPacific">パ・リーグのみ</label></div><div id="randomTeamChecks"></div>
  </fieldset>
  <fieldset>
   <legend>応援歌の条件</legend><label>キー<select id="randomKey"><option value="all">指定なし</option><option value="auto">最多のキー</option><option value="random">ランダムで同一キー</option></select></label>
   <div class="random-counts">
    <label>使用状況<select id="randomUseStatus"><option value="all">全曲</option><option value="active">使用中のみ</option><option value="ob">現在未使用のみ</option></select></label>
    <label>指定方法<select id="randomMode"><option value="count">曲数</option><option value="time">時間（分）</option></select></label><label id="randomMinutesLabel" hidden>分数<input id="randomMinutes" type="number" min="1" step="1" value="10"></label><label id="randomCountLabel">曲数<input id="randomSongLimit" type="number" min="1" step="1" inputmode="numeric" placeholder="空欄なら全曲"></label>
   </div>
   <label class="random-check"><input id="randomFavoritesOnly" type="checkbox">お気に入りのみ</label>
   <label class="random-check"><input id="randomIncludeGeneric" type="checkbox">汎用応援歌を含める</label>
   <label class="random-check"><input id="randomExcludePitchers" type="checkbox">投手応援歌を除く</label>
   <label class="random-check"><input id="randomInclude140" type="checkbox">テンポ140の曲を含める</label>
  </fieldset>
  <p class="random-note">日本代表は対象外です。現在のメドレーを抽選結果で入れ替えます。</p>
 </div>
 <div class="random-actions">
  <p id="randomMedleyStatus" role="status" aria-live="polite"></p>
  <button type="button" id="randomMedleyStart" disabled>抽選して一覧に追加</button>
 </div>`;
document.body.append(dialog);
const $=id=>document.getElementById(id),japan=team=>/日本代表|侍ジャパン|samurai\s*japan/i.test(String(team).normalize('NFKC'));
let songs=null,saved=null;
try{saved=JSON.parse(localStorage.getItem(storage)||'null')}catch{}
const validLimit=limit=>Number.isSafeInteger(limit)&&limit>0;
if(saved){$('randomIncludeGeneric').checked=!!saved.includeGeneric;$('randomSongLimit').value=validLimit(saved.limit)?saved.limit:'';$('randomInclude140').checked=!!saved.include140;$('randomExcludePitchers').checked=!!saved.excludePitchers;$('randomFavoritesOnly').checked=!!saved.favoritesOnly;$('randomUseStatus').value=['active','ob'].includes(saved.useStatus)?saved.useStatus:'all'}
$('randomMode').value=saved?.mode==='time'?'time':'count';$('randomMinutes').value=saved?.minutes||10;function syncMode(){const time=$('randomMode').value==='time';$('randomMinutesLabel').hidden=!time;$('randomCountLabel').hidden=time}$('randomMode').onchange=syncMode;syncMode();
function checks(){return [...$('randomTeamChecks').querySelectorAll('input')]}
const league=t=>/ソフトバンク|日本ハム|オリックス|楽天|西武|ロッテ/.test(t)&&!/ブルーウェーブ/.test(t)?"Pacific":/ジャイアンツ|タイガース|DeNA|カープ|スワローズ|ドラゴンズ/.test(t)?"Central":"Other";
for(const l of ["Central","Pacific"])$("random"+l).onchange=()=>{const on=$("random"+l).checked;for(const x of checks())x.checked=on&&league(x.value)===l;sync()};
function sync(){const items=checks(),n=items.filter(x=>x.checked).length;$('randomTeamsAll').checked=!!items.length&&n===items.length;$('randomTeamsAll').indeterminate=n>0&&n<items.length;for(const l of ['Central','Pacific'])$('random'+l).checked=n===6&&items.filter(x=>x.checked).every(x=>league(x.value)===l)}
function teamOptions(){
 const order=window.OUENKA_TEAM_ORDER?.get()||[...document.querySelectorAll('#teamSelect option')].map(x=>x.value).filter(Boolean);
 const teams=[...new Set([...order,...songs.map(getTeam)].filter(t=>t&&!japan(t)))];
 const make=team=>{const label=document.createElement('label');label.className='random-check';const input=document.createElement('input');input.type='checkbox';input.value=team;input.checked=saved&&Array.isArray(saved.teams)?saved.teams.includes(team):true;input.onchange=sync;label.append(input,document.createTextNode(team));return label};const columns=['Central','Pacific'].map(l=>{const div=document.createElement('div');div.append(...teams.filter(t=>league(t)===l).map(make));return div});$('randomTeamChecks').replaceChildren(...columns,...teams.filter(t=>league(t)==='Other').map(make));sync();
}
async function load(){
 $('randomMedleyStart').disabled=true;$('randomMedleyStatus').textContent='球団・応援歌を読み込んでいます…';
 try{const response=await fetch(DATA_API+'/songs',{cache:'no-store',signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('応援歌一覧を読み込めませんでした。');const data=await response.json();if(!Array.isArray(data.songs))throw Error('応援歌一覧を確認できませんでした。');songs=data.songs;const ks=$('randomKey');while(ks.options.length>3)ks.remove(3);for(const k of [...new Set(songs.map(s=>s.musical_key).filter(k=>k&&k!=='unknown'))].sort())ks.add(new Option(k+'（'+songs.filter(s=>s.musical_key===k).length+'曲）',k));ks.value=saved?.key||'all';if(!ks.value)ks.value='all';teamOptions();$('randomMedleyStatus').textContent='';$('randomMedleyStart').disabled=false}catch(error){songs=null;$('randomMedleyStatus').textContent=error.message+' 閉じて開き直すと再試行できます。'}
}
$('randomTeamsAll').onchange=()=>{for(const input of checks())input.checked=$('randomTeamsAll').checked;sync()};
button.addEventListener('click',()=>{dialog.showModal();if(!songs)load()});
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
function choose(source,teams,limit,include140,favoritesOnly=false,useStatus='all',excludePitchers=false,includeGeneric=false){
 const favorites=new Set(favoritesOnly?window.OuenkaFavorites.list().map(window.OuenkaFavorites.key):[]);
 const matchesStatus=song=>useStatus==='all'||window.OuenkaSongRegistrationFlags.inUse(song)===(useStatus==='active');
 const seen=new Set(),pool=source.filter(song=>{
  const isGeneric=['1','true'].includes(String(song.is_generic??song.isGeneric??'').trim().toLowerCase());
  if(isGeneric&&!includeGeneric)return false;
  const team=getTeam(song),name=getName(song),no=String(song.production_number??song.productionNumber??'').trim(),id=norm(name)+'#'+no;if(!matchesStatus(song)||(excludePitchers&&window.OuenkaSongRegistrationFlags.pitcher(song))||window.OuenkaRandomSettings.excluded(song)||(favoritesOnly&&!favorites.has(window.OuenkaFavorites.key(song)))||!name||!no||japan(team)||!teams.includes(team)||(!include140&&window.OuenkaLineupTempo.tempo(song)===140)||seen.has(id))return false;seen.add(id);return true});
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}return limit==null?pool:pool.slice(0,limit)
}
$('randomMedleyStart').onclick=async()=>{
 const countInput=$('randomSongLimit');
 const mode=$('randomMode').value,minutes=Number($('randomMinutes').value),limit=mode==='time'||countInput.value===''?null:Number(countInput.value),teams=checks().filter(x=>x.checked).map(x=>x.value),include140=$('randomInclude140').checked,favoritesOnly=$('randomFavoritesOnly').checked,useStatus=$('randomUseStatus').value,excludePitchers=$('randomExcludePitchers').checked;
 const includeGeneric=$('randomIncludeGeneric').checked;
 if(mode==='time'&&(!Number.isFinite(minutes)||minutes<1)){ $('randomMedleyStatus').textContent='1分以上を指定してください。';return}if(mode!=='time'&&countInput.validity.badInput||(limit!==null&&!validLimit(limit))){$('randomMedleyStatus').textContent='曲数は1以上の整数で入力してください。空欄にすると条件に合う全曲を選びます。';countInput.focus();return}
 if(!teams.length){$('randomMedleyStatus').textContent='球団を1つ以上選んでください。';return}
 if(!songs)return;
 let selected=choose(songs,teams,null,include140,favoritesOnly,useStatus,excludePitchers,includeGeneric);const keyMode=$('randomKey').value;let chosenKey=keyMode;if(keyMode!=='all'){const counts=new Map();for(const s of selected)if(s.musical_key&&s.musical_key!=='unknown')counts.set(s.musical_key,(counts.get(s.musical_key)||0)+1);const available=[...counts.keys()];if(keyMode==='auto')chosenKey=available.sort((a,b)=>counts.get(b)-counts.get(a))[0];if(keyMode==='random')chosenKey=available[Math.floor(Math.random()*available.length)];selected=selected.filter(s=>chosenKey&&s.musical_key===chosenKey)}if(limit!==null)selected=selected.slice(0,limit);
 if(!selected.length){$('randomMedleyStatus').textContent='条件に合う応援歌がありません。抽選条件を確認してください。';return}
 if(mode==='time'){
 const start=$('randomMedleyStart');start.disabled=true;let context;try{context=new (window.AudioContext||window.webkitAudioContext)();const picked=[],parts=[];let elapsed=0;for(const song of selected){$('randomMedleyStatus').textContent='再生時間を計算中… '+picked.length+'曲';const name=getName(song),productionNumber=String(song.production_number??song.productionNumber),item={...registeredSongUrls(song,name,productionNumber),name,productionNumber};let melody,accompaniment;try{[melody,accompaniment]=await Promise.all(['melody.m4a','accompaniment.m4a'].map(f=>fetchFirstExistingAudio(context,item,f)))}catch{continue}const part={tempo:window.OuenkaLineupTempo.tempo(song),melody,accompaniment};const duration=Math.max(melody.duration,accompaniment.duration),previous=parts.at(-1),next=previous?elapsed-Math.max(previous.melody.duration,previous.accompaniment.duration)+window.OuenkaMedleyCore.getTransitionOffsetSec(previous,part)+duration:duration;if(picked.length&&Math.abs(next-minutes*60)>Math.abs(elapsed-minutes*60))break;picked.push(song);parts.push(part);elapsed=next;if(elapsed>=minutes*60)break}if(!picked.length)throw Error('音源を確認できませんでした。');selected=picked;$('randomMedleyStatus').textContent='推定 '+Math.round(elapsed/60*10)/10+'分';}catch(e){$('randomMedleyStatus').textContent=e.message;return}finally{context?.close().catch(()=>{});start.disabled=false}}
 saved={key:keyMode,mode,minutes,teams,limit,include140,favoritesOnly,useStatus,excludePitchers,includeGeneric};try{localStorage.setItem(storage,JSON.stringify(saved))}catch{}
 stopOneNineMedley();stopRowAudio();
 const rows=selected.map(song=>{const name=getName(song),productionNumber=String(song.production_number??song.productionNumber),urls=registeredSongUrls(song,name,productionNumber);return {...urls,name,productionNumber,team:getTeam(song),songId:String(song.id??''),lyrics:String(song.lyrics||''),tempo:window.OuenkaLineupTempo.tempo(song),jerseyNumber:String(song.uniform_number??song.uniformNumber??'')}});
 renderRows(rows);document.getElementById('lineupTitle').value=(keyMode==='all'?'ランダムメドレー':chosenKey+' メドレー')+'（'+rows.length+'曲）';saveDraft();updateAllInputFieldColors();dialog.close();setStatus(rows.length+'曲を一覧に追加しました。順番を入れ替えてから再生できます。','ok');
};
window.OuenkaMedleyRandom={choose};
})();
