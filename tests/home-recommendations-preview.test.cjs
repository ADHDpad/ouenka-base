const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','home-recommendations.js'),'utf8');
async function boot({userAgent='',platform='',maxTouchPoints=0,tablet=false,count=10}={}){
 const make=()=>({children:[],attributes:{},classList:{toggle(){}},style:{setProperty(){}},dataset:{},
  append(...nodes){this.children.push(...nodes)},replaceChildren(){this.children=[]},
  setAttribute(k,v){this.attributes[k]=v}});
 const ids=new Map(),get=id=>{if(!ids.has(id))ids.set(id,make());return ids.get(id)};
 let onChange;
 const media={matches:tablet,addEventListener(type,fn){onChange=fn}};
 const items=Array.from({length:count},(_,i)=>({song:{name:'Test '+i,team:'Test',lyrics:'test'},category:'test'}));
 const window={matchMedia:()=>media,addEventListener(){},OuenkaRecommendations:{recommend:()=>({items,hasHistory:true}),musicalKey:()=>'',tempo:()=>0},OuenkaCatalog:{load:async()=>[]}};
 vm.runInNewContext(source,{window,navigator:{userAgent,platform,maxTouchPoints},document:{getElementById:get,createElement:make},localStorage:{getItem:()=>null},setTimeout,clearTimeout});
 await new Promise(resolve=>setImmediate(resolve));
 return {get,media,change(value){media.matches=value;onChange()}};
}
test('iPadOS desktop UA shows four, can expand to ten and collapse back',async()=>{
 const {get}=await boot({userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5});
 const list=get('homeRecommendationList'),more=get('homeRecommendationMore');
 assert.equal(list.children.length,4);assert.equal(more.textContent,'残り6曲を見る');
 more.onclick();assert.equal(list.children.length,10);assert.equal(more.textContent,'閉じる');
 more.onclick();assert.equal(list.children.length,4);
});
test('iPad UA in a narrow split view still shows four',async()=>{
 const {get}=await boot({userAgent:'iPad',count:4});
 assert.equal(get('homeRecommendationList').children.length,4);
 assert.equal(get('homeRecommendationMore').hidden,true);
});
test('iPhone and desktop retain three',async()=>{
 for(const d of [{userAgent:'iPhone',platform:'iPhone',maxTouchPoints:5},{userAgent:'Macintosh',platform:'MacIntel'}]){
  const {get}=await boot(d);assert.equal(get('homeRecommendationList').children.length,3);
  assert.equal(get('homeRecommendationMore').textContent,'残り7曲を見る');
 }
});
test('tablet viewport updates preview size on resize without losing expansion',async()=>{
 const {get,change}=await boot();
 const list=get('homeRecommendationList'),more=get('homeRecommendationMore');
 change(true);assert.equal(list.children.length,4);
 more.onclick();change(false);assert.equal(list.children.length,10);
 more.onclick();assert.equal(list.children.length,3);
});
