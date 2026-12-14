(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const status=$('auditStatus'),panel=$('auditPanel'),list=$('auditSongs');
  const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[\s・.]/g,'');
  let rows=[];
  function render(){
    const filter=$('auditFilter').value,query=normalize($('auditQuery').value);
    const items=rows.filter(row=>(filter==='all'||row.state===filter)&&normalize(row.name+row.team+row.reading).includes(query));
    $('auditCounts').textContent=items.length+'曲を表示';
    list.replaceChildren();
    const stateLabel={missing:'投手成績あり・チェックなし',checked:'投手チェックあり',unknown:'判定資料なし'};
    for(const row of items){
      const item=document.createElement('li'), name=document.createElement('strong'), details=document.createElement('small');
      name.textContent=row.name+' ／ 制作番号 '+row.number;
      details.textContent=row.team+' ／ '+stateLabel[row.state];
      item.append(name,details);list.append(item);
    }
  }
  async function load(){
    if(!window.OuenkaCreatorPassword?.unlocked()){status.textContent='管理者用設定から認証して開いてください。';return}
    status.textContent='登録曲と投手成績を照合中…';
    try{
      const read=async url=>{
        const result=await fetch(url,{signal:AbortSignal.timeout(18000)});
        if(!result.ok)throw Error();return result.json();
      };
      const [catalog,directory,pitchers]=await Promise.all([
        read('https://ouenka-base-data.ninzin5600.workers.dev/songs'),
        read('npb-player-directory.json'),read('pitcher-stats-index.json')
      ]);
      const names=new Map();
      for(const player of directory.players){
        const id=player.sourceUrl?.match(/(\d{8})\.html/)?.[1];
        if(!id)continue;
        for(const name of new Set([player.name,...(player.aliases||[])].map(normalize))){
          if(!names.has(name))names.set(name,[]);
          names.get(name).push({id,club:normalize(player.team)});
        }
      }
      const clubMatches=(a,b)=>!!(a&&b&&(a===b||Math.min(a.length,b.length)>=3&&(a.includes(b)||b.includes(a))));
      rows=catalog.songs.filter(song=>!Number(song.is_generic)&&!Number(song.is_chance_theme)&&!Number(song.is_other_theme)).map(song=>{
        const name=song.player_name??song.name,team=song.team||'',club=normalize(team);
        const possible=new Set((names.get(normalize(name))||[]).filter(player=>
          clubMatches(player.club,club)||pitchers[player.id]?.some(value=>clubMatches(normalize(value),club))
        ).map(player=>player.id));
        const pitcher=possible.size===1&&!!pitchers[[...possible][0]];
        return {name,team,reading:song.reading||'',number:song.production_number??song.productionNumber,
          state:Number(song.is_pitcher_song)?'checked':pitcher?'missing':'unknown'};
      });
      status.textContent='投手チェックなし '+rows.filter(row=>row.state==='missing').length+'曲 ／ チェックあり '+rows.filter(row=>row.state==='checked').length+'曲';
      panel.hidden=false;render();
    }catch{status.textContent='照合データを読み込めませんでした。通信状態を確認して開き直してください。'}
  }
  $('auditFilter').onchange=render;$('auditQuery').oninput=render;load();
})();
