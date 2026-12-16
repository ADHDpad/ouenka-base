(() => {
  const $ = id => document.getElementById(id);
  const name = $('playerName');
  const lookup = $('lyricLookup');
  const box = $('lyricLookupResults');
  let lastName;
  let request = 0;

  function syncName() {
    if (lastName === name.value) return;
    lastName = name.value;
    lookup.value = lastName;
    request++;
    box.replaceChildren();
  }

  function el(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }

  function sourceLink(url, label) {
    const link = el('a', label);
    link.href = url;
    return link;
  }

  function showCandidate(item, lyric, status) {
    const card = el('div', '');
    card.style.cssText = 'border:1px solid currentColor;border-radius:8px;padding:10px;margin:8px 0';
    const title = el('p', '');
    title.append(sourceLink(item.url, item.title));
    const text = el('textarea', '');
    text.value = lyric;
    text.rows = 4;
    text.style.width = '100%';
    const use = el('button', 'この歌詞を使用する');
    use.type = 'button';
    use.onclick = () => {
      const target = $('lyrics');
      target.value = text.value;
      target.dispatchEvent(new Event('input', {bubbles:true}));
      target.dispatchEvent(new Event('change', {bubbles:true}));
      status.textContent = '歌詞を入力しました。内容を確認してください。';
    };
    card.append(title, text, use);
    box.append(card);
  }

  async function search() {
    syncName();
    const query = lookup.value.trim();
    const token = ++request;
    box.replaceChildren();
    if (!query) {
      box.textContent = '選手名を入力してください。';
      return;
    }
    const status = el('p', 'ネットで歌詞を検索中…');
    status.setAttribute('role', 'status');
    box.append(status);
    const params = new URLSearchParams({q:query,team:$('team').value});
    const links=el('p','関連検索： ');const term=query+' '+$('team').value+' 応援歌 歌詞';for(const [label,url] of [['YouTube','https://www.youtube.com/results?search_query='],['応援歌データベース検索','https://www.google.com/search?q=']]){const a=sourceLink(url+encodeURIComponent(label==='YouTube'?term:term+' 応援歌データベース'),label);a.target='_blank';a.rel='noopener';links.append(a,document.createTextNode('　'))}box.append(links);
    const fallback = 'https://www.yakyu-ouen.net/?s=' + encodeURIComponent(query);
    try {
      const response = await fetch(DATA_API + '/lyrics-web-search?' + params, {
        cache:'no-store',
        signal:AbortSignal.timeout(20000)
      });
      const data = await response.json().catch(() => null);
      if (token !== request) return;
      if (response.status === 404) throw Error('公開中のWorkerに歌詞検索APIがありません。');
      if (!response.ok || !Array.isArray(data?.results)) {
        throw Error(data?.error || 'Workerから検索結果を読み込めませんでした（HTTP ' + response.status + '）。');
      }
      let count = 0;
      for (const item of data.results) {
        if (!item.lyrics?.length) {
          const reference = el('p', '');
          reference.append(sourceLink(item.url, item.title));
          box.append(reference);
        }
        for (const lyric of item.lyrics || []) {
          showCandidate(item, lyric, status);
          count++;
        }
      }
      status.textContent = count ? count + '件の歌詞候補'
        : data.partial ? '検索先の一部に接続できず、歌詞を取得できませんでした。'
        : '歌詞候補が見つかりませんでした。漢字の選手名でもお試しください。';
      if (!count) box.append(sourceLink(fallback, '検索元のサイトで確認する'));
    } catch (error) {
      if (token !== request) return;
      status.textContent = '検索に失敗しました。' + error.message;
      box.append(sourceLink(fallback, '検索元のサイトで確認する'));
    }
  }

  name.addEventListener('input', syncName);
  name.addEventListener('change', syncName);
  setInterval(syncName, 300);
  syncName();
  $('lyricLookupButton').onclick = search;
  lookup.addEventListener('input', () => {
    request++;
    box.replaceChildren();
  });
  lookup.onkeydown = event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    search();
  };
})();
