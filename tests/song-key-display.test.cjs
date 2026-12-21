const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
class E{
 constructor(tag){this.tag=tag;this.children=[];this.value='';this.disabled=false;this.hidden=false;this.textContent='';}
 append(...items){this.children.push(...items)}
 replaceChildren(...items){this.children=items.flatMap(e=>e.tag==='fragment'?e.children:[e])}
 add(o){this.children.push(o)}
 querySelectorAll(tag){return this.children.flatMap(e=>e.tag===tag?[e]:e.querySelectorAll?.(tag)||[])}
}
const doc={};for(const m of read('key-manager.html').matchAll(/\bid="([^"]+)"/g))doc[m[1]]=new E('div');
doc.keyFilter.value='all';
const songs=[{id:1,player_name:'選手A',team:'球団',production_number:'1',musical_key:'A♭ major'}];
const roots=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const keys=['major','minor'].flatMap(mode=>roots.map(root=>root+' '+mode));
let saved;
const window={addEventListener(){}};
const creator={unlocked:()=>true,fetch:async(url,options)=>{saved=JSON.parse(options.body).rows;return {ok:true,json:async()=>({saved:[1]})}}};
const context=vm.createContext({document:{getElementById:id=>doc[id],createElement:t=>new E(t),createDocumentFragment:()=>new E('fragment')},window,
 localStorage:{getItem:()=>null},OuenkaKeys:{keys},OuenkaCreatorPassword:creator,fetch:async()=>({ok:true,json:async()=>({songs})}),Option:function(text,value){this.text=text;this.value=value},AbortSignal,console});
vm.runInContext(read('song-key-filter.js'),context);
const fmt=window.OuenkaKeyFilter;
for(const root of roots){
 assert.equal(fmt.label(root+' major'),root);assert.equal(fmt.label(root+' minor'),root+'m');
}
for(const [raw,expected] of [['Ab major','A♭'],['F# minor','F♯m'],['E♭m','E♭m'],['C major','C'],['unknown','未確定'],['未登録','未登録'],['','未登録']])assert.equal(fmt.label(raw),expected);
vm.runInContext(read('key-manager.js'),context);
setImmediate(async()=>{
 const select=doc.rows.children[0].children[1];
 assert.equal(select.value,'A♭ major');
 assert.equal(select.children.find(o=>o.value==='A♭ major').text,'A♭');
 assert.equal(select.children.find(o=>o.value==='A♭ minor').text,'A♭m');
 select.value='A♭ minor';select.onchange();await doc.save.onclick();
 assert.deepEqual(saved,[{id:1,key:'A♭ minor',previous:'A♭ major'}]);
 assert.equal(songs[0].musical_key,'A♭ minor');
 console.log('PASS key notation for all 24 registered keys, ASCII accidentals, unknown statuses, and unchanged admin save values');
});
