(() => {
  'use strict';
  const keys = [
    'ouenkaPlaylistsV1','ouenkaSongbookV1','ouenkaTitlebarV1','ouenkaSiteThemeV1',
    'ouenka_team_palettes_v1','ouenka_team_gradient_widths_v1','ouenkaNakajimaMode',
    'ouenkaBaseSavedMedleysV1','ouenkaBaseSavedLineupsV1','ouenkaToolbar20261215:1-9',
    'ouenkaToolbar20261215:medley','ouenkaThemeFavoritesV1','ouenkaThemeRandomSourceV1','ouenkaBaseTeamOrderV1'
  ];
  const selectionKey='ouenkaSyncSelectionV1';
  const groups={'プレイリスト':['ouenkaPlaylistsV1'],'図鑑':['ouenkaSongbookV1'],'メニュー配置':['ouenkaTitlebarV1','ouenkaToolbar20261215:1-9','ouenkaToolbar20261215:medley'],'サイト配色':['ouenkaSiteThemeV1','ouenkaThemeFavoritesV1','ouenkaThemeRandomSourceV1'],'球団カラー':['ouenka_team_palettes_v1','ouenka_team_gradient_widths_v1'],'球団表示順':['ouenkaBaseTeamOrderV1'],'中島大輔モード':['ouenkaNakajimaMode'],'保存したメドレー・1-9':['ouenkaBaseSavedMedleysV1','ouenkaBaseSavedLineupsV1']};
  function enabled(key){try{return JSON.parse(localStorage.getItem(selectionKey)||'{}')[key]!==false}catch{return true}}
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
      const selected=keys.filter(enabled);
      const local = Object.fromEntries(selected.map(key => [key,localStorage.getItem(key)]));
      const patch = Object.fromEntries(selected.filter(key => Object.hasOwn(baseline,key)
        ? local[key] !== baseline[key] : local[key] !== null).map(key => [key,local[key]]));
      const response = await fetch(api,{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+id},
        signal:AbortSignal.timeout(15000),body:JSON.stringify({patch,seed:saved?.id!==id})
      });
      if (!response.ok || window.OuenkaFavoriteSync.id() !== id) return;
      const {values} = await response.json();
      if (window.OuenkaFavoriteSync.id() !== id) return;
      for (const key of selected) {
        if(!enabled(key))continue;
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
  window.OuenkaPreferencesSync = {sync,groups,enabled,setEnabled(group,value){const selection=JSON.parse(localStorage.getItem(selectionKey)||'{}');for(const key of groups[group]||[])selection[key]=value;localStorage.setItem(selectionKey,JSON.stringify(selection));sync();}};
  for (const name of ['online','pageshow','ouenka-favorite-sync-status']) window.addEventListener(name,sync);
  document.addEventListener('visibilitychange',sync);
  setInterval(sync,12000);
})();
