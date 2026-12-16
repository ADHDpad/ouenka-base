(() => {
  'use strict';
  const api = 'https://ouenka-base-data.ninzin5600.workers.dev/song-feedback';
  const categories = {lyrics:'歌詞の誤り', melody:'曲の誤り', chords:'コードの修正', other:'その他', request:'リクエスト'};
  function element(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }
  function button(label, action) {
    const node = element('button', label);
    node.type = 'button';
    node.onclick = action;
    return node;
  }
  function dialog(title, song) {
    const node = element('dialog');
    node.className = 'song-feedback-dialog';
    node.setAttribute('aria-label', title);
    node.append(element('h2', title), element('p', song.name || song.player_name));
    node.addEventListener('close', () => node.remove());
    document.body.append(node);
    return node;
  }
  async function call(options, admin = false) {
    const response = await (admin ? window.OuenkaCreatorPassword.fetch : fetch)(api, {
      signal: AbortSignal.timeout(15000), ...options
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) throw Error(result?.error || '通信状態を確認して、もう一度お試しください。');
    return result;
  }
  function open(song, kind, preset, presetLabel) {
    const panel = dialog(kind === 'report' ? '応援歌の誤りを報告' : 'リクエスト', song);
    const form = element('form');
    const category = element('select');
    category.setAttribute('aria-label', '報告内容');
    if (kind === 'report') {
      for (const key of ['lyrics', 'melody', 'chords', 'other']) category.add(new Option(categories[key], key));
      if(preset){category.value=preset;category.hidden=true;form.append(element("p",presetLabel||categories[preset]));}form.append(category);
    }
    const message = element('textarea');
    message.placeholder = kind === 'report' ? '詳しい内容（任意）' : 'リクエスト内容';
    message.setAttribute('aria-label', message.placeholder);
    message.rows = 4;
    message.maxLength = 1000;
    const status = element('p');
    status.setAttribute('role', 'status');
    const send = element('button', '送信');
    send.type = 'submit';
    form.append(message, send, button('閉じる', () => panel.close()), status);
    form.onsubmit = async event => {
      event.preventDefault();
      if (send.disabled) return;
      const selected = kind === 'request' ? 'request' : category.value;
      const details = (presetLabel=== "選手情報の誤り" ? "選手情報の誤り：" : "") + message.value.trim();
      if (['request','other'].includes(selected) && !details) {
        status.textContent = '内容を入力してください。';message.focus();return;
      }
      send.disabled = true;
      try {
        await call({method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({
          name:song.name || song.player_name, number:String(song.productionNumber ?? song.production_number),
          category:selected, details
        })});
        status.textContent = '送信しました。';
        message.disabled = category.disabled = true;
      } catch (error) {
        status.textContent = error.message;
        send.disabled = false;
      }
    };
    panel.append(form);
    panel.showModal();
  }
  function output(song) {
    const panel = dialog('出力形式を選択', song);
    const status = element('p');
    status.setAttribute('role', 'status');
    const garageband = button('GarageBand ZIP', () => downloadGarageBand(song));
    const midi = button('MIDI', async () => {
      midi.disabled = true;
      try { await window.OuenkaGarageBandMidi.exportSong(song); }
      catch (error) { status.textContent = error.message; }
      finally { midi.disabled = false; }
    });
    panel.append(garageband, midi, button('閉じる', () => panel.close()), status);
    panel.showModal();
  }
  async function list(container) {
    container.textContent = '読み込み中…';
    try {
      const {entries} = await call({}, true);
      container.replaceChildren();
      if (!entries.length) container.textContent = '未対応の報告・リクエストはありません。';
      for (const item of entries) {
        const card = element('article');
        card.className = 'song-feedback-entry';
        const status = element('p');
        const done = button('対応済みにする', async () => {
          done.disabled = true;
          try {
            await call({method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id:item.id})}, true);
            card.remove();
            if (!container.children.length) container.textContent = '未対応の報告・リクエストはありません。';
          } catch (error) { status.textContent = error.message; done.disabled = false; }
        });
        card.append(element('h3', item.name + ' ／ 制作番号 ' + item.number),
          element('p', categories[item.category]), element('p', item.details), done, status);
        container.append(card);
      }
    } catch (error) { container.textContent = error.message; }
  }
  window.OuenkaSongFeedback = {open, output, list};
})();
