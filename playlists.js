(() => {
  'use strict';

  const storageKey = 'ouenkaPlaylistsV1';
  const read = () => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '[]'); }
    catch { return []; }
  };
  const write = lists => localStorage.setItem(storageKey, JSON.stringify(lists));
  const id = song => String(song.songId || song.id || '') ||
    String(song.player_name ?? song.name) + '#' + String(song.production_number ?? song.productionNumber);
  const clean = song => ({
    id: song.songId || song.id,
    name: song.player_name ?? song.name,
    productionNumber: String(song.production_number ?? song.productionNumber),
    team: song.team,
    lyrics: song.lyrics
  });

  function add(list, song) {
    if (!list.songs.some(existing => id(existing) === id(song))) list.songs.push(clean(song));
  }

  function create(name, songs = [], color = '#254b70') {
    const lists = read();
    const list = {id: crypto.randomUUID?.() || Date.now().toString(), name, color, songs: []};
    songs.forEach(song => add(list, song));
    lists.push(list);
    write(lists);
    return list;
  }

  function applyColor(element, value) {
    const paletteForOutline=window.OuenkaTeamColors?.defaults[value]?window.OuenkaTeamColors.get(value):[value];
    element.classList.toggle('yellow-playlist-text',paletteForOutline.some(c=>{if(!/^#[0-9a-f]{6}$/i.test(c||''))return false;const [r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));return r>=150&&g>=140&&Math.abs(r-g)<85&&b<Math.min(r,g)*.8;}));
    const colors=window.OuenkaTeamColors;
    if(colors?.defaults[value]){
      const palette=colors.get(value);
      element.style.setProperty('--list-color',palette[0]);
      element.style.setProperty('--list-background',colors.css(palette,colors.getWidth(value)));
      element.style.setProperty('--list-ink','#fff');
      return;
    }
    element.style.removeProperty('--list-background');
    const color = /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#254b70';
    const [red, green, blue] = [1, 3, 5].map(index => {
      const channel = parseInt(color.slice(index, index + 2), 16) / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    });
    const luminance = .2126 * red + .7152 * green + .0722 * blue;
    element.style.setProperty('--list-color', color);
    element.style.setProperty('--list-ink', '#fff');
  }

  let dialog;
  function makeDialog() {
    const style = document.createElement('style');
    style.textContent = `
      html body dialog.op-add{width:min(480px,calc(100% - 32px));max-width:none;max-height:min(720px,calc(100dvh - 32px));padding:0;border:0;border-radius:20px;background:#fff;color:#142d43;box-sizing:border-box;box-shadow:0 16px 56px #00152655}
      html body dialog.op-add[open]{display:flex;flex-direction:column}
      .op-add::backdrop{background:#00152688}
      .op-add header.op-head,.op-add footer.op-foot{position:static;display:grid;gap:8px;background:#fff;color:#142d43;padding:16px;flex:none;text-align:left}
      .op-add .op-head{grid-template-columns:minmax(0,1fr) auto;align-items:start;border-bottom:1px solid #dbe6ef}
      .op-add h2,.op-add p{margin:0;color:inherit!important}
      .op-add h2{font-size:19px;line-height:1.4}
      .op-add .op-song{margin-top:5px;font-size:14px;overflow-wrap:anywhere;color:#405973!important}
      .op-add .op-scroll{flex:1 1 auto;padding:14px 16px;overflow:auto;overscroll-behavior:contain;min-height:0}
      .op-add fieldset{margin:0;padding:0;border:0;min-width:0}
      .op-add legend{padding:0 0 8px;font-weight:700}
      .op-add .op-list{display:grid;grid-auto-rows:max-content;gap:7px}
      html body .op-add label.op-row{display:grid;grid-template-columns:22px minmax(0,1fr) auto;align-items:center;gap:10px;min-height:52px;padding:8px 11px;margin:0;box-sizing:border-box;border:1px solid #cbdbe8;border-radius:10px;background:var(--list-background,var(--list-color,#254b70));color:var(--list-ink,#fff);cursor:pointer}
      .op-add .op-row:has(:checked){outline:2px solid #0b62ac;outline-offset:1px}
      .op-add .op-row:has(:disabled){cursor:default}
      html body .op-add .op-row input{margin:0;width:20px;height:20px;min-height:0;accent-color:#0b62ac}
      .op-add .op-name{overflow-wrap:anywhere;font-weight:650}
      .op-add .op-row small{color:inherit}
      .op-add details{margin-top:12px}
      .op-add summary{cursor:pointer;font-weight:700;line-height:44px;color:#145588}
      .op-add .op-create{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end}
      .op-add .op-create label{display:grid;gap:4px}
      html body .op-add .op-create input{box-sizing:border-box;width:100%;min-height:44px;padding:8px;border:1px solid #8da7bb;background:#fff;color:#142d43;border-radius:8px;font-size:16px}
      html body .op-add button{box-sizing:border-box;width:auto;min-height:44px;height:auto;margin:0;padding:8px 12px;border:1px solid #0b62ac;border-radius:9px;background:#0b62ac;color:#fff;font:650 14px/1.3 system-ui}
      html body .op-add .op-close{background:#fff;color:#145588;border-color:#b8ccdc}
      html body .op-add button:disabled{background:#e4ebf1;border-color:#e4ebf1;color:#506477;opacity:1}
      .op-add .op-foot{border-top:1px solid #dbe6ef}
      .op-add .op-status{font-size:14px;color:#254b70!important}
      .op-add .op-status:empty{display:none}
      .op-add :focus-visible{outline:2px solid #0b62ac;outline-offset:2px}
    `;
    document.head.append(style);
    const view = document.createElement('dialog');
    view.className = 'op-add';
    view.setAttribute('aria-labelledby', 'op-add-title');
    view.innerHTML = `
      <header class="op-head">
        <div><h2 id="op-add-title">プレイリストに追加</h2><p class="op-song"></p></div>
        <button type="button" class="op-close" autofocus>閉じる</button>
      </header>
      <div class="op-scroll">
        <fieldset><legend>追加先を選択</legend><div class="op-list"></div></fieldset>
        <details><summary>＋ 新しいプレイリスト</summary>
          <form class="op-create">
            <label>プレイリスト名<input name="listName" required></label>
            <button type="submit">作成して追加</button>
          </form>
        </details>
      </div>
      <footer class="op-foot">
        <p class="op-status" role="status"></p>
        <button type="button" class="op-save" disabled>選んだリストに追加</button>
      </footer>
    `;
    view.querySelector('.op-close').onclick = () => view.close();
    document.body.append(view);
    return view;
  }

  function promptAdd(songs) {
    if (!songs.length) return;
    dialog ||= makeDialog();
    if (dialog.open) return;
    const listElement = dialog.querySelector('.op-list');
    const save = dialog.querySelector('.op-save');
    const status = dialog.querySelector('.op-status');
    const form = dialog.querySelector('.op-create');
    const details = dialog.querySelector('details');
    const checks = () => [...listElement.querySelectorAll('input:checked:not(:disabled)')];

    function updateCount() {
      const count = checks().length;
      save.disabled = count === 0;
      save.textContent = count ? count + '件のプレイリストに追加' : '選んだリストに追加';
    }

    function render() {
      const lists = read();
      listElement.replaceChildren();
      if (!lists.length) listElement.textContent = 'プレイリストがまだありません。';
      for (const list of lists) {
        const label = document.createElement('label');
        label.className = 'op-row';
        applyColor(label, list.color);
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = list.id;
        const trackIds = new Set(list.songs.map(id));
        checkbox.checked = checkbox.disabled = songs.every(song => trackIds.has(id(song)));
        checkbox.onchange = updateCount;
        const name = document.createElement('span');
        name.className = 'op-name';
        name.textContent = list.name;
        const count = document.createElement('small');
        count.textContent = checkbox.disabled ? '追加済み' : list.songs.length + '曲';
        label.append(checkbox, name, count);
        listElement.append(label);
      }
      updateCount();
    }

    dialog.querySelector('.op-song').textContent = songs.length === 1 ?
      (songs[0].player_name ?? songs[0].name) : songs.length + '曲を追加';
    save.onclick = () => {
      const selected = new Set(checks().map(checkbox => checkbox.value));
      if (!selected.size) return;
      const lists = read();
      const targets = lists.filter(list => selected.has(String(list.id)));
      try {
        for (const list of targets) songs.forEach(song => add(list, song));
        if (targets.length) write(lists);
        render();
        status.textContent = targets.length ? targets.length + '件のプレイリストに追加しました。' :
          '選んだプレイリストが見つかりませんでした。';
        dialog.querySelector('.op-close').focus();
      } catch { status.textContent = '保存できませんでした。'; }
    };
    form.onsubmit = event => {
      event.preventDefault();
      const name = form.elements.listName.value.trim();
      if (!name) {
        status.textContent = 'プレイリスト名を入力してください。';
        return;
      }
      try {
        const selected = new Set(checks().map(checkbox => checkbox.value));
        create(name, songs);
        form.reset();
        render();
        for (const checkbox of listElement.querySelectorAll('input:not(:disabled)')) {
          checkbox.checked = selected.has(checkbox.value);
        }
        updateCount();
        status.textContent = '「' + name + '」を作成し、追加しました。';
        details.open = false;
        details.querySelector('summary').focus();
      } catch { status.textContent = '保存できませんでした。'; }
    };

    status.textContent = '';
    form.reset();
    render();
    details.open = !read().length;
    dialog.showModal();
    dialog.querySelector('.op-scroll').scrollTop = 0;
  }

  function button(song) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = '＋リスト';
    control.onclick = () => promptAdd([song]);
    return control;
  }

  window.OuenkaPlaylists = {read, write, id, clean, create, add, promptAdd, button, applyColor};
})();
