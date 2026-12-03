(() => {
  const api = 'https://ouenka-base-data.ninzin5600.workers.dev';
  const storageKey = 'ouenkaCreatorSession';
  let session;
  try {
    session = JSON.parse(sessionStorage.getItem(storageKey));
  } catch {}

  function unlocked() {
    return Boolean(session?.token && session.expiresAt > Date.now());
  }

  async function login(password) {
    const response = await fetch(api + '/lyric-review/auth', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({password})
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.token) {
      throw new Error(data?.error || '作成者認証に失敗しました。');
    }
    session = {token: data.token, expiresAt: data.expiresAt};
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(session));
    } catch {}
  }

  async function authenticatedFetch(url, options) {
    if (new URL(url).origin !== api) throw new Error('作成者認証の送信先が無効です。');
    const headers = new Headers(options?.headers);
    if (unlocked()) headers.set('Authorization', 'Bearer ' + session.token);
    const response = await fetch(url, {...options, headers});
    if (response.status === 401) {
      session = null;
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
    }
    return response;
  }

  window.OuenkaCreatorPassword = {unlocked, login, fetch: authenticatedFetch};
})();
