(() => {
  'use strict';

  const setup = document.getElementById('draftSetup');
  const roster = document.getElementById('draftRoster');
  if (!setup || !roster) return;

  const notice = document.createElement('p');
  notice.textContent = 'ドラフト条件は開始時に自動で決まります。指名しながら達成状況を確認できます。';
  setup.append(notice);
  const out = document.createElement('section');
  out.className = 'draft-condition-report';
  out.hidden = true;
  roster.append(out);

  const clean = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[\s・.]/g,'');
  const alias = value => clean(String(value ?? '').normalize('NFKC').replace(/\s*\([^()]*\)\s*$/,'')).replace(/浅/g,'淺');
  const statsByName = new Map();
  const seasons = window.OuenkaNpbBattingSeasons || {};
  const years = Object.keys(seasons).map(Number).sort((a,b)=>a-b);
  const latest = years.at(-1);
  const averageTitle = latest+'年の平均OPS';
  const totalTitle = years[0]+'〜'+latest+'年の通算本塁打合計';
  const valueOf = song => statsByName.get(clean(song.name)) || statsByName.get(alias(song.name));

  async function prepare() {
    if (!years.length || !window.OuenkaNpbDirectory) return;
    const players = await window.OuenkaNpbDirectory.load();
    const choices = new Map();
    for (const player of players) {
      const id = player.sourceUrl?.match(/\/(\d+)\.html$/)?.[1];
      if (!id) continue;
      const names = [player.name,...(player.aliases||[]),String(player.reading||'').split(/[（(]/)[0]];
      for (const name of names) {
        const key = alias(name);
        if (!key) continue;
        if (!choices.has(key)) choices.set(key,new Set());
        choices.get(key).add(id);
      }
    }
    for (const [name,ids] of choices) {
      if (ids.size !== 1) continue;
      const [id] = ids;
      const hitting = seasons[latest]?.[id];
      const annual = hitting ? window.OuenkaNpbStats.seasons(hitting,'batting')[0] : null;
      const ops = annual ? Number(window.OuenkaNpbStats.stats(annual,'batting').ops) : NaN;
      const rows = years.flatMap(year=>seasons[year][id]||[]);
      const hr = rows.length ? rows.reduce((sum,row)=>sum+Number(row[3]),0) : NaN;
      statsByName.set(name,{ops,hr});
    }
  }

  function aggregate(roster, field, average = false) {
    if (!roster.length) return average ? null : 0;
    const values = roster.map(song=>valueOf(song)?.[field]);
    if (!values.every(Number.isFinite)) return null;
    const total = values.reduce((sum,value)=>sum+value,0);
    return average ? total/values.length : total;
  }

  const metrics = {
    '球団数': a=>new Set(a.map(song=>song.team).filter(Boolean)).size,
    '同一球団最大人数': a=>Math.max(0,...a.map(song=>a.filter(other=>other.team===song.team).length)),
    '使用中': a=>a.filter(song=>song.isActive).length,
    '未使用': a=>a.filter(song=>!song.isActive).length,
    'テンポ170': a=>a.filter(song=>Number(song.tempo)===170).length,
    'テンポ140': a=>a.filter(song=>Number(song.tempo)===140).length,
    '8小節': a=>a.filter(song=>Number(song.measures)===8).length,
    '9小節': a=>a.filter(song=>Number(song.measures)===9).length,
    '12小節': a=>a.filter(song=>Number(song.measures)===12).length,
    [averageTitle]: a=>aggregate(a,'ops',true),
    [totalTitle]: a=>aggregate(a,'hr')
  };

  function sampledRoster(pool, scratch, field) {
    const names = new Set();
    const roster = [];
    for (const song of scratch(pool)) {
      const key = clean(song.name);
      if (names.has(key) || field && !Number.isFinite(valueOf(song)?.[field])) continue;
      names.add(key);
      roster.push(song);
      if (roster.length === 9) break;
    }
    return roster;
  }

  function create(pool, shuffle) {
    const statTypes = shuffle(['ops','hr']);
    let sample = [];
    let stat;
    for (const field of statTypes) {
      sample = sampledRoster(pool,shuffle,field);
      if (sample.length !== 9) continue;
      const m = field==='ops' ? averageTitle : totalTitle;
      const actual = metrics[m](sample);
      const v = field==='ops' ? Math.floor(actual*20)/20 : Math.floor(actual/10)*10;
      if (v>0) { stat={m,op:'>=',v}; break; }
    }
    if (!stat) sample = sampledRoster(pool,shuffle);
    if (sample.length!==9) return [];
    const possible = [];
    for (const m of ['球団数','使用中','未使用','テンポ170','テンポ140','8小節','9小節','12小節']) {
      const observed = metrics[m](sample);
      if (observed>=2 && (m==='球団数' || observed<9)) possible.push({m,op:'>=',v:m==='球団数'?Math.min(4,observed):Math.min(5,observed)});
    }
    const same = metrics['同一球団最大人数'](sample);
    if (same<9) possible.push({m:'同一球団最大人数',op:'<=',v:Math.max(2,same)});
    const chosen = shuffle(possible).slice(0,stat?1:2);
    if (stat) chosen.push(stat);
    if (!chosen.length) {
      const m = ['使用中','未使用','テンポ170','テンポ140','球団数'].find(name=>metrics[name](sample)>0);
      if (m) chosen.push({m,op:'>=',v:Math.min(5,metrics[m](sample))});
    }
    return chosen;
  }

  function candidate(song, conditions = []) {
    const stats = valueOf(song);
    return conditions.flatMap(({m})=>{
      if (m===averageTitle) return [latest+'年 OPS '+(Number.isFinite(stats?.ops)?stats.ops.toFixed(3):'データなし')];
      if (m===totalTitle) return [years[0]+'〜'+latest+'年 本塁打 '+(Number.isFinite(stats?.hr)?stats.hr+'本':'データなし')];
      return [];
    }).join(' ／ ');
  }

  function show(game) {
    const conditions = (game?.conditions || []).filter(c=>Object.hasOwn(metrics,c.m));
    out.replaceChildren();
    out.hidden = !conditions.length;
    if (!conditions.length) return;
    const chosen = game.roster.filter(Boolean);
    const done = chosen.length===9;
    const title = document.createElement('h3');
    title.textContent = '今回のドラフト条件';
    const list = document.createElement('ul');
    let all = true;
    const format = (value,m)=>m===averageTitle ? Number(value).toFixed(3) : String(value);
    for (const {m,op,v} of conditions) {
      const actual = metrics[m](chosen);
      const ok = actual!==null && (op==='>=' ? actual>=v : op==='<=' ? actual<=v : actual===v);
      all &&= ok;
      const row = document.createElement('li');
      const target = format(v,m)+(op==='>='?'以上':op==='<='?'以下':'ちょうど');
      const value = actual===null ? '—' : format(actual,m);
      row.textContent = (done ? (ok?'〇 ':'✕ ') : '')+m+' '+target+'（現在 '+value+'）';
      list.append(row);
    }
    out.append(title,list);
    if (done) {
      const result = document.createElement('strong');
      result.textContent = all?'全条件クリア！':'条件未達成';
      out.append(result);
    }
  }

  window.DraftConditions = {prepare,create,show,candidate};
})();
