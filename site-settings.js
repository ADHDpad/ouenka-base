(()=>{'use strict';
const KEY='ouenkaTitlebarV1';
const items=[
 ['home','ホーム','index.html','⌂','home'],
 ['search','選手名から検索','index.html#homePlayerSearch','⌕','search'],
 ['teams','球団一覧','index.html#homeTeams','▦','grid'],
 ['notices','お知らせ','notices.html','✉'],
 ['favorites','お気に入り','favorites.html','★'],
 ['playlists','プレイリスト','playlists.html','♫','playlist'],
 ['analysis','データ分析','data-analysis.html','▥','chart'],
 ['stadium','球場モード','stadium.html','⚑'],
 ['lineup','1-9作成','1-9.html','1-9'],
 ['medley','メドレー作成','medley.html','♫'],
 ['popular','人気ランキング','popular.html','♛'],
 ['myRanking','MYランキング','medley.html?mode=my-ranking','★','medal'],
 ['quiz','応援歌クイズ','play.html#quiz','♪'],
 ['draft','応援歌ドラフト','draft.html','▦'],
 ['ranking','応援歌 即興ランキング','ranking.html','♛'],
 ['songbook','応援歌図鑑','songbook.html','▤'],
 ['audioReset','iPhone音声復旧リセット',null,'↻','reset'],
 ['save','データ登録','save.html','＋'],
 ['settings','設定・端末間共有','settings.html','⚙'],
 ['manual','使い方マニュアル','manual.html','▤','book'],
 ['update','サイトを更新',null,'↻','reset']
];
const actions={
 audioReset:button=>{if(window.OuenkaMenuReset)window.OuenkaMenuReset(button);else window.OuenkaNavigation.href='audio-diagnostic.html'},
 update:()=>{if(window.updateApp)window.updateApp();else window.OuenkaNavigation.reload()}
};
const defaults=['favorites','notices','medley','lineup','popular','myRanking','playlists','quiz','songbook','stadium','settings'];
const defaultOrder=()=>[...defaults,'home',...items.map(i=>i[0]).filter(id=>id!=='home'&&!defaults.includes(id))];
function read(){try{const a=JSON.parse(localStorage.getItem(KEY));return Array.isArray(a)?[...new Set(a.filter(id=>items.some(i=>i[0]===id)))]:null}catch{return null}}
function link(id){const item=items.find(i=>i[0]===id),action=actions[id],a=document.createElement(action?'button':'a');a.className='custom-titlebar-link';if(action){a.type='button';a.onclick=()=>action(a)}else a.href=item[2];const icon=document.createElement('span');icon.className='custom-titlebar-icon';if((id==='lineup'||id==='medley')&&window.OuenkaMenuIcons?.pageIcon){icon.innerHTML=window.OuenkaMenuIcons.pageIcon(item[2]);}else if(id==='lineup'){icon.classList.add('lineup-box-icon');icon.innerHTML='<svg class="lineup-symbol" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l2-2v10M2.5 17h5M10 12h3M20.5 12h-3a2.5 2.5 0 0 1 0-5h.5a2.5 2.5 0 0 1 2.5 2.5V14a3 3 0 0 1-3 3H16"/></svg>'}else if(id==='songbook')icon.innerHTML='<svg class="songbook-icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5.5C8 2.7 4.5 3 2 4v15c3-1 6.5-1 10 1.5C15.5 18 19 18 22 19V4c-2.5-1-6-1.3-10 1.5Z"/><path d="M12 5.5v15"/></svg>';else if(id==='quiz')icon.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="19" rx="3" ry="2"/><ellipse cx="18" cy="17" rx="3" ry="2"/></svg>';else if(id==='settings')icon.innerHTML='<svg class="settings-gear-icon" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M9.5 2h5l.6 2.5 1.5.9 2.5-.7 2.5 4.3-1.9 1.8v2.4l1.9 1.8-2.5 4.3-2.5-.7-1.5.9-.6 2.5h-5l-.6-2.5-1.5-.9-2.5.7-2.5-4.3 1.9-1.8v-2.4L2.4 9l2.5-4.3 2.5.7 1.5-.9zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill-rule="evenodd"/></svg>';else if(item[4]&&window.OuenkaMenuIcons?.svg)icon.innerHTML=window.OuenkaMenuIcons.svg(item[4]);else icon.textContent=item[3];icon.setAttribute('aria-hidden','true');const label=document.createElement('span');label.textContent=item[1];a.append(icon,label);return a}
function apply(){const ids=read()||defaults,home=document.getElementById('homeMenuButton'),header=document.querySelector('body>header,body>.toolbar');if(!header||header.dataset.titlebarCustom==='off')return;
let nav=header.querySelector('.custom-titlebar-links');if(nav)nav.remove();if(!home)return;
const homeActions=home?header.querySelector('.top-actions'):null;if(homeActions)homeActions.hidden=true;
if(ids.length===0)return;nav=document.createElement('nav');nav.className='custom-titlebar-links';nav.setAttribute('aria-label','選択したタイトルバー項目');for(const id of ids)nav.append(link(id));header.append(nav);
}
function setupSettings(){
const trigger=document.getElementById('settingsMenuButton');
if(trigger){const dialog=document.createElement('dialog');dialog.id='settingsNavigation';dialog.className='lineup-menu settings-navigation';dialog.setAttribute('aria-label','メニュー');dialog.innerHTML='<div class="lineup-menu-heading"><b>メニュー</b><button type="button" aria-label="メニューを閉じる">✕</button></div><nav></nav>';
const nav=dialog.querySelector('nav');for(const item of items)nav.append(link(item[0]));document.body.append(dialog);
trigger.onclick=()=>{dialog.showModal();trigger.setAttribute('aria-expanded','true')};dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{trigger.setAttribute('aria-expanded','false');trigger.focus()});dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
}
const main=document.querySelector('main'),h1=main.querySelector('h1');
const tabs=document.createElement('div');tabs.className='settings-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','設定の種類');
const user=document.createElement('section'),admin=document.createElement('section');user.id='user-settings';admin.id='admin-settings';admin.hidden=true;user.setAttribute('role','tabpanel');admin.setAttribute('role','tabpanel');user.setAttribute('aria-labelledby','user-settings-tab');admin.setAttribute('aria-labelledby','admin-settings-tab');
for(const node of [...main.children])if(node!==h1&&!node.matches('.desc,script'))user.append(node);
for(const id of ['audioResetButton']){const node=document.getElementById(id);if(node)user.append(node.closest('section'))}
for(const id of ['adminQuizSettings','adminCommunitySettings']){const node=document.getElementById(id);if(node)admin.append(node)}
const adminIntro=document.createElement('p');adminIntro.textContent='応援歌データやクイズの出題情報、オンライン機能の接続先を管理します。';admin.prepend(adminIntro);
const data=document.createElement('a');data.className='settings-data-link';data.href='save.html';data.textContent='データ登録・編集を開く';adminIntro.after(data);
for(const [key,label,panel] of [['user','ユーザー向け設定',user],['admin','管理者用設定',admin]]){const b=document.createElement('button');b.type='button';b.id=key+'-settings-tab';b.textContent=label;b.setAttribute('role','tab');b.setAttribute('aria-controls',panel.id);b.onclick=()=>{location.hash=key;show()};tabs.append(b)}
function show(){if(document.getElementById('settingsIndex'))return;const key='user';[user,admin].forEach((panel,i)=>{const selected=['user','admin'][i]===key;panel.hidden=!selected;tabs.children[i].setAttribute('aria-selected',String(selected));tabs.children[i].tabIndex=selected?0:-1})}
tabs.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const at=[...tabs.children].findIndex(b=>b.getAttribute('aria-selected')==='true');const next=e.key==='Home'?0:e.key==='End'?1:(at+1)%2;tabs.children[next].click();tabs.children[next].focus()};
main.append(tabs,user,admin);window.addEventListener('hashchange',show);show();
const card=document.createElement('section');card.className='card titlebar-settings';card.innerHTML='<div class="cardhead">ホームのメニューバーに表示するボタン</div><div class="share-body"><p>使う項目にチェックを付け、↑↓で表示順を変更できます。ホームのメニューバーに選んだ項目だけを表示します。</p><p>各画面の操作ボタンと戻るボタンは、そのまま使えます。</p><ul id="titlebarChoices"></ul><div class="actions"><button type="button" class="reset" id="titlebarReset">標準に戻す</button><button type="button" class="save" id="titlebarSave">表示項目を保存</button></div><p id="titlebarStatus" role="status" aria-live="polite"></p></div>';
user.prepend(card);
const list=card.querySelector('ul'),status=card.querySelector('#titlebarStatus');const saved=read();let chosen=saved||[...defaults],order=saved?[...chosen,...items.map(i=>i[0]).filter(id=>!chosen.includes(id))]:defaultOrder();
function render(){list.replaceChildren();for(const [index,id] of order.entries()){const item=items.find(i=>i[0]===id),row=document.createElement('li'),label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=chosen.includes(id);check.onchange=()=>{chosen=check.checked?[...chosen,id]:chosen.filter(x=>x!==id);status.textContent='未保存の変更があります。'};label.append(check,document.createTextNode(item[1]));row.append(label);for(const [dir,text] of [[-1,'↑'],[1,'↓']]){const b=document.createElement('button');b.type='button';b.textContent=text;b.disabled=index+dir<0||index+dir>=order.length;b.setAttribute('aria-label',item[1]+'を'+(dir<0?'上':'下')+'へ移動');b.onclick=()=>{[order[index],order[index+dir]]=[order[index+dir],order[index]];render();list.children[index+dir].querySelectorAll('button')[dir<0?0:1].focus();status.textContent='未保存の変更があります。'};row.append(b)}list.append(row)}}
card.querySelector('#titlebarSave').onclick=()=>{try{localStorage.setItem(KEY,JSON.stringify(order.filter(id=>chosen.includes(id))));apply();status.textContent='表示項目と順番を保存しました。ホームのメニューバーに反映します。'}catch{status.textContent='保存できませんでした。'}};
card.querySelector('#titlebarReset').onclick=()=>{try{localStorage.removeItem(KEY);chosen=[...defaults];order=defaultOrder();render();apply();status.textContent='標準の表示項目に戻しました。'}catch{status.textContent='設定を戻せませんでした。'}};render();
}
function init(){if(document.getElementById('siteThemeSettings')&&document.getElementById('teamList'))setupSettings();apply()}
window.addEventListener('storage',e=>{if(e.key===KEY)apply()});if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
