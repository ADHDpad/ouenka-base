(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OuenkaRecommendations=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const text=value=>String(value??'').normalize('NFKC').trim();
 const name=s=>text(s?.player_name??s?.name),number=s=>text(s?.production_number??s?.productionNumber??'1');
 const key=s=>name(s)+'#'+number(s);
 function musicalKey(s){
  const match=/^([A-Ga-g])([#♯b♭]?)(?:\s*(major|minor|maj|min|m|長調|短調))?$/i.exec(text(s.musical_key??s.musicalKey));
  if(!match)return '';
  return match[1].toUpperCase()+match[2].replace('#','♯').replace(/b/i,'♭')+(/^(minor|min|m|短調)$/i.test(match[3]||'')?'m':'');
 }
 const tempo=s=>{const n=Number(s.tempo??s.bpm);return Number.isFinite(n)&&n>0?n:null};
 const team=s=>text(s.team);
 function hash(s){let h=2166136261;for(const ch of s){h=Math.imul(h^ch.codePointAt(0),16777619)}return (h>>>0)/4294967296;}
 function recommend(source,{events=[],favorites=[],records={},now=Date.now(),seed='',limit=10}={}){
  const valid=new Map();
  for(const song of source||[]){if(name(song)&&number(song))valid.set(key(song),song)}
  const songs=[...valid.values()],byName=new Map(),byId=new Map(),signals=new Map();
  for(const s of songs){
   const id=key(s),n=name(s);if(!byName.has(n))byName.set(n,[]);byName.get(n).push(s);
   if(s.id!=null)byId.set(String(s.id),s);
   signals.set(id,{plays:0,exact:false,heard:!!records?.[id]?.heard,favorite:false});
  }
  for(const f of Array.isArray(favorites)?favorites:[]){
   const s=(f?.id!=null?byId.get(String(f.id)):null)||valid.get(key(f));
   if(s)signals.get(key(s)).favorite=true;
  }
  for(const event of Array.isArray(events)?events:[]){
   if(event?.kind!=='play'||!name(event))continue;
   let matches=[];
   if(event.songId!=null&&event.songId!==''){const s=byId.get(String(event.songId));if(s)matches=[s]}
   else if(event.productionNumber!=null||event.production_number!=null){const s=valid.get(key(event));if(s)matches=[s]}
   else {
    const versions=byName.get(name(event))||[];
    const heard=versions.filter(s=>signals.get(key(s)).heard);
    matches=heard.length?heard:versions;
   }
   if(!matches.length)continue;
   const parsed=Date.parse(event.date),age=Number.isFinite(parsed)?Math.max(0,(now-parsed)/86400000):90;
   const weight=(.35+.65*Math.exp(-age/45))/matches.length;
   for(const s of matches){const signal=signals.get(key(s));signal.plays+=weight;if(matches.length===1)signal.exact=true}
  }
  const teamWeights=new Map(),keyWeights=new Map(),tempoWeights=new Map(),add=(map,k,v)=>{if(k!==''&&k!==null)map.set(k,(map.get(k)||0)+v)};
  let evidence=0;
  for(const s of songs){
   const signal=signals.get(key(s));
   signal.strength=3*Math.log1p(signal.plays)+(signal.favorite?4:0)+(signal.heard ? .6 : 0);
   if(!signal.strength)continue;
   evidence+=signal.strength;add(teamWeights,team(s),signal.strength);add(keyWeights,musicalKey(s),signal.strength);add(tempoWeights,tempo(s),signal.strength);
  }
  const normalizer=map=>Math.max(0,...map.values());
  const maxTeam=normalizer(teamWeights),maxKey=normalizer(keyWeights),maxTempo=normalizer(tempoWeights);
  const component=(map,max,k)=>max?(map.get(k)||0)/max:0;
  const ranked=songs.map(song=>{
   const signal=signals.get(key(song)),t=component(teamWeights,maxTeam,team(song)),k=component(keyWeights,maxKey,musicalKey(song)),b=component(tempoWeights,maxTempo,tempo(song));
   const known=signal.favorite||signal.heard||signal.exact;
   const affinity=.5*t+.35*k+.15*b;
   return {song,signal,known,affinity,score:affinity,features:[t,k,b],jitter:hash(String(seed)+'|'+key(song))};
  });
  const used=new Set(),teamUsage=new Map(),results=[];
  const take=(pool,n,kind)=>{
   for(let i=0;i<n;i++){
    let best=null,bestScore=-Infinity;
    for(const item of pool){
     if(used.has(key(item.song)))continue;
     const strength=kind==='familiar'?Math.min(1,item.signal.strength/8)*.5:0;
     const score=item.score+strength-(evidence ? .11 : .18)*(teamUsage.get(team(item.song))||0)+item.jitter*(evidence ? .045 : .12);
     if(score>bestScore){bestScore=score;best=item}
    }
    if(!best)break;
    used.add(key(best.song));teamUsage.set(team(best.song),(teamUsage.get(team(best.song))||0)+1);
    const [t,k,b]=best.features;
    let reason,category;
    if(!evidence){reason='いろいろな球団からピックアップ';category='discovery'}
    else if(best.known){reason=best.signal.favorite?'お気に入りの応援歌':best.signal.plays>0?'これまでの再生履歴から':'再生済みの応援歌';category='familiar'}
    else {
     const reasons=[];
     if(t>=.3)reasons.push('よく聴く球団');
     if(k>=.3)reasons.push('好みのキー');
     if(b>=.3)reasons.push('好みのテンポ');
     reason=reasons.length?reasons.slice(0,2).join('・'):'新しい応援歌を発掘';
     category='discovery';
    }
    results.push({song:best.song,reason,category});
   }
  };
  const max=Math.max(0,Math.min(10,Math.floor(Number(limit)||0),songs.length));
  if(!max)return {items:[],hasHistory:Boolean(evidence)};
  const familiar=ranked.filter(item=>item.known),discover=ranked.filter(item=>!item.known);
  // Up to three familiar songs, with the rest reserved for discovery.
  if(evidence){const familiarCount=Math.min(3,familiar.length,max);take(discover,max-familiarCount,'discovery');take(familiar,familiarCount,'familiar');take(ranked,max-results.length,'fill')}
  else take(ranked,max,'discovery');
  return {items:results,hasHistory:Boolean(evidence)};
 }
 return {recommend,key,musicalKey,tempo};
});
