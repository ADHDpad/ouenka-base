const assert=require('node:assert/strict'),policy=require('../medley-random-policy.js');
const songs=[
 {id:'a',name:'甲',team:'A',production_number:1,musical_key:'C major',active:true,favorite:true,wrong:true,tempo:170},
 {id:'b',name:'乙',team:'A',production_number:1,musical_key:'D minor',active:true,pitcher:true,tempo:140},
 {id:'c',name:'丙',team:'B',production_number:1,musical_key:'C major',active:false,is_generic:1,tempo:170},
 {id:'d',name:'丁',team:'B',production_number:1,musical_key:'C♯ major',active:true,favorite:true,wrong:false,tempo:170},
 {id:'e',name:'戊',team:'C',production_number:1,musical_key:'unknown',active:false,pitcher:true,wrong:true,tempo:170},
 {id:'f',name:'己',team:'C',production_number:1,active:true,excluded:true,tempo:170},
 {id:'g',name:'庚',team:'日本代表',production_number:1,active:true,tempo:170},
 {...{name:'甲',team:'A',production_number:1,musical_key:'C major',active:true,favorite:true,wrong:true,tempo:170},id:'duplicate'}
];
const dep={team:s=>s.team,name:s=>s.name,norm:s=>s,japan:t=>t==='日本代表',excluded:s=>!!s.excluded,inUse:s=>s.active,pitcher:s=>!!s.pitcher,tempo:s=>s.tempo,favorite:s=>!!s.favorite,wrong:s=>!!s.wrong};
const base={...policy.migrate({includeGeneric:true,include140:true}),teams:['A','B','C','日本代表'],limit:null,useStatus:'all'};
const select=(opt)=>policy.choose(songs,{...base,...opt},dep,()=>.999).map(s=>s.id);
assert.deepEqual(select({}),['a','b','c','d','e']);
assert.deepEqual(select({teams:['B']}),['c','d']);
assert.deepEqual(select({keys:['C major']}),['a','c']);
assert.deepEqual(select({keys:['C# major']}),['d']);
assert.deepEqual(select({keys:['unknown']}),['e']);
assert.deepEqual(select({keys:[]}),[]);
assert.deepEqual(select({pitcherMode:'exclude'}),['a','c','d']);
assert.deepEqual(select({pitcherMode:'only'}),['b','e']);
assert.deepEqual(select({genericMode:'exclude'}),['a','b','d','e']);
assert.deepEqual(select({genericMode:'only'}),['c']);
assert.deepEqual(select({exclude140:true}),['a','c','d','e']);
assert.deepEqual(select({wrongOnly:true}),['a','e']);
assert.deepEqual(select({favoriteMode:'exclude'}),['b','c','e']);
assert.deepEqual(select({favoriteMode:'only'}),['a','d']);
assert.deepEqual(select({onePerTeam:true}),['a','c','e']);
assert.deepEqual(select({onePerTeam:true,limit:2}),['a','c']);
assert.deepEqual(select({favoriteMode:'only',keys:['C major'],useStatus:'active',wrongOnly:true,exclude140:true}),['a']);
assert.deepEqual(select({pitcherMode:'only',favoriteMode:'only'}),[]);
assert.deepEqual(policy.migrate({excludePitchers:true,includeGeneric:false,include140:false,favoritesOnly:true}),{pitcherMode:'exclude',genericMode:'exclude',favoriteMode:'only',exclude140:true,onePerTeam:false,wrongOnly:false,keys:null});
const counts=opt=>Object.fromEntries(policy.countByKey(songs,{...base,...opt},dep));
assert.deepEqual(counts({}),{'C major':2,'D minor':1,'C# major':1,unknown:1});
assert.deepEqual(counts({teams:['A'],keys:['D minor'],limit:1,onePerTeam:true}),{'C major':1,'D minor':1});
assert.deepEqual(counts({favoriteMode:'only',wrongOnly:true,exclude140:true}),{'C major':1});
assert.deepEqual(counts({genericMode:'only'}),{'C major':1});
assert.deepEqual(counts({pitcherMode:'only',favoriteMode:'only'}),{});
console.log('PASS 11 detailed conditions, combination, old settings migration, deduplication, exclusion, and count limit');
