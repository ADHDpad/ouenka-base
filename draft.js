(()=>{'use strict';
const $=id=>document.getElementById(id),audio=window.OuenkaPlayAudio,flags=window.OuenkaSongRegistrationFlags,key='ouenkaDraftV1',positions=['捕手','一塁手','二塁手','三塁手','遊撃手','左翼手','中堅手','右翼手','指名打者'],slots=Array.from({length:9},(_,i)=>(i+1)+'番');const pitcherSlots=['先発','中継ぎ','抑え'];
const rosterLabels=game=>game.pitchersEnabled?[...slots,...pitcherSlots]:slots;
let catalog=[],game=null,selected=-1,token=0;
const status=t=>$('draftStatus').textContent=t,identity=s=>s.name.normalize('NFKC').replace(/\s/g,''),shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a},persist=()=>{try{localStorage.setItem(key,JSON.stringify(game));return true}catch{status('途中経過を保存できません。保存容量を確認してください。');return false}};
function valid(g){return g&&Array.isArray(g.roster)&&g.roster.length===rosterLabels(g).length&&g.roster.every(s=>s===null||(s&&typeof s.name==='string'&&typeof s.position==='string'))&&Array.isArray(g.choices)&&g.choices.length<=10&&g.choices.every(s=>typeof s.name==='string')&&Number.isInteger(g.skips)&&g.skips>=0&&g.skips<=3}
try{
 const saved=JSON.parse(localStorage.getItem(key)||'null');
 if(saved&&!saved.pitchersEnabled&&Array.isArray(saved.roster)){saved.roster=saved.roster.slice(0,slots.length);delete saved.addPitcher;delete saved.conditions}
 if(valid(saved))game=saved;
}catch{}
function complete(){return !!game&&game.roster.every(Boolean)}
function eligible(song,config){return (config.teams?config.teams.includes(song.team):(!config.team||song.team===config.team))&&(!config.activeOnly||song.isActive)}
function stop(){token++;audio.stop()}
function draw(){selected=-1;const started=!!game,done=started&&complete();$('draftSetup').hidden=started||!document.body.dataset.soloMode;$('draftModePicker').hidden=started||!!document.body.dataset.soloMode;$('draftGame').hidden=!started||done;$('draftRoster').hidden=!started;$('draftResult').hidden=!done;$('draftRestart').hidden=!started;$('draftAssign').hidden=true;if(!started)return;const count=game.roster.slice(0,slots.length).filter(Boolean).length;const pitchers=game.roster.slice(slots.length).filter(Boolean).length;$('draftProgress').textContent='野手 '+count+' / 9'+(game.pitchersEnabled?' ／ 投手 '+pitchers+' / 3':'');$('draftSkip').textContent='スキップ（残り'+(3-game.skips)+'回）';$('draftSkip').disabled=game.skips>=3;$('draftTitle').value=game.title||'応援歌ドラフト スタメン';$('draftSlots').replaceChildren(...game.roster.map((song,i)=>{const li=document.createElement('li'),b=document.createElement('b'),span=document.createElement('span');b.textContent=rosterLabels(game)[i];span.textContent=song?(song.pitcher?'投':song.position.slice(0,1))+' '+song.name:'未指名';li.classList.toggle('filled',!!song);li.append(b,span);if(song){const play=document.createElement('button');play.textContent='▶';play.setAttribute('aria-label',song.name+'を聴く');play.onclick=()=>hear(song);li.append(play)}return li}));$('draftChoices').replaceChildren(...game.choices.map((song,i)=>{const box=document.createElement('div');box.className='draft-card';const palette=window.OuenkaTeamColors.get(song.team);box.style.setProperty('--team',palette[0]);box.style.setProperty('--draft-main',palette[0]);box.style.setProperty('--draft-light',palette[1]);box.style.setProperty('--draft-dark',palette[2]);const name=document.createElement('strong'),meta=document.createElement('small'),lyric=document.createElement('p'),pick=document.createElement('button'),play=document.createElement('button');name.textContent=song.name;meta.textContent=(song.pitcher?'投手 ／ ':'')+song.team+' ／ 制作番号 '+song.productionNumber;lyric.textContent=song.lyrics||'歌詞未登録';pick.textContent='この曲を選択';pick.onclick=()=>choose(i);play.textContent='▶ 聴く';play.className='secondary';play.onclick=()=>hear(song);box.append(name,meta,lyric,pick,play);return box}));if(done)status('スタメン完成！1-9画面で再生できます。')}
function groupPeople(pool) {
 const groups=new Map();
 for(const song of pool){
  const person=identity(song);
  if(!groups.has(person))groups.set(person,[]);
  groups.get(person).push(song);
 }
 return [...groups.values()].map(songs=>shuffle(songs)[0]);
}
function availableSlots(song) {
 return rosterLabels(game).flatMap((label,index)=>
  !game.roster[index] && song.pitcher===(index>=slots.length)?[index]:[]);
}
function deal(){
 const used=new Set(game.roster.filter(Boolean).map(identity));
 const pool=catalog.filter(song=>eligible(song,game)&&!used.has(identity(song))&&availableSlots(song).length);
 const prior=new Set(game.choices.map(identity));
 const pitcherPool=groupPeople(pool.filter(song=>song.pitcher));
 const freshPitchers=pitcherPool.filter(song=>!prior.has(identity(song)));
 const pitcher=shuffle(freshPitchers.length?freshPitchers:pitcherPool)[0];
 const fielders=groupPeople(pool.filter(song=>!song.pitcher&&(!pitcher||identity(song)!==identity(pitcher))));
 const count=(game.choiceCount||4)-(pitcher?1:0);
 const fresh=fielders.filter(song=>!prior.has(identity(song)));
 game.choices=shuffle(fresh.length>=count?fresh:fielders).slice(0,count);
 if(pitcher)game.choices.push(pitcher);
 persist();
 draw();
 if(!game.choices.length)status('未指名の候補が足りません。対象球団を広げてやり直してください。');
}
function choose(i){
 selected=i;
 const song=game.choices[i];
 [...$('draftChoices').children].forEach((el,n)=>el.classList.toggle('selected',n===i));
 $('draftAssign').hidden=false;
 $('draftOrder').replaceChildren(...availableSlots(song).map(index=>new Option(rosterLabels(game)[index],String(index))));
 updatePositions();
}
function updatePositions(event){
 const previous=event?$('draftPosition').value:null;
 const song=game?.choices[selected];
 if(!song)return;
 const used=new Set(game.roster.filter(Boolean).map(s=>s.position));
 const options=song.pitcher?[rosterLabels(game)[Number($('draftOrder').value)]]:positions.filter(p=>!used.has(p));
 $('draftPosition').replaceChildren(...options.map(p=>new Option(song.pitcher?p:p.slice(0,1),p)));
 if(options.includes(previous))$('draftPosition').value=previous;
}
$('draftOrder').onchange=updatePositions;
async function hear(song){stop();const t=token;status(song.name+'：音源を検索中…');try{const result=await audio.play(song,{onStop:()=>{},onEnded:()=>{if(t===token)status('聴き終わりました。')}});if(t===token&&result)status('再生中：'+song.name)}catch(e){if(t===token)status('音源を読み込めませんでした。もう一度お試しください。')}}
async function load(){
 try{
  const response=await fetch('https://ouenka-base-data.ninzin5600.workers.dev/songs',{cache:'no-store',signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error();
  const data=await response.json();
  if(!Array.isArray(data.songs))throw Error();
  catalog=data.songs.filter(song=>!['1','true'].includes(String(song.is_generic??song.isGeneric??'').trim().toLowerCase()))
   .map(song=>({name:String(song.player_name||song.name||''),team:String(song.team||''),productionNumber:String(song.production_number||song.productionNumber||1),
    tempo:song.tempo,measures:song.measures??song.bars,usage_years:song.usage_years,lyrics:String(song.lyrics||''),jerseyNumber:String(song.uniform_number??song.uniformNumber??''),isActive:flags.inUse(song),pitcher:flags.pitcher(song)})).filter(song=>song.name);
  window.OuenkaTeamMulti.init('draft',[...new Set(catalog.map(song=>song.team).filter(Boolean))].sort());
  $('draftStart').disabled=false;
  $('draftRetry').hidden=true;
  if(game){
   const songKey=song=>JSON.stringify([identity(song),String(song.productionNumber)]);
   const allowed=new Map(catalog.filter(song=>eligible(song,game)).map(song=>[songKey(song),song]));
   const revalidate=song=>song?allowed.get(songKey(song)):null;
   game.roster=game.roster.map((song,index)=>{
    const registered=revalidate(song);
    const pitcherSlot=index>=slots.length;
    return registered&&registered.pitcher===pitcherSlot&&(pitcherSlot?song.position===rosterLabels(game)[index]:positions.includes(song.position))?{...registered,position:song.position}:null;
   });
   game.choices=game.choices.map(revalidate).filter(Boolean);
   if(complete()||(!game.pitchersEnabled&&game.choices.length===(game.choiceCount||4)&&game.choices.every(song=>!song.pitcher))){persist();draw()}
   else deal();
  }else status('球団と対象を選んでドラフトを始めよう。');
 }catch{
  $('draftStart').disabled=true;
  if(game)$('draftSetup').hidden=false;
  $('draftRetry').hidden=false;
  status('応援歌を読み込めませんでした。再試行してください。');
 }
}
$('draftSoloMode').onclick=()=>{document.body.dataset.soloMode='1';draw()};$('draftBackModes').onclick=()=>{delete document.body.dataset.soloMode;draw()};$('draftRetry').onclick=load;$('draftStart').onclick=()=>{
 const teams=window.OuenkaTeamMulti.get('draft'),team='',activeOnly=$('draftActive').value==='active';
 const pitchersEnabled=$('draftPitchers').value==='on';
 const config={team,teams,activeOnly,pitchersEnabled};
 if(teams&&!teams.length){status('球団を1つ以上選んでください。');return}
 const pool=catalog.filter(song=>eligible(song,config));
 const pitchers=groupPeople(pool.filter(song=>song.pitcher));
 const fielders=groupPeople(pool.filter(song=>!song.pitcher));
 const choiceCount=Number($('draftChoiceCount').value);
 if(pitchersEnabled&&pitchers.length<pitcherSlots.length){status('投手候補が3人必要です。対象球団や使用状況を広げてください。');return}
 if(fielders.length<slots.length+(pitchersEnabled?0:choiceCount-1)){status('野手候補が足りません。球団・対象を広げてください。');return}
 const uniquePeople=new Set([...fielders,...pitchers].map(identity));
 if(pitchersEnabled&&uniquePeople.size<slots.length+pitcherSlots.length){status('野手と投手を合わせて12人必要です。対象球団を広げてください。');return}
 game={version:1,...config,choiceCount,roster:Array(rosterLabels(config).length).fill(null),skips:0,choices:[],title:'応援歌ドラフト スタメン'};
 deal();
};
$('draftConfirm').onclick=()=>{
 if(selected<0||!game)return;
 const song=game.choices[selected],index=Number($('draftOrder').value);
 if(!song||!availableSlots(song).includes(index))return;
 const position=song.pitcher?rosterLabels(game)[index]:$('draftPosition').value;
 if(!song.pitcher&&(!positions.includes(position)||game.roster.some(row=>row?.position===position)))return;
 const used=new Set([...game.roster.filter(Boolean),song].map(identity));
 const remaining=catalog.filter(row=>eligible(row,game)&&!used.has(identity(row)));
 const fielders=new Set(remaining.filter(row=>!row.pitcher).map(identity));
 const pitchers=new Set(remaining.filter(row=>row.pitcher).map(identity));
 const fieldersNeeded=availableSlots({pitcher:false}).length-Number(!song.pitcher);
 const pitchersNeeded=availableSlots({pitcher:true}).length-Number(song.pitcher);
 const totalPeople=new Set([...fielders,...pitchers]).size;
 if(fielders.size<fieldersNeeded||pitchers.size<pitchersNeeded||totalPeople<fieldersNeeded+pitchersNeeded){
  status('この選手を指名すると残りの枠を埋められません。別の候補を選んでください。');
  return;
 }
 stop();
 game.roster[index]={...song,position};
 game.choices=[];
 if(complete()){persist();draw()}else deal();
};
$('draftSkip').onclick=()=>{if(!game||game.skips>=3)return;stop();game.skips++;deal()};$('draftStop').onclick=()=>{stop();status('停止しました。')};$('draftRestart').onclick=()=>{if(game&&!complete()&&!confirm('編集中のドラフトをやり直しますか？'))return;stop();game=null;persist();draw();status('新しいドラフトを始められます。')};$('draftTitle').oninput=()=>{game.title=$('draftTitle').value;persist()};
$('draftSave').onclick=()=>{if(!complete())return;try{sessionStorage.setItem('ouenkaDraftTransferV1',JSON.stringify({title:game.title||'応援歌ドラフト スタメン',rows:game.roster.map(song=>song.pitcher?{...song,position:'投手'}:song),year:'',team:''}));stop();window.OuenkaNavigation.href='./1-9.html?from=draft'}catch(e){status('1-9へ引き継げませんでした。')}};window.addEventListener('pagehide',stop);load().then(()=>{if(!game)draw()});
})();
