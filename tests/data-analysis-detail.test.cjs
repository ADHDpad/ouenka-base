const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
class E {
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.events={};this.style={};this.attributes={};this.classList={add(){}};this.isConnected=true;this.hidden=false;}
 append(...children){this.children.push(...children)}
 replaceChildren(...children){this.children=children}
 setAttribute(k,v){this.attributes[k]=v}
 addEventListener(k,fn){(this.events[k]||=[]).push(fn)}
 dispatch(type,overrides={}){
  const e={button:0,isPrimary:true,clientX:10,clientY:10,pointerId:1,detail:1,preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true},...overrides};
  for(const fn of this.events[type]||[]){fn(e);if(e.stopped)break}return e;
 }
 getBoundingClientRect(){return {left:10,top:70,bottom:110,width:150,height:40}}
 contains(target){return this===target||this.children.some(child=>child.contains?.(target))}
 focus(){}
}
const page=new E('body');
const document={body:page,createElement:t=>new E(t),addEventListener(){}};
const window={innerWidth:390,innerHeight:844,addEventListener(){}};
let timerId=0;const pending=new Map();const setTimeout=fn=>{const id=++timerId;pending.set(id,fn);return id};const clearTimeout=id=>pending.delete(id);
const tick=()=>{for(const [id,fn] of [...pending]){pending.delete(id);fn()}};
const ctx=vm.createContext({document,window,setTimeout,clearTimeout});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','data-analysis-detail.js'),'utf8'),ctx);
const details=window.OuenkaAnalysisDetails;
const chart=new E('div'),button=new E('button');const songs=Array.from({length:5},(_,i)=>({name:'選手'+i,team:'球団',productionNumber:'1'}));
details.attach(chart,{title:'登録曲',rows:songs});
const note=page.children[0],body=note.children[1];
chart.dispatch('pointerdown');chart.dispatch('pointermove',{clientY:50});tick();assert(note.hidden);
chart.dispatch('pointerdown');tick();assert(!note.hidden);assert.equal(body.children[0].textContent,'該当 5曲（うち3曲）');assert.equal(body.children[1].children.length,3);
assert.equal(body.children[1].children[0].children[0].textContent,'選手0');assert.equal(chart.attributes['aria-expanded'],'true');
chart.dispatch('pointerup');assert(chart.dispatch('click').stopped);
details.close();assert(note.hidden);
details.attach(chart,{title:'お気に入り',rows:[songs[0],songs[0]]});assert.equal(chart.events.pointerdown.length,1);
chart.dispatch('keydown',{key:'Enter'});assert.equal(body.children[0].textContent,'該当 1曲');assert.equal(chart.attributes['aria-label'],'お気に入り：該当曲を表示');
details.close();details.attach(button,{title:'キーC',rows:()=>[]},{preserveClick:true});
button.dispatch('pointerdown');button.dispatch('pointerup');assert(!button.dispatch('click').prevented);assert(note.hidden);
button.dispatch('pointerdown');tick();button.dispatch('pointerup');assert(!note.hidden);assert.equal(body.children[0].textContent,'該当する応援歌はありません。');assert(button.dispatch('click').stopped);
details.close();button.dispatch('pointerdown');button.dispatch('pointerup');assert(!button.dispatch('click').prevented);
console.log('PASS long press note, scroll cancellation, maximum three unique songs, empty state, and normal key-button clicks');
