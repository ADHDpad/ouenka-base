const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','quiz-rules.js'),'utf8');
const song=(name,tempo=170,extra={})=>({name,tempo,productionNumber:'1',...extra});
function boot(){
 const store=new Map(),window={};
 vm.runInNewContext(source,{window,URL,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}});
 return {rules:window.OuenkaQuizRules,store};
}
test('distractors avoid previous two questions if enough candidates exist',()=>{
 const {rules}=boot(),rot=rules.createChoiceRotation([]),players=Array.from({length:24},(_,i)=>song('Player '+i));
 const shown=[];
 for(let i=0;i<12;i++){
  const correct=players[i],wrong=rules.audioAlternatives(correct,players,3,{matchTempo:true,choiceRotation:rot});
  assert.equal(wrong.length,3);
  const prev=new Set(shown.slice(-2).flat().map(s=>s.name));
  for(const w of wrong)assert.ok(!prev.has(w.name),'Repeated recent choice: '+w.name);
  rot.record([correct,...wrong]);shown.push([correct,...wrong]);
 }
 const all=new Set(shown.flat().map(s=>s.name));assert.ok(all.size>=22);
});
test('tempo and reused-melody constraints are preserved; small pools still work',()=>{
 const {rules}=boot(),rot=rules.createChoiceRotation([]),correct=song('Correct',140);
 const pool=[correct,song('A',140),song('B',140),song('C',140),song('Too fast',170),song('Same audio',140,{reuseName:'Correct',reuseProductionNumber:'1'})];
 for(let i=0;i<3;i++){
  const picked=rules.audioAlternatives(correct,pool,3,{matchTempo:true,choiceRotation:rot});
  assert.equal(Array.from(picked,s=>s.name).sort().join(','),'A,B,C');rot.record([correct,...picked]);
 }
});
test('player variants are treated as one identity when alternatives exist',()=>{
 const {rules}=boot(),rot=rules.createChoiceRotation([]),correct=song('Player A (Version 1)');
 const pool=[correct,song('Player A (Version 2)'),song('Player B'),song('Player B (Version 2)'),song('Player C'),song('Player D')];
 const picked=rules.audioAlternatives(correct,pool,3,{choiceRotation:rot});
 assert.equal(picked.length,3);
 const names=Array.from(picked,w=>w.name.replace(/ \(.*\)/,''));
 assert.equal(new Set(names).size,3);assert.ok(!names.includes('Player A'));
});
test('recent choice history persists per displayed question and avoids double counting',()=>{
 const {rules,store}=boot(),correct=song('Target'),pool=[correct,...Array.from({length:8},(_,i)=>song('Candidate '+i))];
 rules.recordChoiceExposure('round-1',pool.slice(1,4));
 rules.recordChoiceExposure('round-1',pool.slice(1,4));
 assert.equal(JSON.parse(store.get('ouenka_quiz_choice_history_v1')).length,1);
 const picks=rules.audioAlternatives(correct,pool,3,{choiceRotation:rules.createChoiceRotation()});
 assert.ok(Array.from(picks,s=>s.name).every(n=>!['Candidate 0','Candidate 1','Candidate 2'].includes(n)));
});
test('lyric distractors also avoid recent players and matching fragments',()=>{
 const {rules}=boot(),rot=rules.createChoiceRotation([]),make=(name,lyrics)=>song(name,170,{lyrics,lyric_review:{approved:true,lyrics}}),correct=make('TestA','abcdefg');
 const matching=make('TestB','abcdefg'),pool=[correct,matching,...Array.from({length:10},(_,i)=>make('Person'+i,'qrstuvwxyz'+i))];
 rot.record(pool.slice(2,5));
 const q=rules.lyricsQuestion(correct,pool,1,{minAlternatives:3,choiceRotation:rot});
 assert.equal(q.alternatives.length,3);assert.ok(Array.from(q.alternatives,s=>s.name).every(n=>!['TestB','Person0','Person1','Person2'].includes(n)));
});
