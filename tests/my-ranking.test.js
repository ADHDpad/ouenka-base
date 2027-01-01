const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../my-ranking-policy.js');
const row=(name,productionNumber=1)=>({name,productionNumber});
test('insert at beginning, middle, and end preserves rank order',()=>{
 let rows=R.insert([],row('A'),1).rows;
 rows=R.insert(rows,row('C'),2).rows;
 rows=R.insert(rows,row('B'),2).rows;
 assert.deepEqual(rows.map(r=>r.name),['A','B','C']);
 assert.deepEqual(R.insert(rows,row('D'),1).rows.map(r=>r.name),['D','A','B','C']);
 assert.equal(rows.length,3);
});
test('same player can have different production numbers but exact song cannot repeat',()=>{
 const rows=[row('A',1)];
 assert.equal(R.insert(rows,row('A',2),2).rows.length,2);
 assert.throws(()=>R.insert(rows,row('A',1),2),/すでに/);
 assert.throws(()=>R.insert(rows,{name:'unregistered'},2),/登録済み/);
 assert.throws(()=>R.insert(rows,row('B'),3),/順位/);
});
test('unlimited ranking retains all songs when inserting past 100 and 300',()=>{
 const rows=Array.from({length:350},(_,i)=>row('Song '+(i+1)));
 const result=R.insert(rows,row('new'),50);
 assert.equal(result.rows.length,351);assert.equal(result.rows[49].name,'new');assert.equal(result.rows[50].name,'Song 50');
 assert.equal(result.rows[350].name,'Song 350');assert.equal(result.dropped,null);
 assert.equal(R.insert(result.rows,row('last'),352).rows.length,352);
 assert.equal(R.normalize(rows).length,350);
 assert.equal(R.move(rows,350,1)[0].name,'Song 350');
 assert.equal(rows[349].name,'Song 350');
});
test('team and name/kana filters combine without changing rank order',()=>{
 const rows=[{name:'金子侑司',reading:'かねこゆうじ',team:'埼玉西武ライオンズ'},{name:'別選手',reading:'かねこ',team:'阪神タイガース'},{name:'グラシアル',team:'福岡ソフトバンクホークス'}];
 assert.deepEqual(rows.filter(s=>R.matches(s,'西武','カネコ ユウジ')),[rows[0]]);
 assert.deepEqual(rows.filter(s=>R.matches(s,'阪神','かねこ')),[rows[1]]);
 assert.equal(R.matches(rows[2],'ソフトバンク','ｸﾞﾗｼｱﾙ'),true);
 assert.equal(R.teamKey('大阪近鉄バファローズ'),'近鉄');
 assert.ok(R.teamOptions([{team:'独立リーグ'}]).includes('独立リーグ'));
 assert.equal(R.matches(rows[0],'阪神','金子'),false);
});
test('direct movement and normalization keep only valid distinct songs',()=>{
 const data=[row('A'),row('B'),row('C')];
 assert.deepEqual(R.move(data,3,1).map(r=>r.name),['C','A','B']);
 assert.deepEqual(R.move(data,1,3).map(r=>r.name),['B','C','A']);
 assert.deepEqual(R.normalize([row('A'),row('A'),{name:'X'},row('B')]),[row('A'),row('B')]);
 assert.throws(()=>R.move(data,0,1),/順位/);
});
