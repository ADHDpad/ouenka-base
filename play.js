(()=>{'use strict';const $=id=>document.getElementById(id),audio=window.OuenkaPlayAudio;
const norm=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('ja-JP').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));const nameKey=value=>norm(value).replace(/[\s・･]/g,'');
const active=s=>['現在使用','現役','1','true'].includes(String(s.player_type??s.active??'').trim());
function normalized(s){s=window.OuenkaQuizMetadata?.merge(s)||s;return {...s,name:String(s.player_name||s.name||''),productionNumber:String(s.production_number||s.productionNumber||1),team:String(s.team||''),reading:String(s.reading||''),lyrics:String(s.lyrics||''),isActive:active(s)}}
function shuffled(items){const result=[...items];for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]]}return result}
function quizTeams(){return window.OuenkaTeamMulti.get('quiz')}
function filtered(teams,kind){
 const selected=teams===null?null:new Set(teams);
 return catalog.filter(s=>!['1','true'].includes(String(s.is_generic??s.isGeneric??'').trim().toLowerCase())&&
  (!selected||selected.has(s.team))&&(kind==='all'||(kind==='active'?s.isActive:!s.isActive)));
}
function initQuizTeams(teams,requested){
 const checks=$('quizTeamChecks');
 const previous=checks.childElementCount?[...checks.querySelectorAll('input[data-team]:checked')].map(input=>input.value):null;
 window.OuenkaTeamMulti.init('quiz',teams);
 const fromUrl=requested.filter(team=>teams.includes(team));
 const selected=previous??(fromUrl.length?fromUrl:null);
 if(selected)for(const input of checks.querySelectorAll('input[data-team]'))input.checked=selected.includes(input.value);
 if(previous===null&&fromUrl.length)$('quizTeamMode').value='selected';
 $('quizTeamMode').onchange();
}
function quizTeamRecordKey(){
 const teams=quizTeams();
 if(!teams?.length)return '';
 return teams.length===1?teams[0]:JSON.stringify([...teams].sort());
}
function node(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el}
let catalog=[],loading=false,loadToken=0,mode='',quiz=null,quizToken=0;const modes={quiz:['応援歌クイズ','quizPanel'],lyricsquiz:['歌詞クイズ','quizPanel'],chordquiz:['コード進行クイズ','quizPanel']};
function setListening(value){$('quizListeningScene').classList.toggle('is-listening',value)}
function updateQuizProgress(){
 const track=$('quizProgressTrack');track.replaceChildren();
 quiz.questions.forEach((_,i)=>{const dot=node('i');if(i===quiz.at)dot.classList.add('current');if(i<quiz.at)dot.classList.add(quiz.history[i]?'hit':'miss');track.append(dot)});
}
function resetQuizSetup(){
 quizToken++;audio.stop();setListening(false);quiz=null;$('quizHub').hidden=true;$('quizBest').hidden=false;document.body.dataset.quizStage='setup';$('quizSetup').hidden=false;$('quizGame').hidden=true;$('quizResult').hidden=true;$('audioStatus').textContent='';showBest();$('quizSetup').scrollIntoView?.({behavior:'smooth',block:'start'});
}
function syncQuizControls(){
 const kind=$('quizKind').value,lyrics=kind==='lyrics',chord=kind==='chord',blank=kind==='blank';
 $('quizTagline').textContent='';$('quizLead').textContent=blank||lyrics?'歌詞クイズの設定':chord?'コード進行クイズの設定':'音声クイズの設定';
 $('quizAudioSettings').hidden=lyrics||chord||blank;$('quizBlankSettings').hidden=!blank;$('quizAnswerMode').closest('label').hidden=blank;$('quizLyricsSettings').hidden=!lyrics;$('quizChordSettings').hidden=!chord;
 $('quizStartBarField').hidden=$('quizExcerpt').value!=='custom';$('quizRandomHint').hidden=$('quizExcerpt').value!=='random';
 $('quizChoiceCount').closest('label').hidden=!blank&&$('quizAnswerMode').value==='search';
}
function showMode(value,openSettings=true){
 if(openSettings)$('quizModePick').hidden=true;
 const next=modes[value]?value:'quiz';quizToken++;audio.stop();setListening(false);mode=next;document.body.dataset.mode=mode;
 for(const [, [title,panel]] of Object.entries(modes))$(panel).hidden=panel!==modes[mode][1];
 $('pageTitle').textContent=modes[mode][0];document.querySelectorAll('[data-mode]').forEach(b=>{if(b.tagName==='BUTTON')b.setAttribute('aria-current',b.dataset.mode===mode?'page':'false')});$('audioStatus').textContent='';
 if(mode==='quiz'||mode==='lyricsquiz'||mode==='chordquiz'){
  const kind=mode==='lyricsquiz'?'lyrics':mode==='chordquiz'?'chord':'audio';
  if($('quizKind').value!==kind)$('quizAnswerMode').value='choices';
  $('quizKind').value=kind;syncQuizControls();
  if(quiz&&quiz.kind!==kind)resetQuizSetup();if(!quiz){document.body.dataset.quizStage='setup';$('quizSetup').hidden=false}
  if(quiz&&!quiz.answered&&!['lyrics','blank'].includes(kind)){$('quizReplay').disabled=false;$('quizListenStatus').textContent='「もう一度聴く」で再開できます。'}
  showBest();
 }
 {$('quizHub').hidden=openSettings;$('quizSetup').hidden=!openSettings||!!quiz;$('quizBest').hidden=!openSettings;if(!openSettings){$('pageTitle').textContent='応援歌クイズ';document.body.dataset.quizStage='hub'}}
 window.OuenkaNavigation.setHash('#'+mode);
}
let groupMode=false;function pickMode(group){groupMode=group;$('quizModePick').hidden=true;$('quizHub').hidden=false;} $('soloPick').onclick=()=>pickMode(false);$('groupPick').onclick=()=>pickMode(true);$('modeBack').onclick=()=>{$('quizHub').hidden=true;$('quizModePick').hidden=false};document.querySelectorAll('button[data-mode]').forEach(b=>b.onclick=()=>{if(groupMode){window.OuenkaNavigation.href='quiz-room.html?kind='+({lyricsquiz:'lyrics',quiz:'audio',chordquiz:'chord'}[b.dataset.mode]);return}showMode(b.dataset.mode)});window.addEventListener('hashchange',()=>showMode(location.hash.slice(1),location.hash!=='#quiz'&&location.hash!=='#compare'));
async function loadCatalog(){if(loading)return;loading=true;const token=++loadToken;$('catalogStatus').textContent='登録された応援歌を読み込んでいます…';$('reloadCatalog').hidden=true;
 try{const response=await fetch('https://ouenka-base-data.ninzin5600.workers.dev/songs',{cache:'no-store',signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('HTTP '+response.status);const data=await response.json();if(data.ok===false||!Array.isArray(data.songs))throw Error('登録データの形式を確認できません。');if(token!==loadToken)return;catalog=data.songs.map(normalized).filter(s=>s.name);const teams=[...new Set(catalog.map(s=>s.team).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'));const urlParams=new URLSearchParams(location.search);initQuizTeams(teams,urlParams.getAll('team'));$('catalogStatus').textContent=catalog.length+'曲の応援歌から楽しめます。';showBest();
 }catch(error){$('catalogStatus').textContent='登録データを読み込めませんでした。通信を確認して再度お試しください。';$('reloadCatalog').hidden=false}finally{loading=false}}
$('reloadCatalog').onclick=loadCatalog;
function bestKey(){return 'ouenka_quiz_points_v3:'+[$('quizKind').value,$('quizQuestionCount').value,quizTeamRecordKey(),$('quizActive').value,$('quizAnswerMode').value,$('quizChoiceCount').value,$('quizLyricLines').value,$('quizExcerpt').value,$('quizStartBar').value].join('|')+($('quizUnansweredOnly').checked?'|unanswered-only':'')+($('quizWrongOnly').checked?'|wrong-only':'')+($('quizExcludePitchers').checked?'|exclude-pitchers':'')}
function showBest(){try{const best=JSON.parse(localStorage.getItem(bestKey())||'null');$('quizBest').textContent=best?'この条件の最高記録：'+best.score+' / '+best.total+'点':''}catch{$('quizBest').textContent=''}}
for(const id of ['quizTeamPicker','quizActive','quizExcerpt','quizStartBar','quizLyricLines','quizChoiceCount','quizAnswerMode','quizQuestionCount','quizExcludePitchers','quizWrongOnly','quizUnansweredOnly'])$(id).addEventListener('change',()=>{if(id==='quizUnansweredOnly'&&$(id).checked)$('quizWrongOnly').checked=false;if(id==='quizWrongOnly'&&$(id).checked)$('quizUnansweredOnly').checked=false;syncQuizControls();showBest()});
$('quizTeamPicker').addEventListener('click',event=>{if(['quizTeamAll','quizTeamNone'].includes(event.target.id))showBest()});
$('quizTypes').onclick=()=>{resetQuizSetup();showMode(mode,false)};
$('quizKind').addEventListener('change',()=>{$('quizAnswerMode').value='choices';showMode($('quizKind').value==='lyrics'?'lyricsquiz':$('quizKind').value==='chord'?'chordquiz':'quiz')});
let quizPreparing=false;
$('quizStart').onclick=async()=>{
 if(quizPreparing)return;
 if(quizTeams()?.length===0){$('quizBest').textContent='球団を1つ以上選んでください。';return}
 quizPreparing=true;$('quizStart').disabled=true;
 try{const directory=await window.OuenkaNpbDirectory?.load();window.OuenkaQuizRules.setPlayerNames([...catalog,...(directory||[])])}catch{window.OuenkaQuizRules.setPlayerNames(catalog)}finally{quizPreparing=false;$('quizStart').disabled=false}
 const direct=$('quizKind').value!=='blank'&&$('quizAnswerMode').value==='search',kind=$('quizKind').value,choiceCount=Math.max(4,Math.min(10,Number($('quizChoiceCount').value)||4));
 if(kind==='audio'&&$('quizExcerpt').value==='custom'&&(!Number.isInteger(Number($('quizStartBar').value))||Number($('quizStartBar').value)<1||Number($('quizStartBar').value)>128)){$('quizBest').textContent='開始小節を1〜128の整数で入力してください。';return}
 if(kind==='audio'&&$('quizExcerpt').value==='custom'&&Number($('quizStartBar').value)===5){$('quizBest').textContent='5小節目は最初の出題に使用できません。別の小節を指定してください。';return}
 audio.stop();quizToken++;
 const teams=quizTeams();
 if(teams?.length===0){$('quizBest').textContent='球団を1つ以上選んでください。';return}
 const eligible=filtered(teams,$('quizActive').value).filter(song=>!$('quizExcludePitchers').checked||!window.OuenkaQuizRules.isPitcherSong(song)).filter(song=>!['lyrics','blank'].includes(kind)||window.OuenkaQuizRules.validLyrics(song)),unique=new Map();
 for(const song of eligible){const id=nameKey(song.name);if(!unique.has(id))unique.set(id,[]);unique.get(id).push(song)}const groups=[...unique.values()];
 if(kind!=='blank'&&!direct&&groups.length<choiceCount){$('quizBest').textContent=choiceCount+'択には異なる選手が'+choiceCount+'人分必要です。球団・対象を広げるか、選択肢を減らしてください。';return}
 const blankPool=kind==='blank'?window.OuenkaBlankQuiz.pool(eligible):null;
 let questions=[];
 const order=shuffled(groups),choiceRotation=window.OuenkaQuizRules.createChoiceRotation();
 let chordLengths;
 if(kind==='chord'){
  quizPreparing=true;$('quizStart').disabled=true;$('quizBest').textContent='伴奏音源から小節数を確認中…';
  try{
   const songs=order.map(versions=>versions[0]);
   chordLengths=await audio.verifyChordLengths(songs);
  }catch{
   $('quizBest').textContent='伴奏の小節数を確認できませんでした。';return;
  }finally{quizPreparing=false;$('quizStart').disabled=false}
 }
 for(const versions of order){ 
  for(const song of shuffled(versions)){
   const result=window.OuenkaSongbook?.get(song).quizResults?.[kind];
   if($('quizWrongOnly').checked&&result!==false)continue;
   if($('quizUnansweredOnly').checked&&typeof result==='boolean')continue;
   if(kind==='blank'){const problem=window.OuenkaBlankQuiz.question(song,blankPool,choiceCount);if(problem){questions.push({...song,quizPrompt:problem.prompt,quizBlankAnswer:problem.answer,quizAlternatives:problem.alternatives});break}continue}
   if(kind==='audio'&&direct){questions.push({...song,quizAlternatives:[]});break}if(kind!=='lyrics'){const pool=kind==='chord'?window.OuenkaQuizRules.chordPool(song,eligible,chordLengths,audio.chordSongKey):eligible;
   if(!pool.length)continue;
   if(direct){
    if(!window.OuenkaQuizRules.audioAlternatives(song,pool,1).length)continue;
    questions.push({...song,quizAlternatives:[],quizSearchPool:pool});
    break;
   }
   const alternatives=window.OuenkaQuizRules.audioAlternatives(song,pool,choiceCount-1,{matchTempo:true,choiceRotation});if(alternatives.length===choiceCount-1){choiceRotation.record([song,...alternatives]);questions.push({...song,quizAlternatives:alternatives});break}continue}
   const problem=window.OuenkaQuizRules.lyricsQuestion(song,eligible,$('quizLyricLines').value,{minAlternatives:direct?0:choiceCount-1,choiceRotation});
   if(problem){if(!direct)choiceRotation.record([song,...problem.alternatives]);questions.push({...song,quizPrompt:problem.prompt,quizFragment:problem.fragment,quizAcceptedNames:problem.acceptedNames,quizLines:problem.lines,quizLyricStart:problem.offset,quizVisibleLines:problem.count,quizAlternatives:problem.alternatives});break}
  }
  if(questions.length>=Number($('quizQuestionCount').value)+(kind==='audio'?20:0))break;
 }
 if(!questions.length&&kind==='blank'){$('quizBest').textContent='虫食い問題を作れる歌詞が不足しています。球団・対象を広げるか、選択肢を減らしてください。';return}
 if(!questions.length&&kind==='chord'){$('quizBest').textContent='小節数を確認できる出題曲と回答候補が不足しています。球団・対象を広げるか、選択肢を減らしてください。';return;}
 if(!questions.length){$('quizBest').textContent=(direct?'出題できる問題がありません。':choiceCount+'択を作れる問題がありません。')+ '同じ流用元・同じ歌詞の候補を除いて出題するため、選択肢を減らすか対象を広げてください。';return}
 const reserve=questions.splice(Number($('quizQuestionCount').value));
 quiz={id:Date.now()+':'+Math.random(),questions,reserve,kind,choiceCount,direct,history:[],pool:groups.map(v=>v[0]),at:0,score:0,correctCount:0,answered:false,unit:'bars',bars:1,seconds:Number($('quizSeconds').value),excerpt:$('quizExcerpt').value,startBar:Number($('quizStartBar').value),random:$('quizExcerpt').value==='random',bestKey:bestKey(),start:null};
 $('quizHub').hidden=true;$('quizSetup').hidden=true;document.body.dataset.quizStage='playing';$('quizGame').hidden=false;$('quizResult').hidden=true;nextQuestion();$('quizGame').scrollIntoView?.({behavior:'smooth',block:'start'});
};
function syncMoreAudio(){if(!quiz)return;const b=$('quizMoreAudio'),max=quiz.playedExcerpt?.maxBars; b.hidden=quiz.kind!=='audio'||quiz.answered; b.disabled=!!quiz.hearing||!quiz.playedExcerpt||Number.isFinite(max)&&quiz.revealedBars>=max;b.textContent='＋ 1小節追加して再生（正解で'+Math.max(0,4-quiz.revealedBars)+'点）'}
async function hearQuestion(extend=false){
 if(!quiz||quiz.answered||['lyrics','blank'].includes(quiz.kind)||quiz.hearing)return;const current=quiz,token=++quizToken;quiz.hearing=true;setListening(false);$('quizReplay').disabled=true;syncMoreAudio();$('quizListenStatus').textContent='音源を読み込んでいます…';
 const wanted=quiz.revealedBars+(extend?1:0);
 try{const options=quiz.kind==='chord'?{mask:true,chordOnly:true,full:true}:{mask:true,minStartNotes:6,unit:'bars',bars:wanted,excerpt:quiz.excerpt,startBar:quiz.startBar,random:quiz.random,...quiz.rotation,start:quiz.start,extendExcerpt:extend?quiz.playedExcerpt:null,avoidMelodySongs:quiz.direct?[]:catalog.filter(s=>quiz.questions[quiz.at].quizAlternatives.some(other=>nameKey(other.name)===nameKey(s.name)))};
  const result=await audio.play(quiz.questions[quiz.at],{...options,onEnded:()=>{if(token===quizToken)setListening(false)}});
  if(token!==quizToken||!result)return;quiz.start=result.start;quiz.playedExcerpt=result;if(quiz.kind==='audio')quiz.revealedBars=result.bars;
  setListening(audio.state().playing);$('quizListenStatus').textContent=quiz.kind==='chord'?'コード進行を全編再生。正解で4点。':result.bars+'小節（第'+result.startBar+'〜'+(result.startBar+result.bars-1)+'小節）：正解で'+Math.max(0,5-result.bars)+'点';
 }catch(error){
  if(token===quizToken&&error.code==='QUIZ_NO_START_BAR'){
   const replacement=quiz.reserve.shift();
   if(replacement)quiz.questions[quiz.at]=replacement;
   else quiz.questions.splice(quiz.at,1);
   if(quiz.at<quiz.questions.length)nextQuestion();
   else if(quiz.history.length)finishQuiz();
   else{
    resetQuizSetup();
    $('quizBest').textContent='重複しない出題可能な開始小節を見つけられませんでした。開始位置や対象曲を変えてください。';
   }
   return;
  }
  if(token===quizToken)$('quizListenStatus').textContent=/開始小節|1小節分|最初の1小節|選択肢のメロディー/.test(error.message)?error.message:'音源を読み込めませんでした。もう一度聴くか、スキップしてください。'}
 finally{if(quiz===current&&token===quizToken){quiz.hearing=false;if(!quiz.answered)$('quizReplay').disabled=false;syncMoreAudio()}}
}
function lyricPoints(question){return Math.max(1,5-Math.min(4,Math.max(1,Number(question.quizVisibleLines)||1)))}
function quizScoreLabel(){return quiz.score+'点（'+quiz.correctCount+'問正解）'}
function recordQuizCorrect(question,answeredSong){try{window.OuenkaSongbook?.set(question,'quizCorrect',true);if(answeredSong&&window.OuenkaSongbook?.key(answeredSong)!==window.OuenkaSongbook?.key(question))window.OuenkaSongbook?.set(answeredSong,'quizCorrect',true)}catch(e){console.warn('クイズ正解の記録を保存できませんでした',e)}}
function nextQuestion(){
 audio.stop();setListening(false);quizToken++;if(quiz.at>=quiz.questions.length){finishQuiz();return}
 quiz.answered=false;quiz.hearing=false;quiz.revealedBars=1;quiz.start=null;quiz.playedExcerpt=null;$('quizChoices').hidden=!!quiz.direct;$('quizSearchAnswer').hidden=!quiz.direct;$('quizAnswerQuery').value='';$('quizAnswerQuery').disabled=false;$('quizAnswerCandidates').replaceChildren();$('quizFeedback').hidden=true;$('quizListeningScene').hidden=['lyrics','blank'].includes(quiz.kind);updateQuizProgress();$('quizAnswer').textContent='';$('quizNext').hidden=true;$('quizAnswerPlay').hidden=true;$('quizQuestionReview').hidden=true;$('quizQuestionReview').disabled=false;$('quizReviewStop').hidden=true;$('quizReviewStatus').hidden=true;$('quizReviewStatus').textContent='';$('quizReplay').disabled=false;$('quizSkip').disabled=false;$('quizListenStatus').textContent='';$('audioStatus').textContent='';
 $('quizProgress').textContent='第 '+(quiz.at+1)+' 問 / '+quiz.questions.length;$('quizScore').textContent=quizScoreLabel();
 const correct=quiz.questions[quiz.at];quiz.rotation=quiz.kind==='audio'&&quiz.random?window.OuenkaQuizRules.nextExcerptRotation(correct):{};$('quizBlankSong').hidden=quiz.kind!=='blank';$('quizBlankSong').textContent=quiz.kind==='blank'?correct.name+' ／ '+correct.team:'';const wrong=correct.quizAlternatives,options=shuffled([quiz.kind==='blank'?{name:correct.quizBlankAnswer}:correct,...wrong]);
 if(!quiz.direct&&quiz.kind!=='blank')window.OuenkaQuizRules.recordChoiceExposure('solo:'+quiz.id+':'+quiz.at+':'+nameKey(correct.name),options);
 const lyricQuestion=quiz.kind==='lyrics';
 $('quizLyricActions').hidden=!lyricQuestion;
 $('quizAudioActions').hidden=lyricQuestion;
 $(lyricQuestion?'quizLyricActions':'quizAudioActions').append($('quizSkip'));
 $('quizAudioControls').hidden=['lyrics','blank'].includes(quiz.kind);$('quizLyricPrompt').hidden=!['lyrics','blank'].includes(quiz.kind);$('quizLyricPrompt').textContent=['lyrics','blank'].includes(quiz.kind)?correct.quizPrompt:'';if(quiz.kind==='blank')$('quizListenStatus').textContent='【 ？ 】に入る言葉を選んでください。正解で4点。';$('quizMoreLyrics').hidden=quiz.kind!=='lyrics'||correct.quizVisibleLines>=Math.min(4,correct.quizLines?.length||0);if(quiz.kind==='lyrics')$('quizListenStatus').textContent=correct.quizVisibleLines+'フレーズ表示：正解で'+lyricPoints(correct)+'点';
 $('quizChoices').replaceChildren();for(const [optionIndex,candidate] of options.entries()){const button=node('button');button.append(node('span',String.fromCharCode(65+optionIndex),'choice-letter'),node('span',candidate.name,'choice-name'));button.onclick=()=>answer(candidate,button);button.dataset.answer=quiz.kind==='blank'?window.OuenkaQuizRules.key(candidate.name):nameKey(candidate.name);$('quizChoices').append(button)}
 syncMoreAudio();if(!['lyrics','blank'].includes(quiz.kind))hearQuestion();
}
async function answer(song,button){
 if(!quiz||quiz.answered)return;if(song&&quiz.hearing){$('quizListenStatus').textContent='音源の読み込み完了後に回答してください。';return}if(song&&!['lyrics','blank'].includes(quiz.kind)&&!quiz.playedExcerpt){$('quizListenStatus').textContent='音源を聴いてから回答してください。';return}const correct=quiz.questions[quiz.at];quiz.answered=true;quizToken++;audio.stop();setListening(false);let good=song&&(quiz.kind==='blank'?window.OuenkaQuizRules.key(song.name)===window.OuenkaQuizRules.key(correct.quizBlankAnswer):nameKey(song.name)===nameKey(correct.name));if(song&&!good&&quiz.kind!=='blank'){const versions=catalog.filter(s=>nameKey(s.name)===nameKey(song.name));if(quiz.kind==='lyrics')good=versions.some(s=>window.OuenkaQuizRules.lyricsMatch(s,$('quizLyricPrompt').textContent));else if(quiz.kind==='chord'){const current=quiz,at=quiz.at;const matched=await audio.sameAccompaniment(correct,song);if(quiz!==current||quiz.at!==at)return;if(matched===null){quiz.answered=false;$('quizAnswerQuery').disabled=false;$('quizListenStatus').textContent='伴奏の照合に失敗しました。もう一度回答してください。';return}good=matched}else if(versions.some(s=>window.OuenkaQuizRules.sameBody(correct,s)))good=true;else if(quiz.playedExcerpt){const current=quiz,at=quiz.at;$('quizListenStatus').textContent='本編メロディーを照合中…';$('quizAnswerQuery').disabled=true;let matched=versions.length?false:null;for(const version of versions){const result=await audio.sameMelodyPart(correct,version,quiz.playedExcerpt);if(quiz!==current||quiz.at!==at)return;if(result===true){matched=true;break}if(result===null)matched=null;}if(quiz!==current||quiz.at!==at)return;if(matched===null){quiz.answered=false;$('quizAnswerQuery').disabled=false;$('quizListenStatus').textContent='本編メロディーを照合できませんでした。再生をやり直すか、別の候補を選んでください。';return}good=matched}}$('quizAnswerQuery').disabled=true;$('quizMoreLyrics').hidden=true;$('quizAnswerCandidates').replaceChildren();const earned=good?(quiz.kind==='lyrics'?lyricPoints(correct):['chord','blank'].includes(quiz.kind)?4:Math.max(0,5-quiz.revealedBars)):0;if(good){quiz.score+=earned;quiz.correctCount++;recordQuizCorrect(correct,quiz.kind==='blank'?null:song)}if(quiz.kind==='blank'||!window.OuenkaStats?.quiz){window.OuenkaSongbook?.recordQuiz(correct,quiz.kind,!!good)}else window.OuenkaStats.quiz(correct,quiz.kind,!!good);syncMoreAudio();quiz.history[quiz.at]=!!good;$('quizFeedback').hidden=false;$('quizFeedback').dataset.result=good?'hit':'miss';$('quizFeedbackStamp').textContent=good?'✓':'→';
 for(const option of $('quizChoices').querySelectorAll('button')){option.disabled=true;if(option.dataset.answer===(quiz.kind==='blank'?window.OuenkaQuizRules.key(correct.quizBlankAnswer):nameKey(correct.name)))option.classList.add('correct')}
 if(button&&!good)button.classList.add('wrong');$('quizAnswer').textContent=(song?(good?'正解！'+(' ＋'+earned+'点'):'惜しい！'):'スキップしました（不正解）。')+(quiz.kind!=='blank'&&good&&song&&nameKey(song.name)!==nameKey(correct.name)?'（出題した本編が一致）':'')+(quiz.kind==='blank'?'\n空欄の答え：'+correct.quizBlankAnswer:'')+'\n出題曲：'+correct.name+' ／ '+correct.team+' ／ 制作番号 '+correct.productionNumber+'\n'+correct.lyrics;
 $('quizListenStatus').textContent='';$('quizScore').textContent=quizScoreLabel();$('quizNext').textContent=quiz.at+1===quiz.questions.length?'結果を見る':'次の問題';$('quizNext').hidden=false;$('quizReplay').disabled=true;$('quizSkip').disabled=true;$('quizAnswerPlay').hidden=false;
 if(quiz.playedExcerpt){$('quizQuestionReview').hidden=false;$('quizReviewStatus').hidden=false;$('quizReviewStatus').textContent=quizExcerptLabel(quiz.kind,quiz.playedExcerpt)}
}
function finishQuiz(){
 $('quizGame').hidden=true;$('quizResult').hidden=false;$('quizHub').hidden=true;$('quizSetup').hidden=true;document.body.dataset.quizStage='result';
 const total=quiz.questions.length,max=total*4,rate=quiz.score/max;
 $('quizResultScore').replaceChildren(node('span',String(quiz.score)),node('small',' / '+max+'点'));
 $('quizResultMessage').textContent='獲得率 '+Math.round(rate*100)+'％。'+quiz.correctCount+' / '+total+'問正解。';
 $('quizResultDots').replaceChildren(...quiz.history.map((hit,i)=>node('i',hit?'✓':String(i+1),hit?'hit':'miss')));
 try{const old=JSON.parse(localStorage.getItem(quiz.bestKey)||'null');if(!old||rate>old.score/old.total)localStorage.setItem(quiz.bestKey,JSON.stringify({score:quiz.score,total:max,correctCount:quiz.correctCount}));showBest()}catch{}
 $('quizResult').scrollIntoView?.({behavior:'smooth',block:'start'});
}
$('quizSettings').onclick=resetQuizSetup;$('quizResultSettings').onclick=resetQuizSetup;$('quizRetry').onclick=()=>{$('quizStart').onclick()};
$('quizAnswerQuery').addEventListener('input',()=>{if(!quiz||quiz.answered)return;const q=nameKey($('quizAnswerQuery').value),seen=new Set();const source=quiz.kind==='chord'?(quiz.questions[quiz.at].quizSearchPool||[]):catalog;const songs=q?source.filter(s=>{const id=nameKey(s.name);if(!(!['1','true'].includes(String(s.is_generic??s.isGeneric??'').trim().toLowerCase()))||seen.has(id)||!nameKey(s.name+' '+s.reading).includes(q))return false;seen.add(id);return true}).slice(0,20):[];$('quizAnswerCandidates').replaceChildren(...songs.map(song=>{const b=node('button',song.name,'secondary quiz-search-candidate');b.type='button';b.onclick=()=>answer(song,b);return b}))});$('quizMoreLyrics').onclick=()=>{if(!quiz||quiz.answered)return;const correct=quiz.questions[quiz.at];const limit=Math.min(4,correct.quizLines.length);if(correct.quizLyricStart+correct.quizVisibleLines>=correct.quizLines.length)correct.quizLyricStart=Math.max(0,correct.quizLyricStart-1);correct.quizVisibleLines=Math.min(limit,correct.quizVisibleLines+1);$('quizLyricPrompt').textContent=window.OuenkaQuizRules.maskName(correct.quizLines.slice(correct.quizLyricStart,correct.quizLyricStart+correct.quizVisibleLines).join('\n'),correct);$('quizListenStatus').textContent=correct.quizVisibleLines+'フレーズ表示：正解で'+lyricPoints(correct)+'点';$('quizMoreLyrics').hidden=correct.quizVisibleLines>=Math.min(4,correct.quizLines.length)};
$('quizMoreAudio').onclick=()=>hearQuestion(true);$('quizReplay').onclick=()=>hearQuestion();$('quizStop').onclick=()=>{quizToken++;if(quiz)quiz.hearing=false;audio.stop();setListening(false);syncMoreAudio();$('quizReplay').disabled=!!quiz?.answered;$('quizListenStatus').textContent='停止しました。'};$('quizSkip').onclick=()=>answer(null);$('quizNext').onclick=()=>{if(quiz?.answered){quiz.at++;nextQuestion()}};
function quizExcerptLabel(kind,excerpt){
 if(kind==='chord')return '出題箇所はコード進行の全編です。';
 const first=excerpt.startBar,last=first+excerpt.bars-1;
 return '出題箇所は本編の第'+first+(first===last?'小節':'〜第'+last+'小節')+'です。';
}
function endQuizReview(){
 $('quizQuestionReview').disabled=false;
 $('quizReviewStop').hidden=true;
}
$('quizQuestionReview').onclick=async()=>{
 if(!quiz?.answered||!quiz.playedExcerpt)return;
 const token=++quizToken,excerpt=quiz.playedExcerpt,kind=quiz.kind;
 const status=$('quizReviewStatus'),description=quizExcerptLabel(kind,excerpt);
 $('quizQuestionReview').disabled=true;
 $('quizReviewStop').hidden=false;
 status.textContent=description+' 音源を読み込んでいます…';
 try{
  const result=await audio.play(quiz.questions[quiz.at],{mask:true,chordOnly:kind==='chord',replayExcerpt:excerpt,onEnded:()=>{if(token===quizToken)endQuizReview()}});
  if(token!==quizToken)return;
  status.textContent=description;
  if(!result)endQuizReview();
 }catch{
  if(token!==quizToken)return;
  status.textContent=description+' 出題音を再生できませんでした。';
  endQuizReview();
 }
};
$('quizReviewStop').onclick=()=>{quizToken++;audio.stop();endQuizReview();if(quiz?.playedExcerpt)$('quizReviewStatus').textContent=quizExcerptLabel(quiz.kind,quiz.playedExcerpt)};
$('quizAnswerPlay').onclick=()=>{if(quiz?.answered){quizToken++;endQuizReview();if(quiz.playedExcerpt)$('quizReviewStatus').textContent=quizExcerptLabel(quiz.kind,quiz.playedExcerpt);playSong(quiz.questions[quiz.at])}};
async function playSong(song){$('audioStatus').textContent=song.name+' の音源を読み込み中…';try{const result=await audio.play(song);if(result)$('audioStatus').textContent='再生中：'+song.name+' ／ '+song.team+' ／ 制作番号 '+song.productionNumber}catch(error){$('audioStatus').textContent=error.message}}
if(location.hash==='#lyrics'){window.OuenkaNavigation.replace('index.html#homeLyricsSearch')}else{showMode(location.hash.slice(1),false);$('quizHub').hidden=true;loadCatalog()}
})();
