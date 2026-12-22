const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),core=require('../recommendations-core.js');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'),src=fs.readFileSync(path.join(__dirname,'..','home-recommendations.js'),'utf8');
const teams=html.indexOf('id="homeTeams"'),recommendations=html.indexOf('id="homeRecommendations"'),footer=html.indexOf('<footer');
assert(teams>=0 && teams<recommendations && recommendations<footer,'recommendations follow the team section');
assert.match(html.slice(recommendations,footer),/<div class="section-number">05<\/div>/);
assert.match(html.slice(teams,recommendations),/<\/section>\s*<section\s*$/);
class E{constructor(){this.children=[];this.style={setProperty(){}};this.dataset={};this.hidden=false;this.textContent=''}append(...a){this.children.push(...a)}replaceChildren(...a){this.children=a}setAttribute(k,v){this[k]=v}}
const els={};for(const m of html.matchAll(/\bid="([^"]+)"/g))els[m[1]]=new E();
const songs=Array.from({length:15},(_,i)=>({id:i+1,name:'選手'+i,productionNumber:'1',team:i%2?'A':'B',musical_key:'C major',tempo:170,lyrics:i===14?'':'テスト歌詞'+i+'\n2行目'}));
const history=[{kind:'play',name:songs[0].name,productionNumber:'1',songId:1,date:new Date().toISOString()}];
const stores=new Map();let confirmYes=false,played;
const window={OuenkaRecommendations:core,OuenkaCatalog:{load:async()=>songs},OuenkaFavorites:{list:()=>[songs[1]]},OuenkaSongbook:{all:()=>({})},OuenkaTeamColors:{get:()=>['#123456']},OuenkaNavigation:{},playSongData:song=>{played=song},addEventListener(){}};
vm.runInNewContext(src,{window,document:{getElementById:id=>els[id],createElement:()=>new E()},localStorage:{getItem:()=>JSON.stringify(history)},sessionStorage:{setItem:(k,v)=>stores.set(k,v)},confirm:()=>confirmYes,setTimeout,clearTimeout,Date,Promise});
setImmediate(()=>{
 const list=els.homeRecommendationList,more=els.homeRecommendationMore,medley=els.homeRecommendationMedley;
 assert.equal(els.homeRecommendationIntro.textContent,'再生履歴から選んだ10曲');
 assert.equal(list.children.length,3);assert.equal(more.textContent,'残り7曲を見る');assert.equal(medley.textContent,'♫ 10曲をメドレーへ');
 more.onclick();assert.equal(list.children.length,10);assert.equal(more['aria-expanded'],'true');
 for(const row of list.children){const content=row.children[0],song=songs.find(s=>s.name===content.children[0].textContent);assert.equal(content.children[2].className,'recommendation-lyrics');assert.equal(content.children[2].textContent,song.lyrics||'歌詞未登録');assert.equal(content.children.length,3);}
 list.children[0].children[1].onclick();assert(played);assert.equal(window.ouenkaHomeQueue.length,10);
 medley.onclick();assert.equal(stores.size,0);assert.equal(window.OuenkaNavigation.href,undefined);
 confirmYes=true;medley.onclick();const imported=JSON.parse(stores.get('ouenkaPlaylistImportV1'));assert.equal(imported.rows.length,10);assert.equal(imported.title,'あなたへのおすすめ10選');assert.equal(imported.rows[0].name,played.name);assert.equal(window.OuenkaNavigation.href,'medley.html?from=playlist');
 more.onclick();assert.equal(list.children.length,3);
 console.log('PASS recommended UI: section 05 after teams, lyrics, preview, expand ten, song playback queue, confirmation and existing medley import');
});
