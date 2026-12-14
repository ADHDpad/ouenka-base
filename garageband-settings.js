async function organizeGarageBand(file) {
  const zip = await JSZip.loadAsync(await file.arrayBuffer(), {checkCRC32:true});
  const entries = Object.values(zip.files).filter(entry =>
    !entry.dir && !entry.name.startsWith('__MACOSX/'));
  const key = name => name.normalize('NFC').toLowerCase();
  const lookup = new Map();
  for (const entry of entries) {
    const id = key(entry.name);
    if (lookup.has(id)) throw new Error('duplicate');
    lookup.set(id, entry);
  }
  const lines = [];
  let added = 0;
  for (const project of entries) {
    const match = /^(.*\/)?([^/]+)\.band\/projectData$/i.exec(project.name);
    if (!match) continue;
    const [, folder = '', song] = match;
    const target = folder + '☆m4a/' + song + '.m4a';
    const source = lookup.get(key(project.name.replace(/projectData$/i, '') + 'Output/' + song + '.m4a'));
    let audio = lookup.get(key(target));
    let status = '保存済み';
    if (!audio && source) {
      const bytes = await source.async('uint8array');
      if (bytes.length) {
        zip.file(target, bytes, {date:source.date});
        audio = source;
        status = '追加';
        added++;
      }
    }
    if (!audio) status = '同名の音源なし';
    else {
      if (audio.date < project.date) status += '・編集日時より古い音源';
      if (audio !== source && source) {
        const saved = await audio.async('uint8array');
        const exported = await source.async('uint8array');
        if (saved.length !== exported.length || saved.some((v,i) => v !== exported[i]))
          status += '・別の音源あり（既存を保持）';
      }
    }
    lines.push(folder + song + '　' + status);
  }
  const blob = added ? await zip.generateAsync({type:'blob', platform:'UNIX', compression:'DEFLATE'}) : null;
  return {lines, added, blob};
}

function garageBandSection() {
  const card = document.createElement('section');
  card.id = 'garageBandSettings';
  card.className = 'card';
  card.innerHTML = `<h2>GarageBand音源整理</h2>
    <p>選手のZIPを選ぶと、各プロジェクトの書き出し済みM4Aを同じ名前で「☆m4a」に集めます。既存の音源は保持します。</p>
    <p>未書き出しの曲や編集後の音源は、GarageBandの「共有」→「曲」で書き出してください。</p>
    <label>選手のZIPを選択<input type="file" accept=".zip,application/zip" style="display:block;max-width:100%;margin:12px 0"></label>
    <p role="status"></p><ul style="overflow-wrap:anywhere;line-height:1.8;padding-left:1.4em"></ul>
    <a class="settings-data-link" style="display:none">整理済みZIPを保存 ↓</a>`;
  const input = card.querySelector('input');
  const status = card.querySelector('[role=status]');
  const list = card.querySelector('ul');
  const download = card.querySelector('a');
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    input.disabled = true;
    list.replaceChildren();
    if (download.href) URL.revokeObjectURL(download.href);
    download.style.display = 'none';
    status.textContent = 'ZIPを確認中…';
    try {
      if (!window.JSZip) {
        await new Promise((resolve,reject) => {
          const script = document.createElement('script');
          script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
          script.onload = resolve;
          script.onerror = reject;
          document.head.append(script);
        });
      }
      const {lines,added,blob} = await organizeGarageBand(file);
      status.textContent = lines.length ? lines.length + '件を確認しました。追加 ' + added + '件' : 'GarageBandのプロジェクトが見つかりません。';
      for (const line of lines) {
        const row = document.createElement('li');
        row.textContent = line;
        list.append(row);
      }
      if (blob) {
        download.href = URL.createObjectURL(blob);
        download.download = file.name.replace(/\.zip$/i,'') + '_m4a.zip';
        download.style.display = 'block';
      }
    } catch (error) {
      status.textContent = !window.JSZip ? '通信状況を確認して再度選択してください。' :
        error.message === 'duplicate' ? '同じ名前のファイルが複数あります。名前を確認してください。' : 'ZIPを読み込めません。ファイルの破損や空き容量を確認してください。';
    } finally {
      input.disabled = false;
      input.value = '';
    }
  };
  return card;
}
