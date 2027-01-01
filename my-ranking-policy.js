/* A ranking is an ordered list of distinct registered songs, not players. */
((root,factory)=>{
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OuenkaMyRankingPolicy=api;
})(typeof window==='object'?window:globalThis,()=>{
 'use strict';
 const name=s=>String(s?.player_name??s?.name??'').normalize('NFKC').trim();
 const number=s=>String(s?.production_number??s?.productionNumber??'').trim();
 const key=s=>name(s)&&number(s)?name(s)+'#'+number(s):'';
 function normalize(rows){
  const seen=new Set(),result=[];
  for(const row of Array.isArray(rows)?rows:[]){const id=key(row);if(!id||seen.has(id))continue;seen.add(id);result.push(row);}
  return result;
 }
 function insert(rows,song,rank){
  const next=normalize(rows),id=key(song);
  if(!id)throw Error('登録済みの応援歌を選んでください。');
  if(next.some(row=>key(row)===id))throw Error('この応援歌はすでにランキングに入っています。');
  if(!Number.isInteger(rank)||rank<1||rank>next.length+1)throw Error('挿入する順位を確認してください。');
  next.splice(rank-1,0,song);
  return {rows:next,dropped:null};
 }
 function move(rows,from,to){
  const next=normalize(rows);
  if(![from,to].every(i=>Number.isInteger(i)&&i>=1&&i<=next.length))throw Error('移動する順位を確認してください。');
  const [song]=next.splice(from-1,1);next.splice(to-1,0,song);return next;
 }
 const compact=value=>String(value??'').normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).replace(/[\s・･]/g,'').toLowerCase();
 const groups=[
  ['福岡ソフトバンクホークス','ソフトバンク','ホークス'],
  ['北海道日本ハムファイターズ','日本ハム','ファイターズ'],
  ['オリックス・バファローズ','オリックス','バファローズ'],
  ['東北楽天ゴールデンイーグルス','楽天','イーグルス'],
  ['埼玉西武ライオンズ','西武','ライオンズ'],
  ['千葉ロッテマリーンズ','ロッテ','マリーンズ'],
  ['読売ジャイアンツ','巨人','読売','ジャイアンツ'],
  ['阪神タイガース','阪神','タイガース'],
  ['横浜DeNAベイスターズ','DeNA','横浜','ベイスターズ','横浜ベイスターズ'],
  ['広島東洋カープ','広島','カープ'],
  ['東京ヤクルトスワローズ','ヤクルト','スワローズ'],
  ['中日ドラゴンズ','中日','ドラゴンズ'],
  ['ブルーウェーブ','オリックス・ブルーウェーブ'],
  ['近鉄','大阪近鉄バファローズ','近鉄バファローズ'],
  ['日本代表','侍ジャパン']
 ];
 const aliases=new Map(groups.flatMap(g=>g.map(alias=>[compact(alias),g[0]])));
 const teamKey=value=>aliases.get(compact(value))||String(value??'').trim()||'その他';
 const labels=new Map(groups.slice(0,12).map(g=>[g[0],g[1]]));
 const teamLabel=value=>labels.get(teamKey(value))||teamKey(value);
 function teamOptions(songs,preferred=[]){
  return [...new Set([...preferred,...groups.map(g=>g[0]),...songs.map(s=>s.team||'その他')].map(teamKey))];
 }
 function matches(song,team,query){
  if(team&&teamKey(song?.team)!==teamKey(team))return false;
  const q=compact(query);
  return !q||[name(song),song?.reading,song?.furigana,song?.kana,song?.name_kana,song?.player_reading].some(value=>compact(value).includes(q));
 }
 return {key,normalize,insert,move,teamKey,teamLabel,teamOptions,matches};
});
