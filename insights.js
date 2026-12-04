(()=>{const $=id=>document.getElementById(id),panel=$('panel'),status=$('status');let songs=[],loaded=false;const el=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e},button=(t,f)=>{const e=el('button',t);e.onclick=async()=>{try{await f()}catch(err){status.textContent=err.message}};return e},select=(a)=>{const e=el('select');a.forEach(v=>e.add(new Option(v,v)));return e},table=(head,rows)=>{const t=el('table');for(const row of [head,...rows]){const tr=el('tr');row.forEach(v=>tr.append(el(row===head?'th':'td',v)));t.append(tr)}const d=el('div');d.className='scroll';d.append(t);panel.append(d)},years=s=>{try{return (Array.isArray(s.usage_years)?s.usage_years:JSON.parse(s.usage_years||'[]')).map(Number).filter(Number.isInteger)}catch{return []}},group=(a,f)=>Object.entries(a.reduce((o,s)=>{const k=f(s)||'未設定';o[k]=(o[k]||0)+1;return o},Object.create(null))).sort((a,b)=>b[1]-a[1]);async function catalog(){if(!loaded){songs=await OuenkaCatalog.load();loaded=true}return songs}function heading(t){panel.replaceChildren(el('h2',t));status.textContent=''}async function history(){heading('応援歌歴史年表');await catalog();const team=select(['全球団',...new Set(songs.map(s=>s.team))]),year=select(Array.from({length:100},(_,i)=>String(new Date().getFullYear()-i)));panel.append(team,year);const render=()=>{panel.querySelector('.scroll')?.remove();const y=+year.value;table(['選手','球団','記録上の状況'],songs.filter(s=>(team.value==='全球団'||s.team===team.value)&&(years(s).includes(y)||years(s).includes(y-1))).map(s=>[s.name,s.team,years(s).includes(y)?years(s).includes(y-1)?'継続':'使用記録開始・再開':'前年のみ記録あり']))};team.onchange=year.onchange=render;render();panel.append(el('p','未入力年度は廃止と断定しません。'))}async function data(){heading('データ分析室');await catalog();panel.append(el('p','登録曲数 '+songs.length));for(const [label,f] of [['球団',s=>s.team],['テンポ',s=>s.tempo],['小節数',s=>s.measures??s.bars],['使用年度登録',s=>years(s).length?'登録済み':'未登録']]){panel.append(el('h3',label));table([label,'曲数'],group(songs,f))}}async function audit(){heading('データ自動点検（閲覧のみ）');await catalog();table(['選手','球団','確認項目'],songs.map(s=>[s.name,s.team,[!s.lyrics?'歌詞':null,!years(s).length?'使用年度':null,!s.tempo?'テンポ':null].filter(Boolean).join('・')]).filter(r=>r[2]));panel.append(el('p','音源の実再生・MIDI・NPB照合はこの点検の対象外。'))}function review(){heading('応援歌振り返り');const period=select(['通算','年間','月間']),date=el('input');date.type='month';date.value=new Date().toISOString().slice(0,7);panel.append(period,date);const result=el('div');panel.append(result);const render=()=>{let a=[];try{a=JSON.parse(localStorage.getItem('ouenkaReviewEventsV1')||'[]')}catch{}a=a.filter(x=>period.value==='通算'||x.date.startsWith(period.value==='年間'?date.value.slice(0,4):date.value));const q=a.filter(x=>x.kind==='quiz'),p=a.filter(x=>x.kind==='play');result.replaceChildren(el('p',`再生記録 ${p.length}回`),el('p',`クイズ ${q.length}問 / 正解 ${q.filter(x=>x.correct).length}問`),el('h3','再生ランキング'));group(p,x=>x.name).slice(0,100).forEach(([n,c])=>result.append(el('p',n+'　'+c+'回')));result.append(el('p','新機能導入後の端末内記録のみ。'))};period.onchange=date.onchange=render;render()}async function lineup(){
 heading('打順評価');
 const report = el('div');
 report.className = 'lineup-report';
 const fromLineup = new URLSearchParams(location.search).get('from') === 'lineup';
 let initial = {};
 try { initial = JSON.parse(sessionStorage.getItem('ouenkaAnalysisLineup') || '{}') || {}; } catch {}
 const players = Array.isArray(initial) ? initial : initial.players || (initial.names || []).map(name => ({name}));
 const inputs = Array.from({length:9}, (_, i) => {
  const input = el('input');
  input.placeholder = (i+1)+'番 選手名';
  input.setAttribute('aria-label', input.placeholder);
  input.value = players[i]?.name || '';
  return input;
 });
 const year = el('select');
 const maxYear = new Date(Date.now()+9*3600000).getUTCFullYear();
 year.add(new Option('キャリアハイ','career'));
 for (let season=maxYear; season>=1936; season--) year.add(new Option(season+'年',String(season)));
 const initialYear = Number(initial.year);
 year.value = initialYear>=1936 && initialYear<=maxYear ? String(initialYear) : String(maxYear);
 const yearLabel = el('label','成績年度');
 yearLabel.append(year);
 const out = el('div');
 out.className = 'evaluation-output';
 out.setAttribute('aria-live','polite');
 const calculate = button('打順を評価', async () => {
  const selected = inputs.map(input => input.value.trim());
  if (selected.some(name => !name)) { out.textContent = '1〜9番の選手名を入力してください。'; return; }
  if (!year.value) { out.textContent = '成績年度を確認してください。'; return; }
  calculate.disabled = true;
  for (const control of [year,...inputs]) control.disabled = true;
  out.textContent = '成績取得中…';
  try {
   const career = year.value === 'career';
   const results = await Promise.allSettled(selected.map((name,i) => {
    const team = name === players[i]?.name ? players[i].team : '';
    return OuenkaNpbStats.get(name,year.value,'batting',false,team,{lineupCareer:career});
   }));
   const issues = [];
   const stats = results.map((result,i) => {
    const label = (i+1)+'番 '+selected[i];
    if (result.status === 'rejected') { issues.push(label+'の成績取得に失敗しました。'); return; }
    if (result.value.status !== 'matched') { issues.push(label+'：'+result.value.error); return; }
    try { OuenkaAnalysis.probabilities(result.value.stats); }
    catch (error) { issues.push(label+'：'+error.message); }
    return result.value.stats;
   });
   const metrics = el('div');
   metrics.className = 'evaluation-metrics';
   const metric = (label,value,unit='') => {
    const card = el('div');
    const number = el('strong',value);
    card.append(el('span',label),number);
    if (unit) number.append(el('small',unit));
    metrics.append(card);
   };
   if (issues.length) {
    metrics.className = 'evaluation-issues';
    metrics.append(el('strong','期待得点の計算には9人分の打撃成績が必要です。'));
    const list = el('ul');
    list.append(...issues.map(message => el('li',message)));
    metrics.append(list);
   } else {
    const {runs,scoringInningRate} = OuenkaAnalysis.evaluate(stats);
    const ops = stats.map(stat => Number(stat.ops));
    metric('期待得点',runs.toFixed(2),' 点 / 9回');
    metric('得点イニング率',(scoringInningRate*100).toFixed(1),'%');
    metric('1回当たりの期待得点',(runs/9).toFixed(2),' 点');
    metric('平均OPS',ops.every(Number.isFinite) ? (ops.reduce((sum,value)=>sum+value,0)/9).toFixed(3) : '—');
    metric('合計本塁打',String(stats.reduce((sum,stat)=>sum+Number(stat.hr),0)),' 本');
   }
   const batting = el('section');
   batting.className = 'evaluation-batting';
   batting.append(el('h3','打順別の打撃成績'));
   const scroll = el('div');
   scroll.className = 'scroll';
   scroll.tabIndex = 0;
   scroll.setAttribute('aria-label','打順別の打撃成績');
   const columns = ['打順','選手名',...(career?['採用年度','球団']:[]),'打席','打率','出塁率','長打率','OPS','本塁打'];
   const grid = el('table');
   const head = grid.createTHead().insertRow();
   for (const column of columns) {
    const cell = el('th',column);
    cell.scope = 'col';
    head.append(cell);
   }
   const body = grid.createTBody();
   stats.forEach((stat,i)=>{
    const row = body.insertRow();
    const number = el('th',String(i+1));
    number.scope = 'row';
    row.append(number);
    const result = results[i].value;
    const careerFields = career ? [result?.selectedYear,result?.team] : [];
    for (const value of [selected[i],...careerFields,stat?.pa,stat?.avg,stat?.obp,stat?.slg,stat?.ops,stat?.hr]){
     row.append(el('td',value ?? '—'));
    }
   });
   scroll.append(grid);
   batting.append(scroll);
   if (results.some(result => result.value?.partialCareer)){
    batting.append(el('p','一部の選手は通算の年度別成績を取得できなかったため、同梱の2020〜2026年の成績から選びました。'));
   }
   const method = el('details');
   method.append(el('summary','指標と計算方法'),el('p','得点イニング率は、1点以上取るイニングの推定割合です。選んだ年度のNPB打撃成績を使い、安打では走者が打球の塁数だけ進むモデルで、打順を9回までつなげて計算します。'),el('p','キャリアハイは対象球団で300打席以上の年度からOPSが最も高い年を選びます。該当年度がない場合は打席数が最も多い年を使います。'));
   out.replaceChildren(metrics,batting,method);
  } catch(error) { out.textContent = error.message; }
  finally {
   calculate.disabled = false;
   for (const control of [year,...inputs]) control.disabled = false;
  }
 });
 const controls = el('div');
 controls.className = 'evaluation-controls';
 controls.append(yearLabel,calculate);
 const edit = el('details');
 edit.className = 'evaluation-edit';
 edit.open = !inputs.every(input => input.value.trim());
 const editor = el('div');
 editor.className = 'evaluation-players';
 inputs.forEach((input,i)=>{
  const label = el('label');
  label.append(el('span',(i+1)+'番'),input);
  editor.append(label);
 });
 edit.append(el('summary','評価する選手を編集'),editor);
 const markChanged = () => { out.textContent = '条件を変更しました。「打順を評価」で再計算できます。'; };
 for (const control of [year,...inputs]) control.addEventListener('input',markChanged);
 year.addEventListener("change", () => calculate.click());
 report.append(controls,edit,out);
 panel.append(report);
 if (fromLineup && inputs.every(input => input.value.trim())) calculate.click();
}
async function common(){heading('共通点クイズ');await catalog();const groups=group(songs,s=>s.team).filter(x=>x[1]>=4);if(groups.length<2)throw Error('候補不足');const target=groups[Math.floor(Math.random()*groups.length)][0],pool=songs.filter(s=>s.team===target).sort(()=>Math.random()-.5).slice(0,4);panel.append(el('p','4曲の所属球団は？'),...pool.map(s=>el('p',s.name)));const ans=select(groups.map(x=>x[0]));panel.append(ans,button('回答',()=>{status.textContent=ans.value===target?'正解！':'正解：'+target}),button('次の問題',common))}const pages={'打順評価':lineup,'歴史年表':history,'データ分析室':data,'自動点検':audit,'振り返り':review,'共通点クイズ':common};const fromLineup=new URLSearchParams(location.search).get('from')==='lineup';
if(fromLineup){$('nav').hidden=true;const back=$('insightsBack');back.href='1-9.html';back.textContent='◀ 1-9に戻る';$('insightsTitle').textContent='打順評価';}
else Object.entries(pages).forEach(([n,f])=>$('nav').append(button(n,f)));(pages[new URLSearchParams(location.search).get('page')]||lineup)().catch(e=>status.textContent=e.message)})();
