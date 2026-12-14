(() => {
  'use strict';
  const keys = [
    'ouenkaPlaylistsV1','ouenkaSongbookV1','ouenkaTitlebarV1','ouenkaSiteThemeV1',
    'ouenka_team_palettes_v1','ouenka_team_gradient_widths_v1','ouenkaNakajimaMode',
    'ouenkaBaseSavedMedleysV1','ouenkaBaseSavedLineupsV1','ouenkaToolbar20261215:1-9',
    'ouenkaToolbar20261215:medley','ouenkaThemeFavoritesV1','ouenkaThemeRandomSourceV1','ouenkaBaseTeamOrderV1'
  ];
  const api = 'https://ouenka-base-data.ninzin5600.workers.dev/preferences-sync';
  const ledger = 'ouenkaPreferencesSyncSnapshotV1';
  let busy = false;
  async function sync() {
    const id = window.OuenkaFavoriteSync?.id();
    if (!id || busy || document.hidden) return;
    busy = true;
    try {
      const saved = JSON.parse(localStorage.getItem(ledger) || 'null');
      const baseline = saved?.id === id ? saved.values : {};
      const local = Object.fromEntries(keys.map(key => [key,localStorage.getItem(key)]));
      const patch = Object.fromEntries(keys.filter(key => Object.hasOwn(baseline,key)
        ? local[key] !== baseline[key] : local[key] !== null).map(key => [key,local[key]]));
      const response = await fetch(api,{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+id},
        signal:AbortSignal.timeout(15000),body:JSON.stringify({patch,seed:saved?.id!==id})
      });
      if (!response.ok || window.OuenkaFavoriteSync.id() !== id) return;
      const {values} = await response.json();
      if (window.OuenkaFavoriteSync.id() !== id) return;
      for (const key of keys) {
        const remote = values[key] ?? null;
        baseline[key] = remote;
        if (localStorage.getItem(key) !== local[key] || remote === local[key]) continue;
        if (remote === null) localStorage.removeItem(key); else localStorage.setItem(key,remote);
        window.dispatchEvent(new StorageEvent('storage',{key,oldValue:local[key],newValue:remote,storageArea:localStorage}));
      }
      localStorage.setItem(ledger,JSON.stringify({id,values:baseline}));
    } catch { /* Retry on the next tick or when connectivity returns. */ }
    finally { busy = false; }
  }
  window.OuenkaPreferencesSync = {sync};
  for (const name of ['online','pageshow','ouenka-favorite-sync-status']) window.addEventListener(name,sync);
  document.addEventListener('visibilitychange',sync);
  setInterval(sync,12000);
})();
