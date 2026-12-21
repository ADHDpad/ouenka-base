(()=>{'use strict';
const button=document.getElementById('randomSelectButton'),storage='ouenkaMedleyRandomV1';
button.textContent='ランダム再生';
const dialog=document.createElement('dialog');dialog.id='randomMedleyDialog';
dialog.setAttribute('aria-labelledby','randomMedleyTitle');
dialog.innerHTML=`
 <form method="dialog" class="random-heading">
  <button type="button" id="randomSettingsBack" hidden aria-label="戻る">‹</button>
  <h2 id="randomMedleyTitle">メドレーのランダム再生</h2>
  <button value="cancel" aria-label="閉じる">✕</button>
 </form>
 <div class="random-options" id="randomMain">
  <fieldset>
   <legend>再生条件</legend>
   <div class="random-counts">
    <label>使用状況<select id="randomUseStatus"><option value="all">全曲</option><option value="active">使用中のみ</option><option value="ob">現在未使用のみ</option></select></label>
    <label>指定方法<select id="randomMode"><option value="count">曲数</option><option value="time">時間（分）</option></select></label><label id="randomMinutesLabel" hidden>分数<input id="randomMinutes" type="number" min="1" step="1" value="10"></label><label id="randomCountLabel">曲数<input id="randomSongLimit" type="number" min="1" step="1" inputmode="numeric" placeholder="空欄なら全曲" aria-controls="randomCountPresets"></label>
    <div id="randomCountPresets" class="random-count-presets" role="group" aria-label="曲数の候補" hidden></div>
   </div>
  </fieldset>
  <button type="button" class="random-detail-tile random-detail-launch" id="randomDetailOpen"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M18.4 5.6l-2.1 2.1m-8.6 8.6-2.1 2.1"/></svg><span>詳細設定<small id="randomDetailSummary"></small></span><span class="random-tile-value" aria-hidden="true">›</span></button>
  <p class="random-note">日本代表は対象外です。現在のメドレーを抽選結果で入れ替えます。</p>
 </div>
 <div class="random-options" id="randomDetail" hidden>
  <div class="random-detail-list">
    <button type="button" class="random-detail-tile" data-random-option="favoriteOnly" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2-4.6-4.4 6.3-.9Z"/></svg><span>お気に入りのみ</span><span class="random-tile-value" aria-hidden="true">○</span></button>
    <button type="button" class="random-detail-tile" data-random-option="teams"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M5 5c5 3 5 11 0 14M19 5c-5 3-5 11 0 14"/></svg><span>球団指定</span><span class="random-tile-value" aria-hidden="true">›</span></button>
    <button type="button" class="random-detail-tile" data-random-option="keys"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/></svg><span>キー指定</span><span class="random-tile-value" aria-hidden="true">›</span></button>
    <button type="button" class="random-detail-tile" data-random-option="onePerTeam" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h3M11 6h9M4 12h3M11 12h9M4 18h3M11 18h9"/></svg><span>各球団1曲ずつ再生</span><span class="random-tile-value" aria-hidden="true">○</span></button>
    <button type="button" class="random-detail-tile" data-random-option="pitcherExclude" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M6 7c4 2 4 8 0 10M18 7c-4 2-4 8 0 10M9 10l1 1m4 2 1 1"/></svg><span>投手応援歌省く</span><span class="random-tile-value" aria-hidden="true">○</span></button>
    <button type="button" class="random-detail-tile" data-random-option="pitcherOnly" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M6 7c4 2 4 8 0 10M18 7c-4 2-4 8 0 10M9 10l1 1m4 2 1 1"/></svg><span>投手応援歌のみ</span><span class="random-tile-value" aria-hidden="true">○</span></button>
    <button type="button" class="random-detail-tile" data-random-option="genericExclude" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 9h6M9 12h6M9 15h4"/></svg><span>汎用省く</span><span class="random-tile-value" aria-hidden="true">○</span></button>
    <button type="button" class="random-detail-tile" data-random-option="genericOnly" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 9h6M9 12h6M9 15h4"/></svg><span>汎用のみ</span><span class="random-tile-value" aria-hidden="true">○</span></button>
    <button type="button" class="random-detail-tile" data-random-option="exclude140" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 20h12L15 4H9L4 20h4M12 16l4-10"/><circle cx="12" cy="16" r="1"/></svg><span>テンポ140除く</span><span class="random-tile-value" aria-hidden="true">○</span></button>
    <button type="button" class="random-detail-tile" data-random-option="wrongOnly" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></svg><span>クイズで不正解のみ</span><span class="random-tile-value" aria-hidden="true">○</span></button>
    <button type="button" class="random-detail-tile" data-random-option="favoriteExclude" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2-4.6-4.4 6.3-.9Z"/></svg><span>お気に入り除く</span><span class="random-tile-value" aria-hidden="true">○</span></button>
  </div>
 </div>
 <div class="random-options" id="randomTeamsPage" hidden>
  <fieldset>
   <legend>対象球団</legend>
   <label class="random-check"><input id="randomTeamsAll" type="checkbox">全球団をチェック</label>
   <div class="random-leagues"><label><input type="checkbox" id="randomCentral">セ・リーグのみ</label><label><input type="checkbox" id="randomPacific">パ・リーグのみ</label></div><div id="randomTeamChecks"></div>
  </fieldset>
 </div>
 <div class="random-options" id="randomKeysPage" hidden>
  <fieldset>
   <legend>対象キー</legend>
   <p class="random-note">現在の抽出条件に合う候補曲数（曲数・時間・各球団1曲の上限適用前）</p>
   <div class="random-key-actions"><button type="button" id="randomKeyAll">全選択</button><button type="button" id="randomKeyNone">全解除</button></div>
   <div id="randomKeyChecks"></div>
  </fieldset>
 </div>
 <div class="random-actions" id="randomMainActions">
  <p id="randomMedleyStatus" role="status" aria-live="polite"></p>
  <button type="button" id="randomMedleyStart" disabled>抽選して一覧に追加</button>
 </div>
 <div class="random-actions" id="randomDetailActions" hidden><button type="button" id="randomDetailsDone">完了</button></div>`;
document.body.append(dialog);
const $=id=>document.getElementById(id),japan=team=>/日本代表|侍ジャパン|samurai\s*japan/i.test(String(team).normalize('NFKC'));
let songs=null,saved=null,page='main',drawing=false;
try{saved=JSON.parse(localStorage.getItem(storage)||'null')}catch{}
const policy=window.OuenkaRandomMedleyPolicy;
const options=policy.migrate(saved);
const validLimit=limit=>Number.isSafeInteger(limit)&&limit>0;
$('randomSongLimit').value=validLimit(saved?.limit)?saved.limit:'';
$('randomUseStatus').value=['active','ob'].includes(saved?.useStatus)?saved.useStatus:'all';
$('randomMode').value=saved?.mode==='time'?'time':'count';$('randomMinutes').value=saved?.minutes||10;
const countInput=$('randomSongLimit'),countPresets=$('randomCountPresets');
let restoringCountFocus=false,presetFallback=null;
function cancelPresetFallback(){if(presetFallback!==null){clearTimeout(presetFallback);presetFallback=null}}
const presetButtons=Array.from({length:10},(_,index)=>{
 const count=(index+1)*10,preset=document.createElement('button');
 preset.type='button';preset.dataset.count=String(count);preset.textContent=count+'曲';
 // Do not let a touch transfer focus away from Safari's number field.
 // A native input/change event can otherwise hide the picker before click.
 let press=null;
 preset.addEventListener('pointerdown',event=>{
  if(event.isPrimary===false||event.button!==0)return;
  event.preventDefault();cancelPresetFallback();
  press={id:event.pointerId,x:event.clientX,y:event.clientY};
 });
 preset.addEventListener('pointercancel',()=>{press=null;cancelPresetFallback()});
 preset.addEventListener('pointerup',event=>{
  const down=press;press=null;
  if(!down||down.id!==event.pointerId||Math.hypot(event.clientX-down.x,event.clientY-down.y)>12)return;
  if(countPresets.hidden||page!=='main'||$('randomMode').value!=='count')return;
  // Let the native click complete while the button is still in place. On
  // touch browsers where it is swallowed, complete the selection shortly after.
  cancelPresetFallback();presetFallback=setTimeout(()=>{presetFallback=null;if(!countPresets.hidden&&page==='main'&&$('randomMode').value==='count')selectCount(count,false)},120);
 });
 // Keyboard activation, assistive technology and browsers without pointer events.
 preset.onclick=event=>{
  cancelPresetFallback();
  if(!countPresets.hidden&&page==='main'&&$('randomMode').value==='count')selectCount(count,event?.detail===0);
 };
 return preset;
});
countPresets.replaceChildren(...presetButtons);
function updateSelectedPreset(){
 for(const preset of presetButtons)preset.dataset.selected=String(preset.dataset.count===countInput.value);
}
function selectCount(count,keyboard){
 // Commit any native edit before replacing the value with the chosen preset.
 if(!keyboard)countInput.blur();
 countInput.value=String(count);
 updateSelectedPreset();persist();closeCountPresets();
 if(keyboard){restoringCountFocus=true;countInput.focus();restoringCountFocus=false;}
}
function openCountPresets(){
 if(restoringCountFocus||page!=='main'||$('randomMode').value==='time')return;
 updateSelectedPreset();countPresets.hidden=false;
}
function closeCountPresets(){cancelPresetFallback();countPresets.hidden=true}
countInput.addEventListener('focus',openCountPresets);
countInput.addEventListener('click',openCountPresets);
// Keep candidates visible through typing and the native keyboard's focus changes.
countInput.addEventListener('input',updateSelectedPreset);
countInput.addEventListener('change',()=>{updateSelectedPreset();persist()});
countInput.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!countPresets.hidden){event.preventDefault();event.stopPropagation();closeCountPresets();}
});
// Close on a completed outside click, never during pointerdown/focusin:
// removing the grid early shifts other controls and can swallow a tap.
dialog.addEventListener('click',event=>{
 if(event.target!==countInput&&!countPresets.contains(event.target)&&!$('randomCountLabel').contains(event.target))closeCountPresets();
});
function syncMode(){const time=$('randomMode').value==='time';$('randomMinutesLabel').hidden=!time;$('randomCountLabel').hidden=time;closeCountPresets()}
$('randomMode').onchange=syncMode;syncMode();
const tiles=[...dialog.querySelectorAll('[data-random-option]')];
const toggleMap={pitcherExclude:['pitcherMode','exclude'],pitcherOnly:['pitcherMode','only'],genericExclude:['genericMode','exclude'],genericOnly:['genericMode','only'],favoriteExclude:['favoriteMode','exclude'],favoriteOnly:['favoriteMode','only']};
function syncTiles(){
 const checked=checks(),chosen=checked.filter(x=>x.checked).length;
 let n=0;
 for(const tile of tiles){
  const key=tile.dataset.randomOption,value=tile.querySelector('.random-tile-value');
  if(key==='teams'){tile.disabled=!songs;const all=checked.length>0&&chosen===checked.length;value.textContent=checked.length?(all?'全球団':chosen+'球団')+' ›':'›';if(checked.length&&!all)n++;continue;}
  if(key==='keys'){tile.disabled=!songs;value.textContent=options.keys===null?'全キー ›':options.keys.length+'件 ›';if(options.keys!==null)n++;continue;}
  const pair=toggleMap[key],on=pair?options[pair[0]]===pair[1]:!!options[key];
  tile.setAttribute('aria-pressed',String(on));value.textContent=on?'✓':'○';if(on)n++;
 }
 $('randomDetailSummary').textContent=n?n+'件の条件を設定':'条件を指定';
}
function showPage(next){
 closeCountPresets();page=next;
 for(const [key,id] of [['main','randomMain'],['detail','randomDetail'],['teams','randomTeamsPage'],['keys','randomKeysPage']]){
  $(id).hidden=key!==next;if(key===next)$(id).scrollTop=0;
 }
 $('randomMainActions').hidden=next!=='main';$('randomDetailActions').hidden=next==='main';
 $('randomSettingsBack').hidden=next==='main';
 $('randomMedleyTitle').textContent={main:'メドレーのランダム再生',detail:'詳細設定',teams:'球団指定',keys:'キー指定'}[next];
 $('randomDetailsDone').textContent=next==='detail'?'完了':'選択を確定';
 syncTiles();
}
function goBack(){showPage(page==='detail'?'main':'detail')}
$('randomDetailOpen').onclick=()=>{if(!drawing)showPage('detail')};
$('randomSettingsBack').onclick=goBack;$('randomDetailsDone').onclick=goBack;
for(const tile of tiles)tile.onclick=()=>{
 const key=tile.dataset.randomOption;
 if(key==='teams'||key==='keys'){if(key==='keys'&&songs)keyOptions();showPage(key);return;}
 const pair=toggleMap[key];if(pair)options[pair[0]]=options[pair[0]]===pair[1]?'all':pair[1];
 else options[key]=!options[key];
 syncTiles();persist();
};
function keyChecks(){return [...$('randomKeyChecks').querySelectorAll('input')]}
function syncKeys(){
 const all=keyChecks(),selected=all.filter(x=>x.checked).map(x=>x.value);
 options.keys=all.length&&selected.length===all.length?null:selected;
 syncTiles();persist();
}
function keyOptions(){
 const counts=policy.countByKey(songs,{...options,teams:checks().filter(x=>x.checked).map(x=>x.value),useStatus:$('randomUseStatus').value},selectionDependencies());
 const keys=[...new Set(songs.map(policy.keyOf))].sort((a,b)=>a==='unknown'?1:b==='unknown'?-1:a.localeCompare(b,'ja'));
 const elements=keys.map(key=>{const label=document.createElement('label');label.className='random-check';const input=document.createElement('input');input.type='checkbox';input.value=key;input.checked=options.keys===null||options.keys.includes(key);input.onchange=syncKeys;const name=key==='unknown'?'未登録・未確定':window.OuenkaKeyFilter.label(key);label.append(input,document.createTextNode(name+'（'+(counts.get(key)||0)+'曲）'));return label;});
 $('randomKeyChecks').replaceChildren(...elements);
}
$('randomKeyAll').onclick=()=>{keyChecks().forEach(x=>x.checked=true);syncKeys()};
$('randomKeyNone').onclick=()=>{keyChecks().forEach(x=>x.checked=false);syncKeys()};
function persist(){
 const count=Number($('randomSongLimit').value),minutes=Number($('randomMinutes').value);
 saved={...saved,...options,mode:$('randomMode').value,minutes:Number.isFinite(minutes)&&minutes>=1?minutes:10,
  limit:$('randomSongLimit').value!==''&&validLimit(count)?count:null,useStatus:$('randomUseStatus').value,
  ...(songs?{teams:checks().filter(x=>x.checked).map(x=>x.value)}:{}),
  include140:!options.exclude140,favoritesOnly:options.favoriteMode==='only',excludePitchers:options.pitcherMode==='exclude',includeGeneric:options.genericMode!=='exclude'};
 try{localStorage.setItem(storage,JSON.stringify(saved))}catch{}
}
function checks(){return [...$('randomTeamChecks').querySelectorAll('input')]}
const league=t=>/ソフトバンク|日本ハム|オリックス|楽天|西武|ロッテ/.test(t)&&!/ブルーウェーブ/.test(t)?"Pacific":/ジャイアンツ|タイガース|DeNA|カープ|スワローズ|ドラゴンズ/.test(t)?"Central":"Other";
for(const l of ["Central","Pacific"])$("random"+l).onchange=()=>{const on=$("random"+l).checked;for(const x of checks())x.checked=on&&league(x.value)===l;sync();persist()};
function sync(){const items=checks(),n=items.filter(x=>x.checked).length;$('randomTeamsAll').checked=!!items.length&&n===items.length;$('randomTeamsAll').indeterminate=n>0&&n<items.length;for(const l of ['Central','Pacific'])$('random'+l).checked=n===6&&items.filter(x=>x.checked).every(x=>league(x.value)===l);syncTiles()}
function teamOptions(){
 const order=window.OUENKA_TEAM_ORDER?.get()||[...document.querySelectorAll('#teamSelect option')].map(x=>x.value).filter(Boolean);
 const teams=[...new Set([...order,...songs.map(getTeam)].filter(t=>t&&!japan(t)))];
 const make=team=>{const label=document.createElement('label');label.className='random-check';const input=document.createElement('input');input.type='checkbox';input.value=team;input.checked=saved&&Array.isArray(saved.teams)?saved.teams.includes(team):true;input.onchange=()=>{sync();persist()};label.append(input,document.createTextNode(team));return label};const columns=['Central','Pacific'].map(l=>{const div=document.createElement('div');div.append(...teams.filter(t=>league(t)===l).map(make));return div});$('randomTeamChecks').replaceChildren(...columns,...teams.filter(t=>league(t)==='Other').map(make));sync();
}
async function load(){
 $('randomMedleyStart').disabled=true;$('randomMedleyStatus').textContent='球団・応援歌を読み込んでいます…';
 try{const response=await fetch(DATA_API+'/songs',{cache:'no-store',signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('応援歌一覧を読み込めませんでした。');const data=await response.json();if(!Array.isArray(data.songs))throw Error('応援歌一覧を確認できませんでした。');songs=data.songs;teamOptions();keyOptions();syncTiles();$('randomMedleyStatus').textContent='';$('randomMedleyStart').disabled=false}catch(error){songs=null;syncTiles();$('randomMedleyStatus').textContent='応援歌一覧を読み込めませんでした。閉じて開き直すと再試行できます。'}
}
$('randomTeamsAll').onchange=()=>{for(const input of checks())input.checked=$('randomTeamsAll').checked;sync();persist()};
button.addEventListener('click',()=>{showPage('main');dialog.showModal();if(!songs)load()});
dialog.addEventListener('close',()=>{persist();showPage('main')});
dialog.addEventListener('cancel',event=>{if(page!=='main'){event.preventDefault();goBack()}});
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
function selectionDependencies(){
 const fav=window.OuenkaFavorites,book=window.OuenkaSongbook;
 const favorites=new Set(fav.list().map(fav.key));
 const records=book?.all()||{};
 const current=song=>window.OuenkaStats?.currentSong?.(song)||song;
 return {
  team:getTeam,name:getName,norm,japan,excluded:s=>window.OuenkaRandomSettings.excluded(s),
  inUse:s=>window.OuenkaSongRegistrationFlags.inUse(s),pitcher:s=>window.OuenkaSongRegistrationFlags.pitcher(s),
  tempo:s=>window.OuenkaLineupTempo.tempo(s),favorite:s=>favorites.has(fav.key(current(s))),
  wrong:s=>['lyrics','audio','chord','blank'].some(kind=>records[book?.key(current(s))]?.quizResults?.[kind]===false)
 };
}
function choose(source,teams,limit,include140,favoritesOnly=false,useStatus='all',excludePitchers=false,includeGeneric=false){
 const detail=typeof include140==='object'?include140:policy.migrate({include140,favoritesOnly,excludePitchers,includeGeneric});
 const conditions={...detail,teams,limit,useStatus:typeof include140==='object'?detail.useStatus:useStatus};
 return policy.choose(source,conditions,selectionDependencies());
}
$('randomMedleyStart').onclick=async()=>{
 const countInput=$('randomSongLimit');
 const mode=$('randomMode').value,minutes=Number($('randomMinutes').value),limit=mode==='time'||countInput.value===''?null:Number(countInput.value),teams=checks().filter(x=>x.checked).map(x=>x.value),useStatus=$('randomUseStatus').value;
 if(mode==='time'&&(!Number.isFinite(minutes)||minutes<1)){ $('randomMedleyStatus').textContent='1分以上を指定してください。';return}if(mode!=='time'&&countInput.validity.badInput||(limit!==null&&!validLimit(limit))){$('randomMedleyStatus').textContent='曲数は1以上の整数で入力してください。空欄にすると条件に合う全曲を選びます。';countInput.focus();return}
 if(!teams.length){$('randomMedleyStatus').textContent='球団を1つ以上選んでください。';return}
 if(!songs||drawing)return;
 if(options.keys!==null&&!options.keys.length){$('randomMedleyStatus').textContent='キーを1つ以上選んでください。';return;}
 let selected=choose(songs,teams,limit,{...options,useStatus});
 if(!selected.length){$('randomMedleyStatus').textContent='条件に合う応援歌がありません。抽選条件を確認してください。';return}
 if(mode==='time'){
 const start=$('randomMedleyStart');start.disabled=true;drawing=true;$('randomDetailOpen').disabled=true;let context;try{context=new (window.AudioContext||window.webkitAudioContext)();const picked=[],parts=[];let elapsed=0;for(const song of selected){$('randomMedleyStatus').textContent='再生時間を計算中… '+picked.length+'曲';const name=getName(song),productionNumber=String(song.production_number??song.productionNumber),item={...registeredSongUrls(song,name,productionNumber),name,productionNumber};let melody,accompaniment;try{[melody,accompaniment]=await Promise.all(['melody.m4a','accompaniment.m4a'].map(f=>fetchFirstExistingAudio(context,item,f)))}catch{continue}const part={tempo:window.OuenkaLineupTempo.tempo(song),melody,accompaniment};const duration=Math.max(melody.duration,accompaniment.duration),previous=parts.at(-1),next=previous?elapsed-Math.max(previous.melody.duration,previous.accompaniment.duration)+window.OuenkaMedleyCore.getTransitionOffsetSec(previous,part)+duration:duration;if(picked.length&&Math.abs(next-minutes*60)>Math.abs(elapsed-minutes*60))break;picked.push(song);parts.push(part);elapsed=next;if(elapsed>=minutes*60)break}if(!picked.length)throw Error('音源を確認できませんでした。');selected=picked;$('randomMedleyStatus').textContent='推定 '+Math.round(elapsed/60*10)/10+'分';}catch(e){$('randomMedleyStatus').textContent='音源を確認できませんでした。';return}finally{context?.close().catch(()=>{});start.disabled=false;drawing=false;$('randomDetailOpen').disabled=false}}
 persist();
 stopOneNineMedley();stopRowAudio();
 const rows=selected.map(song=>{const name=getName(song),productionNumber=String(song.production_number??song.productionNumber),urls=registeredSongUrls(song,name,productionNumber);return {...urls,name,productionNumber,team:getTeam(song),songId:String(song.id??''),lyrics:String(song.lyrics||''),tempo:window.OuenkaLineupTempo.tempo(song),jerseyNumber:String(song.uniform_number??song.uniformNumber??'')}});
 renderRows(rows);document.getElementById('lineupTitle').value='ランダムメドレー'+'（'+rows.length+'曲）';saveDraft();updateAllInputFieldColors();dialog.close();setStatus(rows.length+'曲を一覧に追加しました。順番を入れ替えてから再生できます。','ok');
};
showPage('main');
window.OuenkaMedleyRandom={choose};
})();
