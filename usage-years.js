(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const api = 'https://ouenka-base-data.ninzin5600.workers.dev';
  const max = new Date(Date.now() + 9 * 3600000).getUTCFullYear();
  const pending = new Map();
  let songs = [];
  let busy = false;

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

  function render() {
    const columns = Array.from({length: max - Number($('oldest').value) + 1}, (_, i) => max - i);
    const header = cell('tr');
    for (const title of ['選手', ...columns.map(year => year+'年')]) {
      const th = cell('th', title);
      th.scope = 'col';
      header.append(th);
    }
    const playerHeader = header.firstChild;
    playerHeader.append(cell('small', '完了チェック ／ 選手名'));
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
      const name = song.player_name + ' #' + song.production_number;
      const row = cell('tr');
      row.dataset.complete=String(complete);
      const heading = cell('th');
      heading.scope = 'row';
      const label = cell('label');
      label.className = 'completion-label';
      label.append(checkbox(complete, name + 'の年度登録が完了', checked => {
        stage(song, 'completed', checked, originalComplete); row.dataset.complete=String(checked);
        if (filter !== 'all') render();
      }), cell('span', name));
      label.lastChild.append(cell('small', song.team));
      const active=window.OuenkaSongRegistrationFlags.inUse(song); const badge=cell('small',active?'使用中':'未使用'); badge.className='year-state '+(active?'active':'inactive'); label.lastChild.append(badge);
      heading.append(label);
      row.append(heading);

      for (const year of columns) {
        const td = cell('td');
        td.append(checkbox(selectedYears.has(year), name + ' ' + year + '年', checked => {
          if (checked) selectedYears.add(year);
          else selectedYears.delete(year);
          const next = [...selectedYears].sort((a, b) => b - a);
          const unchanged = next.length === originalYears.length && next.every((y, i) => y === originalYears[i]);
          stage(song, 'years', unchanged ? null : next, null);
        }));
        row.append(td);
      }
      rows.append(row);
    }
    $('visibleCount').textContent = rows.childElementCount+'曲表示';
    if (!rows.childElementCount) {
      const row = cell('tr');
      row.dataset.complete=String(complete);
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
      $('markActive2026').disabled = max < 2026 || !songs.length;
      render();
      status(songs.length + '曲を読み込みました。');
    } catch (error) {
      status(error.message);
    }
  }

  for (let year = max; year >= 1936; year--) $('oldest').append(new Option(year, year));
  $('oldest').value = String(Math.max(1936, max - 26));
  $('oldest').onchange = $('team').onchange = $('completion').onchange = $('search').oninput = render;
  $('markActive2026').onclick = () => {
    if (busy || max < 2026) return;
    let added = 0;
    for (const song of songs) {
      if (!window.OuenkaSongRegistrationFlags.inUse(song)) continue;
      const edit = pending.get(song.id);
      const selected = edit?.years ?? years(song);
      if (selected.includes(2026)) continue;
      pending.set(song.id, {...edit, years: [...selected, 2026].sort((a, b) => b - a)});
      added++;
    }
    $('save').disabled = !pending.size;
    render();
    status(added
      ? added + '曲に2026年のチェックを付けました。「一括保存」で反映します。'
      : '使用中の応援歌に追加する2026年のチェックはありません。');
  };

  $('save').onclick = async () => {
    if (busy || !pending.size) return;
    busy = true;
    $('save').disabled = $('markActive2026').disabled = true;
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
      $('markActive2026').disabled = max < 2026 || !songs.length;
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
