/* A ranking is an ordered list of distinct registered songs, not players. */
((root,factory)=>{
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OuenkaMyRankingPolicy=api;
})(typeof window==='object'?window:globalThis,()=>{
 'use strict';
 const LIMIT=100;
 const name=s=>String(s?.player_name??s?.name??'').normalize('NFKC').trim();
 const number=s=>String(s?.production_number??s?.productionNumber??'').trim();
 const key=s=>name(s)&&number(s)?name(s)+'#'+number(s):'';
 function normalize(rows){
  const seen=new Set(),result=[];
  for(const row of Array.isArray(rows)?rows:[]){const id=key(row);if(!id||seen.has(id))continue;seen.add(id);result.push(row);if(result.length===LIMIT)break;}
  return result;
 }
 function insert(rows,song,rank,allowDrop=false){
  const next=normalize(rows),id=key(song);
  if(!id)throw Error('登録済みの応援歌を選んでください。');
  if(next.some(row=>key(row)===id))throw Error('この応援歌はすでにランキングに入っています。');
  if(!Number.isInteger(rank)||rank<1||rank>Math.min(LIMIT,next.length+1))throw Error('挿入する順位を確認してください。');
  if(next.length===LIMIT&&!allowDrop)throw Error('100曲登録済みです。100位の曲を外す必要があります。');
  next.splice(rank-1,0,song);const dropped=next.length>LIMIT?next.pop():null;
  return {rows:next,dropped};
 }
 function move(rows,from,to){
  const next=normalize(rows);
  if(![from,to].every(i=>Number.isInteger(i)&&i>=1&&i<=next.length))throw Error('移動する順位を確認してください。');
  const [song]=next.splice(from-1,1);next.splice(to-1,0,song);return next;
 }
 return {LIMIT,key,normalize,insert,move};
});
