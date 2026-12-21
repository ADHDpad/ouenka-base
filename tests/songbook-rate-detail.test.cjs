const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
class Element {
 constructor(tag){this.tagName=tag.toUpperCase();this.attributes={};this.children=[];this.listeners={};this.hidden=false;this.style={};this.classList={add(){}};this.isConnected=true;this.textContent='';this.rect={left:18,top:20,bottom:32,width:200,height:12};}
 setAttribute(k,v){this.attributes[k]=v}
 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn)}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 contains(target){return target===this||this.children.some(c=>c.contains(target))}
 getBoundingClientRect(){return this.rect}
 focus(){this.focused=true}
 trigger(type,extra={}){let prevented=false;const e={target:this,button:0,isPrimary:true,pointerId:1,clientX:20,clientY:25,detail:1,preventDefault(){prevented=true},...extra};for(const fn of this.listeners[type]||[])fn(e);return prevented}
 get text(){return this.textContent+' '+this.children.map(c=>c.text).join(' ')}
}
const document=new Element('document');document.body=new Element('body');document.createElement=tag=>{const e=new Element(tag);if(tag==='div')e.rect={left:0,top:0,bottom:90,width:230,height:90};return e};
const window=new Element('window');window.innerWidth=390;window.innerHeight=844;
const timers=new Map();let id=0;const setTimeout=(fn,ms)=>{assert.equal(ms,450);timers.set(++id,fn);return id};const clearTimeout=id=>timers.delete(id);
const flush=()=>{for(const [id,fn] of timers){timers.delete(id);fn()}};
const context=vm.createContext({window,document,setTimeout,clearTimeout});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','songbook-rate-detail.js'),'utf8'),context);
const attach=(data)=>{const row=new Element('div'),bar=new Element('progress');row.append(bar);row.title=data.title+'の全員の正答率';window.OuenkaSongbookRateDetails.attach(row,bar,data);return {row,bar}};
const {row,bar}=attach({songName:'テスト選手',title:'歌詞',total:4,correct:3,available:true});
const note=document.body.children[0];assert(note.hidden);
row.trigger('pointerdown');assert(note.hidden);flush();assert(!note.hidden,'opens while finger is down');assert.match(note.text,/正答数\s+3 回[\s\S]*出題数\s+4 回/);assert.equal(row.attributes['aria-expanded'],'true');
assert(Number.parseFloat(note.style.left)>=0&&Number.parseFloat(note.style.left)+note.rect.width<=390);assert(Number.parseFloat(note.style.top)>=0);
row.trigger('pointerup');row.trigger('click');assert(!note.hidden);
document.trigger('pointerdown',{target:new Element('div')});assert(note.hidden);assert.equal(row.attributes['aria-expanded'],'false');
row.trigger('pointerdown');row.trigger('pointermove',{clientX:50});flush();row.trigger('pointerup');row.trigger('click');assert(note.hidden,'drag should not show popup');
row.trigger('pointerdown');row.trigger('pointercancel');flush();assert(note.hidden,'cancel should not show popup');
row.trigger('click',{detail:0});assert(!note.hidden);assert(document.trigger('keydown',{key:'Escape'}));assert(note.hidden);
assert(row.trigger('keydown',{key:'Enter'}));assert(!note.hidden);
const dismiss=note.children[0].children[1];dismiss.trigger('click');assert(note.hidden);assert(row.focused);
const {row:empty}=attach({songName:'テスト選手',title:'メロディー',total:0,correct:0,available:true});empty.trigger('click');assert.match(note.text,/正答数\s+0 回[\s\S]*出題数\s+0 回/);
const {row:unavailable}=attach({songName:'テスト選手',title:'コード進行',total:0,correct:0,available:false});unavailable.trigger('click');assert.match(note.text,/集計データを取得できていません/);assert.equal(empty.attributes['aria-expanded'],'false');
window.trigger('scroll');assert(note.hidden);
const main=fs.readFileSync(path.join(__dirname,'..','songbook.js'),'utf8');assert(main.includes('OuenkaSongbookRateDetails?.attach(row,bar,{songName:song.name,title,total,correct,available:communityStatsReady})'));
console.log('PASS: hold, tap, cancel/drag, outside/escape/close, keyboard, zero and unavailable; all 3 quiz types wired');
