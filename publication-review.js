(()=>{'use strict';const $=id=>document.getElementById(id),api='https://ouenka-base-data.ninzin5600.workers.dev',labels=['テンポ設定確認','汎用登録設定確認','投手登録設定確認','個人再生確認','メドレー再生確認'];let drafts=[],catalog=[],order=[],ctx=null,source=null,epoch=0,busy=false;const status=t=>$('status').textContent=t;const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};function button(text,fn){const b=el('button',text);b.type='button';b.onclick=fn;return b}async function json(url,opt){const r=await (opt?.method==='POST'?OuenkaCreatorPassword.fetch(url,opt):fetch(url,opt)),d=await r.json();if(!r.ok||d.ok===false)throw Error(d.error||'通信エラー');return d}
let medleyBuffer = null;
let playbackOffset = 0;
let startedAt = 0;
let progressFrame = 0;
const seek = $('medleySeek');
const pause = $('medleyPause');

function timeLabel(seconds){
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

function position(){
  return Math.min(medleyBuffer.duration, playbackOffset + (source ? ctx.currentTime - startedAt : 0));
}

function showProgress(seconds){
  seek.value = seconds;
  seek.setAttribute('aria-valuetext', timeLabel(seconds) + ' / ' + timeLabel(medleyBuffer.duration));
  $('medleyTime').textContent = seek.getAttribute('aria-valuetext');
}

function tick(){
  showProgress(position());
  progressFrame = requestAnimationFrame(tick);
}

function stopSource(){
  cancelAnimationFrame(progressFrame);
  if(!source) return;
  source.onended = null;
  source.stop();
  source.disconnect();
  source = null;
}

function finish(){
  stop();
  status('再生完了。確認できた項目にチェックしてください。');
}

function startBuffer(buffer, offset){
  const next = ctx.createBufferSource();
  next.buffer = buffer;
  next.connect(ctx.destination);
  next.onended = () => {
    if(source === next) finish();
  };
  startedAt = ctx.currentTime;
  next.start(0, offset);
  source = next;
  if(medleyBuffer) tick();
}

pause.onclick = () => {
  if(!medleyBuffer) return;
  if(source){
    playbackOffset = position();
    stopSource();
    showProgress(playbackOffset);
    pause.textContent = '再開';
  }else if(playbackOffset >= medleyBuffer.duration){
    finish();
  }else{
    startBuffer(medleyBuffer, playbackOffset);
    pause.textContent = '一時停止';
  }
};

seek.oninput = () => {
  if(!medleyBuffer) return;
  cancelAnimationFrame(progressFrame);
  showProgress(Number(seek.value));
};

seek.onchange = () => {
  if(!medleyBuffer) return;
  const playing = Boolean(source);
  playbackOffset = Number(seek.value);
  stopSource();
  if(playing && playbackOffset >= medleyBuffer.duration){
    finish();
  }else if(playing){
    startBuffer(medleyBuffer, playbackOffset);
  }
};

// Individual review playback uses the actual local files, not the medley mixer.
const player = $('reviewPlayer'), individualAudio = $('reviewPlayerAudio');
const individualTracks = [
  ['audio.m4a','再生用音源'],
  ['melody.m4a','メロディー'],
  ['accompaniment.m4a','伴奏']
];
let individualKey = null, individualFile = '', individualUrl = '', individualEpoch = 0;
let individualLoop = false;
const individualSeek = $('reviewPlayerSeek');
const individualToggle = $('reviewPlayerToggle');
const individualMessage = text => $('reviewPlayerMessage').textContent = text;
const currentIndividual = () => drafts.find(draft => draft.key === individualKey);
function updateIndividualButtons(){
  const index = drafts.findIndex(draft => draft.key === individualKey);
  $('reviewPlayerPrev').disabled = index < 0;
  $('reviewPlayerNext').disabled = index < 0 || index >= drafts.length - 1;
  const playing = !individualAudio.paused && !individualAudio.ended;
  individualToggle.setAttribute('aria-label', playing ? '一時停止' : '再生');
  individualToggle.firstElementChild.textContent = playing ? 'Ⅱ' : '▶';
  individualToggle.lastElementChild.textContent = playing ? '一時停止' : '再生';
  $('reviewPlayerLoop').setAttribute('aria-pressed', String(individualLoop));
  $('reviewPlayerLoop').lastElementChild.textContent = individualLoop ? 'ループ中' : 'ループ';
  document.querySelectorAll('#list .review-card').forEach(card => {
    card.classList.toggle('is-playing', card.dataset.draftKey === individualKey);
  });
}
function updateIndividualProgress(){
  const duration = Number.isFinite(individualAudio.duration) ? individualAudio.duration : 0;
  const current = Number.isFinite(individualAudio.currentTime) ? individualAudio.currentTime : 0;
  individualSeek.disabled = !duration;
  individualSeek.max = duration;
  individualSeek.value = Math.min(duration,current);
  $('reviewPlayerTime').textContent = timeLabel(current) + ' / ' + timeLabel(duration);
}
function releaseIndividualUrl(){
  individualEpoch++;
  individualAudio.pause();
  individualAudio.removeAttribute('src');
  individualAudio.load();
  if(individualUrl) URL.revokeObjectURL(individualUrl);
  individualUrl = '';
}
function closeIndividual(){
  if(!individualKey && !individualUrl) return;
  individualKey = null;
  individualFile = '';
  releaseIndividualUrl();
  player.hidden = true;
  document.body.classList.remove('review-player-open');
  individualMessage('');
  updateIndividualButtons();
  updateIndividualProgress();
}
function stopIndividual(){
  individualEpoch++;
  individualAudio.pause();
  try{individualAudio.currentTime = 0;}catch{}
  updateIndividualProgress();
  updateIndividualButtons();
  individualMessage('停止しました');
}
function resumeIndividual(){
  if(!individualUrl) return;
  const token = ++individualEpoch;
  if(individualAudio.ended){try{individualAudio.currentTime = 0;}catch{}}
  individualMessage('');
  const result = individualAudio.play();
  result?.catch(error => {
    if(token!==individualEpoch || error.name==='AbortError') return;
    individualMessage('音源を再生できません。再生ボタンを押すか、編集画面で音源を確認してください。');
    updateIndividualButtons();
  });
}
function loadIndividual(draft, requestedFile = 'audio.m4a', autoplay = true){
  if(!draft) return;
  stop(); // Stop (and cancel) any medley before opening a solo track.
  const available = individualTracks.filter(([filename]) => draft.files?.[filename]);
  const chosen = available.find(([filename]) => filename === requestedFile) || available[0];
  if(!chosen){closeIndividual();status('再生できる音源が登録されていません：'+draft.meta.player_name);return;}
  releaseIndividualUrl();
  individualKey = draft.key;
  individualFile = chosen[0];
  $('reviewPlayerName').textContent = draft.meta.player_name;
  $('reviewPlayerTeam').textContent = [draft.meta.team, '制作番号 '+(draft.meta.production_number ?? '—')].filter(Boolean).join(' ／ ');
  $('reviewPlayerTrack').replaceChildren(...individualTracks.map(([filename,label]) => {
    const option = new Option(label,filename);
    option.disabled = !draft.files[filename];
    return option;
  }));
  $('reviewPlayerTrack').value = individualFile;
  individualUrl = URL.createObjectURL(draft.files[individualFile]);
  individualAudio.src = individualUrl;
  individualAudio.loop = individualLoop;
  player.hidden = false;
  document.body.classList.add('review-player-open');
  individualMessage('');
  updateIndividualProgress();
  updateIndividualButtons();
  if(autoplay)resumeIndividual();
}
function moveIndividual(delta){
  const i = drafts.findIndex(draft => draft.key===individualKey);
  if(i<0)return;
  if(delta<0 && (individualAudio.currentTime>3 || i===0)){
    try{individualAudio.currentTime=0;}catch{}
    resumeIndividual();
    return;
  }
  const next = drafts[i+delta];
  if(next)loadIndividual(next,individualFile,true);
}
$('reviewPlayerPrev').onclick = () => moveIndividual(-1);
$('reviewPlayerNext').onclick = () => moveIndividual(1);
$('reviewPlayerClose').onclick = closeIndividual;
$('reviewPlayerStop').onclick = stopIndividual;
individualToggle.onclick = () => {
  if(individualAudio.paused || individualAudio.ended)resumeIndividual();
  else {individualEpoch++;individualAudio.pause();updateIndividualButtons();}
};
$('reviewPlayerTrack').onchange = () => {
  const playing = !individualAudio.paused && !individualAudio.ended;
  loadIndividual(currentIndividual(),$('reviewPlayerTrack').value,playing);
};
$('reviewPlayerLoop').onclick = () => {
  individualLoop = !individualLoop;
  individualAudio.loop = individualLoop;
  updateIndividualButtons();
};
individualSeek.oninput = () => {
  if(!individualSeek.disabled)try{individualAudio.currentTime=Number(individualSeek.value);}catch{}
};
for(const event of ['loadedmetadata','durationchange','timeupdate','seeked','emptied']){
  individualAudio.addEventListener(event,updateIndividualProgress);
}
for(const event of ['play','playing','pause','ended']){
  individualAudio.addEventListener(event,updateIndividualButtons);
}
individualAudio.addEventListener('error',() => {
  if(individualUrl) individualMessage('音源を読み込めません。編集画面でファイルを確認してください。');
});
if(window.ResizeObserver) new ResizeObserver(() => {
  if(!player.hidden)document.body.style.setProperty('--review-player-height',player.offsetHeight+'px');
}).observe(player);

function addAllDrafts(){
  const added = new Set(order.map(entry => entry.draftKey));
  const missing = drafts.filter(draft => !added.has(draft.key));
  order.push(...missing.map(item));
  renderOrder();
}
function stop(){
  epoch++;
  stopSource();
  if(ctx) ctx.close().catch(()=>{});
  ctx = null;
  medleyBuffer = null;
  playbackOffset = 0;
  seek.disabled = true;
  seek.value = 0;
  seek.removeAttribute('aria-valuetext');
  pause.disabled = true;
  pause.textContent = '一時停止';
  $('medleyTime').textContent = '0:00 / 0:00';
}
async function play(items, isMedley = false){
if(!items.length)return status('曲を選択してください。');closeIndividual();stop();const token=epoch;try{ctx=new (window.AudioContext||window.webkitAudioContext)();const c=ctx;await c.resume();status('音源読み込み中…');const result=await OuenkaMedleyCore.build(c,items,{load:async(item,file,optional)=>{let bytes;if(item.files){const blob=item.files[file];if(!blob){if(optional)return null;throw Error(file+' がありません')}bytes=await blob.arrayBuffer()}else{const u=OuenkaMedleyCore.registeredAudioUrls(item);const base=u.melodyUrl.replace(/melody\.m4a$/,'');const r=await fetch(base+file);if(!r.ok){if(optional)return null;throw Error(file+' 読み込み失敗')}bytes=await r.arrayBuffer()}return c.decodeAudioData(bytes)},cancelled:()=>{if(token!==epoch)throw Error('停止')}});if(token!==epoch)return;if(isMedley){
  medleyBuffer = result.buffer;
  seek.max = medleyBuffer.duration;
  seek.disabled = false;
  pause.disabled = false;
}
startBuffer(result.buffer, 0);
status('再生中：'+items.map(x=>x.player_name).join(' → '))}catch(e){if(token===epoch){stop();status(e.message)}}}const item=d=>({...d.meta,files:d.files,draftKey:d.key});function renderOrder(){const added=new Set(order.map(entry=>entry.draftKey));$('addAllDrafts').disabled=!drafts.some(draft=>!added.has(draft.key));const box=$('order');box.replaceChildren();order.forEach((x,i)=>{const row=el('div');row.append(el('span',`${i+1}. ${x.player_name} `),button('↑',()=>{if(i){[order[i-1],order[i]]=[order[i],order[i-1]];renderOrder()}}),button('削除',()=>{order.splice(i,1);renderOrder()}));box.append(row)});if(!order.length)box.textContent='曲を追加してください。'}async function save(d){await OuenkaReview.put(d)}const audit=window.OuenkaRegistrationAudit;
function numberConflict(d){
  if(!audit.assigned(d)||audit.number(d.meta)===null)return false;
  return drafts.some(other=>other.key!==d.key&&audit.assigned(other)&&audit.name(other.meta)===audit.name(d.meta)&&audit.number(other.meta)===audit.number(d.meta));
}
async function assignedNumbers(selected){
  const nextByName=new Map();
  for(const draft of selected){
    const name=audit.name(draft.meta);
    if(!nextByName.has(name)){
      const next=await json(api+'/songs/next-number?name='+encodeURIComponent(name)+'&_='+Date.now(),{cache:'no-store'});
      nextByName.set(name,Number(next.next_production_number));
    }
  }
  return audit.allocateNumbers(drafts,selected,nextByName);
}
async function zip(d){
  if(busy||!d.checks.every(Boolean))return;
  if(!audit.hasZip(d)){status("GarageBand元データZIPを追加してください（必須）。");return;}
  busy=true;render();
  try{
    const number=(await assignedNumbers([d])).get(d.key);
    const updated={...d,meta:{...d.meta,production_number:number},zipReady:true,zipNumberAssigned:true};
    delete updated.zipBatch;
    const z=new JSZip(),folder=z.folder(safeFolderName(updated.meta.player_name)).folder(String(number));
    for(const [name,blob] of Object.entries(updated.files))if(blob)folder.file(name,blob);
    const blob=await z.generateAsync({type:'blob'});
    await save(updated);Object.assign(d,updated);
    const url=URL.createObjectURL(blob),a=el('a');a.href=url;
    a.download=updated.meta.player_name+'_'+number+'_PC保存用.zip';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
    status('制作番号 '+number+' のZIPを作成しました。GitHubに配置・Pushしてください。');
  }catch(error){status('ZIP作成に失敗しました：'+error.message);}
  finally{busy=false;render();}
}
async function attachDraftZip(d,file){
  if(busy||!file)return;
  if(!OuenkaCreatorPassword.unlocked()){status('作成者認証の有効期限が切れました。画面を更新してください。');return;}
  if(audit.hasZip(d)&&!confirm(d.meta.player_name+' のGarageBand ZIPを差し替えますか？'))return;
  busy=true;render();status('GarageBand ZIPを確認しています…');
  try{
    await audit.validateZip(file,window.JSZip);
    const updated=await OuenkaReview.attachGarageBand(d.key,file);
    drafts=drafts.map(item=>item.key===d.key?updated:item);
    order=order.map(entry=>entry.draftKey===updated.key?item(updated):entry);
    status(updated.meta.player_name+' に元データZIPを添付しました。確認チェックと再生音源は維持しています。PC保存用ZIPは再作成してください。');
  }catch(error){status('ZIP添付に失敗しました：'+error.message);}
  finally{busy=false;render();renderOrder();}
}
async function publish(d,batch=false,nextNumbers=new Map()){if((busy&&!batch)||!d.checks.every(Boolean)||!d.zipReady||numberConflict(d))return;if(!audit.hasZip(d)){if(batch)throw Error("GarageBand元データZIPが未添付です。");status("GarageBand元データZIPを追加してください（必須）。");return;}if(!batch&&!confirm('GitHubへの音源配置・Pushが完了しましたか？'))return;if(!batch){busy=true;render();}try{const name=d.meta.player_name;
const expected=Number(d.meta.production_number);
if(!nextNumbers.has(name)){
  const next=await json(api+'/songs/next-number?name='+encodeURIComponent(name)+'&_='+Date.now(),{cache:'no-store'});
  nextNumbers.set(name, Number(next.next_production_number));
}
if(nextNumbers.get(name)!==expected){
  throw Error('現在の次の制作番号は '+nextNumbers.get(name)+' です。ZIPの内容を確認してください。');
}const u=OuenkaMedleyCore.registeredAudioUrls(d.meta);const base=u.melodyUrl.replace(/melody\.m4a$/,'');for(const f of Object.keys(d.files).filter(f=>d.files[f]&&f.endsWith('.m4a'))){const r=await fetch(base+f,{method:'HEAD',cache:'no-store'});if(!r.ok)throw Error('公開音源が確認できません：'+f)}if(await audit.probeZip(d.meta)!=='attached')throw Error('GarageBand ZIPの公開を確認できません。GitHubへの配置・Pushを確認してください。');let detectedKey=null;let analysisContext;try{analysisContext=new (window.AudioContext||window.webkitAudioContext)();const detection=await OuenkaKeys.analyze(d.meta,analysisContext);if(detection.key!=='unknown')detectedKey=detection.key;}catch(error){console.warn('終音キー判定',error);}finally{if(analysisContext)await analysisContext.close().catch(()=>{});}const result=await json(api+'/songs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d.meta)});if(Number(result.production_number)!==expected){
  await OuenkaReview.remove(d.key);
  drafts=drafts.filter(x=>x.key!==d.key);
  renderOrder();
  throw Error('公開サーバーが制作番号 '+result.production_number+' で登録しました。音源フォルダを確認してください。');
}
nextNumbers.set(name, expected+1);
let keySaved=false;if(detectedKey&&Number.isSafeInteger(result.id)){try{const updated=await json(api+'/songs/keys',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:[{id:result.id,key:detectedKey,previous:''}]})});keySaved=updated.saved?.includes(result.id);}catch(error){console.warn('キー保存',error);}}
await OuenkaReview.remove(d.key);drafts=drafts.filter(x=>x.key!==d.key);renderOrder();status('公開登録完了：'+d.meta.player_name+' 制作番号 '+result.production_number+(keySaved?' ／ 終音キー '+window.OuenkaKeyFilter.label(detectedKey):' ／ キー未登録（キー設定で再確認）')+(result.production_number!==d.meta.production_number?'（制作番号が変わりました。音源フォルダを修正してください）':''));return {keySaved};}catch(e){status(e.message);if(batch)throw e}finally{if(!batch){busy=false;render()}}}
async function removeDraft(d){
  if(busy || !confirm(d.meta.player_name + ' の未公開データを削除しますか？')) return;
  busy = true;
  render();
  try {
    await OuenkaReview.remove(d.key);
    drafts = drafts.filter(draft => draft.key !== d.key);
    order = order.filter(entry => entry.draftKey !== d.key);
    renderOrder();
    status(d.meta.player_name + ' をチェックリストから削除しました。');
  } catch (error) {
    status('削除に失敗しました：' + error.message);
  } finally {
    busy = false;
    render();
  }
}
const draftEditChoices = {
  team: [
    '阪神タイガース', '横浜DeNAベイスターズ', '読売ジャイアンツ',
    '中日ドラゴンズ', '広島東洋カープ', '東京ヤクルトスワローズ',
    '福岡ソフトバンクホークス', '北海道日本ハムファイターズ',
    'オリックス・バファローズ', '東北楽天ゴールデンイーグルス',
    '埼玉西武ライオンズ', '千葉ロッテマリーンズ'
  ].map(team => [team, team]),
  player_type: [['使用中', '現在使用'], ['未使用', '未使用']],
  tempo: [['170 BPM', '170'], ['140 BPM', '140']]
};

