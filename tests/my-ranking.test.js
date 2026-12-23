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
test('TOP100 only removes the former 100th when explicitly allowed',()=>{
 const rows=Array.from({length:100},(_,i)=>row('Song '+(i+1)));
 assert.throws(()=>R.insert(rows,row('new'),50),/100曲/);
 const result=R.insert(rows,row('new'),50,true);
 assert.equal(result.rows.length,100);assert.equal(result.rows[49].name,'new');assert.equal(result.rows[50].name,'Song 50');assert.equal(result.dropped.name,'Song 100');
 assert.equal(rows[99].name,'Song 100');
});
test('direct movement and normalization keep only valid distinct songs',()=>{
 const data=[row('A'),row('B'),row('C')];
 assert.deepEqual(R.move(data,3,1).map(r=>r.name),['C','A','B']);
 assert.deepEqual(R.move(data,1,3).map(r=>r.name),['B','C','A']);
 assert.deepEqual(R.normalize([row('A'),row('A'),{name:'X'},row('B')]),[row('A'),row('B')]);
 assert.throws(()=>R.move(data,0,1),/順位/);
});
