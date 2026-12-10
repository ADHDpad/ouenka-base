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
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja',{granularity:'word'}) : null;
  const wordCache = new Map();
  const commonWords = new Set('この その あの どの これ それ あれ こと もの ため よう ここ そこ いる ある なる する できる です ます ない たい そして から まで でも'.split(' '));

  function lyricWords(lyrics) {
    if (wordCache.has(lyrics)) return wordCache.get(lyrics);
    const text = String(lyrics ?? '').normalize('NFKC').toLowerCase()
      .replace(/<[^>]*>|&(?:#\d+|#x[0-9a-f]+|[a-z]+);/gi,' ');
    const tokens = segmenter
      ? [...segmenter.segment(text)].filter(item => item.isWordLike).map(item => item.segment)
      : text.match(/[\p{Script=Han}]{1,}|[\p{Script=Katakana}ー]{2,}|[a-z]+/gu) || [];
    const words = tokens.filter(word => !commonWords.has(word) &&
      (/\p{Script=Han}/u.test(word) || (/^[\p{L}ー]+$/u.test(word) && word.length >= 2)));
    wordCache.set(lyrics,words);
    return words;
  }

  function renderLyrics(filtered) {
    const counts = new Map();
    for (const song of filtered) {
      const words = lyricWords(song.lyrics);
      for (const word of words) {
        if (!counts.has(word)) counts.set(word,{occurrences:0,songs:0});
        counts.get(word).occurrences++;
      }
      for (const word of new Set(words)) counts.get(word).songs++;
    }
    const ranked = [...counts].sort(([a,x],[b,y]) =>
      y.occurrences-x.occurrences || y.songs-x.songs || a.localeCompare(b,'ja'));
    showRows('analysisLyrics',['単語','使用曲数','登場回数'],ranked.slice(0,30).map(([word,count]) =>
      [word,countLabel.format(count.songs)+'曲',countLabel.format(count.occurrences)+'回']),
      '対象曲に集計できる歌詞がありません。');
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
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
    const names = new Set(filtered.map(song => song.name.normalize('NFKC').trim()));
    const plays = group(playEvents().map(event => event.name.normalize('NFKC').trim())
      .filter(name => names.has(name)),name => name);
    showRows('analysisPlays',['選手','再生回数'],plays.map(([name,count]) => [name,countLabel.format(count)+'回']),
      '対象曲の再生履歴はありません。');

    renderLyrics(filtered);
  }

  function render() {
    const filtered = songs.filter(song => (!team.value || song.team === team.value) &&
      (usage.value === 'all' || inUse(song) === (usage.value === 'active')));
    const active = filtered.filter(inUse).length;
    const total = filtered.length;
    const metrics = [
      ['登録曲数',total], ['使用中',active], ['現在未使用',total-active]
    ];
    totals.replaceChildren(...metrics.map(([label,count]) => {
      const metric = element('div');
      metric.append(element('dt',label), element('dd',countLabel.format(count)+'曲'));
      return metric;
    }));
    showTable('analysisTeams','球団',group(filtered,song => song.team || '球団未設定'),total);
    renderExtra(filtered);
    totals.hidden = breakdowns.hidden = $('analysisExtra').hidden = false;
    status.textContent = total ? '' : '絞り込み条件に合う応援歌はありません。';
  }

  async function load() {
    status.textContent = '登録曲を読み込み中…';
    retry.hidden = true;
    try {
      songs = await window.OuenkaCatalog.load();
      wordCache.clear();
      const teams = [...new Set(songs.map(song => song.team).filter(Boolean))].sort((a,b) => a.localeCompare(b,'ja'));
      team.replaceChildren(new Option('全球団',''), ...teams.map(name => new Option(name,name)));
      team.disabled = usage.disabled = false;
      render();
    } catch (error) {
      status.textContent = error.message || '登録曲を読み込めませんでした。';
      retry.hidden = false;
    }
  }

  window.addEventListener('ouenka-favorites-change',render);
  window.addEventListener('pageshow',event => { if (event.persisted) render(); });
  team.addEventListener('change',render);
  usage.addEventListener('change',render);
  retry.addEventListener('click',load);
  load();
})();
