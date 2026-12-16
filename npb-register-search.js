(()=>{'use strict';
const normal=s=>String(s||'').normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[\s　・･.．]/g,'').toLowerCase();
const kana=p=>String(p.reading||'').split(/[（(]/)[0].trim();
const teamAliases={'広島東洋':'広島東洋カープ','北海道日本ハム':'北海道日本ハムファイターズ','日本ハム':'北海道日本ハムファイターズ','中日':'中日ドラゴンズ','読売':'読売ジャイアンツ','阪神':'阪神タイガース','横浜DeNA':'横浜DeNAベイスターズ','ヤクルト':'東京ヤクルトスワローズ','東京ヤクルト':'東京ヤクルトスワローズ','西武':'埼玉西武ライオンズ','埼玉西武':'埼玉西武ライオンズ','千葉ロッテ':'千葉ロッテマリーンズ','東北楽天':'東北楽天ゴールデンイーグルス','福岡ソフトバンク':'福岡ソフトバンクホークス','オリックス':'オリックス・バファローズ','オリックス・ブルーウェーブ':'ブルーウェーブ','近鉄':'近鉄'};
const el=id=>document.getElementById(id),node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
let selected=null, serial=0;
function mapped(t){return teamAliases[normal(t)]||t}
async function numberForTeam(){const token=++serial,p=selected,t=el('team').value;if(!p)return;const n=el('number'),r=el('playerSearchResult');n.value='';let number='';try{const local=JSON.parse(localStorage.getItem('ouenka-chatgpt-v1')||'{}').history||[];const matches=local.filter(x=>x.player===p.name&&x.team===t).sort((a,b)=>b.to-a.to||b.from-a.from);if(matches.length)number=matches[0].number;if(p.team===t&&p.uniform_number)number=p.uniform_number;if(!number){const response=await fetch('https://ouenka-base-data.ninzin5600.workers.dev/songs/number-history/public?team='+encodeURIComponent(t));if(response.ok){const data=await response.json();const rows=(data.history||[]).filter(x=>x.player===p.name).sort((a,b)=>b.year-a.year);if(rows.length)number=rows[0].next}}}catch{}if(token!==serial||selected!==p||el('team').value!==t)return;n.value=number;let note=r.querySelector('[data-number-note]');if(!note){note=node('div','');note.dataset.numberNote='1';r.append(note)}note.textContent=number?'背番号：'+number+'（登録済み履歴または現役名簿）':'背番号は未確認です。履歴を調査するか手入力してください。';}
function bind(){el('team')?.addEventListener('change',numberForTeam);el('playerName')?.addEventListener('input',()=>{selected=null;serial++})}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
async function apply(player,query){
 if(el('playerName').value.trim()!==query)return run();
 el('playerName').value=player.name;if(player.reading)el('reading').value=kana(player).replace(/[・･\s　]/g,'');
 selected=player;const select=el('team');let team=player.team||mapped((player.careerTeams||[]).slice(-1)[0]||'');
 if(!team&&player.careerTeams?.length===1)team=teamAliases[normal(player.careerTeams[0])];
 if(team&&[...select.options].some(o=>o.value===team))select.value=team;
 if(player.uniform_number!==undefined&&player.uniform_number!==null&&String(player.uniform_number)!=='')el('number').value=player.uniform_number;
 await window.updateProductionNumber?.();const result=el('playerSearchResult');result.className='player-search-result success';result.replaceChildren();result.append(node('strong','✓ NPB公式名簿から取得しました'),node('div','選手名：'+player.name),node('div','読み仮名：'+(kana(player)||'取得なし')));
 result.append(node('div',player.team?'球団：'+player.team:'所属歴：'+((player.careerTeams||[]).join('・')||'登録する球団を選択してください')));
 if(!player.team)result.append(node('small','所属歴の末尾を仮選択しました。最終所属球団は要確認です。'));const choices=node('div','所属球団：');for(const t of [...new Set([player.team,...(player.careerTeams||[]).map(mapped)].filter(Boolean))]){if(![...select.options].some(o=>o.value===t))continue;const b=node('button',t);b.type='button';b.onclick=()=>{select.value=t;select.dispatchEvent(new Event('change',{bubbles:true}))};choices.append(b)}result.append(choices);await numberForTeam();
 const url=new URL(player.sourceUrl);if(url.protocol==='https:'&&url.hostname==='npb.jp'){const link=node('a','NPB公式プロフィール');link.href=url.href;link.target='_blank';link.rel='noopener';result.append(link)}
}
async function run(){const input=el('playerName'),query=input.value.trim(),result=el('playerSearchResult'),button=el('playerSearchButton');
 if(!query){result.className='player-search-result error';result.textContent='選手名を入力してください。';return}
 button.disabled=true;button.textContent='検索中…';result.className='player-search-result loading';result.textContent='NPB公式名簿を検索しています…';
 try{const players=await window.OuenkaNpbDirectory.load();if(input.value.trim()!==query)return;const q=normal(query),names=p=>[p.name,...(p.aliases||[]),kana(p)],matches=players.filter(p=>names(p).some(v=>normal(v).includes(q))),exact=matches.filter(p=>names(p).some(v=>normal(v)===q));
 if(exact.length===1){await apply(exact[0],query);return}
 if(!matches.length){result.className='player-search-result error';result.textContent='該当する選手が見つかりません。苗字だけ、またはひらがなでも検索できます。';return}
 let visible=20;const render=()=>{result.className='player-search-result npb-directory-results';result.replaceChildren();result.append(node('div','NPB公式名簿：'+matches.length.toLocaleString()+'名。選手を選んでください。'));for(const p of matches.slice(0,visible)){const candidate=node('button','');candidate.type='button';candidate.className='npb-directory-candidate';candidate.append(node('strong',p.name),node('small',kana(p)),node('small',p.team||((p.careerTeams||[]).join('・')||'歴代選手')+(p.firstYear?' / '+p.firstYear+'–'+p.lastYear+'年':'')));candidate.onclick=()=>apply(p,query).catch(()=>{result.textContent='選手情報を反映できませんでした。もう一度検索してください。'});result.append(candidate)}if(matches.length>visible){const more=node('button','もっと表示（残り '+(matches.length-visible)+'名）');more.type='button';more.className='npb-directory-candidate';more.onclick=()=>{visible+=20;render()};result.append(more)}};render();
 }catch(e){result.className='player-search-result error';result.textContent='NPB名簿を読み込めませんでした。ページを開き直してください。'}finally{button.disabled=false;button.textContent='NPBから取得'}
}
window.OuenkaNpbRegisterSearch={run,normal};
})();
