(()=>{'use strict';
const $=id=>document.getElementById(id), instances=new Map();
const central=/巨人|ジャイアンツ|阪神|タイガース|DeNA|ベイスターズ|広島|カープ|ヤクルト|スワローズ|中日|ドラゴンズ/i;
const pacific=/ソフトバンク|ホークス|日本ハム|ファイターズ|オリックス|バファローズ|楽天|イーグルス|西武|ライオンズ|ロッテ|マリーンズ/i;
const league=t=>/近鉄|ブルーウェーブ|日本代表|侍ジャパン/.test(t)?'other':central.test(t)?'central':pacific.test(t)?'pacific':'other';
function render(prefix,teams,selected){
 const mode=$(prefix+'TeamMode'),panel=$(prefix+'TeamPanel'),checks=$(prefix+'TeamChecks');
 const order=window.OUENKA_TEAM_ORDER?.get()||[];
 const rank=t=>{const i=order.indexOf(t);return i<0?order.length:i};
 const sorted=[...new Set(teams)].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,'ja'));
 checks.classList.add('league-team-grid');checks.replaceChildren();
 const inputs=()=>[...checks.querySelectorAll('input[data-team]')];
 const toggles=[];
 function sync(){const chosen=inputs().filter(c=>c.checked);for(const [key,c] of toggles){const group=inputs().filter(x=>league(x.value)===key);c.checked=group.length>0&&chosen.length===group.length&&group.every(x=>x.checked);c.disabled=!group.length;}}
 function notify(){sync();checks.dispatchEvent(new Event('change',{bubbles:true}));}
 for(const [key,title] of [['central','セ・リーグ'],['pacific','パ・リーグ'],['other','その他']]){
  const group=sorted.filter(t=>league(t)===key);if(key==='other'&&!group.length)continue;
  const section=document.createElement('div');section.className='league-team-column league-'+key;
  const heading=document.createElement('div');heading.className='league-team-heading';heading.textContent=title;section.append(heading);
  if(key!=='other'){const label=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.id=prefix+'League'+key;c.className='league-only-toggle';label.className='league-only-label';label.append(c,document.createTextNode(title+'のみ'));section.append(label);toggles.push([key,c]);c.addEventListener('change',e=>{e.stopPropagation();const on=c.checked;inputs().forEach(x=>x.checked=on&&league(x.value)===key);notify()});}
  for(const t of group){const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.dataset.team='1';c.value=t;c.checked=selected===null||selected.includes(t);l.append(c,document.createTextNode(t));section.append(l);c.addEventListener('change',sync);}
  checks.append(section);
 }
 mode.onchange=()=>{panel.hidden=mode.value!=='selected';sync()};
 $(prefix+'TeamAll').onclick=()=>{inputs().forEach(c=>c.checked=true);notify()};
 $(prefix+'TeamNone').onclick=()=>{inputs().forEach(c=>c.checked=false);notify()};mode.onchange();
}
window.OuenkaTeamMulti={init(prefix,teams){instances.set(prefix,teams);render(prefix,teams,null)},get(prefix){return $(prefix+'TeamMode').value==='selected'?[...$(prefix+'TeamChecks').querySelectorAll('input[data-team]:checked')].map(c=>c.value):null}};
window.addEventListener('ouenka-team-order-change',()=>{for(const [prefix,teams] of instances){const selected=[...$(prefix+'TeamChecks').querySelectorAll('input[data-team]:checked')].map(c=>c.value);render(prefix,teams,selected)}});
})();
