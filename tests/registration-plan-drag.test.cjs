const assert=(condition,message)=>{if(!condition)throw Error(message)};
class Node {
 constructor(...classes){this.children=[];this.parent=null;this.attrs={};this.handlers={};this.style={};this.dataset={};this.disabled=false;this._classes=new Set(classes);this.classList={contains:c=>this._classes.has(c),add:c=>this._classes.add(c),remove:c=>this._classes.delete(c)};}
 get isConnected(){return !!this.parent}
 get nextElementSibling(){let p=this.parent;return p?p.children[p.children.indexOf(this)+1]||null:null}
 append(...args){args.forEach(n=>this.insertBefore(n,null))}
 insertBefore(node,target){if(node===target)return;node.remove();let idx=target?this.children.indexOf(target):this.children.length;if(idx<0)throw Error('target detached');this.children.splice(idx,0,node);node.parent=this;}
 remove(){if(this.parent){const arr=this.parent.children;arr.splice(arr.indexOf(this),1);this.parent=null}}
 set className(v){this._classes=new Set(v.split(' '))}
 cloneNode(){const n=new Node(...this._classes);n.dataset={...this.dataset};return n}
 removeAttribute(name){if(name==='data-id')delete this.dataset.id}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(type,fn){(this.handlers[type]??=[]).push(fn)}
 contains(n){return n===this||this.children.some(e=>e.contains(n))}
 closest(selector){if(this.classList.contains(selector.slice(1)))return this;return this.parent?.closest(selector)||null}
 querySelectorAll(){return []}
 getBoundingClientRect(){let y=20-window.scrollY;for(const n of this.parent?.children||[]){if(n===this)break;if(n.style.display!=='none'&&!n.classList.contains('plan-drag-ghost'))y+=110;}return {top:y,bottom:y+100,height:100,left:8,width:320}}
 emit(type,event={}){for(const fn of this.handlers[type]||[])fn({pointerId:1,button:0,isPrimary:true,clientX:50,clientY:50,preventDefault(){},...event})}
 setPointerCapture(id){this.captured=id}
 hasPointerCapture(id){return this.captured===id}
 releasePointerCapture(){this.captured=null}
}
const document=new Node(),window=new Node();document.body=new Node();document.createElement=()=>new Node();document.querySelector=()=>null;
window.scrollY=0;window.innerHeight=600;window.scrollBy=(x,y)=>window.scrollY+=y;
const rafs=new Map();let tickID=0;window.requestAnimationFrame=fn=>{rafs.set(++tickID,fn);return tickID};window.cancelAnimationFrame=id=>rafs.delete(id);
const fs=require('node:fs'),path=require('node:path'),moduleMock={exports:{}};
new Function('window','document','module',fs.readFileSync(path.join(__dirname,'..','registration-plan-drag.js'),'utf8'))(window,document,moduleMock);
const api=moduleMock.exports;
const list=new Node();document.body.append(list);const cards=['a','b','c','d','e','f','g'].map(id=>{const c=new Node('plan-card');c.dataset.id=id;const grip=new Node('plan-drag-handle');c.append(grip);list.append(c);return c});
let commits=[],allowed=true;
const controller=api.install(list,{canDrag:()=>allowed,commit:(old,next,id)=>commits.push({old,next,id})});
const down=(index,y)=>list.emit('pointerdown',{target:cards[index].children[0],clientY:y});
const move=y=>window.emit('pointermove',{clientY:y});
const up=y=>window.emit('pointerup',{clientY:y});
down(0,30);move(285);assert(list.classList.contains('plan-drag-active'),'drag started');up(285);
assert(commits.length===1&&commits[0].next.join(',')==='b,c,a,d,e,f,g','downward insert');
assert(list.children.length===7&&!list.classList.contains('plan-drag-active'),'drag cleaned up');
down(3,350);move(10);up(10);assert(commits.length===2&&commits[1].next.join(',')==='d,a,b,c,e,f,g','upward insert');
down(0,30);move(31);up(31);assert(commits.length===2,'tap no commit');
down(0,30);move(245);window.emit('pointercancel');assert(commits.length===2&&list.children.length===7,'pointer cancel restores source');
down(0,30);move(245);controller.cancel();assert(commits.length===2&&list.children.length===7,'rerender cancel restores source');
allowed=false;down(0,30);move(245);up(245);assert(commits.length===2,'non-manual sort disabled');allowed=true;
down(0,30);move(590);
let first=[...rafs.entries()][0];rafs.delete(first[0]);first[1]();assert(window.scrollY>0,'long list auto-scroll');
window.emit('pointercancel');assert(commits.length===2&&rafs.size===0,'auto-scroll stops on cancel');
const data=[{id:'a',active:true},{id:'hidden1',done:true},{id:'b',active:false},{id:'hidden2',done:true},{id:'c'}];
const reordered=api.reorderVisibleRows(data,['a','b','c'],['c','a','b']);
assert(reordered.map(r=>r.id).join(',')==='c,hidden1,a,hidden2,b','filtered hidden positions preserved');
assert(reordered[1]===data[1]&&reordered[0]===data[4],'original row data preserved');
assert(api.reorderVisibleRows(data,['a','b','c'],['a','b','c'])===null,'no-op no save');
let rejected=false;try{api.reorderVisibleRows(data,['a','b','c'],['a','a','c'])}catch{rejected=true}assert(rejected,'invalid permutation rejected');

console.log('PASS registration plan drag, cancellation, auto-scroll, and filtered order');