const draftAudioTracks = [
  ['audio.m4a', '個人再生用'],
  ['melody.m4a', '本編・メロディー'],
  ['accompaniment.m4a', '本編・伴奏'],
  ['intro_melody.m4a', '前奏付き・メロディー', true],
  ['intro_accompaniment.m4a', '前奏付き・伴奏', true],
  ['special_audio.m4a', '特別版', true]
];

async function validateDraftAudio(file, title, context) {
  const bytes = await file.arrayBuffer();
  const header = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength));
  if (header.length < 12 || String.fromCharCode(...header.subarray(4, 8)) !== 'ftyp') {
    throw Error(title + 'にはM4A音源を指定してください。');
  }
  try {
    const audio = await context.decodeAudioData(bytes);
    if (audio.duration > 0) return;
  } catch {}
  throw Error(title + 'の音源を読み込めません。ファイルを選び直してください。');
}

function editDraft(draft) {
  if (busy) return;
  const dialog = el('dialog');
  dialog.className = 'review-editor';
  dialog.setAttribute('aria-labelledby', 'reviewEditorTitle');
  const form = el('form');
  const header = el('header');
  const heading = el('h2', '応援歌の編集');
  heading.id = 'reviewEditorTitle';
  header.append(heading, el('p', [draft.meta.player_name, draft.meta.team].filter(Boolean).join(' ／ ')));
  const body = el('div');
  body.className = 'review-editor-body';
  const fields = {};
  const files = {...draft.files};
  const urls = new Set();

  function group(title, className) {
    const section = el('fieldset');
    section.className = className;
    section.append(el('legend', title));
    body.append(section);
    return section;
  }

  function addField(section, key, label, type = 'text') {
    const wrapper = el('label', label);
    const choices = draftEditChoices[key];
    const field = el(choices ? 'select' : key === 'lyrics' ? 'textarea' : 'input');
    const value = String(draft.meta[key] ?? '');
    if (choices) {
      field.required = true;
      field.append(new Option('選択してください', ''));
      field.options[0].disabled = true;
      for (const [text, option] of choices) field.append(new Option(text, option));
      if (key === 'team' && value && !choices.some(([, option]) => option === value)) {
        field.append(new Option(value, value));
      }
      field.value = key === 'tempo' && value === '150' ? '140' : value;
      if (field.selectedIndex < 0) field.value = '';
    } else if (key === 'lyrics') {
      field.rows = 5;
      field.value = value;
    } else {
      field.type = type;
      if (type === 'checkbox') field.checked = ['1','true'].includes(value);
      else field.value = value;
      field.required = ['player_name', 'reading'].includes(key);
      if (type === 'number') {
        field.min = '0';
        field.max = '128';
        field.step = '1';
      }
      if (key === 'uniform_number') field.inputMode = 'numeric';
    }
    fields[key] = field;
    wrapper.append(field);
    section.append(wrapper);
  }

  const identity = group('選手・球団', 'review-editor-fields');
  addField(identity, 'player_name', '選手名');
  addField(identity, 'reading', 'フリガナ');
  addField(identity, 'team', '球団');
  addField(identity, 'uniform_number', '背番号');
  const settings = group('応援歌の設定', 'review-editor-fields');
  addField(settings, 'player_type', '使用状況');
  addField(settings, 'tempo', 'テンポ');
  addField(settings, 'intro_bars', '前奏の終了小節', 'number');
  const flags = group('分類・再生対象', 'review-editor-flags');
  addField(flags, 'is_generic', '汎用応援歌', 'checkbox');
  addField(flags, 'is_pitcher_song', '投手応援歌', 'checkbox');
  addField(flags, 'is_chance_theme', 'チャンステーマ', 'checkbox');
  addField(flags, 'is_other_theme', 'その他テーマ', 'checkbox');
  addField(flags, 'random_excluded', 'ランダム再生対象外', 'checkbox');
  addField(group('歌詞', 'review-editor-lyrics'), 'lyrics', '登録歌詞');

  const audio = group('音源の試聴・差し替え', 'review-editor-audio');
  audio.append(el('p', 'M4Aを選ぶと、この画面で差し替え後の音源を試聴できます。'));
  const grid = el('div');
  grid.className = 'review-audio-grid';
  audio.append(grid);
  const previews = new Set();

  for (const [filename, title, optional] of draftAudioTracks) {
    const card = el('section');
    card.className = 'review-audio-track';
    const state = el('p');
    state.setAttribute('aria-live', 'polite');
    const preview = el('audio');
    preview.controls = true;
    preview.preload = 'none';
    preview.setAttribute('aria-label', title + 'を試聴');
    previews.add(preview);
    preview.onplay = () => {
      closeIndividual();
      stop();
      for (const other of previews) if (other !== preview) other.pause();
    };
    const picker = el('input');
    picker.type = 'file';
    picker.accept = '.m4a,audio/mp4,audio/x-m4a';
    picker.setAttribute('aria-label', title + 'のM4Aを選択');
    const revert = button('元に戻す', () => {
      if (draft.files[filename]) files[filename] = draft.files[filename];
      else delete files[filename];
      picker.value = '';
      refresh();
    });
    revert.className = 'secondary';
    const remove = optional ? button('音源を外す', () => {
      delete files[filename];
      picker.value = '';
      refresh();
    }) : null;
    if (remove) remove.className = 'secondary';
    let url = '';
    function refresh() {
      preview.pause();
      if (url) { URL.revokeObjectURL(url); urls.delete(url); }
      const file = files[filename], changed = file !== draft.files[filename];
      url = file ? URL.createObjectURL(file) : '';
      if (url) {
        urls.add(url);
        preview.src = url;
      } else preview.removeAttribute('src');
      preview.load();
      preview.hidden = !file;
      revert.hidden = !changed;
      if (remove) remove.hidden = !file;
      state.textContent = file
        ? (changed ? '差し替え予定 ／ ' + (file.name || filename) : '登録済み ／ ' + filename)
        : (draft.files[filename] ? '取り外し予定' : '未登録');
    }
    picker.onchange = () => {
      if (!picker.files[0]) return;
      files[filename] = picker.files[0];
      refresh();
    };
    card.append(el('h3', title), state, preview, picker, revert);
    if (remove) card.append(remove);
    grid.append(card);
    refresh();
  }

  const footer = el('footer');
  const feedback = el('p');
  feedback.setAttribute('role', 'status');
  feedback.hidden = true;
  const ok = el('button', '変更を保存');
  ok.type = 'submit';
  const cancel = button('キャンセル', () => dialog.close());
  cancel.className = 'secondary';
  footer.append(feedback, cancel, ok);
  form.append(header, body, footer);
  dialog.append(form);
  document.body.append(dialog);
  dialog.addEventListener('cancel', event => { if (ok.disabled) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    for (const preview of previews) preview.pause();
    for (const url of urls) URL.revokeObjectURL(url);
    dialog.remove();
  });
  form.onsubmit = async event => {
    event.preventDefault();
    if (ok.disabled || !form.reportValidity()) return;
    const meta = {...draft.meta};
    for (const [key, field] of Object.entries(fields)) {
      meta[key] = field.type === 'checkbox' ? field.checked
        : ['tempo', 'intro_bars'].includes(key) ? Number(field.value)
        : key === 'uniform_number' ? field.value.trim() || null
        : field.value.trim();
    }
    const updated = {...draft, meta, files:{...files}, checks:draft.checks.map(() => false), zipNumberAssigned:meta.player_name===draft.meta.player_name&&audit.assigned(draft), zipReady:false};
    delete updated.zipBatch;
    ok.disabled = cancel.disabled = body.inert = true;
    feedback.hidden = false;
    feedback.textContent = '変更を確認しています…';
    let context;
    try {
      for (const [filename, title] of draftAudioTracks) {
        const file = updated.files[filename];
        if (!file || file === draft.files[filename]) continue;
        context ||= new (window.AudioContext || window.webkitAudioContext)();
        await validateDraftAudio(file, title, context);
      }
      await save(updated);
      if (individualKey === draft.key) closeIndividual();
      if (order.some(entry => entry.draftKey === draft.key) || source) stop();
      drafts = drafts.map(item => item.key === draft.key ? updated : item);
      order = order.map(entry => entry.draftKey === draft.key ? item(updated) : entry);
      dialog.close();
      render();
      renderOrder();
      status('変更を保存しました。確認チェックを付け直してから、新しいZIPを作成してください。');
    } catch (error) {
      feedback.textContent = error.message || '変更を保存できませんでした。';
    } finally {
      context?.close().catch(() => {});
      ok.disabled = cancel.disabled = body.inert = false;
    }
  };
  dialog.showModal();
}
function render() {
  const box = $('list');
  box.replaceChildren();
  const ready = drafts.filter(draft => draft.checks.every(Boolean));
  const zipEligible=ready.filter(audit.hasZip);
  const publishCount = batchPublishCandidates().length;
  const counts = [['未公開',drafts.length],['確認済み',ready.length],['公開準備済み',publishCount],['元ZIP添付あり',drafts.filter(audit.hasZip).length],['元ZIP未添付',drafts.filter(d=>!audit.hasZip(d)).length]];
  $('summary').replaceChildren(...counts.map(([label,count]) => {
    const metric = el('div');
    metric.append(el('dt',label),el('dd',count+'曲'));
    return metric;
  }));
  $('batchZip').disabled = busy || !zipEligible.length;
  $('batchZip').textContent='確認済み・元ZIPありの一括ZIP作成（'+zipEligible.length+'曲）';
  $('batchPublish').disabled = busy || !publishCount;
  $('batchPublish').textContent = publishCount ? '一括公開（'+publishCount+'曲）' : '一括公開';
  if (!drafts.length) box.append(el('p','未公開の応援歌はありません。'));

  for (const draft of drafts) {
    const meta = draft.meta;
    const completed = draft.checks.filter(Boolean).length;
    const allChecked = draft.checks.every(Boolean);
    const card = el('article');
    card.className = 'review-card';
    card.dataset.draftKey = draft.key;
    const identity = el('div');
    identity.className = 'review-identity';
    const colors = window.OuenkaTeamColors;
    if(colors){
      const palette = colors.get(meta.team);
      const ink = colors.ink(palette);
      identity.style.setProperty('--review-team-fill',colors.css(palette,colors.getWidth(meta.team)));
      identity.style.setProperty('--review-team-ink',ink);
      identity.style.setProperty('--review-team-shadow',ink === '#fff' ? '0 1px 2px #0007' : 'none');
    }
    const heading = el('div');
    heading.className = 'review-card-heading';
    const teamName = el('span',meta.team || '球団未設定');
    teamName.className = 'review-team-name';
    heading.append(el('h3',meta.player_name),teamName);
    const pitcher = window.OuenkaSongRegistrationFlags.pitcher(meta);
    if(pitcher){
      const pitcherBadge = el('span','投手');
      pitcherBadge.className = 'tag pitcher';
      heading.append(pitcherBadge);
    }
    const badge = el('span',allChecked && draft.zipReady && audit.hasZip(draft) ? 'PC用ZIP作成済み' : allChecked ? '確認済み' : '確認 '+completed+'／'+labels.length);
    badge.className = 'review-badge';
    badge.dataset.ready = String(allChecked);
    heading.append(badge);
    const info = el('p',[
      '制作番号 '+(audit.number(meta)??'未設定')+(audit.assigned(draft)?'（確定）':'（仮）'),
      'フリガナ '+(meta.reading || '未登録'),
      '背番号 '+(meta.uniform_number ?? '未登録'),
      meta.player_type === '現在使用' ? '使用中' : '未使用',
      meta.tempo+' BPM',
      '汎用 '+(meta.is_generic ? 'あり' : 'なし'),
      pitcher ? '' : '投手 なし'
    ].filter(Boolean).join(' ｜ '));
    info.className = 'review-identity-info';
    identity.append(heading,info);

    const actions = el('div');
    actions.className = 'actions song-actions';
    actions.append(button('編集',()=>editDraft(draft)),button('個人再生',()=>loadIndividual(draft)),
      button('メドレーに追加',()=>{order.push(item(draft));renderOrder()}));

    const zipBox=el('div');zipBox.className='review-zip-attachment';
    const zipInfo=el('div');zipInfo.className='review-zip-info';
    const zipBadge=el('strong',audit.hasZip(draft)?'✓ 元ZIP添付あり':'！ 元ZIP未添付（必須）');
    zipBadge.className='review-zip-badge';zipBadge.dataset.attached=String(audit.hasZip(draft));
    zipInfo.append(zipBadge,el('small',audit.hasZip(draft)?(draft.garagebandSourceName||'garageband.zip'):'GarageBand元データ'));
    const picker=el('input');picker.type='file';picker.accept='.zip,application/zip,application/x-zip-compressed';picker.hidden=true;
    picker.setAttribute('aria-label',meta.player_name+' のGarageBand ZIP');
    picker.onchange=()=>attachDraftZip(draft,picker.files[0]);
    const attach=button(audit.hasZip(draft)?'ZIPを差し替え':'ZIPを追加',()=>picker.click());attach.disabled=busy;
    zipBox.append(zipInfo,attach,picker);
    if(numberConflict(draft)){const warning=el('p','制作番号がほかの未公開曲と重複しています。ZIPを再作成してください。');warning.className='review-number-warning';zipBox.append(warning);}

    const checks = el('fieldset');
    checks.className = 'review-checks';
    checks.append(el('legend','公開前の確認'));
    for (const [i,text] of labels.entries()) {
      const label = el('label');
      const input = el('input');
      input.type = 'checkbox';
      input.checked = draft.checks[i];
      input.disabled = busy;
      input.onchange = async () => {
        draft.checks[i] = input.checked;
        try { await save(draft); render(); }
        catch (error) { status(error.message); }
      };
      label.append(input,el('span',text));
      checks.append(label);
    }

    const footer = el('div');
    footer.className = 'actions review-footer';
    const download = button('PC保存用ZIP作成',async()=>{try{await zip(draft)}catch(error){status(error.message)}});
    const publishOne = button('この曲だけ公開',()=>publish(draft));
    const remove = button('削除',()=>removeDraft(draft));
    remove.className = 'review-delete';
    remove.setAttribute('aria-label',meta.player_name+'をチェックリストから削除');
    download.disabled = busy || !allChecked || !audit.hasZip(draft);
    publishOne.disabled = busy || !draft.zipReady || !allChecked || !audit.hasZip(draft) || numberConflict(draft);
    remove.disabled = busy;
    footer.append(download,publishOne,remove);
    card.append(identity,actions,zipBox,checks,footer);
    box.append(card);
  }
  if(individualKey && !currentIndividual())closeIndividual();
  else if(individualKey)updateIndividualButtons();
}
$('gate').querySelector('form').onsubmit=async e=>{e.preventDefault();const input=e.target.querySelector('input');if(input.disabled)return;input.disabled=true;try{if(!OuenkaCreatorPassword.unlocked()){ $('error').textContent='認証中…';await OuenkaCreatorPassword.login(input.value);input.value='';}drafts=(await OuenkaReview.all()).sort((a,b)=>a.createdAt-b.createdAt);$('gate').hidden=true;$('content').hidden=false;render();renderOrder();const target=new URLSearchParams(location.search).get('draft');if(target)requestAnimationFrame(()=>[...document.querySelectorAll('#list .review-card')].find(card=>card.dataset.draftKey===target)?.scrollIntoView({block:'start'}))}catch(e){$('error').textContent=e.message}finally{input.disabled=false}};if(OuenkaCreatorPassword.unlocked())$('gate').querySelector('form').onsubmit({preventDefault(){},target:$('gate').querySelector('form')});function safeFolderName(name){
  return name.replace(/[\\/:*?"<>|]/g,'_');
}

$('batchZip').onclick = async () => {
  if(busy) return;
  const selected = drafts.filter(draft => draft.checks.every(Boolean) && audit.hasZip(draft));
  if(!selected.length) return;
  busy = true;
  render();
  try {
    const zip = new JSZip();
    const numbers=await assignedNumbers(selected);
    const prepared = [];
    const batch = Date.now();
    for(const draft of selected){
      const number=numbers.get(draft.key);
      const folder=zip.folder(safeFolderName(draft.meta.player_name)).folder(String(number));
      for(const [filename,file] of Object.entries(draft.files))if(file)folder.file(filename,file);
      prepared.push({...draft,meta:{...draft.meta,production_number:number},zipReady:true,zipNumberAssigned:true,zipBatch:batch});
    }
    const blob = await zip.generateAsync({type:'blob'});
    await OuenkaReview.putAll(prepared);
    prepared.forEach((draft,index) => Object.assign(selected[index], draft));
    const url = URL.createObjectURL(blob);
    const link = el('a');
    link.href = url;
    link.download = '応援歌_一括公開用.zip';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
    status(prepared.length + '曲のZIPを作成しました。GitHubに配置・Pushしたら「一括公開」を押してください。');
  }catch(error){
    status('一括ZIP作成に失敗しました：' + error.message);
  }finally{
    busy = false;
    render();
  }
};

function batchPublishCandidates(){
  return drafts.filter(draft => draft.zipReady && draft.checks.every(Boolean) && audit.hasZip(draft) && !numberConflict(draft))
    .sort((a,b) => a.meta.player_name.localeCompare(b.meta.player_name, 'ja') ||
      a.meta.production_number - b.meta.production_number);
}

$('batchPublish').onclick = async () => {
  if(busy) return;
  const selected = batchPublishCandidates();
  if(!selected.length || !confirm(selected.length + '曲の音源をGitHubに配置・Pushしましたか？')) return;
  busy = true;
  render();
  let count = 0;
  const errors = [],keyPending=[];
  const blockedNames = new Set();
  const nextNumbers = new Map();
  try {
    for(const draft of selected){
      const name = draft.meta.player_name;
      const label = name + '（制作番号 ' + draft.meta.production_number + '）';
      if(blockedNames.has(name)){
        errors.push(label + '：同じ選手の先の制作番号が未公開です。');
        continue;
      }
      try {
        status('公開中 ' + (count + errors.length + 1) + ' / ' + selected.length + '曲：' + label);
        const result=await publish(draft, true, nextNumbers);
        if(!result?.keySaved)keyPending.push(label);
        count++;
      }catch(error){
        blockedNames.add(name);
        errors.push(label + '：' + error.message);
      }
    }
    status('公開完了：' + count + ' / ' + selected.length + '曲' +
      (keyPending.length?'\n終音キー未登録（キー設定で再確認）：\n'+keyPending.join('\n'):'')+
      (errors.length ? '\n未公開のまま：\n' + errors.join('\n') : ''));
  }finally{
    busy = false;
    render();
  }
};
$('addAllDrafts').onclick=addAllDrafts;$('medley').onclick=()=>play([...order],true);$('stop').onclick=()=>{stop();status('停止しました')};$('loadCatalog').onclick=async()=>{try{catalog=(await json(api+'/songs',{cache:'no-store'})).songs;$('catalog').replaceChildren(new Option('曲を選択',''),...catalog.map((s,i)=>new Option(s.player_name+' #'+s.production_number,String(i))))}catch(e){status(e.message)}};$('addCatalog').onclick=()=>{if($('catalog').value==='')return;const s=catalog[Number($('catalog').value)];if(s){order.push(s);renderOrder()}};window.addEventListener('pagehide',()=>{closeIndividual();stop()})})();
