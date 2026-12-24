(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const keyLabel = window.OuenkaKeyFilter.label;
  const api = 'https://ouenka-base-data.ninzin5600.workers.dev/songs';
  const dirty = new Map();
  const candidates = new Map();
  const endingRunKey = 'ouenkaAllEndingKeysPlaybackV2';
  let endingRunCompleted = localStorage.getItem(endingRunKey) === '1';
  let songs = [];
  let busy = false;
  let stop = false;

  function status(message) {
    $('status').textContent = message;
  }

  function hasRegisteredKey(song) {
    const value=window.OuenkaKeyFilter.keyOf?.(song)??song.musical_key;
    return Boolean(value&&!['unknown','未登録','未確定'].includes(value));
  }

  function render() {
    const query = $('search').value.trim().toLowerCase();
    const filter = $('keyFilter').value;
    const fragment = document.createDocumentFragment();
    let shown = 0;
    let registered = 0;
    for (const song of songs) {
      const hasKey = hasRegisteredKey(song);
      if (hasKey) registered++;
      if (filter !== 'all' && (filter === 'registered') !== hasKey) continue;
      if (query && ![song.player_name, song.reading, song.team].join(' ').toLowerCase().includes(query)) continue;

      shown++;
      const row = document.createElement('div');
      row.className = 'key-row';
      const name = document.createElement('span');
      name.textContent = song.player_name;
      const detail = document.createElement('small');
      const candidate = candidates.get(song.id);
      detail.textContent = [song.team, '#' + song.production_number, candidate?.key==='unknown' && '終音を検出できず・要確認', candidate?.endingNote && '終音 ' + candidate.endingNote,
        candidate?.candidate && '候補 ' + keyLabel(candidate.candidate)]
        .filter(Boolean).join(' ／ ');
      name.append(detail);

      const select = document.createElement('select');
      select.add(new Option('未登録', ''));
      select.add(new Option('未確定', 'unknown'));
      for (const key of OuenkaKeys.keys) select.add(new Option(keyLabel(key), key));
      select.value = dirty.get(song.id) ?? song.musical_key ?? '';
      select.disabled = busy;
      select.setAttribute?.('aria-label',song.player_name+' のキー');
      select.onchange = () => {
        if (select.value === (song.musical_key ?? '')) dirty.delete(song.id);
        else dirty.set(song.id, select.value);
        $('save').disabled = !dirty.size;
        status(dirty.size + '曲の手動変更が未保存です。');
      };
      const analyze=document.createElement('button');
      analyze.type='button';analyze.textContent='終音で設定';analyze.disabled=busy;analyze.className='key-single-scan';
      analyze.onclick=()=>scan(false,song);
      const controls=document.createElement('div');controls.className='key-row-controls';controls.append(select,analyze);
      row.append(name, controls);
      fragment.append(row);
    }
    $('rows').replaceChildren(fragment);
    $('keyCount').textContent = `表示 ${shown}曲 ／ 登録済み ${registered}曲 ／ 未登録 ${songs.length - registered}曲`;
  }

  async function load() {
    status('登録曲を読み込み中…');
    const response = await fetch(api, {cache: 'no-store', signal: AbortSignal.timeout(15000)});
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.songs)) throw new Error('登録曲の取得に失敗しました。');
    if (data.songs.some(song => !Object.hasOwn(song, 'musical_key'))) {
      throw new Error('キー設定を使うには、応援歌BASEのWorkerを更新してください。');
    }
    songs = data.songs;
    $('gate').hidden = true;
    $('content').hidden = false;
    lock(false);
    render();
    status(songs.length + '曲');
  }

  async function saveRows(rows) {
    const response = await OuenkaCreatorPassword.fetch(api + '/keys', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({rows}),
      signal: AbortSignal.timeout(20000)
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(data?.saved)) throw new Error(data?.error || 'キーを保存できませんでした。');
    return new Set(data.saved);
  }

  function lock(locked, canStop = false) {
    busy = locked;
    $('scan').disabled = locked;
    $('scanAllEndings').disabled = locked || endingRunCompleted;
    $('scanAllEndings').textContent = endingRunCompleted
      ? '終音での全曲一括設定は実行済み'
      : '全曲のキーを終音で一括設定（1回限り）';
    $('save').disabled = locked || !dirty.size;
    $('stop').disabled = !canStop;
    for (const select of $('rows').querySelectorAll('select, button')) select.disabled = locked;
  }

  $('login').onsubmit = async event => {
    event.preventDefault();
    const input = event.target.querySelector('input');
    const button = event.target.querySelector('button');
    button.disabled = true;
    try {
      if (!OuenkaCreatorPassword.unlocked()) await OuenkaCreatorPassword.login(input.value);
      input.value = '';
      await load();
    } catch (error) {
      status(error.message);
    } finally {
      button.disabled = false;
    }
  };
  $('search').oninput = render;
  $('keyFilter').onchange = render;
  $('stop').onclick = () => {
    stop = true;
    $('stop').disabled = true;
    status('処理中の曲が終わったところで中止します。');
  };

  async function scan(allSongs = false, target = null) {
    if (busy || (allSongs && endingRunCompleted)) return;
    if (!OuenkaCreatorPassword.unlocked()) {
      status('作成者の認証期限が切れました。ページを開き直してください。');
      return;
    }
    if (allSongs && dirty.size) {
      status('全曲の一括設定を実行する前に、手動変更を保存してください。');
      return;
    }
    if(target&&dirty.has(target.id)){status('先に手動変更を保存してください。');return;}
    if(target&&hasRegisteredKey(target)&&!confirm(target.player_name+' のキーを再生用音源の終音から再設定しますか？'))return;
    const pending = target?[target]:allSongs ? songs : songs.filter(song => !hasRegisteredKey(song) && !dirty.has(song.id));
    if (!pending.length) {
      status('一括登録の対象曲はありません。');
      return;
    }
    if (allSongs && !confirm(`全${pending.length}曲を対象に、再生用m4aの最後の音を主音としてキーを設定します。登録済みのキーも上書きします。中止までに保存された変更は残ります。実行しますか？`)) return;
    stop = false;
    lock(true, true);
    let context;
    let checked = 0;
    let saved = 0;
    let uncertain = 0;
    let failed = 0;
    let skipped = 0;
    let unchanged = 0;
    const batch = [];

    async function flush() {
      if (!batch.length) return;
      const ids = await saveRows(batch.map(({song, key}) => ({id: song.id, key, previous: song.musical_key ?? ''})));
      for (const {song, key} of batch) {
        if (ids.has(song.id)) {
          song.musical_key = key;
          saved++;
        } else {
          skipped++;
        }
      }
      batch.length = 0;
    }

    try {
      context = new (window.AudioContext || window.webkitAudioContext)();
      for (const song of pending) {
        if (stop) break;
        status(`${++checked}/${pending.length} ${song.player_name} を解析中（保存済み ${saved}曲）`);
        try {
          const result = await OuenkaKeys.analyze(song, context);
          candidates.set(song.id,result);
          if (result.key === 'unknown') {
            uncertain++;
          } else {
            if (result.key === song.musical_key) unchanged++;
            else batch.push({song, key: result.key});
          }
        } catch {
          failed++;
        }
        if (batch.length >= 10) await flush();
      }
      await flush();
      if (allSongs && !stop && !failed && !skipped && !uncertain) {
        localStorage.setItem(endingRunKey, '1');
        endingRunCompleted = true;
      }
      const endingStats = ` · 同じキー ${unchanged}曲 · 終音を検出できず ${uncertain}曲`;
      status(`${stop ? '中止' : '完了'} · 登録 ${saved}曲${endingStats} · 音源取得・解析失敗 ${failed}曲 · 更新済み・削除済み ${skipped}曲`);
    } catch (error) {
      status(`${error.message}（保存済み ${saved}曲）`);
    } finally {
      context?.close().catch(() => {});
      lock(false);
      render();
    }
  }

  $('scan').onclick = () => scan();
  $('scanAllEndings').onclick = () => scan(true);

  $('save').onclick = async () => {
    if (busy || !dirty.size) return;
    lock(true);
    let saved = 0;
    const changes = songs.filter(song => dirty.has(song.id));
    try {
      for (let index = 0; index < changes.length; index += 100) {
        const batch = changes.slice(index, index + 100);
        const ids = await saveRows(batch.map(song => ({
          id: song.id,
          key: dirty.get(song.id),
          previous: song.musical_key ?? ''
        })));
        for (const song of batch) {
          if (!ids.has(song.id)) continue;
          song.musical_key = dirty.get(song.id);
          dirty.delete(song.id);
          candidates.delete(song.id);
          saved++;
        }
      }
      status(dirty.size
        ? `${saved}曲保存 · ${dirty.size}曲はほかの画面で更新または削除されています。`
        : `${saved}曲のキーを保存しました。`);
    } catch (error) {
      status(`${error.message}（未保存 ${dirty.size}曲）`);
    } finally {
      lock(false);
      render();
    }
  };

  window.addEventListener('beforeunload', event => {
    if (!dirty.size && !busy) return;
    event.preventDefault();
    event.returnValue = '';
  });
  if (OuenkaCreatorPassword.unlocked()) load().catch(error => status(error.message));
})();
