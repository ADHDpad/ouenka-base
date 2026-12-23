const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.styles={};this.style={setProperty:(k,v)=>this.styles[k]=v};this.className='';this.classList={add:(...names)=>this.className=[this.className,...names].join(' ')};}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n)}}
 querySelector(selector){const match=node=>node.className.split(' ').includes(selector.slice(1));for(const child of this.children){if(match(child))return child;const nested=child.querySelector(selector);if(nested)return nested}return null}
 replaceWith(next){const i=this.parent.children.indexOf(this);this.parent.children[i]=next;next.parent=this.parent}
 setAttribute(k,v){this.attrs[k]=v}
}
const fixture=()=>{
 const window={OuenkaTeamColors:{get:()=>['#ceca42','#feff73','#9c9b31'],ink:()=> '#111',getWidth:()=>100,stops:()=>[0,.7,1]},OuenkaFavorites:{button:()=>{const b=new Element('button');b.className='favorite-star';return b}}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../my-ranking-view.js'),'utf8'),{window,document:{createElement:tag=>new Element(tag)}});
 return window.OuenkaMyRankingView;
};
test('personal search result includes gradient, 3 information lines, favorite and rank selection',()=>{
 const v=fixture(),song={player_name:'選手',production_number:'2',team:'阪神',lyrics:'歌詞<br>次の行'};
 let selected=0;
 const result=v.candidate(song,0,()=>selected++);
 assert.equal(result.className,'search-candidate lyric-search-candidate rank-result');
 assert.equal(result.children[0].textContent,'選手');assert.match(result.children[1].textContent,/阪神.*制作番号 2/);
 assert.equal(result.children[2].textContent,'歌詞 次の行');
 assert.equal(result.styles['--candidate-team'],'#ceca42');assert.equal(result.children[4].className,'favorite-star');
 result.children[3].onclick();assert.equal(selected,1);
 const registered=v.candidate(song,9,()=>selected++);
 assert.equal(registered.children[3].disabled,true);assert.match(registered.children[1].textContent,/9位に登録済み/);
 registered.children[3].onclick();assert.equal(selected,1);
});
test('favorites-style card displays lyrics and team/status labels without replacing the rank controls',()=>{
 const v=fixture(),row=new Element('div'),wrap=new Element('div'),input=new Element('input'),rank=new Element('button'),play=new Element('button'),drag=new Element('button'),remove=new Element('button');
 wrap.className='search-wrap';input.className='player-search';input.value='選手';
 row.dataset={team:'阪神',productionNumber:'2',lyrics:'旧歌詞',usageStatus:''};
 wrap.append(input);row.append(rank,wrap,play,drag,remove);
 assert.equal(v.refresh(row,{team:'阪神',lyrics:'歌詞<br>次の行',player_type:'現在使用'}),true);
 assert.equal(row.querySelector('.favorite-name').textContent,'選手');
 assert.equal(row.querySelector('.favorite-team-label').textContent,'阪神');
 assert.equal(row.querySelector('.favorite-status').textContent,'使用中');
 assert.equal(row.querySelector('.favorite-lyric').textContent,'歌詞 次の行');
 assert.equal(row.styles['--favorite-accent-ink'],'#111');assert.equal(row.dataset.usageStatus,'active');
 assert.deepEqual(row.children,[rank,wrap,play,drag,remove]);
 v.refresh(row,{player_type:'現在未使用'});
 assert.equal(row.querySelector('.favorite-status').textContent,'未使用');
 assert.equal(wrap.children.length,2,'only one information card is kept');
 assert.equal(v.status({}), '');assert.equal(v.status({player_type:'使用中'}),'active');assert.equal(v.status({active:false}),'inactive');
});
