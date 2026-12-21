const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),policy=require('../medley-random-policy.js');
const els={};const mk=tag=>new E(tag);
class E{
 constructor(tag){this.tag=tag;this.children=[];this.events={};this.attrs={};this.dataset={};this.value='';this.hidden=false;this.checked=false;this.disabled=false;this.textContent='';this.validity={badInput:false};this.open=false;}
 set innerHTML(s){this.html=s;for(const m of s.matchAll(/\bid="([^"]+)"/g))els[m[1]]=mk('el');this.tiles=Array.from(s.matchAll(/data-random-option="([^"]+)"/g),m=>{const e=mk('button');e.dataset.randomOption=m[1];e.val=mk('span');return e;});els.randomUseStatus.value='all';els.randomMode.value='count';els.randomMinutes.value='10';}
 setAttribute(k,v){this.attrs[k]=v;}
 querySelector(sel){if(sel==='.random-tile-value')return this.val;}
 querySelectorAll(sel){if(sel==='[data-random-option]')return this.tiles||[];if(sel==='input'){return this.children.flatMap(e=>e.tag==='input'?[e]:e.querySelectorAll('input'));}return []}
 addEventListener(k,f){const prev=this.events[k];this.events[k]=prev?event=>{prev(event);f(event)}:f}
 append(...n){this.children.push(...n)}
 replaceChildren(...n){this.children=n}
 showModal(){this.open=true}
 close(){this.open=false;this.events.close?.()}
 focus(){this.events.focus?.()}
 blur(){}
 contains(node){return this===node||this.children.some(child=>child.contains?.(node))}
}
els.randomSelectButton=mk('button');els.lineupTitle=mk('input');
const document={getElementById:id=>els[id],createElement:mk,createTextNode:s=>({tag:'text',text:s,querySelectorAll:()=>[]}),body:mk('body'),querySelectorAll:()=>[]};
const songs=[{name:'a',team:'A',production_number:1,musical_key:'C major',favorite:true,tempo:170},{name:'b',team:'A',production_number:1,musical_key:'D minor',pitcher:true,tempo:170},{name:'c',team:'B',production_number:1,musical_key:'C major',favorite:true,tempo:140}];
const fav={list:()=>songs.filter(s=>s.favorite),key:s=>s.name};
const window={OuenkaRandomMedleyPolicy:policy,OuenkaFavorites:fav,OuenkaSongbook:{all:()=>({a:{quizResults:{audio:false}}}),key:s=>s.name},OuenkaSongRegistrationFlags:{inUse:()=>true,pitcher:s=>!!s.pitcher},OuenkaRandomSettings:{excluded:()=>false},OuenkaLineupTempo:{tempo:s=>s.tempo},OUENKA_TEAM_ORDER:{get:()=>['A','B']}};
let saved=null,drawn;
const context=vm.createContext({window,document,localStorage:{getItem:()=>saved,setItem:(k,v)=>saved=v},DATA_API:'https://test',fetch:async()=>({ok:true,json:async()=>({songs})}),AbortSignal,Math,setTimeout,clearTimeout,getTeam:s=>s.team,getName:s=>s.name,norm:s=>s,registeredSongUrls:()=>({}),stopOneNineMedley(){},stopRowAudio(){},renderRows:r=>drawn=r,saveDraft(){},updateAllInputFieldColors(){},setStatus(){},console});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','song-key-filter.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','medley-random.js'),'utf8'),context);
const d=document.body.children[0],tile=k=>d.tiles.find(t=>t.dataset.randomOption===k);
assert.equal(d.tiles.length,11);assert.equal(d.tiles[0].dataset.randomOption,'favoriteOnly');assert(els.randomDetail.hidden);assert(els.randomCountPresets.hidden);els.randomSelectButton.events.click();
setImmediate(async()=>{
 assert(d.open);assert(!els.randomMedleyStart.disabled);
 const count=els.randomSongLimit,presets=els.randomCountPresets;
 assert.deepEqual(Array.from(presets.children,p=>[p.dataset.count,p.textContent]),Array.from({length:10},(_,i)=>[String((i+1)*10),((i+1)*10)+'曲']));
 count.events.focus();assert(!presets.hidden);
 const fifty=presets.children[4],tap={isPrimary:true,button:0,pointerId:1,clientX:25,clientY:25,preventDefault(){this.prevented=true}};
 fifty.events.pointerdown(tap);assert(tap.prevented);
 count.value='40';count.events.input();assert(!presets.hidden); // Native edit must not cancel an in-flight tap.
 count.blur=()=>{count.value='40';count.events.change()}; // Simulate the number field committing its old edit on blur.
 fifty.events.pointerup(tap);assert(!presets.hidden);fifty.onclick({detail:1});assert.equal(count.value,'50');assert(presets.hidden);assert.equal(JSON.parse(saved).limit,50);count.blur=()=>{};
 count.events.click();const ninety=presets.children[8];ninety.events.pointerdown(tap);ninety.events.pointercancel();ninety.events.pointerup(tap);assert.equal(count.value,'50');assert(!presets.hidden);
 fifty.onclick({detail:0});assert.equal(count.value,'50');assert(presets.hidden);
 count.events.click();ninety.events.pointerdown(tap);ninety.events.pointerup(tap);await new Promise(resolve=>setTimeout(resolve,150));assert.equal(count.value,'90');assert(presets.hidden);assert.equal(JSON.parse(saved).limit,90);
 count.events.click();fifty.onclick({detail:1});assert.equal(count.value,'50');
 count.events.click();assert(!presets.hidden);assert.equal(presets.children[4].dataset.selected,'true');
 count.value='137';count.events.input();count.events.change();assert(!presets.hidden);assert.equal(JSON.parse(saved).limit,137);
 count.events.click();assert(!presets.hidden);d.events.click({target:els.randomDetailOpen});assert(presets.hidden);
 count.events.click();els.randomMode.value='time';els.randomMode.onchange();assert(presets.hidden&&els.randomCountLabel.hidden);
 els.randomMode.value='count';els.randomMode.onchange();count.events.click();assert(!presets.hidden);
 count.value='';count.events.input();count.events.change();assert.equal(JSON.parse(saved).limit,null);
 els.randomDetailOpen.onclick();assert(presets.hidden);assert(!els.randomDetail.hidden&&els.randomMain.hidden);
 tile('keys').onclick();assert.deepEqual(Array.from(els.randomKeyChecks.children,el=>el.children[1].text),['C（1曲）','Dm（1曲）']);els.randomDetailsDone.onclick();
 tile('pitcherOnly').onclick();assert.equal(tile('pitcherOnly').attrs['aria-pressed'],'true');tile('pitcherExclude').onclick();assert.equal(tile('pitcherOnly').attrs['aria-pressed'],'false');
 tile('favoriteExclude').onclick();tile('favoriteOnly').onclick();assert.equal(tile('favoriteExclude').attrs['aria-pressed'],'false');assert.equal(tile('favoriteOnly').attrs['aria-pressed'],'true');
 tile('wrongOnly').onclick();tile('keys').onclick();assert(!els.randomKeysPage.hidden);
 const choices=els.randomKeyChecks.querySelectorAll('input');assert.equal(choices.length,2);assert.deepEqual(Array.from(els.randomKeyChecks.children,el=>[el.children[0].value,el.children[1].text]),[['C major','C（1曲）'],['D minor','Dm（0曲）']]);choices.find(x=>x.value==='D minor').checked=false;choices.find(x=>x.value==='D minor').onchange();
 els.randomDetailsDone.onclick();assert(!els.randomDetail.hidden);els.randomDetailsDone.onclick();assert(!els.randomMain.hidden);
 assert.deepEqual(JSON.parse(saved).keys,['C major']);assert.equal(JSON.parse(saved).favoriteMode,'only');
 count.events.click();presets.children[0].onclick({detail:1});assert.equal(count.value,'10');assert.equal(JSON.parse(saved).limit,10);
 await els.randomMedleyStart.onclick();assert.deepEqual(drawn.map(r=>r.name),['a']);assert(!d.open);
 els.randomSelectButton.events.click();assert.equal(count.value,'10');
 // Use a large eligible pool to prove the chosen count drives the actual draw.
 songs.push(...Array.from({length:120},(_,i)=>({name:'extra'+i,team:'A',production_number:1,musical_key:'C major',favorite:true,tempo:170})));
 els.randomDetailOpen.onclick();tile('wrongOnly').onclick();els.randomDetailsDone.onclick();
 count.events.click();presets.children[4].onclick({detail:1});await els.randomMedleyStart.onclick();assert.equal(drawn.length,50);
 els.randomSelectButton.events.click();count.value='107';count.events.input();count.events.change();await els.randomMedleyStart.onclick();assert.equal(drawn.length,107);
 console.log('PASS favorite-first order, ten count presets, manual entry >100, blank all, time mode, details navigation and extraction');
});
