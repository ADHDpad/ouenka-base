(()=>{'use strict';
const key=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('ja-JP').replace(/[\s・･。、，,.!！?？「」『』()（）]/g,'');
function shuffled(items){const copy=[...items];for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]]}return copy}
// Balance the players shown as choices within a quiz and across recent quizzes.
const choiceHistoryKey='ouenka_quiz_choice_history_v1',choiceHistoryLimit=20;
let choiceMemory=[];const choiceNames=new WeakMap();
function choicePlayer(value){
 if(value&&typeof value==='object'&&choiceNames.has(value))return choiceNames.get(value);
 const name=String(typeof value==='string'?value:value?.name??'').normalize('NFKC').replace(/(?:\s*\([^()]*\)\s*)+$/g,'').trim();
 const id=key(name);if(value&&typeof value==='object')choiceNames.set(value,id);return id;
}
function choiceHistory(){
 try{const saved=JSON.parse(localStorage.getItem(choiceHistoryKey)||'null');if(Array.isArray(saved))choiceMemory=saved.filter(r=>r&&typeof r.id==='string'&&Array.isArray(r.names)).slice(-choiceHistoryLimit)}catch{}
 return choiceMemory;
}
function recordChoiceExposure(id,choices){
 const names=[...new Set(choices.map(choicePlayer).filter(Boolean))];
 if(!names.length)return;
 const rounds=choiceHistory();if(rounds.some(r=>r.id===id))return;
 choiceMemory=[...rounds,{id:String(id),names}].slice(-choiceHistoryLimit);
 try{localStorage.setItem(choiceHistoryKey,JSON.stringify(choiceMemory))}catch{}
}
function createChoiceRotation(history=choiceHistory()){
 const past=history.map(r=>new Set(r.names)),rounds=[],counts=new Map(),pastCounts=new Map();
 for(const names of past)for(const id of names)pastCounts.set(id,(pastCounts.get(id)||0)+1);
 function record(choices){
  const ids=new Set(choices.map(choicePlayer).filter(Boolean));rounds.push(ids);
  for(const id of ids)counts.set(id,(counts.get(id)||0)+1);
 }
 function pick(candidates,needed,correct){
  if(needed<=0)return [];
  const last=[...past,...rounds].slice(-2);
  const recent=id=>last.some(r=>r.has(id))?1:0;
  const usage=id=>counts.get(id)||0;
  const prior=id=>pastCounts.get(id)||0;
  const sorted=shuffled(candidates).map(song=>({song,id:choicePlayer(song)})).sort((a,b)=>recent(a.id)-recent(b.id)||usage(a.id)-usage(b.id)||prior(a.id)-prior(b.id));
  const seen=new Set([choicePlayer(correct)]),result=[],fallback=[];
  for(const {song,id} of sorted){
   if(seen.has(id)){fallback.push(song);continue}
   seen.add(id);result.push(song);if(result.length===needed)return result;
  }
  // Narrow filters may force reuse; never broaden the eligible pool or lower the choice count.
  return [...result,...fallback].slice(0,needed);
 }
 return {record,pick};
}
// A per-song shuffled order is used across new questions, not across replays.
const rotationKey='ouenka_quiz_excerpt_rotation_v1';
let memoryRotations={};
function nextExcerptRotation(song){
 let state=memoryRotations;
 try{const saved=JSON.parse(localStorage.getItem(rotationKey)||'null');if(saved&&typeof saved==='object'&&!Array.isArray(saved))state=saved}catch{}
 const id=JSON.stringify([String(song.name??song.player_name??'').normalize('NFKC'),String(song.productionNumber??song.production_number??1)]);
 const previous=state[id],valid=Number.isFinite(previous?.randomValue)&&previous.randomValue>=0&&previous.randomValue<1&&Number.isSafeInteger(previous.randomCycle)&&previous.randomCycle>=0&&previous.randomCycle<2147483647;
 const rotation=valid?{randomValue:previous.randomValue,randomCycle:previous.randomCycle+1}:{randomValue:Math.random(),randomCycle:0};
 delete state[id];state[id]=rotation;
 const ids=Object.keys(state);for(let i=0;i<ids.length-3000;i++)delete state[ids[i]];
 memoryRotations=state;try{localStorage.setItem(rotationKey,JSON.stringify(state))}catch{}
 return rotation;
}
function randomIndex(length,options){
 const value=Number.isFinite(options.randomValue)?Math.max(0,Math.min(.999999999,options.randomValue)):Math.random();
 if(!Number.isSafeInteger(options.randomCycle)||options.randomCycle<0)return Math.floor(value*length);
 // Stable seeded permutation, stepped once each time this song is set as a new question.
 const order=Array.from({length},(_,i)=>i);let seed=Math.floor(value*0x100000000)>>>0;
 for(let i=length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=Math.floor(seed/0x100000000*(i+1));[order[i],order[j]]=[order[j],order[i]]}
 return order[options.randomCycle%length];
}
// Zero-based bar numbers. Only the initial phrase is restricted; hints may include bar 5.
function initialBars(available,options={}){
 const room=options.random?available-3:available;
 const count=options.growFromOne?1:Math.min(Math.max(1,Math.floor(Number(options.bars)||1)),room);
 const custom=!options.random&&options.excerpt==='custom';
 const first=options.random?1:custom?Math.max(0,Math.floor(Number(options.startBar)||1)-1):0;
 const last=options.random?available-(options.growFromOne?1:count)-2:custom?Math.min(first,available-count):options.noteCounts?available-count:0;
 const excluded=new Set(options.excludedStartBars||[]),candidates=[];
 for(let bar=first;bar<=last;bar++)if(bar!==4&&!excluded.has(bar)&&(!options.noteCounts||options.noteCounts[bar]>=6))candidates.push(bar);
 return candidates;
}
function excerpt(duration,options={},barSeconds=(60/170)*4){
 if(!(duration>0))throw Error('音源の長さを確認できません。');
 const available=Math.floor((duration+.001)/barSeconds);
 if(options.unit==='bars'){
  if(available<1)throw Error('1小節分の長さがない音源です。');
  const room=options.random?available-3:available;
  if(room<1)throw Error('最初の1小節・最後の2小節を除いて出題できる区間がありません。');
  const count=Math.min(Math.max(1,Math.floor(Number(options.bars)||1)),room);
  let startBar=0;
  if(Number.isFinite(options.start)){
   // A recorded start is a replay or hint: it must not be selected again.
   startBar=options.random?Math.max(1,Math.min(available-3,Math.round(options.start/barSeconds))):Math.max(0,Math.round(options.start/barSeconds));
  }else{
   const candidates=initialBars(available,options);
   if(!candidates.length){
    const error=new Error(options.excludedStartBars?.length?'選択肢とメロディーが重複しない開始小節がありません。':'5小節目を除き、6音以上ある出題可能な開始小節がありません。');
    error.code='QUIZ_NO_START_BAR';throw error;
   }
   startBar=options.random?candidates[randomIndex(candidates.length,options)]:candidates[0];
  }
  if(startBar>=available)throw Error('指定した開始小節が音源の長さを超えています。');
  const first=options.random?1:0,end=options.random?available-2:available;
  let bars=Math.min(count,end-startBar);
  if(options.growFromOne){
   // Use the room's seed so a replay or reconnect reconstructs the same hints.
   let seed=Math.floor((options.randomValue??0)*0x100000000)>>>0;
   bars=1;
   while(bars<count){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const canPrepend=startBar>first,canAppend=startBar+bars<end;
    if(canPrepend&&(!canAppend||seed<0x80000000))startBar--;
    bars++;
   }
  }else if(options.extendExcerpt){
   const previousBars=options.extendExcerpt.bars;
   const canPrepend=startBar>first,canAppend=startBar+previousBars<end;
   if(canPrepend&&(!canAppend||Math.random()<.5))startBar--;
   bars=previousBars+Number(canPrepend||canAppend);
  }
  const start=startBar*barSeconds;
  if(options.throughEnd)return {start,duration:duration-start,bars:available-startBar,startBar:startBar+1,maxBars:available-first};
  const seconds=Math.min(bars*barSeconds,duration-start);
  return {start,duration:seconds,bars,startBar:startBar+1,maxBars:end-first};
 }
 const requested=Math.max(.001,Number(options.seconds)||duration);
 if(options.random){
  const from=barSeconds,to=(available-2)*barSeconds;
  if(to<=from)throw Error('最初の1小節・最後の2小節を除いて出題できる区間がありません。');
  const clip=Math.min(requested,to-from),last=to-clip;
  const start=Number.isFinite(options.start)?Math.max(from,Math.min(last,options.start)):from+(Number.isFinite(options.randomValue)?Math.max(0,Math.min(.999999999,options.randomValue)):Math.random())*Math.max(0,last-from);
  return {start,duration:clip};
 }
 const clip=Math.min(requested,duration),start=Number.isFinite(options.start)?Math.min(Math.max(0,options.start),Math.max(0,duration-clip)):0;
 return {start,duration:clip};
}
let knownNames=[],knownPattern=null,nameAliases=new Map(),lyricCatalogs=new WeakMap();
const namePattern=part=>Array.from(String(part).normalize('NFKC').replace(/[\s　・･]/g,'')).map(c=>c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('[\\s　・･]*');
function setPlayerNames(players=[]){
 knownNames=[];nameAliases=new Map();
 for(const p of players){const full=String(p.name||p.player_name||'').replace(/[（(][^）)]*[）)]/g,'').trim();if(!full)continue;knownNames.push(full);const aliases=[...(Array.isArray(p.aliases)?p.aliases:[]),...full.split(/[\s　・･]+/)];nameAliases.set(key(full),[...(nameAliases.get(key(full))||[]),...aliases])}
 knownNames=[...new Set(knownNames)].filter(n=>Array.from(n).length>=2).sort((a,b)=>b.length-a.length);knownPattern=knownNames.length?new RegExp(knownNames.map(namePattern).join('|'),'gi'):null;lyricCatalogs=new WeakMap();
}
function autoMaskName(text,song){
 const name=typeof song==='string'?song:String(song?.name||song?.player_name||''),plain=name.replace(/[（(][^）)]*[）)]/g,'');
 let own=nameAliases.get(key(plain))||[];
 if(!own.length){const related=knownNames.find(n=>key(n).length>=3&&(key(plain).endsWith(key(n))||key(n).endsWith(key(plain))));if(related)own=nameAliases.get(key(related))||[]}
 const pieces=[plain,...plain.split(/[\s　・･]+/),...own,...(typeof song==='object'&&Array.isArray(song.aliases)?song.aliases:[])].filter(Boolean).sort((a,b)=>b.length-a.length);
 const hide=match=>match.replace(/[^\s　]/gu,'〇');let result=String(text).normalize('NFKC');if(knownPattern)result=result.replace(knownPattern,hide);
 for(const part of new Set(pieces)){const pattern=namePattern(part);if(pattern)result=result.replace(new RegExp(pattern,'gi'),hide)}
 return result;
}
function review(song){try{const r=typeof song.lyric_review==='string'?JSON.parse(song.lyric_review):song.lyric_review;return r&&r.lyrics===song.lyrics?r:null}catch{return null}}
function maskName(text,song){
 const r=review(song),raw=String(text).normalize('NFKC');let masked=autoMaskName(raw,song);
 if(!r)return masked;
 const apply=(word,hide)=>{word=String(word).normalize('NFKC');if(!word)return;let at=0;while((at=raw.indexOf(word,at))!==-1){masked=masked.slice(0,at)+(hide?word.replace(/[^\s　]/g,'〇'):word)+masked.slice(at+word.length);at+=word.length}};
 for(const w of r.remove||[])apply(w,false);for(const w of r.add||[])apply(w,true);return masked;
}
function lyricGroups(allSongs){
 if(lyricCatalogs.has(allSongs))return lyricCatalogs.get(allSongs);
 const groups=new Map();for(const song of allSongs){const id=key(song.name);if(!groups.has(id))groups.set(id,{id,song,lyrics:[]});groups.get(id).lyrics.push(key(maskName(mainLyrics(song).join("\n"),song)))}
 const result=[...groups.values()];lyricCatalogs.set(allSongs,result);return result;
}
function lyricsQuestion(song,allSongs,lineCount='2',options={}){
 if(!review(song)?.approved)return null;
 const needed=options.minAlternatives===0?0:Math.max(1,Math.min(9,Number(options.minAlternatives)||3));
 const lines=mainLyrics(song);
 if(!lines.length)return null;
 const requested=Math.min(4,lines.length,Math.max(1,Number(lineCount)||1));
 const indices=shuffled(lines.map((_,i)=>i));
 const distinct=line=>new Set(Array.from(maskName(line,song).normalize('NFKC').toLocaleLowerCase('ja-JP')).filter(character=>character!=='〇'&&/[\p{L}\p{N}]/u.test(character))).size;
 const preferred=indices.filter(offset=>distinct(lines[offset])>=5);
 const offsets=preferred.length
  ?[...preferred.filter(offset=>offset+requested<=lines.length),...preferred.filter(offset=>offset+requested>lines.length)]
  :indices.filter(offset=>offset+requested<=lines.length);
 for(const offset of offsets){
  const count=Math.min(requested,lines.length-offset);
  const raw=lines.slice(offset,offset+count).join('\n'),prompt=maskName(raw,song);
  if(key(prompt).replace(/〇/g,'').length<2)continue;
  const fragment=key(prompt),groups=lyricGroups(allSongs);
  const candidates=needed?groups.filter(group=>group.id!==key(song.name)&&!group.lyrics.some(lyrics=>lyrics.includes(fragment))).map(group=>group.song):[];
  const alternatives=options.choiceRotation?options.choiceRotation.pick(candidates,needed,song):shuffled(candidates).slice(0,needed);
  if(alternatives.length>=needed)return {prompt,fragment,lines,offset,count,acceptedNames:groups.filter(group=>group.lyrics.some(lyrics=>lyrics.includes(fragment))).map(group=>group.song.name),alternatives};
 }
 return null;
}
const soundKeyCache=new WeakMap(),audioGroupCache=new WeakMap();
function soundKeys(song){
 if(soundKeyCache.has(song))return soundKeyCache.get(song);
 const result=new Set(),source=song.audioSource||{},reuseName=song.reuseName||song.reuse_name||source.reuseName,reuseNumber=song.reuseProductionNumber||song.reuse_production_number||source.reuseProductionNumber;
 const name=reuseName||source.name||song.name,number=reuseNumber||source.productionNumber||song.productionNumber||song.production_number||1;
 result.add('song:'+key(name)+'#'+String(number));
 for(const field of ['melodyUrl','melody_url','melody_filename','audioUrl','audio_url','audio_filename']){
  const value=String(song[field]||'').trim();if(!value.includes('/'))continue;
  try{const url=new URL(value,'https://adhdpad.github.io/ouenka-base/');url.search='';url.hash='';result.add('path:'+url.href);
   const parts=decodeURIComponent(url.pathname).split('/'),at=parts.indexOf('データ');if(at>=0&&parts[at+1]&&/^\d+$/.test(parts[at+2]||''))result.add('song:'+key(parts[at+1])+'#'+parts[at+2]);
  }catch{}
 }
 soundKeyCache.set(song,result);return result;
}
function chordPool(song,allSongs,lengths,keyOf){
 const bars=lengths.get(keyOf(song));
 if(!bars)return [];
 return bars>=8?allSongs.filter(candidate=>lengths.get(keyOf(candidate))>=8):allSongs;
}
function audioAlternatives(song,allSongs,needed,{matchTempo=false,choiceRotation=null}={}){
 if(needed<=0)return [];
 const bpm=item=>Number(item.tempo??item.bpm);
 const questionTempo=bpm(song);
 const restrictTempo=matchTempo&&[140,170].includes(questionTempo);
 const own=soundKeys(song);let groups=audioGroupCache.get(allSongs);if(!groups){groups=new Map();for(const other of allSongs){const id=key(other.name);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(other)}audioGroupCache.set(allSongs,groups)}
 const result=[];
 for(const versions of shuffled([...groups.values()])){
  if(key(versions[0].name)===key(song.name)||versions.some(other=>[...soundKeys(other)].some(id=>own.has(id))))continue;
  const candidate=restrictTempo?versions.find(item=>bpm(item)===questionTempo):versions[0];
  if(!candidate)continue;
  result.push(candidate);if(!choiceRotation&&result.length>=needed)break;
 }
 return choiceRotation?choiceRotation.pick(result,needed,song):result;
}
function mainLyrics(song){
 const unknown=line=>/^(?:[（(【\[]\s*)?(?:歌詞\s*)?(?:不明|なし|無し|未登録|未設定|準備中|調査中)(?:\s*[）)】\]])?[。.!！]*$/.test(line)||/^[—－ー\-\s]+$/.test(line);
 const text=String(song.lyrics||'').replace(/<br\s*\/?\s*>/gi,'\n').replace(/\\n/g,'\n').replace(/(【(?:前奏|本編|歌詞|メイン)】|\[(?:前奏|本編|歌詞|メイン)\])/g,'\n$1\n');
 let intro=false;const lines=[];
 for(const raw of text.split(/\r?\n/)){const line=raw.trim();if(/^[【\[]?前奏[】\]:：]?$/.test(line)){intro=true;continue}if(/^[【\[]?(?:本編|歌詞|メイン)[】\]:：]?$/.test(line)){intro=false;continue}if(!intro&&line&&!unknown(line))lines.push(line)}
 return lines.slice(Math.max(0,Number(song.lyricsIntroLines||song.lyrics_intro_lines)||0));
}
function validLyrics(song){return mainLyrics(song).length>0}
function sameBody(a,b){const group=s=>s.mainMelodyGroup||s.main_melody_group||s.body_group_id;if(group(a)&&group(b))return String(group(a))===String(group(b));const source=s=>{const r=s.audioSource||{};return key(s.reuseName||s.reuse_name||r.reuseName||r.name||s.name)+'#'+String(s.reuseProductionNumber||s.reuse_production_number||r.reuseProductionNumber||r.productionNumber||s.productionNumber||s.production_number||1)};if(source(a)===source(b))return true;const melody=s=>String(s.melodyUrl||s.melody_url||s.melody_filename||'');return !!melody(a)&&melody(a).includes('/')&&melody(a)===melody(b)}

function lyricsMatch(song,prompt){const body=key(maskName(mainLyrics(song).join('\n'),song)),asked=key(prompt);return !!asked&&body.includes(asked)}
const isPitcherSong=song=>window.OuenkaSongRegistrationFlags?.pitcher(song)??[true,1,"1","true"].includes(song.is_pitcher_song??song.isPitcherSong);
window.OuenkaQuizRules={createChoiceRotation,recordChoiceExposure,nextExcerptRotation,chordPool,review,autoMaskName,isPitcherSong,initialBars,excerpt,maskName,setPlayerNames,lyricsQuestion,audioAlternatives,key,mainLyrics,validLyrics,sameBody,lyricsMatch};
})();
