(()=>{'use strict';
 const $=id=>document.getElementById(id),api='https://ouenka-base-data.ninzin5600.workers.dev/quiz/rooms',audio=window.OuenkaPlayAudio;
 const key=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[\s・･]/g,''),shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 let catalog=null,catalogLoading=null,session=null,current=null,busy=false,polling=false,seq=0,applied=0,lastQuestion='',audioEpoch=0,leaving=false,hearing=false,played=null;
 let practice=null,buzzStartedAt=null,buzzLocalElapsed=null;
 const BUZZ_LIMIT=7200000,formatBuzz=ms=>Number.isFinite(ms)?(ms/1000).toFixed(3)+' 秒':'—';
 const meOf=data=>data?.members?.find(m=>m.id===data.me);
 const buzzClockKey='ouenka_quiz_buzz_clock_v1';
 function clockId(data){return data.code+':'+data.expires+':'+data.at;}
 function saveBuzzClock(){if(!current?.settings?.buzz||practice)return;try{sessionStorage.setItem(buzzClockKey,JSON.stringify({id:clockId(current),start:buzzStartedAt===null?null:performance.timeOrigin+buzzStartedAt,elapsed:buzzLocalElapsed}));}catch{}}
 function restoreBuzzClock(data){buzzStartedAt=null;buzzLocalElapsed=null;if(practice||!data.settings?.buzz||data.stage!=='question')return;try{const saved=JSON.parse(sessionStorage.getItem(buzzClockKey)||'null');if(saved?.id===clockId(data)){if(Number.isFinite(saved.start))buzzStartedAt=saved.start-performance.timeOrigin;if(Number.isInteger(saved.elapsed))buzzLocalElapsed=saved.elapsed;}}catch{}}
 // Keep the player's hint level scoped to a single question, even if an
 // older deployed Worker returns the previous round's level.
 const hintStorageKey='ouenka_quiz_round_hint_v3';
 let roundHint={id:null,level:1,requested:1};
 const hintId=data=>data?.question&&data.code+':'+data.expires+':'+data.me+':'+data.at;
 function storeRoundHint(){try{sessionStorage.setItem(hintStorageKey,JSON.stringify(roundHint))}catch{}}
 function scopeHint(data,ack=null){
  const id=hintId(data);
  if(!id||data.settings.version!==2||data.settings.buzz||!['audio','lyrics'].includes(data.settings.kind)){
   roundHint={id:null,level:1,requested:1};return data;
  }
  const incoming=Math.max(1,Math.min(128,Math.floor(Number(data.serverHintLevel??data.hintLevel)||1)));
  const scoped=data.hintAt===data.at;
  if(roundHint.id!==id){
   const reconnect=roundHint.id===null;
   roundHint={id,level:1,requested:1};
   try{const saved=JSON.parse(sessionStorage.getItem(hintStorageKey)||'null');if(saved?.id===id&&Number.isInteger(saved.level)){
    roundHint.level=Math.max(1,Math.min(128,saved.level));roundHint.requested=Math.max(roundHint.level,Math.min(128,Number(saved.requested)||1));
   }else if(reconnect&&scoped){roundHint.level=incoming;roundHint.requested=incoming;}}catch{}
  }
  // Polling and stale packets cannot lengthen a newly started question.
  // Only a request made for this exact question can increase its playback length.
  if(ack?.id===id&&Number.isInteger(ack.level))roundHint.requested=Math.max(roundHint.requested,ack.level);
  if(incoming>=roundHint.requested)roundHint.level=roundHint.requested;
  else if(scoped&&incoming<roundHint.level){roundHint.level=incoming;roundHint.requested=incoming;}
  storeRoundHint();
  const incompatible=incoming!==roundHint.level;
  const question=roundHint.level===1&&typeof data.question.basePrompt==='string'?{...data.question,prompt:data.question.basePrompt}:data.question;
  return {...data,question,hintLevel:roundHint.level,hintMismatch:incompatible,serverHintLevel:incoming};
 }
 const status=text=>{$('roomStatus').textContent=text};
 try{session=JSON.parse(sessionStorage.getItem('ouenka_quiz_room_v1')||'null');if(!/^[A-Z2-9]{8}$/.test(session?.code)||!session?.token)session=null}catch{}
 function persist(){try{if(session)sessionStorage.setItem('ouenka_quiz_room_v1',JSON.stringify(session));else sessionStorage.removeItem('ouenka_quiz_room_v1')}catch{}}
 async function request(path,body){if(practice)return practiceRequest(path,body);const response=await fetch(api+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});let data;try{data=await response.json()}catch{throw Error('対戦サービスを確認できません。更新版のworker.jsを公開してください。')}if(!response.ok||!data.ok)throw Object.assign(Error(data.error||'通信できませんでした。'),{status:response.status});return data}
 async function loadCatalog(){if(catalog)return catalog;if(catalogLoading)return catalogLoading;catalogLoading=fetchCatalog();try{return await catalogLoading}finally{catalogLoading=null}}
 async function fetchCatalog(){const r=await fetch('https://ouenka-base-data.ninzin5600.workers.dev/songs',{cache:'no-store',signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('応援歌の一覧を読み込めませんでした。');const d=await r.json();if(!Array.isArray(d.songs))throw Error('応援歌の一覧を確認できませんでした。');catalog=d.songs.filter(s=>!['1','true'].includes(String(s.is_generic??s.isGeneric??'').trim().toLowerCase())).map(raw=>{const s=window.OuenkaQuizMetadata?.merge(raw)||raw;return {...s,name:String(s.player_name||s.name||''),productionNumber:String(s.production_number||s.productionNumber||1),team:String(s.team||''),lyrics:String(s.lyrics||''),isActive:['現在使用','現役','1','true'].includes(String(s.player_type??s.active??'').trim())}}).filter(s=>s.name);window.OuenkaTeamMulti.init('room',[...new Set(catalog.map(s=>s.team).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja')));return catalog}
 function settings(){
  const value=id=>$(id).value,startBar=Number(value('roomStartBar'));
  if(value('roomKind')==='audio'&&value('roomExcerpt')==='custom'&&(!Number.isInteger(startBar)||startBar<1||startBar>128))throw Error('開始小節を1〜128の整数で入力してください。');
  if(value('roomKind')==='audio'&&value('roomExcerpt')==='custom'&&startBar===5)throw Error('5小節目は最初の出題に使用できません。別の小節を指定してください。');
  return {version:2,kind:value('roomKind'),buzz:$('roomBuzzEnabled').checked===true,answerMode:value('roomKind')==='chord'?'choices':value('roomAnswerMode'),unit:'bars',bars:1,
   excerpt:value('roomExcerpt'),startBar,lyricLines:Number(value('roomLyricLines')),teams:window.OuenkaTeamMulti.get('room'),team:'',active:value('roomActive'),excludePitchers:$('roomExcludePitchers').checked};
 }
 function lyricHints(song,problem,pool){
  const rules=window.OuenkaQuizRules,hints=[];let offset=problem.offset;
  for(let count=problem.count;count<=Math.min(4,problem.lines.length);count++){
   if(offset+count>problem.lines.length)offset=problem.lines.length-count;
   const prompt=rules.maskName(problem.lines.slice(offset,offset+count).join('\n'),song);
   hints.push({prompt,accepted:[...new Set(pool.filter(other=>rules.lyricsMatch(other,prompt)).map(other=>other.name))]});
  }
  return hints;
 }
 async function buildQuestions(config){
  if(config.teams&&!config.teams.length)throw Error('球団を1つ以上選んでください。');
  const rules=window.OuenkaQuizRules,count=Number($('roomQuestionCount').value),needed=config.answerMode==='search'?0:Number($('roomChoiceCount').value)-1;
  const pool=catalog.filter(s=>(config.teams?config.teams.includes(s.team):(!config.team||s.team===config.team))&&(config.active==='all'||(config.active==='active'?s.isActive:!s.isActive))&&
   (!config.excludePitchers||!rules.isPitcherSong(s))&&(config.kind!=='lyrics'||rules.validLyrics(s)));
  const groups=new Map();
  for(const song of pool){const id=key(song.name);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(song)}
  const questions=[],order=shuffle([...groups.values()]),choiceRotation=rules.createChoiceRotation();
  let lengths;
  if(config.kind==='chord'){
   status('伴奏音源から小節数を確認中…');
   lengths=await audio.verifyChordLengths(order.map(versions=>versions[0]));
  }
  for(const versions of order){
   for(const song of shuffle(versions)){
    const lyric=config.kind==='lyrics'?rules.lyricsQuestion(song,pool,config.lyricLines,{minAlternatives:needed,choiceRotation}):null;
    if(config.kind==='lyrics'&&!lyric)continue;
    const candidates=config.kind==='chord'?rules.chordPool(song,pool,lengths,audio.chordSongKey):pool;
    if(!candidates.length)continue;
    const wrong=lyric?lyric.alternatives:needed?rules.audioAlternatives(song,candidates,needed,{matchTempo:true,choiceRotation}):[];
    if(wrong.length!==needed)continue;
    const options=shuffle([song,...wrong]);
    if(needed)choiceRotation.record(options);
    questions.push({song:{name:song.name,team:song.team,productionNumber:song.productionNumber,...((config.kind==='audio'||config.buzz)?{tempo:Number(song.tempo||song.bpm)===140?140:170,mainStartBar:Number(song.mainStartBar||song.main_start_bar)||1}:{})},prompt:lyric?.prompt||'',
     ...(config.kind==='audio'&&config.excerpt==='random'?rules.nextExcerptRotation(song):{}),
     lyricLines:lyric?.count,hints:lyric?lyricHints(song,lyric,config.answerMode==='search'?catalog:pool):[],
     accepted:config.kind==='audio'&&config.answerMode==='search'?[...new Set(catalog.filter(other=>rules.sameBody(song,other)).map(other=>other.name))]:[],
     choices:options.map(s=>s.name),correct:options.indexOf(song)});
    break;
   }
   if(questions.length===count)break;
  }
  if(!questions.length)throw Error('この条件で出題できる問題がありません。球団・対象を広げるか、選択肢を減らしてください。');
  return questions;
 }
 function practiceView(){
  const r=practice,q=r.questions[r.at],revealed=r.stage==='reveal'||r.stage==='finished',answer=r.answer;
  return {ok:true,code:r.code,token:r.token,stage:r.stage,at:r.at,total:r.questions.length,expires:r.expires,host:true,me:'practice',settings:r.settings,practice:true,hintLevel:1,
   members:[{id:'practice',name:r.name,score:r.score,answered:!!answer,buzzMs:r.buzzMs,choice:revealed?answer?.choice:undefined,correct:revealed?!!answer?.correct:undefined,awarded:revealed?answer?.awarded||0:undefined}],
   question:r.stage!=='lobby'?{song:q.song,prompt:q.hints?.[0]?.prompt??q.prompt??'',lyricLines:q.lyricLines??r.settings.lyricLines,canExtendLyrics:false,choices:r.settings.answerMode==='search'?[]:q.choices,answerName:revealed?q.choices[q.correct]:undefined,randomValue:q.randomValue,randomCycle:q.randomCycle,correct:revealed?q.correct:undefined}:null};
 }
 function practiceReveal(){
  const r=practice;if(r.stage!=='question')return;
  if(r.answer?.correct&&Number.isInteger(r.buzzMs)){r.answer.awarded=1;r.score++;}
  r.history.push({at:r.at+1,ms:r.buzzMs,correct:!!r.answer?.correct,skipped:!r.answer||r.answer.choice===-1});
  r.stage='reveal';
 }
 function practiceRequest(path,body){
  const r=practice,action=path.split('/').at(-1);
  if(!r)throw Error('練習を開始してください。');
  if(action==='leave')return {ok:true};
  if(body.at!==r.at&&['buzz','answer','reveal','next'].includes(action))throw Error('問題が進みました。');
  if(action==='buzz'&&r.stage==='question'&&!r.answer&&r.buzzMs===null){
   if(!Number.isInteger(body.elapsedMs)||body.elapsedMs<0||body.elapsedMs>BUZZ_LIMIT)throw Error('タイムを確認してください。');
   r.buzzMs=body.elapsedMs;
  }
  if(action==='answer'&&r.stage==='question'&&!r.answer){
   const q=r.questions[r.at],skip=body.choice===-1,search=r.settings.answerMode==='search';
   if(!skip&&!Number.isInteger(r.buzzMs))throw Error('先に早押ししてください。');
   const name=key(body.answer),correct=!skip&&(search?(name===key(q.choices[q.correct])||(r.settings.kind==='lyrics'?(q.hints?.[0]?.accepted||[]):(q.accepted||[])).some(n=>key(n)===name)):body.choice===q.correct);
   r.answer={choice:skip?-1:body.choice,correct,awarded:0};practiceReveal();
  }
  if(action==='reveal')practiceReveal();
  if(action==='next'&&r.stage==='reveal'){
   if(r.at+1===r.questions.length)r.stage='finished';
   else{r.at++;r.answer=null;r.buzzMs=null;r.stage='question';}
  }
  return practiceView();
 }
 function startPractice(name,config,questions){
  practice={code:'PRACTICE',token:'local',expires:Date.now(),name,settings:config,questions,stage:'question',at:0,buzzMs:null,answer:null,score:0,history:[]};
  return practiceView();
 }
 function renderBuzzHistory(){
  const panel=$('roomBuzzHistory');panel.hidden=!practice||!practice.history.length;
  $('roomBuzzHistoryList').replaceChildren(...(practice?.history||[]).map(r=>{const li=document.createElement('li'),a=document.createElement('span'),b=document.createElement('strong');a.textContent='第 '+r.at+' 問　'+(r.skipped?'スキップ':r.correct?'正解':'不正解');b.textContent=formatBuzz(r.ms);li.append(a,b);return li;}));
 }
 function updateBuzz(){
  if(!current?.settings?.buzz||$('roomBuzzArea').hidden)return;
  const me=meOf(current),revealed=current.stage==='reveal',confirmed=Number.isInteger(me?.buzzMs),started=buzzStartedAt!==null;
  const now=performance.now(),elapsed=confirmed?me.buzzMs:buzzLocalElapsed!==null?buzzLocalElapsed:started?Math.max(0,Math.min(BUZZ_LIMIT,Math.round(now-buzzStartedAt))):0;
  $('roomBuzzTime').textContent=revealed&&!confirmed?'—':formatBuzz(elapsed);
  $('roomBuzzLabel').textContent=confirmed||buzzLocalElapsed!==null?'早押しタイム':'タイム';
  const btn=$('roomBuzz');btn.disabled=current.stage!=='question'||busy||me?.answered||confirmed||(!started&&buzzLocalElapsed===null)||(started&&now<buzzStartedAt);
  btn.textContent=confirmed?'タイム確定':buzzLocalElapsed!==null?'タイムを再送':'早押し！';
  $('roomBuzzGuide').textContent=revealed?'今回の早押し記録です。':me?.answered?'回答を送信しました。':confirmed?'選択肢または入力欄から回答してください。':buzzLocalElapsed!==null?'通信エラー時は同じタイムで再送できます。':started?'わかった瞬間に押してください。':'出題を開始して、わかった瞬間に押してください。';
 }
 async function buzz(){
  if($('roomBuzz').disabled||!current?.settings?.buzz||current.stage!=='question'||busy)return;
  if(buzzLocalElapsed===null){if(buzzStartedAt===null||performance.now()<buzzStartedAt)return;buzzLocalElapsed=Math.max(0,Math.min(BUZZ_LIMIT,Math.round(performance.now()-buzzStartedAt)));saveBuzzClock();}
  stop();updateBuzz();await act('buzz',{elapsedMs:buzzLocalElapsed});
 }
 function stop(){audioEpoch++;hearing=false;audio.stop();$('roomAudioStatus').textContent=''}

 function submitAnswer(extra){
  if(current?.stage!=='question')return;
  if(current.settings.buzz){if(extra.choice!==-1&&!Number.isInteger(meOf(current)?.buzzMs))return;return act('answer',extra);}
  if(extra.choice!==-1&&current.settings.version===2&&current.settings.kind!=='lyrics'&&(!played||hearing||current.settings.kind==='audio'&&played.bars>current.hintLevel)){
   $('roomAudioStatus').textContent='音源を聴いてから回答してください。';return;
  }
  return act('answer',extra);
 }
 function renderSearch(){
  const query=key($('roomAnswerQuery').value),seen=new Set();
  const matches=query?(catalog||[]).filter(song=>{const id=key(song.name);if(seen.has(id)||!key(song.name+' '+(song.reading||'')).includes(query))return false;seen.add(id);return true}).slice(0,20):[];
  $('roomAnswerCandidates').replaceChildren(...matches.map(song=>{const b=document.createElement('button');b.type='button';b.className='secondary quiz-search-candidate';b.textContent=song.name;b.onclick=()=>submitAnswer({answer:song.name});return b}));
 }
 function recordPersonalResults(data){
  if(data.practice||!data.me||!data.code||!data.settings)return;
  const kind=data.settings.kind,me=meOf(data);
  if(!me)return;
  const results=Array.isArray(data.myResults)?data.myResults.slice():[];
  // Compatible with an older Worker when the reveal itself is received.
  if((data.stage==='reveal'||data.stage==='finished'&&!data.endedEarly)&&me.answered&&data.question?.song&&!results.some(r=>r.at===data.at)){
   const correct=typeof me.correct==='boolean'?me.correct:Number.isInteger(me.choice)&&Number.isInteger(data.question.correct)?me.choice===data.question.correct:null;
   if(correct!==null)results.push({at:data.at,song:data.question.song,correct});
  }
  for(const result of results.sort((a,b)=>a.at-b.at)){
   if(!Number.isInteger(result.at)||result.at<0||result.at>=data.total||!result.song||typeof result.correct!=='boolean')continue;
   const event='room:'+data.code+':'+data.expires+':'+result.at+':'+data.me;
   try{
    if(window.OuenkaStats?.quiz)window.OuenkaStats.quiz(result.song,kind,result.correct,event,result.revealedAt);
    else window.OuenkaSongbook?.recordQuiz(result.song,kind,result.correct,event,result.revealedAt);
   }catch(e){console.warn('本人のクイズ結果を保存できませんでした',e)}
  }
 }
 function render(data,ack=null){data=scopeHint(data,ack);current=data;recordPersonalResults(data);$('roomSetup').hidden=true;$('roomBattle').hidden=false;$('roomDisplayCode').textContent=data.code;$('roomCodeBar').hidden=!!data.practice;$('roomHostActions').hidden=!data.host;renderBuzzHistory();
  $('roomLeave').textContent=data.practice?'練習を終了':data.host?'ルームを終了して退出':'ルームから退出';$('roomStart').hidden=data.stage!=='lobby';$('roomStart').disabled=data.members.length<(data.settings.buzz?1:2);$('roomReveal').hidden=data.stage!=='question';$('roomNext').hidden=data.stage!=='reveal';$('roomNext').textContent=data.at+1===data.total?'最終結果を見る':'次の問題へ';
  $('roomPhase').textContent=data.stage==='lobby'?(data.host?'参加者が集まったら「対戦を開始」を押してください。':'ホストの開始を待っています。'):data.stage==='question'?'回答済み '+data.members.filter(m=>m.answered).length+' / '+data.members.length+'人':data.stage==='reveal'?'正解発表！ ホストの操作で次へ進みます。':(data.endedEarly?'ホストが退出したため、対戦を終了しました。':(data.practice?'練習終了！':'対戦終了！'));
  $('roomQuestion').hidden=data.stage==='lobby'||data.stage==='finished';$('roomRankingTitle').textContent=data.stage==='lobby'?'参加メンバー':data.stage==='finished'?(data.practice?'練習結果':'最終ランキング'):(data.practice?'現在の得点':'現在の順位');
  const sorted=[...data.members].sort((a,b)=>b.score-a.score);let rank=0,previous=-1;$('roomMembers').replaceChildren(...sorted.map((m,i)=>{if(m.score!==previous){rank=i+1;previous=m.score}const li=document.createElement('li'),name=document.createElement('span'),score=document.createElement('strong');name.textContent=(data.stage==='lobby'?'':rank+'位 ')+m.name+(m.id===data.me?'（あなた）':'');score.textContent=data.stage==='lobby'?'参加中':m.score+'点'+(data.stage==='question'?(m.answered?' ✓':data.settings.buzz&&m.buzzed?' 早押し済':' 回答中'):data.stage==='reveal'&&data.settings.buzz?' ／ '+formatBuzz(m.buzzMs)+(m.awarded?' ＋1点':''):'');li.append(name,score);if(m.id===data.me)li.classList.add('mine');return li}));
  const questionKey=data.code+':'+data.expires+':'+data.at+':',qkey=questionKey+data.stage;if(lastQuestion!==qkey){const keepExcerpt=data.stage==='reveal'&&lastQuestion===questionKey+'question';stop();if(!keepExcerpt)played=null;
   if(data.stage==='question'&&data.question?.choices?.length)window.OuenkaQuizRules.recordChoiceExposure('room:'+questionKey,data.question.choices);
   lastQuestion=qkey;restoreBuzzClock(data);$('roomFeedback').textContent='';$('roomAnswerQuery').value='';$('roomAnswerCandidates').replaceChildren()}
  $('roomHintWarning').hidden=!data.hintMismatch||data.stage==='lobby'||data.stage==='finished';
  if(data.stage==='lobby'||data.stage==='finished')return;
  const q=data.question,me=data.members.find(m=>m.id===data.me),revealed=data.stage==='reveal';
  const blocked=busy||me.answered||revealed,kind=data.settings.kind,search=data.settings.answerMode==='search',modern=data.settings.version===2,early=data.settings.buzz===true,answerUnlocked=!early||Number.isInteger(me.buzzMs);
  $('roomProgress').textContent='第 '+(data.at+1)+' 問 / '+data.total+'問';
  const lyricQuestion=kind==='lyrics';
  $('roomLyricActions').hidden=!lyricQuestion;
  $('roomAudioActions').hidden=lyricQuestion;
  const actions=$(lyricQuestion?'roomLyricActions':'roomAudioActions');
  if($('roomSkip').parentElement!==actions)actions.append($('roomSkip'));
  $('roomSkip').textContent=lyricQuestion?'この問題をスキップ':'スキップ';
  $('roomPrompt').hidden=!lyricQuestion||(early&&!revealed&&buzzStartedAt===null&&!answerUnlocked);$('roomPrompt').textContent=$('roomPrompt').hidden?'':q.prompt;
  $('roomLyricsStart').hidden=!lyricQuestion||!early||revealed||buzzStartedAt!==null||answerUnlocked;$('roomLyricsStart').disabled=blocked;
  $('roomListen').hidden=kind==='lyrics';$('roomStop').hidden=kind==='lyrics'||early&&!revealed;$('roomListen').disabled=hearing||busy||(revealed?!played:blocked||early&&(buzzStartedAt!==null||buzzLocalElapsed!==null||answerUnlocked));
  $('roomListen').textContent=revealed?'▶ 出題部分をもう一度聴く':early?'▶ 出題を開始':kind==='chord'?'▶ コード進行を聴く':'▶ 応援歌を聴く';
  $('roomMoreAudio').hidden=early||!modern||kind!=='audio'||blocked;
  $('roomMoreAudio').disabled=hearing||!played||data.hintLevel>=played.maxBars;
  $('roomMoreAudio').textContent='＋ 1小節追加して再生（正解で'+Math.max(0,4-data.hintLevel)+'点）';
  $('roomMoreLyrics').hidden=early||!modern||kind!=='lyrics'||!q.canExtendLyrics||blocked;
  $('roomSkip').hidden=blocked;
  $('roomBuzzArea').hidden=!early;updateBuzz();
  $('roomSearch').hidden=!search||blocked||!answerUnlocked;$('roomAnswerQuery').disabled=blocked||!answerUnlocked;
  $('roomAnswers').hidden=search||early&&!answerUnlocked&&!revealed;
  $('roomAnswers').replaceChildren(...q.choices.map((name,i)=>{const b=document.createElement('button');b.textContent=String.fromCharCode(65+i)+'　'+name;b.disabled=blocked||!answerUnlocked;if(revealed&&i===q.correct)b.classList.add('correct');if(revealed&&me.choice===i&&i!==q.correct)b.classList.add('wrong');b.onclick=()=>submitAnswer({choice:i});return b}));
  if(kind==='audio'&&modern&&!early&&!blocked&&!played&&!hearing)$('roomAudioStatus').textContent=data.hintLevel+'小節：正解で'+Math.max(0,5-data.hintLevel)+'点';
  if(kind==='lyrics'&&modern&&!early&&!blocked)$('roomAudioStatus').textContent=(q.lyricLines+data.hintLevel-1)+'フレーズ表示：正解で'+Math.max(1,6-q.lyricLines-data.hintLevel)+'点';
  const correct=me.correct??(me.answered&&me.choice===q.correct);
  if(revealed)$('roomFeedback').textContent=(correct?'正解！':!me.answered||me.choice===-1?'未回答でした。':'今回は不正解。')+'\n正解：'+(q.answerName||q.choices[q.correct])+(early?'\n早押し：'+formatBuzz(me.buzzMs)+' ／ '+(me.awarded?'＋1点':'+0点'):'');else if(me.answered)$('roomFeedback').textContent='回答を送信しました。ほかの参加者を待っています。';
 }
 async function act(action,extra={}){if(busy||!session)return;busy=true;if(action==='answer')stop();const id=++seq,ack=action==='hint'?{id:hintId(current),level:extra.level}:null;if(ack?.id===roundHint.id&&Number.isInteger(ack.level)){roundHint.requested=Math.max(roundHint.requested,ack.level);storeRoundHint()}try{const data=await request('/'+session.code+'/'+action,{token:session.token,at:current?.at,...extra});if(id>=applied){applied=id;render(data,ack)}status('')}catch(error){status(error.message);if(error.status===409)refresh()}finally{busy=false;if(current)render(current)}}
 async function refresh(){if(practice||!session||polling||busy||leaving||document.hidden)return;polling=true;const id=++seq;try{const data=await request('/'+session.code+'/state',{token:session.token});if(id>=applied&&!leaving){applied=id;render(data);status('')}}catch(error){status(error.message+' 再接続を試みています。');if(error.status===403||error.status===404){session=null;persist();current=null;stop();$('roomSetup').hidden=false;$('roomBattle').hidden=true}}finally{polling=false}}
 async function enter(create,practiceMode=false){if(busy)return;const name=$('roomName').value.trim()||(practiceMode?'あなた':'');if(!name){status('参加名を入力してください。');$('roomName').focus();return}busy=true;$('roomJoin').disabled=$('roomCreate').disabled=$('roomPractice').disabled=true;status(create?'問題を準備しています…':'ルームに参加しています…');const id=++seq;
  try{let data;if(create){await loadCatalog();const config=settings();const directory=await window.OuenkaNpbDirectory?.load().catch(()=>[])||[];window.OuenkaQuizRules.setPlayerNames([...catalog,...directory]);const questions=await buildQuestions(config);if(practiceMode){if(!config.buzz)throw Error('早押しで対戦するにチェックを入れてください。');data=startPractice(name,config,questions);}else{data=await request('',{name,questions,settings:config});if(data.settings.version!==2||data.settings.kind!==config.kind||config.buzz&&!data.settings.buzz)throw Error('対戦サービスの更新が必要です。新しいworker.jsを公開してください。')}}else{const code=$('roomCode').value.normalize('NFKC').toUpperCase().replace(/[\s-]/g,'');if(!/^[A-Z2-9]{8}$/.test(code))throw Error('参加コードは8文字で入力してください。');data=await request('/'+code+'/join',{name,...(session?.code===code?{token:session.token}:{})})}session={code:data.code,token:data.token};if(!practice)persist();applied=id;render(data);status('')}
  catch(error){status(error.message)}finally{busy=false;$('roomJoin').disabled=$('roomCreate').disabled=$('roomPractice').disabled=false;if(current)render(current)}
 }
 function syncSettings(){
  const kind=$('roomKind').value;document.body.dataset.mode=({lyrics:'lyricsquiz',audio:'quiz',chord:'chordquiz'}[kind]||'quiz');
  const early=$('roomBuzzEnabled').checked===true;
  $('roomBuzzSettings').hidden=$('roomPractice').hidden=!early;$('roomPlayerGuide').textContent=early?'1人で練習、またはルームを作成して最大12人で対戦できます。':'2〜12人で対戦できます。ルームは作成から2時間有効です。';
  $('roomBuzzRulesText').textContent=kind==='lyrics'?'「出題を開始」で歌詞を表示し、その瞬間からタイムを計測します。':kind==='chord'?'「出題を開始」で伴奏音源を流します。読み込み時間を除き、各参加者の再生開始からタイムを計測します。':'「出題を開始」でメロディーを流します。読み込み時間を除き、各参加者の再生開始からタイムを計測します。';
  $('roomChordPoints').hidden=$('roomLyricPoints').hidden=early;
  for(let i=1;i<=4;i++)$('roomLyricOption'+i).textContent=i+'フレーズ'+(early?'':'（正解で'+(5-i)+'点）');
  $('roomAudioSettings').hidden=kind!=='audio';$('roomAudioScoring').textContent=early?'選んだ出題位置から曲の終わりまで再生します。わかった瞬間に早押ししてください。':'最初は1小節。正解で4点。わからない時は「1小節追加して再生」で前後に1小節追加します。追加1小節ごとに1点減り、5小節以上は0点です。';$('roomLyricsSettings').hidden=kind!=='lyrics';$('roomChordSettings').hidden=kind!=='chord';
  $('roomStartBarField').hidden=$('roomExcerpt').value!=='custom';$('roomRandomHint').hidden=$('roomExcerpt').value!=='random';
  $('roomChoiceCount').closest('label').hidden=$('roomAnswerMode').value==='search';
 }
 const params=new URLSearchParams(location.search),soloMode=params.get('kind');
 if(['audio','lyrics','chord'].includes(soloMode))$('roomKind').value=soloMode;
 if(soloMode==='buzz')$('roomKind').value='audio';
 $('roomBuzzEnabled').checked=soloMode==='buzz'||params.get('buzz')==='1';
 if($('roomKind').value==='chord')$('roomAnswerMode').value='choices';
 for(const id of ['roomExcerpt','roomAnswerMode','roomBuzzEnabled'])$(id).onchange=syncSettings;
 $('roomKind').onchange=()=>{
  $('roomAnswerMode').value='choices';
  syncSettings();
 };
 syncSettings();
 $('roomAnswerQuery').oninput=renderSearch;
 $('roomSkip').onclick=()=>submitAnswer({choice:-1});
 $('roomMoreLyrics').onclick=()=>act('hint',{level:current.hintLevel+1});
 $('roomLyricsStart').onclick=()=>{if(!current?.settings?.buzz||current.settings.kind!=='lyrics'||current.stage!=='question'||busy||meOf(current)?.answered||buzzStartedAt!==null||Number.isInteger(meOf(current)?.buzzMs))return;buzzStartedAt=performance.now();saveBuzzClock();render(current);};
 $('roomJoin').onclick=()=>enter(false);$('roomCreate').onclick=()=>enter(true);$('roomPractice').onclick=()=>enter(true,true);$('roomBuzz').onpointerdown=event=>{if(event.isPrimary!==false&&event.button===0)void buzz();};$('roomBuzz').onclick=buzz;$('roomStart').onclick=()=>act('start');$('roomReveal').onclick=()=>act('reveal');$('roomNext').onclick=()=>act('next');
 $('roomCopy').onclick=async()=>{try{await navigator.clipboard.writeText(session.code);status('参加コードをコピーしました。')}catch{status('参加コード：'+session.code+' を伝えてください。')}};
 async function listen(extend=false){
  if(!current||current.stage!=='question'||hearing||busy||current.members.find(m=>m.id===current.me)?.answered)return;
  if(extend&&!played)return;
  const token=++audioEpoch,question=current.question,settings=current.settings,playbackRound=hintId(current);
  const level=(roundHint.id===playbackRound?roundHint.level:1)+(extend?1:0);
  if(settings.buzz&&(buzzStartedAt!==null||buzzLocalElapsed!==null||Number.isInteger(meOf(current)?.buzzMs)))return;
  const onScheduled=settings.buzz?({startAt})=>{if(token===audioEpoch){buzzStartedAt=startAt;saveBuzzClock();updateBuzz();}}:undefined;
  const options=settings.kind==='chord'?{mask:true,chordOnly:true,full:true,onScheduled}:{...settings,
   minStartNotes:6,bars:settings.buzz?1:settings.version===2?level:settings.bars,random:settings.excerpt==='random',randomValue:question.randomValue,randomCycle:question.randomCycle,
   fixedRandomStart:settings.version===2,growFromOne:settings.version===2&&!settings.buzz,throughEnd:!!settings.buzz,sharedQuestion:true,mask:true,onScheduled,start:settings.version===2?undefined:played?.start};
  hearing=true;render(current);$('roomAudioStatus').textContent='音源を読み込んでいます…';
  try{
   if(settings.kind==='audio'&&settings.answerMode!=='search'&&question.choices?.length){
    const songs=await loadCatalog();
    if(token!==audioEpoch||playbackRound!==hintId(current))return;
    const names=new Set(question.choices.map(key));names.delete(key(question.song.name));
    options.avoidMelodySongs=songs.filter(s=>names.has(key(s.name)));
    if([...names].some(name=>!options.avoidMelodySongs.some(s=>key(s.name)===name)))throw Error('選択肢のメロディーを確認できませんでした。もう一度再生してください。');
   }
   const result=await audio.play(question.song,options);
   if(token!==audioEpoch||playbackRound!==hintId(current)||!result)return;
   played=result;
   if(extend&&result.bars>=level)await act('hint',{level});
   if(token!==audioEpoch)return;
   $('roomAudioStatus').textContent=settings.buzz?'出題中：わかったら早押し！':settings.kind==='chord'?'コード進行を全編再生。正解で4点。':settings.version===2?
    result.bars+'小節：正解で'+Math.max(0,5-current.hintLevel)+'点':'再生中。同じ区間を何度でも聴けます。';
  }catch(error){if(token===audioEpoch){if(settings.buzz&&buzzLocalElapsed===null){buzzStartedAt=null;saveBuzzClock();}$('roomAudioStatus').textContent=error.code==='QUIZ_NO_START_BAR'?error.message+' この問題はスキップしてください。':settings.buzz?'音源を読み込めませんでした。もう一度試してください。':error.message||'再生できませんでした。'}}
  finally{if(token===audioEpoch){hearing=false;if(current)render(current)}}
 }
 async function reviewExcerpt(){
  if(current?.stage!=='reveal'||!played||hearing||busy)return;
  const token=++audioEpoch,excerpt=played,kind=current.settings.kind;
  hearing=true;render(current);
  $('roomAudioStatus').textContent='音源を読み込んでいます…';
  try{
   const result=await audio.play(current.question.song,{mask:true,chordOnly:kind==='chord',sharedQuestion:true,replayExcerpt:excerpt});
   if(token!==audioEpoch||!result)return;
   const first=excerpt.startBar,last=first+excerpt.bars-1;
   $('roomAudioStatus').textContent=kind==='chord'?'出題箇所はコード進行の全編です。':Number.isFinite(first)?'出題箇所は本編の第'+first+(first===last?'小節':'〜第'+last+'小節')+'です。':'出題された区間を再生中です。';
  }catch{if(token===audioEpoch)$('roomAudioStatus').textContent='出題音を再生できませんでした。'}
  finally{if(token===audioEpoch){hearing=false;render(current)}}
 }
 $('roomListen').onclick=()=>current?.stage==='reveal'?reviewExcerpt():listen();
 $('roomMoreAudio').onclick=()=>listen(true);
 $('roomStop').onclick=()=>{stop();if(current)render(current)};
 $('roomLeave').onclick=async()=>{if(busy||!session)return;busy=true;leaving=true;try{await request('/'+session.code+'/leave',{token:session.token});session=null;practice=null;persist();current=null;lastQuestion='';roundHint={id:null,level:1,requested:1};try{sessionStorage.removeItem(hintStorageKey)}catch{}buzzStartedAt=buzzLocalElapsed=null;stop();$('roomBattle').hidden=true;$('roomSetup').hidden=false;status('退出しました。')}catch(error){status(error.message)}finally{busy=false;leaving=false}};
 window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});setInterval(refresh,2500);setInterval(updateBuzz,31);
 if(session){$('roomSetup').hidden=true;status('ルームに再接続しています…');refresh()}loadCatalog().catch(error=>status(error.message));
})();
