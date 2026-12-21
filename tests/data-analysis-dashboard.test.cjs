const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
class E{constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={setProperty:(k,v)=>this[k]=v};this.hidden=true;this.value='';this.textContent='';this.events={};}append(...a){this.children.push(...a)}replaceChildren(...a){this.children=a}setAttribute(k,v){this[k]=v}createTHead(){const n=new E('thead');this.append(n);return n}createTBody(){const n=new E('tbody');this.append(n);return n}insertRow(){const n=new E('tr');this.append(n);return n}addEventListener(k,fn){this.events[k]=fn}}
const html=fs.readFileSync(path.join(__dirname,'..','data-analysis.html'),'utf8');
const doc={};for(const m of html.matchAll(/\bid="([^"]+)"/g))doc[m[1]]=new E('div');
doc.analysisUse.value='all';
const songs=Array.from({length:7},(_,i)=>({name:'選手'+i,team:'球団'+i,productionNumber:'1',active:i%2===0,musical_key:i===0?'C major':'D minor',lyrics:'勝利 勝利 未来',pitcher:i===0}));
const window={OuenkaTeamColors:{get:name=>[name==='球団0'?'#e60000':'#0055bb','#ffffff','#000000']},OuenkaSongRegistrationFlags:{inUse:s=>s.active,pitcher:s=>s.pitcher},OuenkaCatalog:{load:async()=>songs},OuenkaFavorites:{list:()=>[songs[0]],key:s=>s.name},OuenkaStats:{currentSong:s=>s},addEventListener(){}};
const document={getElementById:id=>{if(!doc[id])throw Error('missing DOM '+id);return doc[id]},createElement:t=>new E(t)};
const context=vm.createContext({window,document,localStorage:{getItem:()=>JSON.stringify([{kind:'play',name:'選手0'},{kind:'play',name:'選手0'},{kind:'play',name:'対象外'}])},Intl,Option:function(n,v){this.value=v;this.text=n},console});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','data-analysis.js'),'utf8'),context);
setImmediate(()=>{
 assert.equal(doc.analysisTotalNumber.textContent,'7');assert.equal(doc.analysisUsageRate.textContent,'57%');
 assert(Math.abs(parseFloat(doc.analysisUsageRing['--usage-angle'])-205.2)<.001);
 assert.deepEqual(doc.analysisMetrics.children.map(m=>[m.children[0].textContent,m.children[1].children[0].textContent]),[['使用中','4'],['現在未使用','3'],['お気に入り','1'],['再生回数','2']]);
 assert.equal(doc.analysisTeams.children[0].children.length,5);assert.equal(doc.analysisTeams.children[1].children[1].children.length,2);
 assert.equal(doc.analysisKeys.children[0].children.length,2);
 assert.equal(doc.analysisTeams.children[0].children[0]['--chart-color'],'#e60000');
 assert.equal(doc.analysisTeams.children[0].children[1]['--chart-color'],'#0055bb');
 assert.equal(doc.analysisTeams.children[1].children[1].children[0]['--chart-color'],'#0055bb');
 assert.equal(doc.analysisKeys.children[0].children[0]['--chart-color'],undefined);
 assert(!doc.analysisTotals.hidden&&!doc.analysisMetrics.hidden&&!doc.analysisBreakdowns.hidden&&!doc.analysisExtra.hidden);
 assert(doc.analysisLyrics.children.length&&doc.analysisFavorites.children.length&&doc.analysisPlays.children.length&&doc.analysisPitchers.children.length);
 doc.analysisTeam.value='球団0';doc.analysisTeam.events.change();
 assert.equal(doc.analysisTotalNumber.textContent,'1');assert.equal(doc.analysisUsageRate.textContent,'100%');
 doc.analysisUse.value='inactive';doc.analysisUse.events.change();assert.equal(doc.analysisTotalNumber.textContent,'0');assert.equal(doc.analysisUsageRate.textContent,'—');assert.equal(doc.analysisTeams.children[0].textContent,'対象曲なし');
 console.log('PASS dashboard populated, complete charts, filtered totals, favorites, play counts, and empty state');
});
