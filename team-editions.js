(() => {
  'use strict';
  const api = 'https://ouenka-base-data.ninzin5600.workers.dev';
  const params = new URLSearchParams(location.search);
  const kind = params.get('kind') === 'allstar' ? 'allstar' : 'japan';
  const admin = params.get('edit') === '1';
  const get = id => document.getElementById(id);
  const year = get('editionYear'), status = get('editionStatus'), form = get('editionForm');
  const list = get('editionSongs'), candidates = get('editionCandidates'), search = get('editionSearch');
  let catalog = [], selected = new Set(), serial = 0;
  get('editionTitle').textContent = kind === 'allstar' ? 'オールスター' : '日本代表';
  if (admin) get('editionBack').href = 'settings.html';
  const url = () => api+'/team-editions?kind='+kind+'&year='+year.value;
  function render() {
    list.replaceChildren();
    for (const id of selected) {
      const song = catalog.find(item=>item.id===id);
      if (!song) continue;
      const row = document.createElement('li'), link=document.createElement('a');
      link.textContent=song.player_name+' ／ '+song.team+' ／ 制作番号 '+song.production_number;
      link.href='songbook.html?name='+encodeURIComponent(song.player_name);
      row.append(link);
      if (admin) {
        const remove = document.createElement('button');
        remove.type='button';remove.textContent='削除';remove.onclick=()=>{selected.delete(id);render()};
        row.append(' ',remove);
      }
      list.append(row);
    }
    candidates.replaceChildren();
    if (!admin || !search.value.trim()) return;
    const term=search.value.trim().normalize('NFKC').toLowerCase();
    for (const song of catalog.filter(song=>[song.player_name,song.reading,song.team].join(' ').normalize('NFKC').toLowerCase().includes(term)).slice(0,40)) {
      const row=document.createElement('label'), input=document.createElement('input');
      row.style.display='block';input.type='checkbox';input.checked=selected.has(song.id);
      input.onchange=()=>{if(input.checked)selected.add(song.id);else selected.delete(song.id);render()};
      row.append(input,' '+song.player_name+' ／ '+song.team+' ／ 制作番号 '+song.production_number);
      candidates.append(row);
    }
  }
  async function loadYear() {
    const current=++serial;form.hidden=true;status.textContent='読み込み中…';list.replaceChildren();
    try {
      const response=await fetch(url(),{signal:AbortSignal.timeout(15000)});
      if (!response.ok) throw Error();
      const data=await response.json();
      if (current!==serial) return;
      selected=new Set(data.ids);render();
      status.textContent=selected.size ? selected.size+'曲' : 'この年度の登録曲はありません。';
      form.hidden=!admin;
    } catch {if(current===serial)status.textContent='年度別の登録曲を取得できませんでした。'}
  }
  form.onsubmit=async event=>{
    event.preventDefault();
    const save=get('editionSave');save.disabled=year.disabled=true;
    try {
      const response=await window.OuenkaCreatorPassword.fetch(url(),{
        method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:[...selected]}),
        signal:AbortSignal.timeout(15000)
      });
      if (!response.ok) throw Error();
      status.textContent=year.value+'年を保存しました。';
    } catch {status.textContent='保存できませんでした。作成者認証と通信状態を確認してください。'}
    finally {save.disabled=year.disabled=false}
  };
  year.onchange=loadYear;search.oninput=render;
  async function initialize() {
    if (admin&&!window.OuenkaCreatorPassword.unlocked()) {
      status.textContent='管理者用設定からログインして開いてください。';return;
    }
    try {
      const response=await fetch(api+'/songs',{signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw Error();
      catalog=(await response.json()).songs.map(song=>({...song,id:Number(song.id)})).filter(song=>Number.isSafeInteger(song.id)&&song.id>0);
      const currentYear=new Date().getFullYear();
      for(let value=currentYear+1;value>=1950;value--)year.add(new Option(value+'年',String(value)));
      year.value=String(currentYear);
      await loadYear();
    } catch {status.textContent='応援歌の登録データを取得できませんでした。'}
  }
  initialize();
})();
