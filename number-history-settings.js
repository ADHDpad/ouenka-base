(()=>{
 'use strict';
 const endpoint='https://ouenka-base-data.ninzin5600.workers.dev/songs/number-history';
 function install(admin){
  const section=document.createElement('section');
  section.className='card';
  section.id='uniformNumberHistory';
  section.innerHTML=`<h2>背番号変更履歴</h2>
   <div class="share-body">
    <form>
     <label>球団 <select name="team" required></select></label>
     <label>選手 <select name="player" required></select></label>
     <label>変更年 <input type="number" name="year" min="1936" max="2100" required></label>
     <label>変更前の背番号 <input type="text" name="previous" inputmode="numeric" maxlength="3" required></label>
     <label>変更後の背番号 <input type="text" name="next" inputmode="numeric" maxlength="3" required></label>
     <button type="submit">変更履歴を保存</button>
    </form>
    <p role="status"></p>
    <h3>選手の変更履歴</h3><ul></ul>
   </div>`;
  admin.append(section);
  const form=section.querySelector('form'),fields=form.elements,status=section.querySelector('[role="status"]');
  const list=section.querySelector('ul'),save=form.querySelector('button');
  const team=fields.namedItem('team'),player=fields.namedItem('player'),year=fields.namedItem('year');
  const previous=fields.namedItem('previous'),next=fields.namedItem('next');
  year.value=String(new Date(Date.now()+9*3600000).getUTCFullYear());
  let songs=[],history=[],loaded=false,loading=false,saving=false;
  const formatNumber=value=>String(value).normalize('NFKC').trim();
  function renderHistory(){
   const changes=history.filter(item=>item.team===team.value&&item.player===player.value).sort((a,b)=>b.year-a.year);
   list.replaceChildren();
   if(!changes.length){
    const empty=document.createElement('li');empty.textContent=player.value?'変更履歴はありません。':'球団と選手を選んでください。';list.append(empty);
   }
   const period=(first,last)=>{
    if(first==null)return last+'年まで';
    if(last==null)return first+'年から';
    return first===last?first+'年':first+'〜'+last+'年';
   };
   for(const [index,change] of changes.entries()){
    const row=document.createElement('li');
    const label=document.createElement('span');
    const older=changes[index+1],newer=changes[index-1];
    label.textContent=period(older?.year,change.year-1)+' '+change.previous+' → '+
     period(change.year,newer?newer.year-1:null)+' '+change.next+'　';
    const button=document.createElement('button');button.type='button';button.textContent='編集';
    button.onclick=()=>{
     year.value=String(change.year);previous.value=change.previous;next.value=change.next;year.focus();
    };
    row.append(label,button);list.append(row);
   }
   save.disabled=saving||!player.value;
  }
  function renderPlayers(){
   const names=new Set(songs.filter(song=>song.team===team.value).map(song=>song.player_name).filter(Boolean));
   for(const change of history)if(change.team===team.value)names.add(change.player);
   player.replaceChildren(new Option('選手を選択',''),...[...names].sort((a,b)=>a.localeCompare(b,'ja')).map(name=>new Option(name,name)));
   renderHistory();
  }
  async function request(options){
   const response=await window.OuenkaCreatorPassword.fetch(endpoint,options);
   const data=await response.json().catch(()=>null);
   if(response.status===404)throw Error('背番号変更履歴を使うにはWorkerの更新が必要です。');
   if(!response.ok||!data?.ok)throw Error(data?.error||'背番号変更履歴を読み込めませんでした。');
   return data;
  }
  async function load(){
   if(loaded||loading)return;
   loading=true;save.disabled=true;status.textContent='選手と変更履歴を読み込んでいます…';
   try{
    const [response,data]=await Promise.all([fetch(endpoint.replace('/number-history',''),{cache:'no-store'}),request()]);
    const catalog=await response.json();
    if(!response.ok||!Array.isArray(catalog.songs))throw Error('選手一覧を読み込めませんでした。');
    songs=catalog.songs;history=data.history;
    const teams=[...new Set([...songs.map(song=>song.team),...history.map(item=>item.team)].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'));
    team.replaceChildren(new Option('球団を選択',''),...teams.map(name=>new Option(name,name)));
    loaded=true;renderPlayers();status.textContent='';
   }catch(error){status.textContent=error.message;}
   finally{loading=false;}
  }
  team.onchange=()=>{previous.value=next.value='';renderPlayers();};
  player.onchange=()=>{previous.value=next.value='';renderHistory();};
  section.addEventListener('settings-open',load);
  form.onsubmit=async event=>{
   event.preventDefault();
   if(saving||!loaded||!player.value)return;
   const change={team:team.value,player:player.value,year:year.valueAsNumber,previous:formatNumber(previous.value),next:formatNumber(next.value)};
   if(!/^\d{1,3}$/.test(change.previous)||!/^\d{1,3}$/.test(change.next)||change.previous===change.next){
    status.textContent='変更前後に異なる背番号を入力してください。';return;
   }
   saving=true;save.disabled=true;status.textContent='保存中…';
   try{
    const data=await request({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(change)});
    history=data.history;status.textContent='背番号変更履歴を保存しました。';
   }catch(error){status.textContent=error.message;}
   finally{saving=false;renderHistory();}
  };
  renderHistory();
 }
 window.OuenkaNumberHistory={install};
})();
