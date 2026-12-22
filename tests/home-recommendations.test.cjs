const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),core=require('../recommendations-core.js');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'),src=fs.readFileSync(path.join(__dirname,'..','home-recommendations.js'),'utf8');
class E{constructor(){this.children=[];this.style={setProperty(){}};this.dataset={};this.hidden=false;this.textContent=''}append(...a){this.children.push(...a)}replaceChildren(...a){this.children=a}setAttribute(k,v){this[k]=v}}
const els={};for(const m of html.matchAll(/\bid="([^"]+)"/g))els[m[1]]=new E();
const songs=Array.from({length:15},(_,i)=>({id:i+1,name:'選手'+i,productionNumber:'1',team:i%2?'A':'B',musical_key:'C major',tempo:170}));
const history=[{kind:'play',name:songs[0].name,productionNumber:'1',songId:1,date:new Date().toISOString()}];
const stores=new Map();let confirmYes=false,played;
const window={OuenkaRecommendations:core,OuenkaCatalog:{load:async()=>songs},OuenkaFavorites:{list:()=>[songs[1]]},OuenkaSongbook:{all:()=>({})},OuenkaTeamColors:{get:()=>['#123456']},OuenkaNavigation:{},playSongData:song=>{played=song},addEventListener(){}};
vm.runInNewContext(src,{window,document:{getElementById:id=>els[id],createElement:()=>new E()},localStorage:{getItem:()=>JSON.stringify(history)},sessionStorage:{setItem:(k,v)=>stores.set(k,v)},confirm:()=>confirmYes,setTimeout,clearTimeout,Date,Promise});
setImmediate(()=>{
 const list=els.homeRecommendationList,more=els.homeRecommendationMore,medley=els.homeRecommendationMedley;
 assert.equal(list.children.length,3);assert.equal(more.textContent,'残り7曲を見る');assert.equal(medley.textContent,'♫ 10曲をメドレーへ');
 more.onclick();assert.equal(list.children.length,10);assert.equal(more['aria-expanded'],'true');
 list.children[0].children[1].onclick();assert(played);assert.equal(window.ouenkaHomeQueue.length,10);
 medley.onclick();assert.equal(stores.size,0);assert.equal(window.OuenkaNavigation.href,undefined);
 confirmYes=true;medley.onclick();const imported=JSON.parse(stores.get('ouenkaPlaylistImportV1'));assert.equal(imported.rows.length,10);assert.equal(imported.title,'あなたへのおすすめ10選');assert.equal(imported.rows[0].name,played.name);assert.equal(window.OuenkaNavigation.href,'medley.html?from=playlist');
 more.onclick();assert.equal(list.children.length,3);
 console.log('PASS recommended UI: preview, expand ten, song playback queue, confirmation and existing medley import');
});
