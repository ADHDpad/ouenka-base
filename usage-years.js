(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const api = 'https://ouenka-base-data.ninzin5600.workers.dev';
  const max = new Date(Date.now() + 9 * 3600000).getUTCFullYear();
  const pending = new Map();
  let songs = [];
  let busy = false;
  let yearFilter = null;
  let playbackRequest = 0;

  const status = text => $('status').textContent = text;
  const norm = text => String(text || '').normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));

  function years(song) {
    try {
      const list = JSON.parse(song.usage_years || '[]');
      return Array.isArray(list) ? list.filter(Number.isInteger).sort((a, b) => b - a) : [];
    } catch {
      return [];
    }
  }

  function cell(tag, text = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function stage(song, field, value, original) {
    const edit = {...pending.get(song.id)};
    if (value === original) delete edit[field];
    else edit[field] = value;
    if (Object.keys(edit).length) pending.set(song.id, edit);
    else pending.delete(song.id);
    $('save').disabled = busy || !pending.size;
    status(pending.size + '曲の未保存変更');
  }

  function checkbox(checked, label, onChange) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.disabled = busy;
    input.setAttribute('aria-label', label);
    input.onchange = () => onChange(input.checked);
    return input;
  }

  async function playSong(song) {
    const message = $('yearPlaybackStatus');
    const token = ++playbackRequest;
    const audio = window.OuenkaPlayAudio;
    const name = song.player_name;
    message.textContent = name + 'の音源を読み込んでいます…';
    try {
      const result = await audio.play({...song, name, productionNumber: String(song.production_number)}, {
        full: true,
        onStop: () => { playbackRequest++; audio.stop(); message.textContent = '停止しました。'; },
        onEnded: () => { if (token === playbackRequest) message.textContent = ''; }
      });
      if (token === playbackRequest && result && audio.state().playing) message.textContent = '再生中：' + name;
    } catch {
      if (token === playbackRequest) message.textContent = name + 'の応援歌を再生できませんでした。';
    }
  }

  function nextYearFilter(year, current) {
    if (current?.year !== year) return {year, checked: false};
    return current.checked ? null : {year, checked: true};
  }

  function render() {
    const latest = Number($('latest').value);
    const columns = Array.from({length: latest - Number($('oldest').value) + 1}, (_, i) => latest - i);
    if (yearFilter && !columns.includes(yearFilter.year)) yearFilter = null;
    const header = cell('tr');
    const playerHeader = cell('th', '選手');
    playerHeader.scope = 'col';
    playerHeader.append(cell('small', '完了チェック ／ 選手名'));
    header.append(playerHeader);
    for (const year of columns) {
      const th = cell('th');
      th.scope = 'col';
      const button = cell('button', year + '年');
      button.type = 'button';
      button.className = 'year-filter-button';
      button.dataset.year = String(year);
      const mode = yearFilter?.year === year ? (yearFilter.checked ? 'チェック済み' : '未チェック') : '';
      button.setAttribute('aria-pressed', String(!!mode));
      if (mode) button.append(cell('small', mode));
      button.onclick = () => {
        yearFilter = nextYearFilter(year, yearFilter);
        render();
        $('head').querySelector('[data-year="' + year + '"]')?.focus({preventScroll: true});
      };
      th.append(button);
      header.append(th);
    }
    $('head').replaceChildren(header);

    const query = norm($('search').value);
    const team = $('team').value;
    const filter = $('completion').value;
    const rows = document.createDocumentFragment();
    for (const song of songs) {
      if (team && song.team !== team) continue;
      if (query && !norm(song.player_name).includes(query) && !norm(song.reading).includes(query)) continue;

      const originalComplete = Number(song.usage_years_completed) === 1;
      const edit = pending.get(song.id);
      const complete = edit?.completed ?? originalComplete;
      if (filter !== 'all' && complete !== (filter === 'completed')) continue;

      const originalYears = years(song);
      const selectedYears = new Set(edit?.years ?? originalYears);
      if (yearFilter && selectedYears.has(yearFilter.year) !== yearFilter.checked) continue;
      const name = song.player_name + ' #' + song.production_number;
      const row = cell('tr');
      row.dataset.complete=String(complete);
      const colorTeam = ({'近鉄':'大阪近鉄バファローズ','ブルーウェーブ':'オリックス・ブルーウェーブ'})[song.team] || song.team;
      const palette=OuenkaTeamColors.get(colorTeam);
      row.classList.add('team-year-row');
      row.style.setProperty('--year-team-gradient',OuenkaTeamColors.css(palette,OuenkaTeamColors.getWidth(colorTeam)));
      const heading = cell('th');
      heading.scope = 'row';
      const details = cell('div');
      details.className = 'completion-label';
      const completeCheck = checkbox(complete, name + 'の年度登録が完了', checked => {
        stage(song, 'completed', checked, originalComplete);
        row.dataset.complete = String(checked);
        if (filter !== 'all') render();
      });
      const info = cell('div');
      const playerButton = cell('button', name);
      playerButton.type = 'button';
      playerButton.className = 'year-player-play';
      playerButton.setAttribute('aria-label', name + 'の応援歌を再生');
      playerButton.onclick = () => playSong(song);
      const active = window.OuenkaSongRegistrationFlags.inUse(song);
      const badge = cell('small', active ? '使用中' : '未使用');
      badge.className = 'year-state ' + (active ? 'active' : 'inactive');
      info.append(playerButton, cell('small', song.team), badge);
      details.append(completeCheck, info);
      heading.append(details);
      row.append(heading);

      for (const year of columns) {
        const td = cell('td');
        td.append(checkbox(selectedYears.has(year), name + ' ' + year + '年', checked => {
          if (checked) selectedYears.add(year);
          else selectedYears.delete(year);
          const next = [...selectedYears].sort((a, b) => b - a);
          const unchanged = next.length === originalYears.length && next.every((y, i) => y === originalYears[i]);
          stage(song, 'years', unchanged ? null : next, null);
          if (yearFilter?.year === year) render();
        }));
        row.append(td);
      }
      rows.append(row);
    }
    $('visibleCount').textContent = rows.childElementCount+'曲表示';
    if (!rows.childElementCount) {
      const row = cell('tr');
      const td = cell('td', '条件に合う応援歌がありません。');
      td.className = 'year-empty';
      td.colSpan = columns.length + 1;
      row.append(td);
      rows.append(row);
    }
    $('rows').replaceChildren(rows);
  }

  async function load() {
    $('gate').hidden = true;
    $('content').hidden = false;
    status('読み込み中…');
    try {
      const response = await fetch(api + '/songs', {cache: 'no-store'});
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.songs)) throw Error('一覧取得失敗');
      if (data.songs.length && !Object.hasOwn(data.songs[0], 'usage_years_completed')) {
        throw Error('年度登録の完了を保存するにはWorkerの更新が必要です。');
      }
      songs = data.songs.sort((a, b) =>
        String(a.reading || a.player_name).localeCompare(String(b.reading || b.player_name), 'ja') ||
        a.production_number - b.production_number);
      for (const team of [...new Set(songs.map(song => song.team))].sort()) {
        $('team').append(new Option(team, team));
      }
      render();
      status(songs.length + '曲を読み込みました。');
    } catch (error) {
      status(error.message);
    }
  }

  const latestField = $('latest');
  const oldestField = $('oldest');
  function updateOldest(latest, preferred) {
    oldestField.replaceChildren();
    for (let year = latest; year >= 1936; year--) oldestField.append(new Option(year, year));
    oldestField.value = String(Math.max(1936, Math.min(latest, preferred)));
  }
  for (let year = max; year >= 1936; year--) latestField.append(new Option(year, year));
  const latestKey = 'ouenkaUsageYearsLatestV1';
  let latest = max;
  try {
    const saved = Number(localStorage.getItem(latestKey));
    if (Number.isInteger(saved) && saved >= 1936 && saved <= max) latest = saved;
  } catch {}
  latestField.value = String(latest);
  updateOldest(latest, Math.max(1936, max - 26));
  latestField.onchange = () => {
    updateOldest(Number(latestField.value), Number(oldestField.value));
    try { localStorage.setItem(latestKey, latestField.value); } catch {}
    render();
  };
  $('oldest').onchange = $('team').onchange = $('completion').onchange = $('search').oninput = render;

  $('save').onclick = async () => {
    if (busy || !pending.size) return;
    busy = true;
    $('save').disabled = true;
    status('保存しています…');
    render();
    try {
      const entries = [...pending];
      const byId = new Map(songs.map(song => [song.id, song]));
      for (let i = 0; i < entries.length; i += 100) {
        const part = entries.slice(i, i + 100);
        const response = await OuenkaCreatorPassword.fetch(api + '/songs/usage-years', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({rows: part.map(([id, edit]) => ({id, ...edit}))})
        });
        const data = await response.json();
        if (!response.ok || !data.ok) throw Error(data.error || '保存失敗');
        for (const [id, edit] of part) {
          const song = byId.get(id);
          if (edit.years !== undefined) song.usage_years = JSON.stringify(edit.years);
          if (edit.completed !== undefined) song.usage_years_completed = Number(edit.completed);
          pending.delete(id);
        }
      }
      status('保存しました。');
    } catch (error) {
      status(error.message + ' 残り' + pending.size + '曲は未保存です。');
    } finally {
      busy = false;
      $('save').disabled = !pending.size;
      render();
    }
  };
  $('gate').querySelector('form').onsubmit = async event => {
    event.preventDefault();
    try {
      await OuenkaCreatorPassword.login(event.target.querySelector('input').value);
      await load();
    } catch (error) {
      $('error').textContent = error.message;
    }
  };
  window.addEventListener('beforeunload', event => {
    if (pending.size) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  if (OuenkaCreatorPassword.unlocked()) load();
})();
