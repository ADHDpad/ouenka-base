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
  const favorites = window.OuenkaFavorites;
  const stats = window.OuenkaStats;
  let songs = [];
  let statsState = 'idle';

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

  function showRows(id, columns, rows, empty = '該当する応援歌はありません。') {
    const target = $(id);
    if (!rows.length) {
      target.replaceChildren(element('p',empty));
      return;
    }
    const table = element('table');
    const head = table.createTHead().insertRow();
    for (const label of columns) {
      const cell = element('th',label);
      cell.scope = 'col';
      head.append(cell);
    }
    const body = table.createTBody();
    for (const [label,...values] of rows) {
      const title = element('th',label);
      title.scope = 'row';
      body.insertRow().append(title,...values.map(value => element('td',value)));
    }
    target.replaceChildren(table);
  }

  function playEvents() {
    try {
      const events = JSON.parse(localStorage.getItem('ouenkaReviewEventsV1') || '[]');
      return Array.isArray(events) ? events.filter(event => event?.kind === 'play' && typeof event.name === 'string') : [];
    } catch {
      return [];
    }
  }

  function renderExtra(filtered) {
    const teamName = song => song.team || '球団未設定';
    const pitchers = filtered.filter(song => window.OuenkaSongRegistrationFlags.pitcher(song) &&
      !['1','true'].includes(String(song.is_generic ?? song.isGeneric ?? '').trim().toLowerCase()));
    showRows('analysisPitchers',['選手','球団','制作番号'],
      pitchers.map(song => [song.name,teamName(song),song.productionNumber]));

    const favoriteKeys = new Set(favorites.list().map(favorites.key));
    const favoriteCounts = new Map(group(filtered.filter(song => favoriteKeys.has(favorites.key(stats.currentSong(song)))),teamName));
    const rates = group(filtered,teamName).map(([name,total]) => ({
      name,total,count:favoriteCounts.get(name) ?? 0
    })).sort((a,b) => b.count/b.total - a.count/a.total || b.count-a.count);
    showRows('analysisFavorites',['球団','お気に入り / 対象曲','割合'],rates.map(({name,total,count}) =>
      [name,`${count} / ${total}曲`,`${(count/total*100).toFixed(1)}%`]));

    showTable('analysisKeys','キー',group(filtered,song =>
      song.musical_key === 'unknown' ? '未確定' : song.musical_key || '未登録'),filtered.length);
    const prefecture = /北海道|東京都|京都府|大阪府|[\p{Script=Han}]{2,3}県/u;
    const birthplaces = group(filtered,song => {
      const place = song.birth_prefecture || song.birthplace || song.birth_place || song.prefecture || song.出身地;
      return String(place ?? '').trim().match(prefecture)?.[0] ?? '出身都道府県未登録';
    });
    showTable('analysisBirthplaces','出身都道府県',birthplaces,filtered.length);

    const names = new Set(filtered.map(song => song.name.normalize('NFKC').trim()));
    const plays = group(playEvents().map(event => event.name.normalize('NFKC').trim())
      .filter(name => names.has(name)),name => name);
    showRows('analysisPlays',['選手','再生回数'],plays.map(([name,count]) => [name,countLabel.format(count)+'回']),
      '対象曲の再生履歴はありません。');

    const lyrics = statsState === 'loaded' ? filtered.map(song => ({song,record:stats.get(song).lyrics}))
      .filter(({record}) => record?.total > 0)
      .sort((a,b) => b.record.correct/b.record.total - a.record.correct/a.record.total ||
        b.record.total-a.record.total || a.song.name.localeCompare(b.song.name,'ja')) : [];
    const lyricsStatus = {
      idle:'集計を開くと歌詞クイズの成績を読み込みます。',
      loading:'歌詞クイズ成績を読み込み中…',
      failed:'歌詞クイズ成績を取得できませんでした。一覧を開き直すと再試行します。',
      loaded:'対象曲の歌詞クイズ成績はありません。'
    };
    showRows('analysisLyrics',['応援歌','正解 / 出題','正答率'],lyrics.map(({song,record}) => [
      `${song.name}（${teamName(song)} #${song.productionNumber}）`,
      `${record.correct} / ${record.total}問`,`${(record.correct/record.total*100).toFixed(1)}%`
    ]),lyricsStatus[statsState]);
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
    renderExtra(filtered);
    totals.hidden = breakdowns.hidden = $('analysisExtra').hidden = false;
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

  const lyricsPanel = $('analysisLyrics').closest('details');
  lyricsPanel.addEventListener('toggle',async () => {
    if (!lyricsPanel.open || !['idle','failed'].includes(statsState)) return;
    statsState = 'loading';
    render();
    statsState = await stats.load() ? 'loaded' : 'failed';
    render();
  });
  window.addEventListener('ouenka-favorites-change',render);
  window.addEventListener('pageshow',event => { if (event.persisted) render(); });
  team.addEventListener('change',render);
  usage.addEventListener('change',render);
  retry.addEventListener('click',load);
  load();
})();
