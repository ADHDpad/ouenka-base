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
  render();
})();
