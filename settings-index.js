(()=>{'use strict';window.addEventListener('load',()=>{
const main=document.querySelector('main'),header=document.querySelector('body>header');if(!main||!header)return;
const user=document.getElementById('user-settings'),admin=document.getElementById('admin-settings'),dialog=document.getElementById('sharedMenuDialog'),general=document.getElementById('sharedGeneralMenu');
const index=document.createElement('section');index.id='settingsIndex';index.className='settings-index';index.innerHTML='<h2>設定項目一覧</h2><p>変更したい項目を選んでください。</p>';
const review=document.createElement('section');review.id='publicationReviewSettings';review.className='card';review.innerHTML='<h2>公開前チェックリスト</h2><p>登録した応援歌の設定・再生を確認して公開します。</p><a class="settings-data-link" href="publication-review.html">チェックリストを開く ›</a>';admin.append(review);
for(const [id,title,tab] of [['registrationZipAudit','ZIP添付確認','zip'],['productionNumberAudit','制作番号の二重チェック','numbers']]){
 const section=document.createElement('section');section.id=id;section.className='card';
 const h=document.createElement('h2');h.textContent=title;const a=document.createElement('a');a.href='registration-audit.html?tab='+tab;a.className='settings-data-link';a.textContent=title+'を開く ›';
 section.append(h,a);admin.append(section);
}
const lr=document.createElement("section");lr.id="lyricReviewSettings";lr.className="card";lr.innerHTML='<h2>歌詞クイズチェックリスト</h2><a href="lyric-review.html">チェックリストを開く ›</a>';admin.append(lr);
const usage=document.createElement('section');usage.id='usageYearsSettings';usage.className='card';usage.innerHTML='<h2>使用年度設定</h2><p>応援歌ごとの使用年度を確認・編集します。</p><a class="settings-data-link" href="usage-years.html">使用年度設定を開く ›</a>';admin.append(usage);
window.OuenkaBulkShareSettings?.install(user,admin);
window.OuenkaNumberHistory?.install(admin);
const keys=document.createElement('section');
keys.id='musicalKeySettings';
keys.className='card';
keys.innerHTML='<h2>キー設定</h2><p>登録曲のキーを一括登録したり、曲ごとに編集したりできます。</p><a class="settings-data-link" href="key-manager.html">キー設定を開く ›</a>';
admin.append(keys);
const pitchers=document.createElement('section');
pitchers.id='pitcherAudit';pitchers.className='card';
pitchers.innerHTML='<h2>投手チェック確認</h2>';
admin.append(pitchers);
const intro=document.createElement('section');
intro.id='introSettings';intro.className='card';
intro.innerHTML='<h2>前奏設定</h2>';
admin.append(intro);
const nakajima=document.createElement('section');
nakajima.id='nakajimaModeSettings';
nakajima.className='card';
nakajima.innerHTML='<h2>中島大輔モード</h2><p>1-9・メドレー・個人再生で、テンポ170の曲に適用します。最後から3小節目の頭でジャッキの伴奏に切り替えます。メロディーはその直前の弱起から始まり、差し替え後の曲間も1小節前倒しします。</p><div class="share-body"><label><input type="checkbox"> 中島大輔モードを使う</label></div>';
const nakajimaToggle=nakajima.querySelector('input');
nakajimaToggle.checked=localStorage.getItem('ouenkaNakajimaMode')==='1';
nakajimaToggle.onchange=()=>localStorage.setItem('ouenkaNakajimaMode',nakajimaToggle.checked?'1':'0');
user.append(nakajima);
admin.querySelector(':scope > a.settings-data-link[href="save.html"]')?.remove();
admin.prepend(garageBandSection());
const reports=document.createElement('section');
reports.id='songReports';reports.className='card';
reports.innerHTML='<h2>報告・リクエスト一覧</h2><div class="share-body"></div>';
reports.addEventListener('settings-open',()=>window.OuenkaSongFeedback?.list(reports.querySelector('.share-body')));
admin.append(reports);
for(const [kind,title] of [['japan','日本代表設定'],['allstar','オールスター設定']]){
 const section=document.createElement('section');section.id='edition_'+kind;section.className='card';
 const heading=document.createElement('h2');heading.textContent=title;
 const link=document.createElement('a');link.className='settings-data-link';link.textContent='年度別の登録を開く ›';
 link.href='team-editions.html?edit=1&kind='+kind;section.append(heading,link);admin.append(section);
}
window.OuenkaExplanationSettings?.install(admin);
// Ouenka ZIP importer admin entry (local Windows utility).
if(!document.getElementById('localZipImportSettings')){
 const localZipImport=document.createElement('section');
 localZipImport.id='localZipImportSettings';
 localZipImport.className='card';
 localZipImport.innerHTML='<h2>追加選手ZIP登録ツール</h2><div class="share-body"><p>一括公開用ZIPの音源を、Windowsの応援歌BASEデータフォルダに追加します。</p><a class="settings-data-link" download="ouenka-base-windows-import.zip" href="./ouenka-base-windows-import.zip">Windows用登録ツールをダウンロード ›</a><ol><li>ダウンロードしたZIPを展開して start.bat を開く。</li><li>一括公開用ZIPと応援歌BASEのルートフォルダを選択する。</li><li>追加対象を確認し、登録を実行する。</li></ol><p class="share-note">既存曲は上書きしません。登録後のGitHubへの公開・選手情報登録は従来の手順で行ってください。iPhone・iPadではWindowsツールを起動できません。</p></div>';
 const reviewLink=document.getElementById('publicationReviewSettings');
 if(reviewLink && reviewLink.parentElement===admin)reviewLink.after(localZipImport);else admin.append(localZipImport);
}
const midiTool=document.createElement('section');midiTool.id='midiVideoToolSettings';midiTool.className='card';midiTool.innerHTML='<h2>MIDI作成</h2><p>登録予定一覧から選手を選び、複数のパワプロ動画をまとめてMIDIに変換します。</p><a class="settings-data-link" href="midi-video-tool.html?v=20261223-batch1">MIDI作成ツールを開く ›</a>';admin.append(midiTool);
const groups=[];let count=0;for(const [panel,label]of [[user,'ユーザー向け設定'],[admin,'管理者用設定']]){const items=[];for(const section of panel.querySelectorAll(':scope > section,:scope > .card,:scope > .titlebar-settings')){const title=section.querySelector('h2,.cardhead,h3');if(!title)continue;if(!section.id)section.id='settingsItem'+(++count);items.push({id:section.id,title:title.textContent.trim(),panel})}groups.push({label,items})}
groups[1].items.unshift({id:'dataRegistration',title:'データ登録・編集を開く',panel:admin},{id:'registrationPlansLink',title:'応援歌登録予定一覧',panel:admin});
const toolbar=document.createElement('div');toolbar.className='settings-detail-toolbar';toolbar.hidden=true;const back=document.createElement('button');back.type='button';back.textContent='‹ 設定項目一覧';const headerBack=header.querySelector('.back');const heading=header.querySelector('.brand');window.addEventListener('click',event=>{if(!index.hidden||!event.target.closest?.('header :is(.back,#sharedBackButton)'))return;event.preventDefault();event.stopImmediatePropagation();showIndex()},true);toolbar.append(back);const tabs=main.querySelector('.settings-tabs');tabs.hidden=true;tabs.before(index,toolbar);
function showIndex(){headerReset.hidden=true;if(heading)heading.hidden=false;user.hidden=true;admin.hidden=true;index.hidden=false;toolbar.hidden=true;main.querySelector('h1').textContent='設定';if(dialog?.open)dialog.close();index.scrollIntoView({block:'start'});index.tabIndex=-1;index.focus({preventScroll:true})}
const gate=document.createElement('dialog');
gate.id='adminPasswordDialog';gate.className='creator-auth-dialog';
gate.setAttribute('aria-labelledby','adminPasswordTitle');
gate.innerHTML='<form class="creator-login"><h2 id="adminPasswordTitle">CREATOR LOGIN</h2><p>応援歌BASE 作成者専用画面</p><input id="adminPassword" type="password" autocomplete="current-password" placeholder="作成者用パスワード" aria-label="作成者用パスワード" required><button type="submit">作成者画面を開く</button><div class="creator-auth-error" id="adminPasswordError" role="alert"></div><button class="creator-back" type="button">◀戻る</button></form>';
document.body.append(gate);
const password=gate.querySelector('input'),error=gate.querySelector('[role="alert"]');
let pendingItem=null;
gate.querySelector('.creator-back').onclick=()=>gate.close();
gate.addEventListener('close',()=>{if(!gate.open)pendingItem=null});
gate.querySelector('form').onsubmit=async event=>{
 event.preventDefault();
 const submit=event.target.querySelector('[type="submit"]');
 if(submit.disabled)return;
 submit.disabled=true;
 error.textContent='認証中…';
 try{
  await OuenkaCreatorPassword.login(password.value);
  password.value='';
  const item=pendingItem;
  gate.close();
  if(item)openItem(item);
 }catch(problem){
  error.textContent=problem.message;
  password.select();
 }finally{
  submit.disabled=false;
 }
};
function jump(item){
 if(item.panel!==admin||!admin.hidden||window.OuenkaCreatorPassword?.unlocked()){openItem(item);return}
 pendingItem=item;
 if(!gate.open){password.value='';error.textContent='';gate.showModal();password.focus()}
}
const directPages={
 dataRegistration:'save.html',registrationPlansLink:'save.html#registrationPlans',publicationReviewSettings:'publication-review.html',registrationZipAudit:'registration-audit.html?tab=zip',productionNumberAudit:'registration-audit.html?tab=numbers',lyricReviewSettings:'lyric-review.html',
 usageYearsSettings:'usage-years.html',musicalKeySettings:'key-manager.html',pitcherAudit:'pitcher-audit.html',introSettings:'intro-settings.html'
};
function openItem(item){
if(directPages[item.id]){window.OuenkaNavigation.assign(directPages[item.id]);return}
index.hidden=true;toolbar.hidden=false;headerReset.hidden=true;if(heading)heading.hidden=true;main.querySelector('h1').textContent=item.title;for(const panel of [user,admin]){panel.hidden=panel!==item.panel;for(const node of panel.children){if(node.tagName==='SCRIPT')continue;node.hidden=node!==document.getElementById(item.id)}}
// The team-order save actions are siblings of its card in the original page.
if(document.getElementById(item.id).contains(document.getElementById('teamList')))for(const id of ['reset','save'])document.getElementById(id).hidden=false;
document.getElementById(item.id).dispatchEvent(new Event('settings-open'));
if(dialog?.open)dialog.close();requestAnimationFrame(()=>{toolbar.scrollIntoView({block:'start'});const target=document.getElementById(item.id);target.tabIndex=-1;target.focus({preventScroll:true})})}
back.onclick=showIndex;
const palette=document.getElementById('siteThemeSettings');
const reset=document.getElementById('siteThemeReset');
const headerReset=document.createElement('button');
headerReset.type='button';headerReset.id='headerThemeReset';headerReset.hidden=true;headerReset.textContent='↺ 標準配色';
headerReset.onclick=()=>reset?.click();
header.insertBefore(headerReset,headerBack);
palette?.addEventListener('settings-open',()=>{headerReset.hidden=false});
const paletteGrid=document.getElementById('siteThemePalettes');
const paletteFavorites=document.getElementById('siteThemeFavorites');
if(paletteGrid&&paletteFavorites){
 const details=document.createElement('details');
 const summary=document.createElement('summary');
 details.open=true;details.className='palette-options';summary.textContent='配色を選ぶ';
 const tabs=document.getElementById('siteThemeShowAll')?.parentElement;
 (tabs||paletteGrid).before(details);
 details.append(summary);
 if(tabs&&tabs!==palette&& !tabs.contains(paletteGrid))details.append(tabs);
 details.append(paletteGrid,paletteFavorites);
}
const hiddenFromSettings=new Set(['uniformNumberHistory']);
function list(destination){for(const group of groups){const h=document.createElement('h3');h.textContent=group.label;destination.append(h);const nav=document.createElement('nav');nav.setAttribute('aria-label',group.label+'の項目');for(const item of group.items){if(hiddenFromSettings.has(item.id))continue;const b=document.createElement('button');b.type='button';const title=document.createElement('span');title.textContent=({'ホームのメニューバーに表示するボタン':'ホームメニューボタン設定','1-9・メドレーのタイトルバーに表示するボタン':'1-9・メドレーのボタン設定','端末間でお気に入りを共有':'お気に入りの共有','端末間で応援歌図鑑を共有':'応援歌図鑑の共有','球団の初期カラー（歌詞カード・挿絵）':'球団の初期カラー設定'})[item.title]||item.title;b.setAttribute('aria-label',item.title);const arrow=document.createElement('span');arrow.textContent='›';arrow.setAttribute('aria-hidden','true');b.append(title,arrow);b.onclick=()=>jump(item);nav.append(b)}destination.append(nav)}}
const descriptions=[[/ZIP添付確認/,'元データZIPの添付・公開状況を確認','folder-plus'],[/制作番号の二重チェック/,'複数曲の重複や欠番を2回確認','check'],[/追加選手ZIP登録ツール/,'Windowsのデータフォルダへ音源を一括追加','folder-plus'],[/データ登録/,'応援歌の新規登録・既存データの編集','folder-plus'],[/予定一覧/,'追加予定の選手を確認・編集','list'],[/配色|カラー/,'表示色やグラデーションを変更','palette'],[/同期|共有/,'端末間で設定やデータを共有','sync'],[/チェック|確認/,'登録内容や設定を確認','check'],[/メニュー|タイトルバー/,'表示する操作ボタンを設定','menu'],[/年度|背番号/,'選手情報と使用履歴を管理','calendar'],[/キー|前奏|モード|音源/,'応援歌の音楽設定を管理','music'],[/報告|リクエスト/,'届いた報告や要望を確認','message']];
const paths={'folder-plus':'M3 7h7l2 2h9v11H3z M12 12v5 M9.5 14.5h5',list:'M8 6h13 M8 12h13 M8 18h13 M3 6h1 M3 12h1 M3 18h1',palette:'M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 0-4h-1a2 2 0 0 1 0-4h5a3 3 0 0 0 3-3c0-4-4-7-9-7z M7 9h.1 M11 6h.1 M16 8h.1',sync:'M20 7H5l4-4 M4 17h15l-4 4 M20 7v5 M4 17v-5',check:'M5 12l4 4L19 6',menu:'M4 6h16 M4 12h16 M4 18h16',calendar:'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16',music:'M9 18V5l12-2v13 M9 18a3 2 0 1 1-3-2c2 0 3 1 3 2 M21 16a3 2 0 1 1-3-2c2 0 3 1 3 2',message:'M4 4h16v13H9l-5 4z',settings:'M12 3v18 M3 12h18 M6 6l12 12 M18 6L6 18'};
const tabbar=document.createElement('div');tabbar.className='settings-category-tabs';tabbar.setAttribute('role','tablist');index.append(tabbar);
const panels=[];
function selectCategory(n){panels.forEach((p,i)=>{p.hidden=i!==n;const b=tabbar.children[i];b.setAttribute('aria-selected',String(i===n));b.tabIndex=i===n?0:-1})}
for(const [i,group] of groups.entries()){const tab=document.createElement('button');tab.type='button';tab.id='settingsCategory'+i;tab.textContent=i?'管理者設定':'個人設定';tab.setAttribute('role','tab');tab.setAttribute('aria-controls','settingsCategoryPanel'+i);tab.onclick=()=>selectCategory(i);tabbar.append(tab);const nav=document.createElement('nav');nav.id='settingsCategoryPanel'+i;nav.setAttribute('role','tabpanel');nav.setAttribute('aria-labelledby',tab.id);panels.push(nav);for(const item of group.items){if(hiddenFromSettings.has(item.id))continue;const info=descriptions.find(x=>x[0].test(item.title))||[null,'設定内容を確認・変更','settings'];const b=document.createElement('button');b.type='button';b.className='settings-icon-row';const icon=document.createElement('span');icon.className='settings-row-icon';icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[info[2]]+'"/></svg>';const copy=document.createElement('span');copy.className='settings-row-copy';const title=document.createElement('strong');title.textContent=item.title;const desc=document.createElement('small');desc.textContent=info[1];copy.append(title,desc);const arrow=document.createElement('span');arrow.className='settings-row-arrow';arrow.textContent='›';arrow.setAttribute('aria-hidden','true');b.append(icon,copy,arrow);b.onclick=()=>jump(item);nav.append(b)}index.append(nav)}
tabbar.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?1:panels[0].hidden?0:1;selectCategory(n);tabbar.children[n].focus()};selectCategory(0);
if(dialog&&general){const specific=document.createElement('section');specific.id='sharedSpecificMenu';specific.setAttribute('role','tabpanel');specific.setAttribute('aria-labelledby','settingsMenuTab1');const all=document.createElement('button');all.type='button';all.className='settings-index-all';all.textContent='設定項目一覧';all.onclick=showIndex;specific.append(all);list(specific);dialog.append(specific);general.setAttribute('role','tabpanel');general.setAttribute('aria-labelledby','settingsMenuTab0');const menuTabs=document.createElement('div');menuTabs.className='shared-menu-tabs';menuTabs.setAttribute('role','tablist');menuTabs.setAttribute('aria-label','メニューの種類');function select(n){[general,specific].forEach((panel,i)=>{panel.hidden=i!==n;menuTabs.children[i].setAttribute('aria-selected',String(i===n));menuTabs.children[i].tabIndex=i===n?0:-1})}for(const [n,label]of [[0,'通常メニュー'],[1,'設定メニュー']]){const b=document.createElement('button');b.type='button';b.id='settingsMenuTab'+n;b.textContent=label;b.setAttribute('role','tab');b.setAttribute('aria-controls',n?specific.id:general.id);b.onclick=()=>select(n);menuTabs.append(b)}menuTabs.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?1:general.hidden?0:1;select(n);menuTabs.children[n].focus()};dialog.querySelector('.lineup-menu-heading').after(menuTabs);select(1)}
// Existing category tabs still drive internal panel setup, but are replaced by the item index.
function hashItem(){
 const id=location.hash.slice(1);
 return id==='admin'?groups[1].items[2]:groups.flatMap(g=>g.items).find(x=>x.id===id);
}
window.addEventListener('hashchange',()=>{
 if(gate.open)gate.close();
 const item=hashItem();
 if(item)jump(item);else showIndex();
});
user.hidden=true;
admin.hidden=true;
const initial=hashItem();
if(initial)jump(initial);
});})();

