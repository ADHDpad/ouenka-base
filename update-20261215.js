(()=>{'use strict';const $=id=>document.getElementById(id);const mode=location.pathname.endsWith('medley.html')?'medley':'1-9';
const key=m=>'ouenkaToolbar20261215:'+m;
const lineupOrder=['lineupEvaluationButton','lineupSettingsButton','saveLineupButton','loadLineupButton','illustrationButton','playlistShareButton'];
const medleyOrder=['lineupSettingsButton','saveLineupButton','loadLineupButton','illustrationButton','activeRosterButton','favoriteRosterButton','randomSelectButton','playlistShareButton','playlistSaveButton'];
const defaults=m=>m==='medley'?medleyOrder:lineupOrder;
const labels={lineupEvaluationButton:'打順評価',randomSelectButton:'ランダム再生',favoriteRosterButton:'お気に入りから選択',activeRosterButton:'使用中リストから選択',saveLineupButton:'保存',loadLineupButton:'保存済みを読み込み',playlistSaveButton:'プレイリスト',illustrationButton:'挿絵作成',playlistShareButton:'共有コード',lineupSettingsButton:'汎用・流用設定'};function read(m){try{return JSON.parse(localStorage.getItem(key(m)))||null}catch{return null}}function button(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b}function dialog(title){const d=document.createElement('dialog');d.style.cssText='width:min(90vw,480px);max-height:80dvh;overflow:auto;padding:20px;border:0;border-radius:12px';const h=document.createElement('h2');h.textContent=title;d.append(h);document.body.append(d);d.addEventListener('close',()=>d.remove());return d}function apply(){
 const nav=$('lineupTopActions');
 const config=read(mode);
 if(!nav||!Array.isArray(config))return;
 const entries=new Map(config.filter(item=>item&&defaults(mode).includes(item.id)).map(item=>[item.id,item]));
 const buttons=[...entries.keys()].map($).filter(button=>button?.parentElement===nav);
 const slots=[...nav.children].filter(button=>buttons.includes(button)).map(button=>{
  const slot=document.createComment('toolbar position');
  button.replaceWith(slot);
  return slot;
 });
 buttons.forEach((button,index)=>{
  button.style.display=entries.get(button.id).visible===false?'none':'';
  slots[index].replaceWith(button);
 });
}
function setupToolbarSettings(){
 const host=$('user-settings');
 if(!host)return;
 const panel=document.createElement('section');
 panel.id='lineupToolbarSettings';
 panel.className='card titlebar-settings';
 panel.innerHTML='<div class="cardhead">1-9・メドレーのタイトルバーに表示するボタン</div><div class="share-body"></div>';
 const content=panel.querySelector('.share-body');
 const home=host.querySelector('.titlebar-settings');
 if(home)home.after(panel);
 else host.append(panel);
 const picker=document.createElement('div');
 picker.className='toolbar-settings-picker';
 const help=document.createElement('p');
 help.textContent='表示するボタンにチェックを入れ、矢印で並べ替えます。';
 const list=document.createElement('ul');
 const footer=document.createElement('div');
 footer.className='actions';
 list.className='toolbar-choices';
 const status=document.createElement('p');
 status.setAttribute('role','status');
 const drafts=new Map();
 let selected='1-9';
 for(const page of ['1-9','medley']){
  const saved=read(page);
  const ids=defaults(page);
  const rows=Array.isArray(saved)?saved.filter(item=>item&&ids.includes(item.id)):[];
  const draft=new Map(rows.map(item=>[item.id,item.visible!==false]));
  ids.forEach(id=>{if(!draft.has(id))draft.set(id,true)});
  drafts.set(page,[...draft].map(([id,visible])=>({id,visible})));
  const tab=button(page==='medley'?'メドレー':'1-9',()=>{selected=page;status.textContent='';render()});
  tab.dataset.page=page;
  picker.append(tab);
 }
 function render(focusId,direction){
  for(const tab of picker.children)tab.setAttribute('aria-pressed',String(tab.dataset.page===selected));
  list.replaceChildren();
  const draft=drafts.get(selected);
  draft.forEach((item,index)=>{
   const row=document.createElement('li');
   const label=document.createElement('label');
   const check=document.createElement('input');
   check.type='checkbox';
   check.checked=item.visible;
   check.onchange=()=>{item.visible=check.checked;status.textContent='未保存の変更があります。'};
   label.append(check,labels[item.id]);
   row.append(label);
   for(const offset of [-1,1]){
    const up=offset<0;
    const move=button(up?'↑':'↓',()=>{
     [draft[index],draft[index+offset]]=[draft[index+offset],draft[index]];
     status.textContent='未保存の変更があります。';
     render(item.id,offset);
    });
    move.setAttribute('aria-label',labels[item.id]+'を'+(up?'上':'下')+'に移動');
    move.disabled=!draft[index+offset];
    row.append(move);
   }
   list.append(row);
   if(item.id===focusId){
    const target=row.children[direction<0?1:2];
    (target.disabled?check:target).focus();
   }
  });
 }
 footer.append(button('標準に戻す',()=>{
  try{
   localStorage.removeItem(key(selected));
   drafts.set(selected,defaults(selected).map(id=>({id,visible:true})));
   render();
   status.textContent='標準のタイトルバーに戻しました。';
  }catch{status.textContent='設定を戻せませんでした。'}
 }),button('表示項目を保存',()=>{
  try{
   localStorage.setItem(key(selected),JSON.stringify(drafts.get(selected)));
   status.textContent=(selected==='medley'?'メドレー':'1-9')+'の設定を保存しました。';
  }catch{status.textContent='保存できませんでした。'}
 }));
 footer.firstElementChild.className='reset';
 footer.lastElementChild.className='save';
 content.append(picker,help,list,footer,status);
 render();
}
function init(){apply();
if(location.pathname.endsWith('medley.html')){const b=$('playlistSaveButton');if(b){const save=b.onclick;b.onclick=()=>{const d=dialog('プレイリスト');d.className='medley-playlist-dialog';const load=random=>{d.close();const p=dialog(random?'ランダムに読み込むプレイリスト':'読み込むプレイリスト');p.className='medley-playlist-dialog';const lists=OuenkaPlaylists.read().filter(list=>list.songs.length);if(!lists.length){const empty=document.createElement('p');empty.textContent='曲が入ったプレイリストがありません。';p.append(empty)}for(const list of lists){p.append(button(list.name+'（'+list.songs.length+'曲）',()=>{if(!list.songs.length)return;const songs=[...list.songs];if(random)for(let i=songs.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[songs[i],songs[j]]=[songs[j],songs[i]]}if(!confirm('現在のメドレーを入れ替えますか？'))return;sessionStorage.setItem('ouenkaPlaylistImportV1',JSON.stringify({title:list.name,color:list.color,rows:songs.map(s=>({...s,name:s.name||s.player_name,productionNumber:String(s.productionNumber??s.production_number??1)}))}));window.OuenkaNavigation.href='medley.html?from=playlist'}))}p.append(button('閉じる',()=>p.close()));p.showModal()};d.append(button('プレイリストから読み込み',()=>load(false)),button('ランダム読み込み',()=>load(true)),button('プレイリストに登録',()=>{d.close();save()}),button('閉じる',()=>d.close()));d.showModal()}}}if($('homeMenuDialog')){
 const openFromHash=()=>{
  if(location.hash!=='#teamPicker')return;
  window.OuenkaNavigation.setHash('#homeTeams');
  openTeamPicker();
 };
 window.addEventListener('hashchange',openFromHash);
 openFromHash();
}
}
function openTeamPicker(){
 const colors=window.OuenkaTeamColors;
 const teamOrder=window.OUENKA_TEAM_ORDER;
 if(!colors||!teamOrder)return false;
 if(document.querySelector(".team-picker-dialog[open]"))return true;
 const panel=dialog('球団一覧');
 panel.removeAttribute('style');
 panel.className='team-picker-dialog';
 panel.setAttribute('aria-label','球団一覧');
 const heading=document.createElement('header');
 heading.append(panel.firstElementChild,button('閉じる',()=>panel.close()));
 panel.append(heading);

 const order=[...teamOrder.get(),'オールスター'];
 const groups=[
  ['パ・リーグ',teamOrder.DEFAULT.slice(0,6)],
  ['セ・リーグ',teamOrder.DEFAULT.slice(6,12)],
  ['その他',[...teamOrder.DEFAULT.slice(12),'オールスター']]
 ];
 const extraColors={'近鉄':'大阪近鉄バファローズ','ブルーウェーブ':'オリックス・ブルーウェーブ'};
 for(const [label,teams] of groups){
  const section=document.createElement('section');
  const title=document.createElement('h3');
  title.textContent=label;
  const grid=document.createElement('div');
  grid.className='team-picker-grid';
  for(const team of order.filter(name=>teams.includes(name))){
   const link=document.createElement('a');
   link.className='team-picker-choice';
   const edition=team==='日本代表'?'japan':team==='オールスター'?'allstar':'';
   link.href=edition?'team-editions.html?kind='+edition:'team.html?team='+encodeURIComponent(team);
   link.textContent=team;
   link.addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    panel.close();
    window.OuenkaNavigation.href=link.href;
   });
   const colorTeam=extraColors[team]||team;
   const palette=colors.get(colorTeam);
   const useBlackText=team==='福岡ソフトバンクホークス'||team==='阪神タイガース';
   const shade=useBlackText?'':'linear-gradient(#0009,#0009),';
   link.style.setProperty('--team-picker-background',shade+colors.css(palette,colors.getWidth(colorTeam)));
   link.style.setProperty('--team-picker-ink',useBlackText?'#000':'#fff');
   grid.append(link);
  }
  section.append(title,grid);
  panel.append(section);
 }
 panel.showModal();
 return true;
}
if($('homeMenuDialog')){
 document.addEventListener('click',event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const link=event.target.closest('a[href]');
  if(!link)return;
  const url=new URL(link.href,location.href);
  if(url.origin!==location.origin||!['#homeTeams','#teamPicker'].includes(url.hash))return;
  const menu=$('homeMenuDialog');
  const palette=window.OuenkaTeamColors;
  if(!palette||!window.OUENKA_TEAM_ORDER)return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if(menu.open)menu.close();
  openTeamPicker();
 },true);
}
if(location.pathname.endsWith('settings.html'))document.addEventListener('DOMContentLoaded',setupToolbarSettings,{once:true});else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(init,0));else setTimeout(init,0)})();
