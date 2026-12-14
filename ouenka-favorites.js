(()=>{'use strict';const KEY='ouenkaFavoritesV1';
function songKey(s){const name=String(s.player_name??s.name??'').normalize('NFKC').trim(),no=String(s.production_number??s.productionNumber??'');return name+'#'+no}
function list(){try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a:[]}catch{return []}}
function readingOf(s){return String(s.reading||s.furigana||s.kana||s.よみがな||s.ふりがな||'').trim()}
function updateReadings(catalog){const byKey=new Map(catalog.map(s=>[songKey(s),s]));let changed=false;const items=list().map(s=>{const source=byKey.get(songKey(s));if(!source||(s.id!=null&&source.id!=null&&String(s.id)!==String(source.id)))return s;const reading=readingOf(source)||s.reading,lyrics=source.lyrics||source.lyric||s.lyrics||'';if(reading!==s.reading||lyrics!==s.lyrics){changed=true;return {...s,reading,lyrics}}return s});if(changed){localStorage.setItem(KEY,JSON.stringify(items));window.dispatchEvent(new Event('ouenka-favorites-change'))}return changed}
function mergeShared(items){const existing=list(),keys=new Set(existing.map(songKey));let added=0;for(const song of items){const name=String(song.name||'').trim(),productionNumber=String(song.productionNumber||'').trim();if(!name||!/^\d{1,10}$/.test(productionNumber))throw Error('共有データの形式を確認できません。');if(keys.has(songKey(song)))continue;window.OuenkaStats?.favorite(song,true);existing.push({name,productionNumber,team:String(song.team||''),reading:readingOf(song),lyrics:'',id:null,uniformNumber:'',audio:'',accompaniment:'',garageBand:'',savedAt:new Date().toISOString()});keys.add(songKey(song));added++}if(added){localStorage.setItem(KEY,JSON.stringify(existing));window.dispatchEvent(new Event('ouenka-favorites-change'))}return added}
function has(s){const k=songKey(window.OuenkaStats?.currentSong(s)||s);return list().some(x=>songKey(x)===k)}
function toggle(s){s=window.OuenkaStats?.currentSong(s)||s;const name=String(s.player_name??s.name??'').trim(),productionNumber=String(s.production_number??s.productionNumber??'');if(!name||!productionNumber)throw Error('曲の登録情報を取得できませんでした。');let a=list();const active=!has(s);a=a.filter(x=>songKey(x)!==songKey(s));if(active)a.push({name,productionNumber,team:s.team||'',reading:readingOf(s),lyrics:s.lyrics||'',player_type:s.player_type??s.playerType??s.active??s.isActive??null,id:s.id??null,uniformNumber:s.uniform_number??s.uniformNumber??'',audio:s.audio||s.audioUrl||'',accompaniment:s.accompaniment||s.accompanimentUrl||'',garageBand:s.garageBand||'',savedAt:new Date().toISOString()});localStorage.setItem(KEY,JSON.stringify(a));window.OuenkaStats?.favorite(s,active);window.dispatchEvent(new Event('ouenka-favorites-change'));return active}
function button(s){const b=document.createElement('button');b.type='button';b.className='favorite-star';const update=()=>{const active=has(s);b.textContent=active?'★':'☆';b.setAttribute('aria-label',(active?'お気に入りから削除：':'お気に入りに追加：')+(s.player_name??s.name));b.setAttribute('aria-pressed',String(active))};update();b.onclick=e=>{e.stopPropagation();try{toggle(s);update()}catch(error){alert('お気に入りを保存できませんでした。'+error.message)}};return b}
function refresh(){document.querySelectorAll('.favorite-star').forEach(b=>{const event=new Event('ouenka-favorite-refresh');b.dispatchEvent(event)})}
const style=document.createElement('style');style.textContent='.favorite-star{flex:0 0 auto!important;width:40px!important;min-width:40px!important;min-height:40px;border:1px solid #c7d7e6!important;border-radius:8px!important;background:#fff9dc!important;color:#ad7600!important;font:700 24px system-ui!important;cursor:pointer;display:inline-flex!important;align-items:center;justify-content:center;padding:2px!important}.favorite-star[aria-pressed=true]{background:#ffe99b!important}.song-row .favorite-star{position:absolute;right:8px;top:8px}.search-candidate{position:relative;padding-right:55px!important}.search-candidate .favorite-star{position:absolute;right:8px;top:8px}.song-row{position:relative}.song-row .name{padding-right:45px}';document.head.append(style);
const originalButton=button;window.OuenkaFavorites={list,has,toggle,key:songKey,updateReadings,mergeShared,button(s){const b=originalButton(s);const sync=()=>{if(!b.isConnected)return;const active=has(s);b.textContent=active?'★':'☆';b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',(active?'お気に入りから削除：':'お気に入りに追加：')+(s.player_name??s.name))};b.addEventListener('ouenka-favorite-refresh',sync);return b}};
window.addEventListener('ouenka-favorites-change',refresh);window.addEventListener('storage',e=>{if(e.key===KEY){refresh();window.dispatchEvent(new Event('ouenka-favorites-change'))}});
})();

(() => {
  'use strict';
  const FAVORITES = 'ouenkaFavoritesV1';
  const SETTINGS = 'ouenkaFavoriteSyncV1';
  const API = 'https://ouenka-base-data.ninzin5600.workers.dev/favorites/sync';
  const favorites = window.OuenkaFavorites;
  const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  let busy = false;
  let applying = false;
  let timer;
  let status = '';

  function load() {
    try { return JSON.parse(localStorage.getItem(SETTINGS)); } catch { return null; }
  }

  function save(state) {
    localStorage.setItem(SETTINGS, JSON.stringify(state));
  }

  function publish(message) {
    status = message;
    window.dispatchEvent(new Event('ouenka-favorite-sync-status'));
  }

  function compact(song) {
    const id = Number(song.id);
    return {
      name: String(song.name ?? song.player_name ?? '').trim(),
      productionNumber: String(song.productionNumber ?? song.production_number ?? ''),
      team: String(song.team || ''),
      reading: String(song.reading || ''),
      id: Number.isSafeInteger(id) && id > 0 ? id : null
    };
  }

  function localSongs() {
    const songs = favorites.list().map(compact).filter(song => song.name && /^\d{1,10}$/.test(song.productionNumber));
    return new Map(songs.map(song => [favorites.key(song), song]));
  }

  function capture(state) {
    const current = localSongs();
    const previous = new Set(state.keys);
    const pending = new Map(state.pending.map(op => [op.key, op]));
    for (const [key, song] of current) {
      if (!previous.has(key)) pending.set(key, {key, song});
    }
    for (const key of previous) {
      if (!current.has(key)) pending.set(key, {key, song:null});
    }
    state.keys = [...current.keys()];
    state.pending = [...pending.values()];
  }

  async function request(id, body) {
    const response = await fetch(API, {
      method:'POST',
      headers:{'Content-Type':'application/json', Authorization:'Bearer ' + id},
      body:JSON.stringify(body),
      cache:'no-store',
      signal:AbortSignal.timeout(12000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !Array.isArray(data.songs)) {
      throw Error(data.error || '同期サーバーに接続できませんでした。');
    }
    return data.songs;
  }

  function apply(state, remote) {
    const desired = new Map(remote.map(song => [favorites.key(song), song]));
    for (const {key, song} of state.pending) {
      if (song) desired.set(key, song);
      else desired.delete(key);
    }
    const existing = new Map(favorites.list().map(song => [favorites.key(song), song]));
    const songs = [...desired].map(([key, song]) => existing.get(key) || {...song, savedAt:new Date().toISOString()});
    applying = true;
    try {
      const current = localStorage.getItem(FAVORITES) || '[]';
      const next = JSON.stringify(songs);
      if (current !== next) localStorage.setItem(FAVORITES, next);
      state.keys = [...desired.keys()];
      save(state);
      if (current !== next) window.dispatchEvent(new Event('ouenka-favorites-change'));
    } finally {
      applying = false;
    }
  }

  function schedule(delay = 250) {
    clearTimeout(timer);
    timer = setTimeout(sync, delay);
  }

  async function syncNow() {
    const state = load();
    if (!state) return;
    capture(state);
    if (!state.flight && state.pending.length) {
      state.flight = {sequence:++state.sequence, operations:state.pending.splice(0, 200)};
    }
    save(state);
    const flight = state.flight;
    try {
      const remote = await request(state.id, flight
        ? {action:'update', device:state.device, ...flight}
        : {action:'read'});
      const latest = load();
      if (latest?.device !== state.device) return;
      capture(latest);
      latest.flight = null;
      apply(latest, remote);
      publish('同期済み ' + new Date().toLocaleTimeString('ja-JP', {hour:'2-digit', minute:'2-digit'}));
      if (latest.pending.length) schedule(0);
    } catch (error) {
      if (load()?.device === state.device) {
        publish((navigator.onLine ? (error instanceof TypeError ? '通信に失敗しました。' : error.message) : 'オフラインです。') +
          ' 接続でき次第、同期します。');
      }
    }
  }

  async function sync() {
    if (busy || !load() || document.hidden) return;
    busy = true;
    try {
      if (navigator.locks) {
        await navigator.locks.request('ouenka-favorite-sync', {ifAvailable:true}, lock => lock && syncNow());
      } else {
        await syncNow();
      }
    } finally {
      busy = false;
    }
  }

  async function connect(value) {
    if (load()) throw Error('この端末は接続済みです。');
    const create = value === undefined;
    const id = create ? token() : value.trim().toLowerCase().replace(/-/g, '');
    if (!/^[a-f0-9]{32}$/.test(id)) throw Error('共有IDを確認してください。');
    await request(id, {action:create ? 'create' : 'read'});
    if (load()) throw Error('この端末は接続済みです。');
    const songs = localSongs();
    save({
      id, device:token(), sequence:0, flight:null, keys:[...songs.keys()],
      pending:[...songs].map(([key, song]) => ({key, song, seed:true}))
    });
    publish('接続しました。お気に入りを同期しています。');
    schedule(0);
  }

  window.OuenkaFavoriteSync = {
    id:() => load()?.id || '',
    status:() => status,
    connect,
    sync,
    disconnect() {
      localStorage.removeItem(SETTINGS);
      publish('この端末の接続を解除しました。');
    }
  };
  window.addEventListener('ouenka-favorites-change', () => {
    const state = load();
    if (!state || applying) return;
    capture(state);
    save(state);
    if (state.pending.length) schedule();
  });
  window.addEventListener('storage', event => {
    if (event.key === SETTINGS) window.dispatchEvent(new Event('ouenka-favorite-sync-status'));
  });
  window.addEventListener('online', sync);
  window.addEventListener('pageshow', sync);
  document.addEventListener('visibilitychange', sync);
  setInterval(sync, 12000);
  schedule(0);
})();
