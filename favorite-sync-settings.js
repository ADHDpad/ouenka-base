(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const api = window.OuenkaFavoriteSync;
  const input = $('favoriteSyncInput');
  const output = $('favoriteSyncId');
  const status = $('favoriteSyncStatus');
  const create = $('favoriteSyncCreate');
  const join = $('favoriteSyncJoin');

  function render() {
    const id = api.id();
    $('favoriteSyncConnect').hidden = !!id;
    $('favoriteSyncConnected').hidden = !id;
    output.value = id;
    status.textContent = api.status() || (id ? '接続済み' : '');
  }

  async function connect(value) {
    create.disabled = join.disabled = true;
    status.textContent = '接続しています…';
    try {
      await api.connect(value);
      input.value = '';
    } catch (error) {
      status.textContent = error instanceof TypeError ? '同期サーバーに接続できませんでした。' : error.message;
    } finally {
      create.disabled = join.disabled = false;
    }
  }

  create.onclick = () => connect();
  join.onclick = () => connect(input.value);
  $('favoriteSyncCopy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(output.value);
      status.textContent = '共有IDをコピーしました。';
    } catch {
      output.focus();
      output.select();
      status.textContent = '選択した共有IDをコピーしてください。';
    }
  };
  $('favoriteSyncRefresh').onclick = () => {api.sync();window.OuenkaPreferencesSync?.sync()};
  $('favoriteSyncDisconnect').onclick = () => {
    if (confirm('この端末の同期を解除しますか？端末に保存済みのデータは残ります。')) api.disconnect();
  };
  window.addEventListener('ouenka-favorite-sync-status', render);
  $('favoriteSyncSettings').addEventListener('settings-open', render);
  const prefs=window.OuenkaPreferencesSync;
  if(prefs){const field=document.createElement('fieldset');field.style.cssText='margin:16px 0;border:1px solid #ccd8e2;border-radius:10px;padding:12px';const legend=document.createElement('legend');legend.textContent='同期する項目（この端末）';field.append(legend);for(const [group,keys] of Object.entries(prefs.groups)){const label=document.createElement('label');label.style.cssText='display:flex;align-items:center;gap:10px;margin:8px 0';const check=document.createElement('input');check.type='checkbox';check.style.cssText='width:20px;height:20px;flex:none';check.checked=keys.every(prefs.enabled);check.onchange=()=>prefs.setEnabled(group,check.checked);label.append(check,document.createTextNode(group));field.append(label)}$('favoriteSyncRefresh').before(field)}
  render();
})();
