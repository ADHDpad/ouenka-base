(()=>{
'use strict';
function validateBulkShare(data) {
 const invalid=()=>{throw Object.assign(Error('一括共有データの形式を確認してください。'),{status:400});};
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const list=(value,max)=>{if(!Array.isArray(value)||value.length>max)invalid();return value;};
 const text=(value,max,required=false)=>{if(typeof value!=='string'||value.length>max||(required&&!value.trim()))invalid();return value;};
 const hex=value=>{if(!/^#[0-9a-f]{6}$/i.test(value))invalid();return value;};
 const number=(value,min,max)=>{if(!Number.isFinite(value)||value<min||value>max)invalid();return value;};
 const tracks=(value,max)=>list(value,max).map(song=>{
  if(!object(song)||!/^\d{1,10}$/.test(song.productionNumber))invalid();
  return {name:text(song.name,120,true),productionNumber:String(song.productionNumber),team:text(song.team??'',120),reading:text(song.reading??'',120),lyrics:text(song.lyrics??'',10000),id:text(song.id??'',120)};
 });
 const validators={
  playlists:value=>list(value,500).map(item=>{
   if(!object(item))invalid();
   return {id:text(item.id,120,true),name:text(item.name,200,true),color:window.OuenkaTeamColors?.defaults[item.color]?item.color:hex(item.color),songs:tracks(item.songs,5000)};
  }),
  songbook:value=>list(value,20000).map(item=>{
   if(!object(item))invalid();
   const {name,productionNumber}=tracks([item],1)[0],quizResults={};
   for(const kind of ['lyrics','audio','chord','blank','mix'])if(typeof item.quizResults?.[kind]==='boolean')quizResults[kind]=item.quizResults[kind];
   return {name,productionNumber,heard:item.heard===true,quizCorrect:item.quizCorrect===true,quizResults};
  }),
  favorites:value=>tracks(value,5000),
  menu:value=>value===null?null:list(value,100).map(item=>text(item,50,true)),
  teamOrder:value=>list(value,50).map(item=>text(item,120,true)),
  teamColors:value=>{
   if(!Array.isArray(value))invalid();
   return list(value,50).map(item=>{
    if(!object(item)||!Array.isArray(item.colors)||item.colors.length!==3)invalid();
    return {team:text(item.team,120,true),colors:item.colors.map(hex),width:number(item.width,5,100)};
   });
  },
  theme:value=>{
   if(value===null)return null;
   if(!object(value))invalid();
   const theme={main:hex(value.main),background:hex(value.background)};
   for(const key of ['end','gradientTail','buttonText','titleText','barText'])if(value[key]!=null)theme[key]=hex(value[key]);
   for(const key of ['gradient','randomOnOpen','buttonBorder'])if(typeof value[key]==='boolean')theme[key]=value[key];
   if(value.angle!=null)theme.angle=number(value.angle,0,360);
   if(value.gradientWidth!=null)theme.gradientWidth=number(value.gradientWidth,5,100);
   for(const [key,values] of Object.entries({menuBar:['main','white'],menuButton:['main','white','gradient','transparent','bar'],buttonBackground:['solid','gradient','titlebar']})){
    if(values.includes(value[key]))theme[key]=value[key];
   }
   return theme;
  }
 };
 if(data?.version!==1||!object(data.sections))invalid();
 const keys=Object.keys(data.sections);
 if(!keys.length||keys.some(key=>!Object.hasOwn(validators,key)))invalid();
 return {version:1,sections:Object.fromEntries(keys.map(key=>[key,validators[key](data.sections[key])]))};
}
const labels={
 playlists:'プレイリスト',songbook:'応援歌図鑑',favorites:'お気に入り',
 menu:'メニューボタンの配置',teamOrder:'球団表示順序',teamColors:'球団初期カラー',theme:'サイトの配色'
};
const names=['歌詞修正','年修正','音源修正','コード進行修正','背番号変更登録リスト'];
const storage={
 playlists:'ouenkaPlaylistsV1',songbook:'ouenkaSongbookV1',favorites:'ouenkaFavoritesV1',
 menu:'ouenkaTitlebarV1',theme:'ouenkaSiteThemeV1',palettes:'ouenka_team_palettes_v1',widths:'ouenka_team_gradient_widths_v1'
};
function snapshot(keys){
 const P=window.OuenkaPlaylists,colors=window.OuenkaTeamColors,book=window.OuenkaSongbook;
 const track=(song,lyrics=false)=>({
  name:String(song.name??''),productionNumber:String(song.productionNumber??''),team:String(song.team??''),
  id:String(song.id??''),reading:String(song.reading??''),lyrics:lyrics?String(song.lyrics??''):''
 });
 const readers={
  playlists:()=>P.read().map(list=>({id:String(list.id),name:list.name,color:list.color||'#254b70',songs:list.songs.map(song=>track(song,true))})),
  songbook:()=>{const all=book.all();return book.exportData().records.map(item=>({...item,quizResults:all[book.key(item)]?.quizResults}));},
  favorites:()=>window.OuenkaFavorites.list().map(song=>track(song)),
  menu:()=>JSON.parse(localStorage.getItem(storage.menu)),
  teamOrder:()=>window.OUENKA_TEAM_ORDER.get(),
  teamColors:()=>Object.entries(colors.all()).map(([team,palette])=>({team,colors:palette,width:colors.getWidth(team)})),
  theme:()=>window.OuenkaSiteTheme.read()
 };
 return validateBulkShare({version:1,sections:Object.fromEntries(keys.map(key=>[key,readers[key]()]))});
}
function createAdminPlaylists(){
 const P=window.OuenkaPlaylists,lists=P.read(),titles=new Set(lists.map(list=>list.name));
 const missing=names.filter(name=>!titles.has(name));
 for(const name of missing)lists.push({id:crypto.randomUUID?.()||Date.now()+'-'+name,name,color:'#254b70',songs:[]});
 if(missing.length)P.write(lists);
 return missing.length;
}
function applyBulk(data){
 const {sections}=validateBulkShare(data),updates=new Map(),P=window.OuenkaPlaylists;
 const has=key=>Object.hasOwn(sections,key);
 const put=(key,value)=>updates.set(key,value===null?null:JSON.stringify(value));
 if(has('playlists')){
  const lists=P.read();
  for(const incoming of sections.playlists){
   const existing=lists.find(list=>list.id===incoming.id);
   if(existing){for(const song of incoming.songs)P.add(existing,song);}
   else lists.push({...incoming,songs:incoming.songs.map(P.clean)});
  }
  put(storage.playlists,lists);
 }
 if(has('songbook')){
  const book=window.OuenkaSongbook,records=book.all();
  for(const song of sections.songbook){
   const id=book.key(song),old=records[id]||{};
   records[id]={...old,heard:old.heard===true||song.heard,quizCorrect:old.quizCorrect===true||song.quizCorrect,
    quizResults:{...song.quizResults,...old.quizResults}};
  }
  put(storage.songbook,records);
 }
 if(has('favorites')){
  const F=window.OuenkaFavorites,items=F.list(),keys=new Set(items.map(F.key));
  for(const song of sections.favorites)if(!keys.has(F.key(song))){
   items.push({...song,id:null,savedAt:new Date().toISOString()});keys.add(F.key(song));
  }
  put(storage.favorites,items);
 }
 if(has('menu'))put(storage.menu,sections.menu);
 if(has('theme'))put(storage.theme,sections.theme);
 if(has('teamOrder')){
  const order=window.OUENKA_TEAM_ORDER,received=sections.teamOrder;
  if(received.length!==order.DEFAULT.length||!order.DEFAULT.every(team=>received.includes(team)))throw Error('球団表示順序を確認できませんでした。');
  put(order.KEY,received);
 }
 if(has('teamColors')){
  const colors=window.OuenkaTeamColors,defaults=colors.all(),palettes={...defaults};
  const widths=Object.fromEntries(Object.keys(defaults).map(team=>[team,colors.getWidth(team)]));
  for(const item of sections.teamColors)if(Object.hasOwn(defaults,item.team)){
   palettes[item.team]=item.colors;widths[item.team]=item.width;
  }
  put(storage.palettes,palettes);put(storage.widths,widths);
 }
 const write=(key,value)=>{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);};
 const before=new Map([...updates.keys()].map(key=>[key,localStorage.getItem(key)]));
 const written=[];
 try{
  for(const [key,value] of updates){write(key,value);written.push(key);}
 }catch(error){
  for(const key of written.reverse())write(key,before.get(key));
  throw error;
 }
}
function install(user,admin){
 const card=(id,content)=>{
  const section=document.createElement('section');section.id=id;section.className='card';section.innerHTML=content;return section;
 };
 const adminCard=card('adminPlaylistSettings',`<h2>管理者用プレイリスト設定</h2><p>${names.join('・')}を追加します。</p><button type="button">修正用プレイリストを作成</button><p role="status"></p><a href="playlists.html">プレイリストを開く</a>`);
 adminCard.querySelector('button').onclick=()=>{
  const status=adminCard.querySelector('[role="status"]');
  try{const count=createAdminPlaylists();status.textContent=count?count+'件のプレイリストを追加しました。':'すべてのリストは作成済みです。';}
  catch{status.textContent='プレイリストを保存できませんでした。';}
 };
 admin.append(adminCard);
 const share=card('bulkShareSettings',`<h2>一括共有</h2>
  <div class="share-body">
   <form><fieldset><legend>共有する項目</legend>${Object.entries(labels).map(([key,label])=>`<label><input type="checkbox" name="sections" value="${key}"> ${label}</label>`).join('')}</fieldset>
   <button class="save share-button" type="submit">共有コードを作成</button></form>
   <div data-output hidden><label>共有コード <input type="text" readonly></label><button type="button" data-copy>コピー</button><p>有効期限は発行から1時間です。</p></div>
   <h3>共有コードを読み込む</h3>
   <label>数字4桁の共有コード <input data-code type="text" inputmode="numeric" autocomplete="off"></label>
   <button class="save share-button" type="button" data-read>共有内容を確認</button>
   <div data-preview hidden><p></p><p>リスト・図鑑・お気に入りは統合します。共有された表示設定は上書きします。</p><button type="button" data-apply>この端末に反映</button></div>
   <p role="status"></p>
  </div>`);
 user.append(share);
 const q=selector=>share.querySelector(selector),form=q('form'),output=q('[data-output]'),outputCode=output.querySelector('input');
 const code=q('[data-code]'),preview=q('[data-preview]'),status=t=>{q('[role="status"]').textContent=t;};
 let incoming=null,readToken=0;
 try{
  if(sessionStorage.getItem('ouenkaBulkShareApplied')==='1'){
   sessionStorage.removeItem('ouenkaBulkShareApplied');status('共有内容をこの端末に反映しました。');
  }
 }catch{}
 form.onchange=()=>{output.hidden=true;};
 form.onsubmit=async event=>{
  event.preventDefault();
  const button=form.querySelector('button'),keys=new FormData(form).getAll('sections');
  if(!keys.length){status('共有する項目を選んでください。');return;}
  const fields=form.querySelector('fieldset');button.disabled=fields.disabled=true;output.hidden=true;status('共有コードを作成中…');
  try{
   const result=await window.OuenkaShortShare.create('bulk',snapshot(keys));
   outputCode.value=result.code;output.hidden=false;status('共有コードを作成しました。');
  }catch(error){status(error.message);}
  finally{button.disabled=fields.disabled=false;}
 };
 q('[data-copy]').onclick=async()=>{
  try{await navigator.clipboard.writeText(outputCode.value);status('コードをコピーしました。');}
  catch{outputCode.focus();outputCode.select();status('選択したコードをコピーしてください。');}
 };
 code.oninput=()=>{readToken++;incoming=null;preview.hidden=true;status('');};
 q('[data-read]').onclick=async event=>{
  const button=event.currentTarget,token=++readToken;
  incoming=null;preview.hidden=true;button.disabled=true;status('共有コードを読み込み中…');
  try{
   const data=validateBulkShare(await window.OuenkaShortShare.read(code.value,'bulk'));
   if(token!==readToken)return;
   incoming=data;preview.querySelector('p').textContent=Object.keys(data.sections).map(key=>labels[key]).join('、');
   preview.hidden=false;status('');
  }catch(error){if(token===readToken)status(error.message);}
  finally{button.disabled=false;}
 };
 q('[data-apply]').onclick=()=>{
  if(!incoming)return;
  try{
   applyBulk(incoming);incoming=null;preview.hidden=true;
   try{sessionStorage.setItem('ouenkaBulkShareApplied','1');}catch{}
   location.hash='bulkShareSettings';window.OuenkaNavigation.reload();
  }catch(error){status(error.message||'共有内容を保存できませんでした。');}
 };
}
window.OuenkaBulkShareSettings={install};

})();
