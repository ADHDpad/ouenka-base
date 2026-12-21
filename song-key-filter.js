(() => {
  'use strict';
  // Registered musical keys, independent of temporary playback transposition.
  const roots = ['C','C♯','D♭','D','D♯','E♭','E','E♯','F♭','F','F♯','G♭','G','G♯','A♭','A','A♯','B♭','B','B♯','C♭'];
  function keyOf(song) {
    const raw=String(song.musical_key ?? song.musicalKey ?? '').normalize('NFKC').trim();
    if (!raw) return '未登録';
    if (/^(unknown|未確定)$/i.test(raw)) return '未確定';
    const match=/^([A-Ga-g])([#♯b♭]?)(?:\s*(major|minor|maj|min|m|長調|短調))?$/i.exec(raw);
    if (!match) return '未確定';
    const root=match[1].toUpperCase()+match[2].replace('#','♯').replace(/b/i,'♭');
    const mode=match[3]||'major';
    return root+(/^(minor|min|m|短調)$/i.test(mode)?' minor':' major');
  }
  // Display notation only; stored key strings remain unchanged.
  function label(key) {
    if(key==='未登録'||key==='未確定')return key;
    return keyOf({musical_key:key}).replace(/ major$/,'').replace(/ minor$/,'m');
  }
  const ordered=[...roots.map(r=>r+' major'),...roots.map(r=>r+' minor'),'未確定','未登録'];
  function options(songs) {
    const found=new Set(songs.map(keyOf));
    return ordered.filter(key=>found.has(key));
  }
  function matches(song,key) {return !key||keyOf(song)===key}
  window.OuenkaKeyFilter={keyOf,label,options,matches};
})();
