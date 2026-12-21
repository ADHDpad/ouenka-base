(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.OuenkaRandomMedleyPolicy=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const flag=v=>['1','true'].includes(String(v??'').trim().toLowerCase());
 const modes=['all','exclude','only'];
 const mode=(v,fallback)=>modes.includes(v)?v:fallback;
 const keyOf=s=>{
  const key=String(s.musical_key??s.musicalKey??'').trim().normalize('NFKC').replace(/♯/g,'#').replace(/♭/g,'b');
  return !key||key==='unknown'?'unknown':key;
 };
 function migrate(saved){
  saved=saved||{};
  return {pitcherMode:mode(saved.pitcherMode,saved.excludePitchers?'exclude':'all'),
   genericMode:mode(saved.genericMode,saved.includeGeneric?'all':'exclude'),
   favoriteMode:mode(saved.favoriteMode,saved.favoritesOnly?'only':'all'),
   exclude140:typeof saved.exclude140==='boolean'?saved.exclude140:!saved.include140,
   onePerTeam:!!saved.onePerTeam,wrongOnly:!!saved.wrongOnly,
   keys:Array.isArray(saved.keys)?[...new Set(saved.keys.map(String))]:null};
 }
 const matchMode=(mode,yes)=>mode==='only'?yes:mode==='exclude'?!yes:true;
 function choose(source,options,dep,random=Math.random){
  const seen=new Set(),teams=new Set(options.teams),keys=options.keys===null?null:new Set(options.keys);
  const pool=source.filter(song=>{
   const team=dep.team(song),name=dep.name(song);
   const no=String(song.production_number??song.productionNumber??'').trim(),id=dep.norm(name)+'#'+no;
   if(!name||!no||!teams.has(team)||dep.japan(team)||seen.has(id)||dep.excluded(song))return false;
   if(options.useStatus!=='all'&&dep.inUse(song)!==(options.useStatus==='active'))return false;
   if(!matchMode(options.pitcherMode,dep.pitcher(song))||!matchMode(options.genericMode,flag(song.is_generic??song.isGeneric)))return false;
   if(!matchMode(options.favoriteMode,dep.favorite(song))||options.wrongOnly&&!dep.wrong(song))return false;
   if(options.exclude140&&dep.tempo(song)===140||keys&&!keys.has(keyOf(song)))return false;
   seen.add(id);return true;
  });
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
  const used=new Set();
  const picked=options.onePerTeam?pool.filter(song=>{const team=dep.team(song);if(used.has(team))return false;used.add(team);return true;}):pool;
  return options.limit==null?picked:picked.slice(0,options.limit);
 }
 return {migrate,keyOf,choose};
});
