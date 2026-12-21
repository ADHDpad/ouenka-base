const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
class E {
 constructor(tag){this.tag=tag;this.children=[];this.style={setProperty(){}};this.classList={add(){}};this.dataset={};this.value='';this.textContent='';this.events={};}
 append(...items){this.children.push(...items)}
 replaceChildren(...items){this.children=items}
 get firstChild(){return this.children[0]}
 setAttribute(k,v){this[k]=v}
 addEventListener(k,fn){this.events[k]=fn}
}
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const html=read('songbook.html');const doc={};for(const m of html.matchAll(/\bid="([^"]+)"/g))doc[m[1]]=new E('div');
doc.record.value='all';doc.useStatus.value='all';
const buttons=[...html.matchAll(/data-record="([^"]+)"/g)].map(m=>{const b=new E('button');b.dataset.record=m[1];return b});
const songs=[
 {player_name:'選手A',team:'球団1',musical_key:'C major',active:true},
 {player_name:'選手B',team:'球団1',musical_key:'D minor',active:true},
 {player_name:'選手C',team:'球団2',musical_key:'C major',active:false},
 {player_name:'選手D',team:'球団2',musical_key:'unknown',active:false},
 {player_name:'選手E',team:'球団2',active:true}
];
const favs={list:()=>[{name:'選手A'}],key:s=>s.name,button:()=>new E('button')};
const window={OuenkaSongbook:{all:()=>({}),get:s=>s.name==='選手A'?{heard:true}:{},key:s=>s.name},OuenkaFavorites:favs,
 OuenkaSongRegistrationFlags:{inUse:s=>s.active,pitcher:()=>false},addEventListener(){}};
const document={getElementById:id=>doc[id],querySelectorAll:()=>buttons,createElement:t=>new E(t),createTextNode:t=>t};
const ctx=vm.createContext({window,document,location:{search:''},URLSearchParams,AbortSignal,Option:function(t,v){this.textContent=t;this.value=v},console,
 fetch:async()=>({ok:true,json:async()=>({songs})})});
vm.runInContext(read('song-key-filter.js'),ctx);vm.runInContext(read('songbook.js'),ctx);
setImmediate(()=>{
 assert.equal(window.ouenkaHomeQueue.length,5);
 assert.deepEqual(Array.from(doc.bookKey.children,o=>[o.value,o.textContent]),[['','全キー'],['C major','C'],['D minor','Dm'],['未確定','未確定'],['未登録','未登録']]);
 doc.bookKey.value='C major';doc.bookKey.events.change();
 assert.deepEqual(Array.from(window.ouenkaHomeQueue,s=>s.name),['選手A','選手C']);
 doc.record.value='favorite';doc.record.events.change();
 assert.deepEqual(Array.from(window.ouenkaHomeQueue,s=>s.name),['選手A']);
 assert.equal(buttons.find(b=>b.dataset.record==='favorite')['aria-pressed'],'true');
 buttons.find(b=>b.dataset.record==='all').onclick();
 doc.team.value='球団2';doc.team.events.change();assert.equal(window.ouenkaHomeQueue[0].name,'選手C');
 doc.useStatus.value='active';doc.useStatus.events.change();assert.equal(window.ouenkaHomeQueue.length,0);
 doc.team.value='';doc.useStatus.value='all';doc.bookKey.value='未登録';doc.bookKey.events.change();assert.equal(window.ouenkaHomeQueue[0].name,'選手E');
 doc.bookKey.value='未確定';doc.bookKey.events.change();assert.equal(window.ouenkaHomeQueue[0].name,'選手D');
 console.log('PASS songbook musical key, record, team, usage and unregistered/unknown filters');
});
