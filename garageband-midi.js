(() => {
  'use strict';

  const ppq = 960;
  const bar = ppq * 4;
  const parts = [
    {label: 'メロディー', name: 'Melody'},
    {label: 'コード進行', name: 'Chords'},
    {label: 'ベース', name: 'Bass'}
  ];
  const encoder = new TextEncoder();

  function xml(text) {
    const document = new DOMParser().parseFromString(text, 'application/xml');
    if (document.querySelector('parsererror') || document.documentElement.tagName !== 'plist') {
      throw Error('GarageBandのプロジェクト形式に対応していません。');
    }
    return document;
  }

  function plistValue(parent, key) {
    return Array.from(parent.children).find(node => node.tagName === 'key' && node.textContent === key)?.nextElementSibling;
  }

  function readProject(source) {
    const root = xml(source).documentElement.firstElementChild;
    const objects = plistValue(root, '$objects')?.children;
    const model = Array.from(objects || []).find(node => plistValue(node, 'DfLogicModelLogicSong'));
    const songReference = model && plistValue(model, 'DfLogicModelLogicSong');
    const reference = Number(songReference && plistValue(songReference, 'CF$UID')?.textContent);
    const encoded = objects?.[reference] && plistValue(objects[reference], 'NS.data')?.textContent;
    if (!encoded) throw Error('GarageBandのトラックを読み込めませんでした。');
    const raw = atob(encoded.replace(/\s/g, ''));
    return Uint8Array.from(raw, char => char.charCodeAt(0));
  }

  function extractParts(bytes, endTick) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const uint = offset => view.getUint32(offset, true);
    const result = parts.map(() => []);
    const regions = [];
    // GarageBand iOS stores the arrangement and the shared MIDI source separately.
    for (let offset = 0; offset + 54 <= bytes.length; offset++) {
      if (uint(offset) === 0x4d536571) regions.push(offset); // qeSM
    }
    regions.forEach((offset, index) => {
      const next = regions[index + 1] ?? bytes.length;
      const nameLength = view.getUint16(offset + 52, true);
      const header = offset + 54 + nameLength + nameLength % 2;
      if (header + 228 > next || bytes[offset + 4] !== 5) return;
      const part = -view.getInt16(header + 212, true) - 1;
      if (part < 0 || part >= parts.length) return;
      const position = uint(header + 224);
      const length = uint(header + 60);
      if (!length || position >= endTick) return;
      let eventBlock = header + 228;
      while (eventBlock + 36 <= next && uint(eventBlock) !== 0x45765371) eventBlock++; // qSvE
      if (eventBlock + 36 > next || uint(eventBlock + 10) !== uint(offset + 10)) return;

      // Source event timestamps are based at bar 11. The region may use only a slice of that source.
      const sourceStart = 10 * bar + uint(header + 4);
      const clipEnd = Math.min(endTick, position + length + (length % 120 === 119 ? 1 : 0));
      const eventsEnd = Math.min(next, eventBlock + 28 + uint(eventBlock + 28));
      for (let event = eventBlock + 36; event + 32 <= eventsEnd; event++) {
        if ((bytes[event] & 0xf0) !== 0x90 ||
            (bytes[event + 1] !== 0 && bytes[event + 1] !== 0x40) ||
            view.getUint16(event + 13, true) !== 0 || bytes[event + 15] !== 1 ||
            uint(event + 23) !== 0x89 || bytes[event + 27] !== 0) continue;
        const pitch = bytes[event + 12], velocity = bytes[event + 11];
        if (pitch > 127 || velocity < 1 || velocity > 127) continue;
        const fraction = view.getUint16(event + 2, true) / 65536;
        const start = Math.round(position + uint(event + 4) - sourceStart + fraction);
        const end = Math.min(clipEnd, start + uint(event + 28));
        const clippedStart = Math.max(position, start);
        if (end > clippedStart) result[part].push({pitch, velocity, start:clippedStart, end});
        event += 31;
      }
    });
    return result.map(notes => notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch));
  }

  async function readTracks(data, endTick) {
    const zip = await window.JSZip.loadAsync(data);
    const entry = Object.values(zip.files).find(file => !file.dir &&
      /(?:^|\/)[^/]+\.band\/projectData$/.test(file.name) && !file.name.startsWith('__MACOSX/'));
    if (!entry) throw Error('ZIP内にGarageBandの.bandファイルがありません。');
    return extractParts(readProject(await entry.async('string')), endTick);
  }

  function measureAudio(url) {
    return new Promise((resolve, reject) => {
      const audio = document.createElement('audio');
      const finish = error => {
        clearTimeout(timeout);
        audio.onloadedmetadata = audio.onerror = null;
        const duration = audio.duration;
        audio.removeAttribute('src');
        audio.load();
        if (error || !Number.isFinite(duration) || duration <= 0) reject(Error('登録音源の長さを確認できませんでした。'));
        else resolve(duration);
      };
      const timeout = setTimeout(() => finish(true), 12000);
      audio.onloadedmetadata = () => finish(false);
      audio.onerror = () => finish(true);
      audio.preload = 'metadata';
      audio.src = url;
    });
  }

  async function loadSong(song) {
    const core = window.OuenkaMedleyCore;
    const urls = core.registeredAudioUrls(song);
    const zipUrl = urls.garageBandUrl;
    const [data, duration] = await Promise.all([
      fetch(zipUrl, {signal: AbortSignal.timeout(20000)}).then(response => {
        if (!response.ok) throw Error('登録済みのGarageBand ZIPを取得できませんでした。');
        return response.arrayBuffer();
      }),
      measureAudio(urls.melodyUrl).catch(() => measureAudio(urls.accompanimentUrl))
    ]);
    const secondsPerTick = 60 / (core.tempo(song) * ppq);
    const join = Math.round(core.getSongJoinOffsetSec({...song, bodyDurationSec: duration}) / secondsPerTick);
    const tracks = await readTracks(data, join + bar);
    if (!tracks[0].length) throw Error('最初のトラックから主旋律を取り出せませんでした。');
    return {tracks, join, secondsPerTick, tempo: core.tempo(song), name: song.name};
  }

  function joinSongs(songs) {
    const tracks = parts.map(() => []);
    const tempoChanges = [];
    let origin = 0;
    let previousEnd = 0;
    let previousTempo = 0;
    let previousTickLength = 0;
    songs.forEach(({tracks: source, join, secondsPerTick, tempo}, index) => {
      const first = Math.min(...source.filter(notes => notes.length).map(notes => notes[0].start));
      if (!index) origin = -Math.min(first, bar) * secondsPerTick;
      if (tempo !== previousTempo) {
        if (index) origin = previousEnd + bar / 2 * previousTickLength - first * secondsPerTick;
        tempoChanges.push({time: Math.max(0, origin + first * secondsPerTick), tempo});
      }
      source.forEach((notes, part) => {
        if (!notes.length) return;
        const splice = Math.max(0, origin + notes[0].start * secondsPerTick);
        const target = tracks[part];
        if (tempo === previousTempo) {
          for (let i = target.length - 1; i >= 0; i--) {
            if (target[i].start >= splice) target.splice(i, 1);
            else target[i].end = Math.min(target[i].end, splice);
          }
        }
        const lastByPitch = new Map();
        notes.forEach(({pitch, velocity, start, end}) => {
          start = Math.max(0, origin + start * secondsPerTick);
          end = origin + end * secondsPerTick;
          if (end <= start) return;
          const last = lastByPitch.get(pitch);
          if (last && last.end > start) last.end = start;
          const note = {pitch, velocity, start, end};
          target.push(note);
          lastByPitch.set(pitch, note);
        });
      });
      previousEnd = origin + Math.max(...source.map(notes => notes.reduce((end, note) => Math.max(end, note.end), 0))) * secondsPerTick;
      previousTempo = tempo;
      previousTickLength = secondsPerTick;
      origin += join * secondsPerTick;
    });
    tempoChanges[0].time = 0;
    return {tracks, tempoChanges, duration: Math.max(previousEnd, origin + bar * previousTickLength)};
  }

  function vlq(value) {
    const bytes = [value & 127];
    while (value > 127) {
      value >>>= 7;
      bytes.unshift((value & 127) | 128);
    }
    return bytes;
  }

  function midi(timeline, indices) {
    const changes = timeline.tempoChanges.map(({time, tempo}) => ({time, us: Math.round(60000000 / tempo), tick: 0}));
    changes.forEach((change, index) => {
      if (index) change.tick = eventTick(change.time, changes[index - 1]);
    });
    function eventTick(time, change) {
      return change.tick + Math.round((time - change.time) * 1000000 * ppq / change.us);
    }
    function tickAt(time) {
      return eventTick(time, changes.findLast(change => change.time <= time) || changes[0]);
    }
    const tempoEvents = [{tick: 0, bytes: [255,88,4,4,2,24,8]},
      ...changes.map(({tick, us}) => ({tick, bytes: [255,81,3,us >>> 16,(us >>> 8) & 255,us & 255]}))];
    const noteTracks = indices.map((part, channel) => {
      const name = encoder.encode(parts[part].name);
      const events = timeline.tracks[part].flatMap(({pitch, velocity, start, end}) => {
        const on = tickAt(start), off = tickAt(end);
        if (off <= on) return [];
        return [{tick:on, bytes:[144+channel,pitch,velocity]}, {tick:off, bytes:[128+channel,pitch,0]}];
      });
      events.sort((a,b) => a.tick-b.tick || a.bytes[0]-b.bytes[0]);
      return [{tick:0, bytes:[255,3,name.length,...name]}, {tick:0, bytes:[192+channel,0]}, ...events];
    });
    const combined = indices.length > 1;
    const tracks = combined ? [tempoEvents, ...noteTracks] : [[...tempoEvents, ...noteTracks[0]].sort((a,b) => a.tick-b.tick)];
    const chunks = [Uint8Array.of(77,84,104,100,0,0,0,6,0,Number(combined),0,tracks.length,3,192)];
    tracks.forEach(events => {
      const bytes = [];
      let cursor = 0;
      events.forEach(event => {
        bytes.push(...vlq(event.tick - cursor), ...event.bytes);
        cursor = event.tick;
      });
      bytes.push(...vlq(Math.max(0, tickAt(timeline.duration) - cursor)),255,47,0);
      const header = Uint8Array.of(77,84,114,107,0,0,0,0);
      new DataView(header.buffer).setUint32(4, bytes.length);
      chunks.push(header, Uint8Array.from(bytes));
    });
    return new Blob(chunks, {type: 'audio/midi'});
  }

  async function create(songs, title, progress = () => {}) {
    if (!songs.length) throw Error('選手を1人以上選択してください。');
    if (!window.JSZip) throw Error('ZIP処理を読み込めませんでした。ページを更新してください。');
    const loading = new Map();
    const loaded = new Array(songs.length);
    let cursor = 0;
    let completed = 0;
    let stopped = false;
    async function worker() {
      while (!stopped && cursor < songs.length) {
        const index = cursor++;
        const song = songs[index];
        const key = JSON.stringify([song.name, song.productionNumber, song.garageband_filename, song.tempo]);
        try {
          if (!loading.has(key)) loading.set(key, loadSong(song));
          loaded[index] = await loading.get(key);
          if (!stopped) progress(++completed, songs.length);
        } catch (error) {
          stopped = true;
          throw Error(song.name + '：' + error.message, {cause:error});
        }
      }
    }
    await Promise.all(Array.from({length:Math.min(4, songs.length)}, worker));
    const timeline = joinSongs(loaded);
    const zip = new window.JSZip();
    const basename = title.trim().replace(/[\\/:*?"<>|]/g,'_').slice(0, 100) || 'メドレー';
    const files = [...parts.map(({label}, index) => ({label, indices:[index]})),
      {label:'3パート', indices:[0,1,2]}];
    for (const {label, indices} of files) {
      zip.file(basename + '_' + label + '.mid', await midi(timeline, indices).arrayBuffer());
    }
    const missing = loaded.flatMap(song => parts.slice(1).flatMap(({label}, i) =>
      song.tracks[i + 1].length ? [] : [song.name + 'の' + label]));
    return {blob: await zip.generateAsync({type:'blob', compression:'DEFLATE'}), name:basename + '_MIDI.zip', missing:[...new Set(missing)]};
  }

  function mount(readRows) {
    const button = document.getElementById('medleyMidiButton');
    const status = document.getElementById('medleyMidiStatus');
    const download = document.getElementById('medleyMidiDownload');
    const titleInput = document.getElementById('lineupTitle');
    const snapshot = () => readRows().filter(row => row.name).map(
      ({name,productionNumber,reuseName,reuseProductionNumber}) => ({name,productionNumber,reuseName,reuseProductionNumber})
    );
    let objectUrl;
    button.addEventListener('click', async () => {
      button.disabled = true;
      download.hidden = true;
      download.removeAttribute('href');
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      status.textContent = 'GarageBand ZIPを読み込み中…';
      try {
        const input = snapshot();
        if (!input.length) throw Error('選手を1人以上選択してください。');
        const incomplete = input.find(row => !row.productionNumber && !row.reuseProductionNumber);
        if (incomplete) throw Error(incomplete.name + 'の応援歌を選んでください。');
        const key = JSON.stringify(input);
        const originalTitle = titleInput.value;
        const title = originalTitle.trim() || input.map(row => row.name).join('_');
        const isCurrent = () => key === JSON.stringify(snapshot()) && originalTitle === titleInput.value;
        const songs = await window.OuenkaMedleyCore.resolveSongs(input, {reuseCatalog:true});
        const result = await create(songs, title, (done,total) => {
          if (!isCurrent()) throw Error('曲順や設定が変わりました。もう一度お試しください。');
          status.textContent = 'MIDIを抽出中… ' + done + ' / ' + total;
        });
        if (!isCurrent()) throw Error('曲順や設定が変わりました。もう一度お試しください。');
        objectUrl = URL.createObjectURL(result.blob);
        download.href = objectUrl;
        download.download = result.name;
        download.hidden = false;
        status.textContent = result.missing.length
          ? 'MIDIを作成しました。音符が見つからなかったパートは空欄です。' + result.missing.join('、')
          : 'メロディー・コード進行・ベースのMIDIを作成しました。';
      } catch (error) {
        status.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });
  }

  async function readMelody(song) {
    const {tracks}=await loadSong(song);
    const origin=tracks[0][0].start;
    const melody=[];
    for (const note of tracks[0]) {
      const time=Math.round((note.start-origin)/10);
      const last=melody.at(-1);
      if (last?.[1]===time) last[0]=Math.max(last[0],note.pitch);
      else melody.push([note.pitch,time]);
    }
    return melody.slice(0,256);
  }

  window.OuenkaGarageBandMidi = {mount, create, readMelody};
})();
