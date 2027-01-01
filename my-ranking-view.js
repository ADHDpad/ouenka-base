/* MYランキング uses the same visual vocabulary as individual search and favorites.
   Keep its rank, transport and drag controls separate from the song artwork. */
(() => {
 'use strict';
 const FALLBACK=['#52788e','#90a9c9','#1e2b40'];
 const nameOf=s=>String(s?.player_name??s?.name??'').trim();
 const numberOf=s=>String(s?.production_number??s?.productionNumber??'').trim();
 const lyricOf=s=>String(s?.lyrics||s?.lyric||'').replace(/<br\s*\/?\s*>/gi,' ').replace(/\\n/g,' ').replace(/\s+/g,' ').trim()||'歌詞未登録';
 function status(song){
  const value=[song?.player_type,song?.playerType,song?.active,song?.is_active,song?.isActive,song?.usageStatus].find(v=>v!==undefined&&v!==null&&String(v).trim()!=='');
  const text=String(value??'').trim().toLowerCase();
  if(['使用中','現在使用','現役','active','current','1','true'].includes(text))return 'active';
  if(['未使用','現在未使用','引退','ob','inactive','0','false'].includes(text))return 'inactive';
  return '';
 }
 function paletteOf(team){return window.OuenkaTeamColors?.get(team)||FALLBACK}
 function element(tag,className,text){
  const node=document.createElement(tag);node.className=className;
  if(text!==undefined)node.textContent=text;
  return node;
 }
 function candidate(song,rank,select){
  const team=String(song.team||''),palette=paletteOf(team);
  const card=element('div','search-candidate lyric-search-candidate rank-result');
  card.dataset.team=team;
  card.dataset.registered=String(!!rank);
  card.dataset.gradientReady='1';
  ['--candidate-team','--candidate-light','--candidate-dark'].forEach((key,index)=>card.style.setProperty(key,palette[index]));
  const stops=window.OuenkaTeamColors?.stops?.(window.OuenkaTeamColors?.getWidth?.(team)??100);
  stops?.forEach((stop,index)=>card.style.setProperty('--team-gradient-'+index,(stop*100)+'%'));
  const name=element('strong','candidate-name',nameOf(song));
  const meta=element('small','candidate-team',(team||'球団未設定')+' ／ 制作番号 '+numberOf(song)+(rank?' ／ '+rank+'位に登録済み':''));
  const lyric=element('small','candidate-lyric',lyricOf(song));
  const hit=element('button','rank-candidate-hit');hit.type='button';hit.disabled=!!rank;
  hit.setAttribute('aria-label',rank?nameOf(song)+'は'+rank+'位に登録済み':nameOf(song)+'をランキングへ挿入');
  hit.onclick=()=>{if(!rank)select(song)};
  card.append(name,meta,lyric,hit);
  const star=window.OuenkaFavorites?.button?.(song);
  if(star)card.append(star);
  return card;
 }
 function card(row,song){
  const team=String(song.team||'その他'),palette=paletteOf(team),accent=palette[0];
  const ink=window.OuenkaTeamColors?.ink([accent,accent,accent])||'#fff';
  row.classList.add('favorite-row','my-ranking-card');
  row.style.setProperty('--favorite-accent',accent);
  row.style.setProperty('--favorite-accent-ink',ink);
  const wrap=row.querySelector('.search-wrap'),old=wrap.querySelector('.my-rank-song-info');
  const info=element('div','favorite-song-info my-rank-song-info');
  const name=element('strong','favorite-name',nameOf(song));
  const meta=element('div','favorite-meta');
  meta.append(element('span','favorite-team-label',team));
  const usage=status(song);
  if(usage){
   const badge=element('span','favorite-status',usage==='active'?'使用中':'未使用');
   badge.dataset.active=String(usage==='active');meta.append(badge);
  }
  if(numberOf(song))meta.append(element('span','rank-production-number','制作番号 '+numberOf(song)));
  const lyric=element('small','favorite-lyric',lyricOf(song));lyric.title=lyric.textContent;
  info.append(name,meta,lyric);
  if(old)old.replaceWith(info);else wrap.append(info);
 }
 function refresh(row,source={}){
  const oldLyrics=row.dataset.lyrics||'',oldTeam=row.dataset.team||'',oldUsage=row.dataset.usageStatus||'',oldReading=row.dataset.reading||'';
  const lyric=String(source.lyrics||source.lyric||'').replace(/<br\s*\/?\s*>/gi,'\n').replace(/\\n/g,'\n');
  if(lyric)row.dataset.lyrics=lyric;
  if(source.team)row.dataset.team=source.team;
  const reading=source.reading||source.furigana||source.kana||source.name_kana||source.player_reading;if(reading)row.dataset.reading=String(reading);
  const usage=status(source);if(usage)row.dataset.usageStatus=usage;
  card(row,{name:row.querySelector('.player-search').value,productionNumber:row.dataset.productionNumber,team:row.dataset.team,lyrics:row.dataset.lyrics,usageStatus:row.dataset.usageStatus});
  return oldLyrics!==row.dataset.lyrics||oldTeam!==row.dataset.team||oldUsage!==(row.dataset.usageStatus||'')||oldReading!==(row.dataset.reading||'');
 }
 window.OuenkaMyRankingView={candidate,card,refresh,status,lyricOf};
})();
