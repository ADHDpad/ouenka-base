(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const team = $('analysisTeam');
  const usage = $('analysisUse');
  const totals = $('analysisTotals');
  const breakdowns = $('analysisBreakdowns');
  const status = $('analysisStatus');
  const retry = $('analysisRetry');
  const countLabel = new Intl.NumberFormat('ja-JP');
  const inUse = window.OuenkaSongRegistrationFlags.inUse;
  let songs = [];

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function hasYear(song) {
    let years = song.usage_years;
    if (typeof years === 'string') {
      try { years = JSON.parse(years); } catch { return false; }
    }
    return Array.isArray(years) && years.some(year => Number.isInteger(year) && year >= 1936);
  }

  function group(rows, label) {
    const counts = new Map();
    for (const row of rows) {
      const key = label(row);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts].sort(([a,x],[b,y]) => y-x || a.localeCompare(b,'ja',{numeric:true}));
  }

  function showTable(id, label, groups, total) {
    const target = $(id);
    if (!groups.length) {
      target.replaceChildren(element('p','該当する応援歌はありません。'));
      return;
    }
    const table = element('table');
    table.setAttribute('aria-label', label + 'の曲数');
    const head = table.createTHead().insertRow();
    for (const text of [label,'割合','曲数']) {
      const cell = element('th',text);
      cell.scope = 'col';
      head.append(cell);
    }
    const body = table.createTBody();
    for (const [name,count] of groups) {
      const row = body.insertRow();
      const title = element('th',name);
      title.scope = 'row';
      const progress = element('progress');
      progress.max = total;
      progress.value = count;
      progress.setAttribute('aria-label', name + ' ' + Math.round(count/total*100) + '%');
      const track = element('td');
      track.append(progress);
      row.append(title,track,element('td',countLabel.format(count)+'曲'));
    }
    target.replaceChildren(table);
  }

  function render() {
    const filtered = songs.filter(song => (!team.value || song.team === team.value) &&
      (usage.value === 'all' || inUse(song) === (usage.value === 'active')));
    const active = filtered.filter(inUse).length;
    const dated = filtered.filter(hasYear).length;
    const total = filtered.length;
    const metrics = [
      ['登録曲数',total], ['使用中',active], ['現在未使用',total-active], ['使用年度登録済み',dated]
    ];
    totals.replaceChildren(...metrics.map(([label,count]) => {
      const metric = element('div');
      metric.append(element('dt',label), element('dd',countLabel.format(count)+'曲'));
      return metric;
    }));
    showTable('analysisTeams','球団',group(filtered,song => song.team || '球団未設定'),total);
    showTable('analysisTempos','テンポ',group(filtered,song => Number(song.tempo)>0 ? Number(song.tempo)+' BPM' : '未設定'),total);
    showTable('analysisYears','登録状況',total ? [['登録済み',dated],['未登録',total-dated]] : [],total);
    totals.hidden = breakdowns.hidden = false;
    status.textContent = total ? '' : '絞り込み条件に合う応援歌はありません。';
  }

  async function load() {
    status.textContent = '登録曲を読み込み中…';
    retry.hidden = true;
    try {
      songs = await window.OuenkaCatalog.load();
      const teams = [...new Set(songs.map(song => song.team).filter(Boolean))].sort((a,b) => a.localeCompare(b,'ja'));
      team.replaceChildren(new Option('全球団',''), ...teams.map(name => new Option(name,name)));
      team.disabled = usage.disabled = false;
      render();
    } catch (error) {
      status.textContent = error.message || '登録曲を読み込めませんでした。';
      retry.hidden = false;
    }
  }

  team.addEventListener('change',render);
  usage.addEventListener('change',render);
  retry.addEventListener('click',load);
  load();
})();
