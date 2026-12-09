(() => {
  'use strict';

  const ppq = 960;
  const bar = ppq * 4;
  const parts = [
    {label: 'メロディー', name: 'Melody'},
    {label: 'コード進行', name: 'Chords'},
    {label: 'ベース', name: 'Bass'}
  ];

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

  window.OuenkaGarageBandMidi = {readMelody};
})();
