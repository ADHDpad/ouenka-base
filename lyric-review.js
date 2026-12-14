(() => {
  const $ = id => document.getElementById(id);
  const api = 'https://ouenka-base-data.ninzin5600.workers.dev';
  const rules = OuenkaQuizRules;
  let songs = [];

  const norm = value => String(value || '').normalize('NFKC')
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
    .replace(/\s/g, '');

  function el(tag, text) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    return element;
  }

  async function post(path, data) {
    const response = await OuenkaCreatorPassword.fetch(api + path, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(data)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) {
      const error = new Error(result?.error || 'サーバーで処理できませんでした。');
      error.status = response.status;
      throw error;
    }
  }

  function updateSummary() {
    const done = songs.filter(song => rules.review(song)?.approved).length;
    $('summary').textContent = `確認済み ${done} ／ 未チェック ${songs.length - done}`;
  }

  function saveToEditingPlaylist(song) {
    const playlists = window.OuenkaPlaylists;
    const title = '歌詞クイズ編集リスト';
    const lists = playlists.read();
    const list = lists.find(item => item.name === title);
    if (!list) {
      playlists.create(title, [song]);
      return true;
    }
    const count = list.songs.length;
    playlists.add(list, song);
    if (list.songs.length === count) return false;
    playlists.write(lists);
    return true;
  }

  function render() {
    const query = norm($('query').value);
    const filter = $('filter').value;
    updateSummary();
    const list = $('list');
    list.replaceChildren();
    const lyricsTerms = $('lyricsQuery').value.trim().split(/\s+/).filter(Boolean)
      .map(term => norm(term).toLocaleLowerCase('ja-JP'));
    const matches = songs.filter(song => {
      if (!norm(song.player_name + ' ' + song.reading).includes(query)) return false;
      if (filter !== 'all' && (filter === 'done') !== !!rules.review(song)?.approved) return false;
      if (!lyricsTerms.length) return true;
      const lyrics = norm(String(song.lyrics ?? '').replace(/<br\s*\/?\s*>|\\n/gi, ' ')).toLocaleLowerCase('ja-JP');
      return lyricsTerms.every(term => lyrics.includes(term));
    });
    $('searchCount').textContent = matches.length ? `表示中 ${matches.length}曲` : '条件に一致する曲がありません。';
    for (const song of matches) {
      const review = rules.review(song) || {add: [], remove: [], approved: false};
      const card = el('article');
      const preview = el('pre');
      const add = el('textarea');
      const remove = el('textarea');
      const check = el('input');
      const label = el('label', ' 確認済み・出題許可');
      const save = el('button', '保存');
      const edit = el('button', 'データ編集');
      const addToPlaylist = el('button', '＋ 歌詞クイズ編集リストに保存');
      addToPlaylist.type = 'button';
      const feedback = el('p');
      feedback.setAttribute('role', 'status');
      add.rows = remove.rows = 2;
      add.value = review.add.join('\n');
      remove.value = review.remove.join('\n');
      check.type = 'checkbox';
      check.checked = review.approved;

      const words = input => input.value.split('\n').map(value => value.trim()).filter(Boolean);
      const config = () => ({
        lyrics: song.lyrics,
        add: words(add),
        remove: words(remove),
        approved: check.checked
      });
      const refresh = () => {
        preview.textContent = rules.maskName(song.lyrics, {...song, lyric_review: config()});
        feedback.textContent = '';
      };
      add.oninput = remove.oninput = () => {
        check.checked = false;
        refresh();
      };
      check.onchange = refresh;
      label.prepend(check);
      card.append(
        el('h2', song.player_name + ' ／ ' + song.production_number),
        el('p', `${song.reading || ''} ／ ${song.team} ／ 背番号 ${song.uniform_number ?? '未登録'} ／ ${song.player_type === '現在使用' ? '使用中' : '未使用'}`),
        el('strong', '元の歌詞'), el('pre', song.lyrics),
        el('strong', '伏字プレビュー'), preview,
        el('div', '伏字登録する文字（1行に1語）'), add,
        el('div', '伏字解除する文字（1行に1語）'), remove,
        label, save, edit, addToPlaylist, feedback
      );
      addToPlaylist.onclick = () => {
        try {
          feedback.textContent = saveToEditingPlaylist(song)
            ? '歌詞クイズ編集リストに保存しました。'
            : 'この曲は歌詞クイズ編集リストに保存済みです。';
        } catch {
          feedback.textContent = '歌詞クイズ編集リストに保存できませんでした。';
        }
      };
      edit.onclick = () => {
        window.OuenkaNavigation.href = 'save.html?editSong=' + encodeURIComponent(song.id);
      };
      refresh();
      save.onclick = async () => {
        const review = config();
        save.disabled = add.disabled = remove.disabled = check.disabled = true;
        feedback.textContent = '保存中…';
        try {
          await post('/lyric-review', {...review, id: song.id});
          song.lyric_review = review;
          updateSummary();
          feedback.textContent = '保存しました。';
        } catch (error) {
          feedback.textContent = '保存できませんでした。' + error.message;
          if (error.status === 401) {
            $('reauth').hidden = false;
            $('gate').hidden = false;
            feedback.textContent += ' 画面上部で再認証してから、もう一度保存してください。';
          }
        } finally {
          save.disabled = add.disabled = remove.disabled = check.disabled = false;
        }
      };
      list.append(card);
    }
  }

  const gate = $('gate');
  const input = $('password');
  const open = gate.querySelector('button');
  $('reauth').onclick = () => input.focus();
  gate.onsubmit = async event => {
    event.preventDefault();
    open.disabled = true;
    $('status').textContent = '認証中…';
    try {
      if (!OuenkaCreatorPassword.unlocked()) await OuenkaCreatorPassword.login(input.value);
      if ($('panel').hidden) {
        const response = await fetch(api + '/songs', {cache: 'no-store'});
        if (!response.ok) throw new Error('一覧を取得できませんでした。');
        const data = await response.json();
        songs = data.songs.filter(song => rules.validLyrics(song) && !Number(song.is_generic));
        const directory = await OuenkaNpbDirectory.load().catch(() => []);
        rules.setPlayerNames([...data.songs, ...directory]);
        render();
        $('panel').hidden = false;
      }
      input.value = '';
      gate.hidden = true;
      $('reauth').hidden = true;
      $('status').textContent = '';
    } catch (error) {
      $('status').textContent = error.message;
    } finally {
      open.disabled = false;
    }
  };
  if (OuenkaCreatorPassword.unlocked()) gate.onsubmit({preventDefault(){}});
  $('query').oninput = $('lyricsQuery').oninput = $('filter').onchange = render;
})();
