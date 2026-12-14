(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const api = 'https://ouenka-base-data.ninzin5600.workers.dev/songs';
  const status = $('introStatus'), panel = $('introContent'), rows = $('introRows');
  const filter = $('introFilter'), team = $('introTeam'), search = $('introSearch');
  const retry = $('introRetry'), more = $('introMore');
  const pageSize = 25;
  let songs = [], limit = pageSize, preview = null, saving = false, loading = false;
  const changes = new Map();
  const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  function lyricsText(lyrics) {
    return String(lyrics ?? '').replace(/<br\s*\/?\s*>|\\r\\n|\\n|\r\n?/gi,'\n').trim();
  }
  function isCandidate(lyrics) {
    return lyricsText(lyrics).split('\n').filter(line => line.trim()).length >= 2;
  }
  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(text, action) {
    const node = element('button', text);
    node.type = 'button';
    node.onclick = action;
    return node;
  }
  function match(song) {
    const mode = filter.value;
    const candidate = isCandidate(song.lyrics);
    return (!team.value || team.value === song.team) &&
      normalize([song.name,song.reading,song.team].join(' ')).includes(normalize(search.value)) &&
      (mode === 'all' || mode === 'registered' && song.intro_bars > 0 ||
        mode === 'none' && song.intro_reviewed && song.intro_bars === 0 ||
        mode === 'candidates' && candidate ||
        mode === 'pending' && candidate && !song.intro_reviewed && song.intro_bars === 0);
  }
  function render() {
    if (saving) return;
    preview?.pause();
    preview = null;
    const visible = songs.filter(match);
    $('introCount').textContent = visible.length+'曲（'+Math.min(visible.length,limit)+'曲を表示）';
    more.hidden = visible.length <= limit;
    rows.replaceChildren(...visible.slice(0,limit).map(card));
    if (!visible.length) rows.textContent = '条件に合う応援歌はありません。';
  }
  function card(song) {
    const article = element('article');
    article.className = 'intro-song';
    const details = element('p', [song.team, '制作番号 '+song.productionNumber,
      song.intro_bars > 0 ? '前奏 '+song.intro_bars+'小節' : song.intro_reviewed ? '前奏なし・確認済み' : '未設定'].filter(Boolean).join(' ／ '));
    const lyrics = element('p', lyricsText(song.lyrics) || '歌詞未登録');
    lyrics.className = 'intro-lyrics';
    const player = element('audio');
    player.controls = true;
    player.hidden = true;
    player.preload = 'none';
    player.onplay = () => {
      if (preview && preview !== player) preview.pause();
      preview = player;
    };
    const message = element('p');
    message.className = 'intro-message';
    message.setAttribute('role','status');
    const listen = button('▶ 試聴', async () => {
      const url = window.OuenkaMedleyCore.registeredAudioUrls(song)?.audioUrl;
      if (!url) return;
      if (preview && preview !== player) preview.pause();
      player.hidden = false;
      if (!player.hasAttribute('src')) player.src = url;
      try { await player.play(); }
      catch { message.textContent = '再生用音源を読み込めませんでした。'; }
    });
    listen.className = 'secondary';
    const form = element('form');
    form.className = 'intro-form';
    const label = element('label','前奏の終了小節');
    const input = element('input');
    input.type = 'number'; input.min = '0'; input.max = '128'; input.step = '1'; input.required = true;
    input.value = changes.get(song.id) ?? song.intro_bars;
    input.oninput = () => changes.set(song.id,input.value);
    label.append(input);
    const save = element('button','保存');
    save.type = 'submit';
    const none = button('前奏なしを登録', () => { input.value = '0'; changes.set(song.id,'0'); form.requestSubmit(); });
    none.className = 'secondary';
    form.append(label,save,none);
    form.onsubmit = async event => {
      event.preventDefault();
      if (saving || !form.reportValidity()) return;
      const bars = input.valueAsNumber;
      saving = input.disabled = save.disabled = none.disabled = true;
      message.textContent = '保存中…';
      try {
        const response = await OuenkaCreatorPassword.fetch(api+'/intro',{
          method:'POST', headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(15000),
          body:JSON.stringify({id:song.id,bars,previous:song.intro_bars,reviewed:song.intro_reviewed})
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.ok) throw Error(data?.error || '前奏設定を保存できませんでした。Workerの更新と通信状態を確認してください。');
        song.intro_bars = data.intro_bars;
        song.intro_reviewed = true;
        changes.delete(song.id);
        status.textContent = song.name+' ／ '+(bars ? '前奏 '+bars+'小節' : '前奏なし')+'を保存しました。';
        saving = false;
        render();
      } catch (error) {
        message.textContent = error.message;
        if (!OuenkaCreatorPassword.unlocked() || /読み込み直し/.test(error.message)) retry.hidden = false;
      } finally { saving = input.disabled = save.disabled = none.disabled = false; }
    };
    article.append(element('h2',song.name),details,lyrics,listen,player,form,message);
    return article;
  }
  async function load() {
    if (loading || saving) return;
    if (!OuenkaCreatorPassword.unlocked()) {
      status.textContent = '管理者用設定から認証して開いてください。';
      panel.hidden = true;
      return;
    }
    loading = true;
    retry.hidden = true;
    status.textContent = '登録済みの応援歌を読み込んでいます…';
    try {
      const response = await fetch(api,{cache:'no-store',signal:AbortSignal.timeout(20000)});
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.songs)) throw Error();
      songs = data.songs.map(song => ({
        ...song,id:Number(song.id),name:song.player_name ?? song.name,team:song.team || '',
        productionNumber:String(song.production_number ?? song.productionNumber ?? 1),
        intro_bars:Number(song.intro_bars)||0,intro_reviewed:['1','true'].includes(String(song.intro_reviewed))
      })).filter(song => Number.isSafeInteger(song.id) && song.id > 0);
      const previous = team.value;
      const names = [...new Set(songs.map(song=>song.team).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'));
      team.replaceChildren(new Option('全球団',''),...names.map(name=>new Option(name,name)));
      if (names.includes(previous)) team.value = previous;
      status.textContent = '';
      panel.hidden = false;
      render();
    } catch {
      status.textContent = '登録済みの応援歌を読み込めませんでした。';
      retry.hidden = false;
    } finally { loading = false; }
  }
  const reset = () => {limit = pageSize;render()};
  filter.onchange = team.onchange = search.oninput = reset;
  more.onclick = () => {limit += pageSize;render()};
  retry.onclick = load;
  load();
})();
