(()=>{'use strict';const $=id=>document.getElementById(id),P=OuenkaPlaylists,api='https://ouenka-base-data.ninzin5600.workers.dev/songs';let catalog=[],active=null;const status=t=>$('status').textContent=t,btn=(t,f)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=f;return b},current=()=>P.read().find(p=>p.id===active),mutate=f=>{const a=P.read(),p=a.find(p=>p.id===active);if(!p)return;f(p);P.write(a);render()},resolve=s=>catalog.find(x=>P.id(x)===P.id(s))||catalog.find(x=>x.player_name===s.name&&String(x.production_number)===String(s.productionNumber))||s;function element(tag,text,className){
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 if(className)node.className=className;
 return node;
}
let playbackRequest=0;
async function playIndividual(song){
 const player={...song,...P.clean(song)};
 if(!player.name||!/^\d+$/.test(player.productionNumber)){status('選手の音源情報を確認できませんでした。');return;}
 const token=++playbackRequest;
 const audio=window.OuenkaPlayAudio;
 status(player.name+'の音源を読み込んでいます…');
 try{
  const result=await audio.play(player,{
   registeredSingle:true,full:true,
   onStop:()=>{playbackRequest++;audio.stop();status('停止しました。');},
   onEnded:()=>{if(token===playbackRequest)status('');}
  });
  if(token===playbackRequest&&result)status(audio.state().playing?'再生中：'+player.name:'再生バーの ▶ をタップしてください。');
 }catch(error){
  console.warn('プレイリストの単曲再生',error);
  if(token===playbackRequest)status(player.name+'の応援歌を再生できませんでした。');
 }
}
function deletePlaylist(id){
 const list=P.read().find(item=>item.id===id);
 if(!list||!confirm('「'+list.name+'」を削除しますか？\nこの操作は取り消せません。'))return;
 try{
  P.write(P.read().filter(item=>item.id!==id));
 }catch{
  status('プレイリストを削除できませんでした。');
  return;
 }
 if(active===id)$('query').value='';
 render();
 status('「'+list.name+'」を削除しました。');
}
function swipeRow(list,choice,closeOther){
 const row=element('div',undefined,'playlist-swipe-row');
 const trash=btn('',()=>deletePlaylist(list.id));
 trash.className='playlist-swipe-delete';
 trash.setAttribute('aria-label','「'+list.name+'」を削除');
 trash.hidden=true;
 trash.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/></svg>';
 let gesture=null,suppressClick=false;
 const setOpen=open=>{
  if(open)closeOther(row);
  row.classList.toggle('is-open',open);
  trash.hidden=!open;
 };
 row.addEventListener('playlist-close-actions',()=>setOpen(false));
 choice.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  suppressClick=false;
  gesture={id:event.pointerId,x:event.clientX,y:event.clientY,horizontal:false};
 });
 choice.addEventListener('pointermove',event=>{
  if(gesture?.id!==event.pointerId)return;
  const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
  if(gesture.horizontal||Math.max(Math.abs(dx),Math.abs(dy))<10)return;
  if(Math.abs(dy)>=Math.abs(dx)){gesture=null;return;}
  gesture.horizontal=true;
  choice.setPointerCapture(event.pointerId);
 });
 choice.addEventListener('pointerup',event=>{
  if(gesture?.id!==event.pointerId)return;
  const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
  if(gesture.horizontal||(Math.abs(dx)>=32&&Math.abs(dx)>Math.abs(dy))){
   suppressClick=true;
   if(dx<=-32)setOpen(true);
   if(dx>=32)setOpen(false);
  }
  gesture=null;
 });
 choice.addEventListener('pointercancel',()=>{gesture=null;});
 choice.addEventListener('click',event=>{
  if(suppressClick&&event.detail!==0){
   event.preventDefault();
   event.stopImmediatePropagation();
   suppressClick=false;
  }
 },true);
 row.addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft'&&event.target===choice){
   event.preventDefault();
   setOpen(true);
   trash.focus();
  }else if(event.key==='Escape'&&!trash.hidden){
   event.preventDefault();
   setOpen(false);
   choice.focus();
  }
 });
 row.append(trash,choice);
 return row;
}
function render(){
 const lists=P.read();
 if(!lists.some(list=>list.id===active))active=lists[0]?.id??null;
 const listArea=$('lists');
 const scrollTop=listArea.scrollTop;
 listArea.replaceChildren(...lists.map(list=>{
  const choice=btn('',()=>{
   active=list.id;
   $('query').value='';
   status('');
   render();
  });
  choice.className='playlist-choice';
  choice.setAttribute('aria-pressed',String(list.id===active));
  P.applyColor(choice,list.color);
  choice.append(element('strong',list.name),element('small',list.songs.length+'曲'));
  return swipeRow(list,choice,row=>{
   for(const other of listArea.querySelectorAll('.playlist-swipe-row.is-open')){
    if(other!==row)other.dispatchEvent(new Event('playlist-close-actions'));
   }
  });
 }));
 listArea.scrollTop=scrollTop;
 if(!lists.length)listArea.append(element('p','プレイリストはありません。','muted'));

 const list=current();
 $('editor').hidden=!list;
 if(!list)return;
 $('name').textContent=list.name;
 $('trackCount').textContent=list.songs.length+'曲';
 const color=list.color||'#254b70',teamColor=!!window.OuenkaTeamColors?.defaults[color];
 $('playlistColorTeam').value=teamColor?color:'custom';
 $('playlistCustomColor').hidden=teamColor;
 if(!teamColor)$('color').value=/^#[0-9a-f]{6}$/i.test(color)?color:'#254b70';
 const preview=$('playlistColorPreview');preview.textContent=teamColor?color:'その他の色';
 OuenkaSavedSongColors.paint(preview,color);
 $('play').disabled=$('shuffle').disabled=!list.songs.length;
 const tracks=$('tracks');
 tracks.replaceChildren(...list.songs.map((raw,i)=>{
  const song=resolve(raw);
  const name=song.player_name??song.name;
  const row=element('article',undefined,'playlist-track');
  const team=song.team||raw.team||'その他';
  const colors=window.OuenkaTeamColors,palette=colors.get(team);
  row.style.setProperty('--track-background',colors.css(palette,colors.getWidth(team)));
  row.classList.add('light-track-text');
  const text=element('div');
  text.append(element('strong',name,'track-name'),
   element('small',String(song.lyrics||raw.lyrics||'歌詞未登録').split(/<br\s*\/?\s*>|\r?\n|\\n/i).find(line=>line.trim())||'歌詞未登録','track-meta track-lyric'));
  const actions=element('div',undefined,'track-actions');
  const play=btn('▶',()=>playIndividual(song));
  const up=btn('↑',()=>move(i,-1));
  const down=btn('↓',()=>move(i,1));
  const remove=btn('削除',()=>mutate(p=>p.songs.splice(i,1)));
  for(const [button,label] of [[play,'再生'],[up,'上へ移動'],[down,'下へ移動'],[remove,'削除']]){
   button.className='secondary';
   button.setAttribute('aria-label',name+'を'+label);
  }
  up.disabled=i===0;
  down.disabled=i===list.songs.length-1;
  actions.append(play,up,down,remove);
  row.append(element('span',String(i+1),'track-number'),text,actions);
  row.draggable=true;
  row.ondragstart=event=>event.dataTransfer.setData('text/plain',String(i));
  row.ondragover=event=>event.preventDefault();
  row.ondrop=event=>{
   event.preventDefault();
   const index=event.dataTransfer.getData('text/plain');
   if(!/^\d+$/.test(index))return;
   const from=Number(index);
   if(from!==i&&from<list.songs.length)mutate(p=>p.songs.splice(i,0,p.songs.splice(from,1)[0]));
  };
  return row;
 }));
 if(!list.songs.length)tracks.append(element('p','「曲を追加」から選手名や球団で探せます。','muted'));
 search();
}
function move(i,d){mutate(p=>{if(i+d>=0&&i+d<p.songs.length)[p.songs[i],p.songs[i+d]]=[p.songs[i+d],p.songs[i]]})}function search(){
 const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
 const query=normalize($('query').value).trim(), result=$('results');
 $('clearQuery').hidden=!query;
 const matches=query?catalog.filter(song=>normalize([song.player_name,song.reading,song.team].join(' ')).includes(query)).slice(0,10):[];
 result.replaceChildren(...matches.map(song=>{
  const add=btn('',()=>mutate(p=>P.add(p,song))); add.className='playlist-search-candidate';
  const colors=window.OuenkaTeamColors; if(colors){const palette=colors.get(song.team);add.style.setProperty('--candidate-bg',colors.css(palette,colors.getWidth(song.team)));add.dataset.team=song.team||'';}
  add.append(element('strong',song.player_name,'candidate-name'),element('small',(song.team||'球団未設定')+' ／ 制作番号 '+(song.production_number??''),'candidate-team'),element('small',String(song.lyrics||'歌詞未登録').split(/<br\s*\/?\s*>|\r?\n|\\n/i)[0],'candidate-lyric'));
  return add;
 }));
 if(query&&!matches.length)result.append(element('p','該当する選手はいません','muted'));
}
function openMedley(songs,title,color){if(!songs.length)return status('曲を追加してください。');if(!confirm('現在のメドレー編集内容を入れ替えますか？'))return;sessionStorage.setItem('ouenkaPlaylistImportV1',JSON.stringify({title,color,rows:songs.map(s=>({name:s.player_name??s.name,productionNumber:String(s.production_number??s.productionNumber),team:s.team,lyrics:s.lyrics,songId:String(s.id??'')}))}));window.OuenkaNavigation.href='medley.html?from=playlist'}$('new').onclick=()=>{const n=prompt('プレイリスト名');if(n?.trim()){active=P.create(n.trim()).id;render()}};$('rename').onclick=()=>{const n=prompt('名前',current().name);if(n?.trim())mutate(p=>p.name=n.trim())};OuenkaSavedSongColors.options($('playlistColorTeam'),{value:'custom',label:'その他（色を指定）'});
$('playlistColorTeam').onchange=()=>mutate(p=>{p.color=$('playlistColorTeam').value==='custom'?$('color').value:$('playlistColorTeam').value});
$('color').oninput=()=>{const a=P.read(),p=a.find(p=>p.id===active);if(!p)return;p.color=$('color').value;P.write(a);document.querySelectorAll('.playlist-choice[aria-pressed=true]').forEach(el=>{P.applyColor(el,p.color);});OuenkaSavedSongColors.paint($('playlistColorPreview'),p.color);};$('color').onchange=()=>mutate(p=>p.color=$('color').value);$('delete').onclick=()=>deletePlaylist(active);$('query').oninput=search;$('clearQuery').onclick=()=>{$('query').value='';search();$('query').focus()};$('play').onclick=()=>openMedley(current().songs.map(resolve),current().name,current().color);$('shuffle').onclick=()=>{const a=current().songs.map(resolve);for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}openMedley(a,current().name,current().color)};$('share').onclick=async()=>{try{const p=current(),code=await OuenkaPlaylistShare.encode({...OuenkaPlaylistShare.fromSongs(p.songs.map(s=>P.clean(resolve(s))),p.name),color:p.color});prompt('共有コード',code)}catch(e){status(e.message)}};$('import').onclick=async()=>{const code=prompt('共有コード');if(!code)return;try{const p=await OuenkaPlaylistShare.decode(code);active=P.create(p.title,p.rows.filter(r=>r.name),p.color==='theme'?undefined:p.color).id;render()}catch(e){status(e.message)}};render();fetch(api,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{catalog=d.songs||[];render()}).catch(()=>status('曲一覧の取得に失敗しました。再読み込みしてください。'));})();
