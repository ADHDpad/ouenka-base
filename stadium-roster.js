(() => {
  'use strict';
  const $=id=>document.getElementById(id),open=$('stadiumRosterOpen');
  if(!open)return;
  const dialog=$('stadiumRosterDialog'),date=$('stadiumRosterDate'),team=$('stadiumRosterTeam');
  const list=$('stadiumRosterList'),status=$('stadiumRosterStatus'),source=$('stadiumRosterSource');
  const norm=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[\s・.]/g,'');
  let rows=[],controller;
  function render(){
    list.replaceChildren();
    const visible=rows.filter(player=>!team.value||player.team===team.value);
    status.textContent='応援歌あり '+visible.filter(player=>player.songs.length).length+'人 ／ 登録 '+visible.length+'人';
    for(const player of visible){
      const li=document.createElement('li'),heading=document.createElement('strong');
      heading.textContent=player.number+' '+player.name+' ／ '+player.position;
      const club=document.createElement('small');club.textContent=player.team;li.append(heading,club);
      if(!player.songs.length){const missing=document.createElement('small');missing.textContent='同じ球団の登録曲なし';li.append(missing)}
      for(const song of player.songs){
        const play=document.createElement('button');play.type='button';
        play.textContent='▶ 再生'+(player.songs.length>1?' ／ 制作番号 '+song.productionNumber:'');
        play.onclick=()=>{window.ouenkaHomeQueue=visible.flatMap(player=>player.songs);dialog.close();window.playSongData(song)};
        li.append(play);
      }
      list.append(li);
    }
  }
  async function load(value=''){
    controller?.abort();
    const request=new AbortController();controller=request;
    rows=[];list.replaceChildren();source.hidden=true;team.disabled=true;
    status.textContent='一軍登録一覧を読み込み中…';
    try{
      const [response,songs]=await Promise.all([
        fetch('https://ouenka-base-data.ninzin5600.workers.dev/npb/roster'+(value?'?date='+encodeURIComponent(value):''),{signal:AbortSignal.any([request.signal,AbortSignal.timeout(19000)])}),
        window.OuenkaCatalog.load()
      ]);
      const data=await response.json();
      if(request!==controller||request.signal.aborted)return;
      if(!response.ok||!data.ok)throw Error(data.error||'公式一覧を取得できませんでした。');
      const byName=new Map();
      for(const song of songs){
        if(Number(song.is_generic)||Number(song.is_chance_theme)||Number(song.is_other_theme))continue;
        const key=norm(song.team)+'|'+norm(song.name??song.player_name);
        if(!byName.has(key))byName.set(key,[]);
        byName.get(key).push(song);
      }
      rows=data.players.map(player=>({...player,songs:byName.get(norm(player.team)+'|'+norm(player.name))||[]}));
      date.value=data.date;source.href=data.source;source.hidden=false;
      const previous=team.value,clubs=[...new Set(rows.map(row=>row.team))];
      team.replaceChildren(new Option('全球団',''),...clubs.map(club=>new Option(club,club)));
      if(clubs.includes(previous))team.value=previous;
      team.disabled=false;render();
    }catch(error){if(request===controller&&!request.signal.aborted)status.textContent=error.message||'通信状態を確認してください。'}
  }
  $('stadiumRosterForm').onsubmit=event=>{event.preventDefault();load(date.value)};
  $('stadiumRosterClose').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>controller?.abort());
  team.onchange=render;
  open.onclick=()=>{dialog.showModal();load(date.value)};
})();
