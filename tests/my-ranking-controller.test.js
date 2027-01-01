const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const policy=require('../my-ranking-policy');
class Element{
 constructor(){this.children=[];this.hidden=true;this.open=false;this.value='';this.textContent='';this.attributes={};this.handlers={};this.style={setProperty(){}};this.dataset={};this.classList={add(){}};}
 append(...children){this.children.push(...children)}
 after(){}
 replaceWith(){}
 replaceChildren(...children){this.children=children}
 setAttribute(k,v){this.attributes[k]=v}
 addEventListener(k,handler){this.handlers[k]=handler}
 querySelector(k){return this[k]??(this[k]=new Element())}
 showModal(){this.open=true}
 close(){this.open=false;this.handlers.close?.()}
 scrollIntoView(){}
 focus(){}
 click(){if(!this.disabled)this.onclick?.()}
}
function setup(initial=[],catalog=[]){
 let rows=initial,saveCount=0,plays=0,allowDrop=false;
 const ids=new Map(),get=id=>ids.get(id)??(ids.set(id,new Element()),ids.get(id)),q=selector=>get(selector);
 const list=get('lineup');function render(data){rows=data;list.children=data.map(()=>new Element())}render(rows);
 const favorite={name:'お気に入り',productionNumber:'2',team:'日本ハム',lyrics:'歌詞のテスト',player_type:'現在使用'};
 const ctx={IS_MY_RANKING:true,DATA_API:'https://example.invalid',window:{OuenkaMyRankingPolicy:policy,OuenkaFavorites:{list:()=>[favorite],button:()=>{const b=new Element();b.className='favorite-star';return b}},OuenkaLineupTempo:{tempo:()=>170}},
 document:{readyState:'loading',addEventListener(){},getElementById:get,querySelector:q,createElement:()=>new Element(),body:{classList:{contains:()=>false}}},
 currentRows:()=>rows,renderRows:render,saveDraft:()=>saveCount++,checkDuplicates(){},updateAllInputFieldColors(){},setStatus(){},hideStatus(){},
 medleyBuilding:false,liveMedleyContext:null,currentPlayingRow:null,stopOneNineMedley(){},stopRowAudio(){},
 registeredSongUrls:(song,name,productionNumber)=>({name,productionNumber}),MutationObserver:class{observe(){}},
 confirm:()=>allowDrop,AbortController,AbortSignal,setTimeout,clearTimeout,console,fetch:async()=>({ok:true,json:async()=>({songs:catalog})})};
 get('medleyPlayButton').onclick=()=>plays++;
 vm.runInNewContext(fs.readFileSync(require.resolve('../my-ranking-view.js'),'utf8'),ctx);
 vm.runInNewContext(fs.readFileSync(require.resolve('../my-ranking.js'),'utf8'),ctx);
 return {get,ctx,rows:()=>rows,saves:()=>saveCount,plays:()=>plays,allow:()=>{allowDrop=true},favorite};
}
test('ranking controls insert favorites, renumber, move, remove, and invoke playback',()=>{
 const h=setup([{name:'A',productionNumber:'1'},{name:'B',productionNumber:'1'}]);
 assert.equal(h.get('myRankingCount').textContent,'2曲');
 h.get('myRankingFavorites').click();
 h.get('myRankingInsertRank').value='2';
 const result=h.get('myRankingResults').children[0];
 assert.ok(result.className.includes('search-candidate'));assert.equal(result.children[2].textContent,'歌詞のテスト');assert.equal(result.children[4].className,'favorite-star');result.children[3].click();
 assert.deepEqual(Array.from(h.rows(),r=>r.name),['A','お気に入り','B']);
 assert.equal(h.saves(),1);
 h.ctx.window.OuenkaMyRanking.openMove(h.get('lineup').children[2]);
 h.get('myRankingMoveRank').value='1';h.get('myRankingMoveConfirm').click();
 assert.deepEqual(Array.from(h.rows(),r=>r.name),['B','A','お気に入り']);
 h.ctx.window.OuenkaMyRanking.remove(h.get('lineup').children[1]);
 assert.deepEqual(Array.from(h.rows(),r=>r.name),['B','お気に入り']);
 h.get('myRankingFavorites').click();assert.equal(h.get('myRankingResults').children[0].children[3].disabled,true);
 h.get('myRankingPlay').click();assert.equal(h.plays(),1);
});
test('inserting into 200 existing songs preserves every old entry and allows 201st',()=>{
 const h=setup(Array.from({length:200},(_,i)=>({name:'Song '+(i+1),productionNumber:'1'})));
 h.get('myRankingFavorites').click();assert.equal(h.get('myRankingInsertRank').max,'201');
 h.get('myRankingInsertRank').value='1';h.get('myRankingResults').children[0].children[3].click();
 assert.equal(h.rows().length,201);assert.equal(h.rows()[0].name,'お気に入り');assert.equal(h.rows()[200].name,'Song 200');assert.equal(h.saves(),1);
});
test('list team and name filters hide rows without changing true ranking or playback',()=>{
 const h=setup([{name:'A',reading:'えー',productionNumber:'1',team:'阪神'},{name:'B',reading:'びー',productionNumber:'1',team:'日本ハム'},{name:'C',reading:'しー',productionNumber:'1',team:'阪神'}]);
 h.get('myRankingListTeam').value='阪神タイガース';h.get('myRankingListTeam').handlers.change();
 assert.deepEqual(h.get('lineup').children.map(r=>r.hidden),[false,true,false]);
 h.get('myRankingListSearch').value='シー';h.get('myRankingListSearch').handlers.input();
 assert.deepEqual(h.get('lineup').children.map(r=>r.hidden),[true,true,false]);
 assert.equal(h.rows().length,3);assert.equal(h.get('myRankingCount').textContent,'3曲');assert.match(h.get('myRankingFilterCount').textContent,/1 \/ 3/);
 h.get('myRankingPlay').click();assert.equal(h.plays(),1);
 h.get('myRankingListSearch').value='';h.get('myRankingListTeam').value='';h.get('myRankingListTeam').handlers.change();
 assert.deepEqual(h.get('lineup').children.map(r=>r.hidden),[false,false,false]);
});

test('insertion team selection alone lists matching songs, then kana narrows candidates',async()=>{
 const h=setup([],[
  {name:'金子テスト',reading:'かねこてすと',productionNumber:'1',team:'埼玉西武ライオンズ'},
  {name:'別選手',reading:'べつせんしゅ',productionNumber:'2',team:'埼玉西武ライオンズ'},
  {name:'他チーム',reading:'かねこてすと',productionNumber:'1',team:'阪神タイガース'}
 ]);
 h.get('myRankingInsert').click();
 h.get('myRankingInsertTeam').value='埼玉西武ライオンズ';
 h.get('myRankingInsertTeam').handlers.change();
 await new Promise(r=>setTimeout(r,220));
 assert.deepEqual(h.get('myRankingResults').children.map(c=>c.children[0].textContent),['金子テスト','別選手']);
 h.get('myRankingSearch').value='カネコ';h.get('myRankingSearch').handlers.input();
 assert.equal(h.get('myRankingResults').children.length,1);
 h.get('myRankingResults').children[0].children[3].click();
 assert.equal(h.rows()[0].name,'金子テスト');
 assert.equal(h.get('myRankingCount').textContent,'1曲');
});
