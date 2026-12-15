(()=>{'use strict';const $=id=>document.getElementById(id),book=window.OuenkaSongbook,favs=window.OuenkaFavorites;let catalog=[],limit=50,selectedRecords=new Set();const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
const sortComparator=window.OuenkaSongListOrder?.controls($('songs').parentElement,()=>{limit=50;render()})||(()=>((a,b)=>norm(a.reading||a.name).localeCompare(norm(b.reading||b.name),'ja')));
function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node}
function paintTeam(node,team){const p=window.OuenkaTeamColors?.get(team)||['#07549a','#1392c6','#062e55'];for(const [i,k]of ['main','light','dark'].entries())node.style.setProperty('--book-team-'+k,p[i]);node.style.setProperty('--team',p[0])}
const quizKinds = [['lyrics','歌詞'], ['audio','メロディー'], ['chord','コード進行']];
let openQuizNote;
function closeQuizNote(){
 if(!openQuizNote)return;
 openQuizNote.note.hidden=true;
 openQuizNote.row.setAttribute('aria-expanded','false');
 openQuizNote=null;
}
document.addEventListener('pointerdown',event=>{
 if(openQuizNote&&!openQuizNote.wrapper.contains(event.target))closeQuizNote();
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape')closeQuizNote();
});
function quizBars(song, results) {
  const bars = el('div', undefined, 'community-bars');
  const stats = window.OuenkaStats?.get(song);
  for (const [kind, title] of quizKinds) {
    const total = stats?.[kind]?.total || 0;
    const correct = stats?.[kind]?.correct || 0;
    const rate = total ? Math.round(correct / total * 100) : 0;
    const metric = total ? rate + '%（' + correct + '/' + total + '問）' : '未回答';
    const row = el('button', undefined, 'quiz-rate-row');
    row.type = 'button';
    row.setAttribute('aria-label', title + 'の全員の正答率 ' + metric);
    const bar = el('progress');
    bar.max = 100;
    bar.value = rate;
    bar.setAttribute('aria-hidden','true');

    const result = results?.[kind];
    const mark = el('span', result === true ? '〇' : result === false ? '✕' : '—', 'quiz-mark');
    const description = result === true ? '正解' : result === false ? '不正解' : '記録なし';
    if (result !== undefined) mark.classList.add(result ? 'hit' : 'miss');
    mark.title = title + 'の直近の回答 ' + description;
    mark.setAttribute('role', 'img');
    mark.setAttribute('aria-label', mark.title);
    row.append(el('span', title, 'quiz-rate-kind'),
      el('span', total ? rate + '%' : '未回答', 'quiz-rate-value'), bar, mark);
    const wrapper = el('div', undefined, 'quiz-rate-item');
    const note = el('div', `回答数 ${total}回 ／ 正答数 ${correct}回 ／ 不正解数 ${Math.max(0,total-correct)}回`, 'quiz-count-note');
    note.hidden = true;
    note.setAttribute('role','status');
    row.setAttribute('aria-expanded','false');
    let timer, start, longPressed=false;
    const cancelHold=()=>{
      clearTimeout(timer);
      start=null;
    };
    const show=()=>{
      if(!row.isConnected)return;
      closeQuizNote();
      note.hidden=false;
      row.setAttribute('aria-expanded','true');
      openQuizNote={row,note,wrapper};
    };
    row.onpointerdown=event=>{
      if(!event.isPrimary||event.button!==0)return;
      longPressed=false;
      start={x:event.clientX,y:event.clientY};
      timer=setTimeout(()=>{
        longPressed=true;
        show();
      },480);
    };
    row.onpointermove=event=>{
      if(start&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>10)cancelHold();
    };
    row.onpointerup=row.onpointercancel=row.onpointerleave=cancelHold;
    row.oncontextmenu=event=>event.preventDefault();
    row.onclick=event=>{
      if(event.detail&&longPressed){longPressed=false;return}
      if(note.hidden)show();
      else closeQuizNote();
    };
    wrapper.append(row,note);
    bars.append(wrapper);
  }
  return bars;
}

function render(){closeQuizNote();const records=book.all(),favorites=new Set(favs.list().map(favs.key)),state=s=>book.get(s)||{},isFav=s=>favorites.has(favs.key(s));const match=(s,m)=>m==='all'||m==='heard'&&state(s).heard||m==='unheard'&&!state(s).heard||m==='favorite'&&isFav(s)||m==='quizCorrect'&&(state(s).quizCorrect||quizKinds.some(([kind])=>state(s).quizResults?.[kind]===true))||m==='quizWrong'&&quizKinds.some(([kind])=>state(s).quizResults?.[kind]===false);$('unheard').textContent=catalog.filter(s=>match(s,'unheard')).length;$('quizWrong').textContent=catalog.filter(s=>match(s,'quizWrong')).length;$('total').textContent=catalog.length;$('quizCorrect').textContent=catalog.filter(s=>state(s).quizCorrect).length;document.querySelectorAll('.summary [data-record]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.record==='all'?!selectedRecords.size:selectedRecords.has(b.dataset.record))));$('heard').textContent=catalog.filter(s=>state(s).heard).length;$('favorite').textContent=catalog.filter(isFav).length;
$('teams').replaceChildren();for(const team of [...new Set(catalog.map(s=>s.team))]){const songs=catalog.filter(s=>s.team===team),count=songs.filter(s=>[...selectedRecords].every(mode=>match(s,mode))).length,percent=Math.floor(count/songs.length*100),card=el('button',undefined,'team-card');card.type='button';paintTeam(card,team);card.dataset.team=team;const colors=window.OuenkaTeamColors;if(colors?.css&&colors?.getWidth&&colors?.ink){card.style.setProperty('background',colors.css(colors.get(team),colors.getWidth(team)),'important');card.style.setProperty('color',colors.ink(colors.get(team)),'important')}const achievement=el('small');achievement.append(el('span',String(count),'achievement-count'),document.createTextNode(' / '+songs.length+'曲 · '+percent+'%'+(count===songs.length?' 達成！':'')));card.append(el('strong',team||'球団未設定'),achievement);const bar=el('progress');bar.max=songs.length;bar.value=count;bar.setAttribute('aria-label',(team||'球団未設定')+'の達成率');card.append(bar);card.onclick=()=>{$('team').value=team;limit=50;render();$('query').scrollIntoView({block:'center',behavior:'smooth'})};$('teams').append(card)}
const terms=norm($('query').value).trim().split(/\s+/).filter(Boolean),modes=[...selectedRecords];const matches=catalog.filter(s=>(!$('team').value||s.team===$('team').value)&&terms.every(t=>norm([s.name,s.reading,s.team,s.lyrics,s.productionNumber].join(' ')).includes(t))&&modes.every(mode=>match(s,mode))&&($('useStatus').value==='all'||window.OuenkaSongRegistrationFlags.inUse(s)===($('useStatus').value==='active')));try{matches.sort(sortComparator())}catch(error){console.warn(error)};window.ouenkaHomeQueue=matches;$('status').textContent=matches.length+'曲'+(matches.length?' / '+Math.min(limit,matches.length)+'曲表示':'：該当する応援歌はありません');$('songs').replaceChildren();
for(const s of matches.slice(0,limit)){const row=el('article',undefined,'song'),info=el('div',undefined,'info');paintTeam(info,s.team);info.classList.add('team-player');const lyric=el('p',String(s.lyrics||'').replace(/<br\s*\/?\s*>/gi,' ').replace(/\\n/g,' ').replace(/\s+/g,' ').trim()||'歌詞未登録','lyric');lyric.title=lyric.textContent;info.append(el('h3',s.name),lyric,el('small',s.team+' ／ 制作番号 '+s.productionNumber));const actions=el('div',undefined,'song-actions'),play=el('button','▶','songbook-play');play.type='button';play.setAttribute('aria-label',s.name+'の応援歌を再生');play.onclick=()=>playSongData(s);const star=favs.button(s),points=el('span','★ '+(window.OuenkaStats?.get(s).favorites??'—')+' pt','favorite-points');const flags=window.OuenkaSongRegistrationFlags,inUse=flags.inUse(s),badges=el('div',undefined,'song-book-status');
badges.append(points,el('span',inUse?'使用中':'現在未使用','tag '+(inUse?'active':'ob')));
if(flags.pitcher(s))badges.append(el('span','投手','tag pitcher'));
if(['1','true'].includes(String(s.is_generic??s.isGeneric).toLowerCase()))badges.append(el('span','汎用','tag generic'));const keyMatch=/^([A-G][♯♭]?)( major| minor)$/.exec(s.musical_key??'');
const keyBadge=el('span',keyMatch?keyMatch[1]+(keyMatch[2]===' minor'?'m':''):'—','song-key-badge');
keyBadge.title=keyMatch?'キー '+s.musical_key:'キー未登録';
keyBadge.setAttribute('aria-label',keyBadge.title);
info.append(star,keyBadge,badges);actions.append(quizBars(s,state(s).quizResults));const checks=el('div',undefined,'checks');for(const [field,title] of [['heard','再生済み']]){const label=el('label'),input=el('input');input.type='checkbox';input.checked=!!state(s)[field];input.setAttribute('aria-label',s.name+'：'+title);input.onchange=()=>{try{book.set(s,field,input.checked)}catch{input.checked=!input.checked;$('status').textContent='記録を保存できませんでした。端末の空き容量などを確認してください。'}};label.append(input,document.createTextNode(title));checks.append(label)}checks.classList.add('record-line');checks.append(play);row.append(info,checks,actions);$('songs').append(row)}$('more').hidden=matches.length<=limit;}
async function load(){ $('retry').hidden=true;$('status').textContent='応援歌を読み込み中…';try{const r=await fetch('https://ouenka-base-data.ninzin5600.workers.dev/songs',{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();const data=await r.json();if(data.ok===false||!Array.isArray(data.songs))throw Error();const unique=new Map();for(const s of data.songs){const song={...s,name:String(s.player_name??s.name??'').trim(),productionNumber:String(s.production_number??s.productionNumber??1),team:String(s.team||'').trim(),reading:s.reading||s.furigana||s.kana||''};if(song.name&&song.productionNumber)unique.set(book.key(song),song)}catalog=[...unique.values()].sort((a,b)=>norm(a.reading||a.name).localeCompare(norm(b.reading||b.name),'ja')||a.name.localeCompare(b.name,'ja')||Number(a.productionNumber)-Number(b.productionNumber));$('team').replaceChildren(el('option','全球団'));$('team').firstChild.value='';for(const team of [...new Set(catalog.map(s=>s.team))]){const option=el('option',team||'球団未設定');option.value=team;$('team').append(option)}render();await window.OuenkaStats?.load();render()}catch(error){console.error('応援歌図鑑',error);$('status').textContent='登録曲を読み込めませんでした。通信状態を確認して再読み込みしてください。';$('retry').hidden=false}}
const recordButtons=[...document.querySelectorAll('.summary [data-record]')];
function applyFilters(){
 for(const button of recordButtons){
  const mode=button.dataset.record;
  button.setAttribute('aria-pressed',String(mode==='all'?!selectedRecords.size:selectedRecords.has(mode)));
 }
 limit=50;render();
}
for(const button of recordButtons)button.onclick=()=>{
 const mode=button.dataset.record;
 if(mode==='all')selectedRecords.clear();
 else if(selectedRecords.has(mode))selectedRecords.delete(mode);
 else{
  if(mode==='heard')selectedRecords.delete('unheard');
  if(mode==='unheard')selectedRecords.delete('heard');
  selectedRecords.add(mode);
 }
 applyFilters();
};
if($('clearBookSearch'))$('clearBookSearch').onclick=()=>{
 selectedRecords.clear();$('query').value='';$('team').value='';$('useStatus').value='all';applyFilters();
};
for(const id of ['query','team','useStatus'])$(id).addEventListener(id==='query'?'input':'change',applyFilters);
$('more').onclick=()=>{limit+=50;render()};$('retry').onclick=load;$('query').value=new URLSearchParams(location.search).get('name')||'';window.addEventListener('ouenka-songbook-change',render);window.addEventListener('ouenka-favorites-change',render);load();})();
