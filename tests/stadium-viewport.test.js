const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

function fixture(reducedMotion=false){
 const handlers={},moves=[];
 const card={style:{transform:''},classList:{remove(){}},addEventListener(name,handler,options){handlers[name]={handler,options};}};
 const code=read('stadium.js');
 const start=code.indexOf("const swipeCard=$('stadiumCard');");
 const end=code.indexOf("$('stadiumRetry').onclick=",start);
 assert(start>=0&&end>start);
 const ctx=vm.createContext({$:()=>card,touch:null,slideAnimation:null,slideTimer:0,clearTimeout(){},
  window:{matchMedia:()=>({matches:reducedMotion})},move:delta=>moves.push(delta)});
 vm.runInContext(code.slice(start,end),ctx);
 const point=(x,y)=>({clientX:x,clientY:y});
 function dispatch(name,x=0,y=0,{touches=name==='touchend'?[]:[point(x,y)],cancelable=true}={}){
  const event={touches,changedTouches:[point(x,y)],cancelable,prevented:false,preventDefault(){this.prevented=true;}};
  handlers[name].handler(event);
  return event;
 }
 return {card,moves,handlers,dispatch,point};
}
test('card pan is non-passive, consumes horizontal swipe, and switches in both directions',()=>{
 const f=fixture();
 assert.equal(f.handlers.touchmove.options.passive,false);
 f.dispatch('touchstart',110,210);
 assert(f.dispatch('touchmove',210,212).prevented);
 assert.equal(f.card.style.transform,'translateX(40px)');
 f.dispatch('touchend',210,212);
 assert.deepEqual(f.moves,[-1]);assert.equal(f.card.style.transform,'');
 f.dispatch('touchstart',230,210);
 assert(f.dispatch('touchmove',100,213).prevented);
 f.dispatch('touchend',100,213);
 assert.deepEqual(f.moves,[-1,1]);assert.equal(f.card.style.transform,'');
});
test('vertical scrolling is not cancelled, even when the finger drifts sideways later',()=>{
 const f=fixture();f.dispatch('touchstart',30,30);
 assert(!f.dispatch('touchmove',34,75).prevented);
 assert(!f.dispatch('touchmove',160,77).prevented);
 f.dispatch('touchend',160,77);assert.deepEqual(f.moves,[]);
});
test('cancel, multi-touch and reduced motion do not leave a displaced card',()=>{
 const f=fixture();f.dispatch('touchstart',0,0);f.dispatch('touchmove',250,0);
 assert.equal(f.card.style.transform,'translateX(76px)');
 f.dispatch('touchcancel');assert.equal(f.card.style.transform,'');
 f.dispatch('touchstart',0,0);f.dispatch('touchmove',90,0);
 f.dispatch('touchmove',90,0,{touches:[f.point(90,0),f.point(100,0)]});
 assert.equal(f.card.style.transform,'');f.dispatch('touchend',250,0);
 assert.deepEqual(f.moves,[]);
 const reduced=fixture(true);reduced.dispatch('touchstart',0,0);
 assert(reduced.dispatch('touchmove',90,0).prevented);
 assert.equal(reduced.card.style.transform,'');
 reduced.dispatch('touchend',90,0);assert.deepEqual(reduced.moves,[-1]);
});
test('short/tap gestures and vertically dominant diagonal gestures do not change player',()=>{
 const f=fixture();f.dispatch('touchstart',0,0);f.dispatch('touchmove',24,0);f.dispatch('touchend',24,0);
 f.dispatch('touchstart',0,0);f.dispatch('touchmove',75,85);f.dispatch('touchend',75,85);
 assert.deepEqual(f.moves,[]);
});
test('stadium keeps a distinct, width-constrained titlebar and batting rail; root cannot scroll horizontally',()=>{
 const html=read('stadium.html'),css=read('stadium.css'),title=read('titlebar-type.css');
 const strip=html.match(/<div class="stadium-toolbar-scroll"[^>]*>(.*?)<\/div><\/header>/s);
 assert(strip);for(const id of ['stadiumSearch','stadiumEdit','stadiumRosterOpen'])assert(strip[1].includes('id="'+id+'"'));
 assert.match(css,/html:root:has\(body\[data-page=stadium\]\)\s*\{[^}]*overflow-x:hidden!important/);
 assert.match(css,/\.stadium-toolbar-scroll\s*\{[^}]*flex:1 1 0!important;[^}]*min-width:0!important;[^}]*overflow-x:auto!important/);
 assert.match(css,/\.stadium-lineup-rail\s*\{[^}]*max-width:100%;[^}]*overflow-x:auto;overflow-y:hidden/);
 assert.match(title,/>header\.stadium-header\{[^}]*overflow:hidden!important/);
 assert.doesNotMatch(title,/>header\.stadium-header\{[^}]*overflow:visible/);
 assert.match(html,/stadium\.css\?v=20261224-viewport/);
 assert.match(html,/stadium\.js\?v=20261224-viewport/);
});
