(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const api = 'https://ouenka-base-data.ninzin5600.workers.dev';
  const max = new Date(Date.now() + 9 * 3600000).getUTCFullYear();
  const pending = new Map();
  let songs = [];
  let visibleSongs = [];
  function research(song) { try { return JSON.parse(song.usage_years_research || "null"); } catch { return null; } }
  let busy = false;
  let yearFilter = null;
  let playbackRequest = 0;

  const status = text => $('status').textContent = text;
  const norm = text => String(text || '').normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));

  function years(song) {
    try {
      const list = JSON.parse(song.usage_years || '[]');
      return Array.isArray(list) ? list.filter(Number.isInteger).sort((a, b) => b - a) : [];
    } catch {
      return [];
    }
  }

  function cell(tag, text = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function stage(song, field, value, original) {
    const edit = {...pending.get(song.id)};
    if (value === original) delete edit[field];
    else edit[field] = value;
    if (Object.keys(edit).length) pending.set(song.id, edit);
    else pending.delete(song.id);
    $('save').disabled = busy || !pending.size;
    status(pending.size + '曲の未保存変更');
  }

  function checkbox(checked, label, onChange) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.disabled = busy;
    input.setAttribute('aria-label', label);
    input.onchange = () => onChange(input.checked);
    return input;
  }

  async function playSong(song) {
    const message = $('yearPlaybackStatus');
    const token = ++playbackRequest;
    const audio = window.OuenkaPlayAudio;
    visibleSongs.push(song);
      const name = song.player_name;
    message.textContent = name + 'の音源を読み込んでいます…';
    try {
      const result = await audio.play({...song, name, productionNumber: String(song.production_number)}, {
        full: true,
        onStop: () => { playbackRequest++; audio.stop(); message.textContent = '停止しました。'; },
        onEnded: () => { if (token === playbackRequest) message.textContent = ''; }
      });
      if (token === playbackRequest && result && audio.state().playing) message.textContent = '再生中：' + name;
    } catch {
      if (token === playbackRequest) message.textContent = name + 'の応援歌を再生できませんでした。';
    }
  }

  function nextYearFilter(year, current) {
    if (current?.year !== year) return {year, checked: false};
    return current.checked ? null : {year, checked: true};
  }

  function render() {
    const latest = Number($('latest').value);
    const columns = Array.from({length: latest - Number($('oldest').value) + 1}, (_, i) => latest - i);
    if (yearFilter && !columns.includes(yearFilter.year)) yearFilter = null;
    const header = cell('tr');
    const playerHeader = cell('th', '選手');
    playerHeader.scope = 'col';
    playerHeader.append(cell('small', '本人確認 ／ 選手名'));
    header.append(playerHeader);
    for (const year of columns) {
      const th = cell('th');
      th.scope = 'col';
      const button = cell('button', year + '年');
      button.type = 'button';
      button.className = 'year-filter-button';
      button.dataset.year = String(year);
      const mode = yearFilter?.year === year ? (yearFilter.checked ? 'チェック済み' : '未チェック') : '';
      button.setAttribute('aria-pressed', String(!!mode));
      if (mode) button.append(cell('small', mode));
      button.onclick = () => {
        yearFilter = nextYearFilter(year, yearFilter);
        render();
        $('head').querySelector('[data-year="' + year + '"]')?.focus({preventScroll: true});
      };
      th.append(button);
      header.append(th);
    }
    $('head').replaceChildren(header);

    const query = norm($('search').value);
    const team = $('team').value;
    const filter = $('completion').value;
    const rows = document.createDocumentFragment();
    visibleSongs = [];
    for (const song of songs) {
      if (team && song.team !== team) continue;
      if (query && !norm(song.player_name).includes(query) && !norm(song.reading).includes(query)) continue;

      const originalComplete = Number(song.usage_years_completed) === 1;
      const edit = pending.get(song.id);
      const complete = edit?.completed ?? originalComplete;
      const evidence = edit?.research ?? research(song);
      if (filter === 'pending' && complete || filter === 'completed' && !complete || filter === 'researched' && (!evidence || complete) || filter === 'unresearched' && evidence) continue;

      const originalYears = years(song);
      const selectedYears = new Set(edit?.years ?? originalYears);
      if (yearFilter && selectedYears.has(yearFilter.year) !== yearFilter.checked) continue;
      visibleSongs.push(song);
      const name = song.player_name + ' #' + song.production_number;
      const row = cell('tr');
      row.dataset.complete=String(complete);
      const colorTeam = ({'近鉄':'大阪近鉄バファローズ','ブルーウェーブ':'オリックス・ブルーウェーブ'})[song.team] || song.team;
      const palette=OuenkaTeamColors.get(colorTeam);
      row.classList.add('team-year-row');
      row.style.setProperty('--year-team-gradient',OuenkaTeamColors.css(palette,OuenkaTeamColors.getWidth(colorTeam)));
      const heading = cell('th');
      heading.scope = 'row';
      const details = cell('div');
      details.className = 'completion-label';
      const completeCheck = checkbox(complete, name + 'の年度登録が完了', checked => {
        if (checked && pending.get(song.id)?.research) { status('先に調査結果を保存してから本人確認してください。'); render(); return; }
        stage(song, 'completed', checked, originalComplete);
        row.dataset.complete = String(checked);
        if (filter !== 'all') render();
      });
      const info = cell('div');
      const playerButton = cell('button', name);
      playerButton.type = 'button';
      playerButton.className = 'year-player-play';
      playerButton.setAttribute('aria-label', name + 'の応援歌を再生');
      playerButton.onclick = () => playSong(song);
      const active = window.OuenkaSongRegistrationFlags.inUse(song);
      const badge = cell('small', active ? '使用中' : '未使用');
      badge.className = 'year-state ' + (active ? 'active' : 'inactive');
      info.append(playerButton, cell('small', song.team), badge);
      info.append(cell('small', evidence ? 'AI調査済み（'+String(evidence.confidence || '不明')+'）' : 'AI未調査'));
      if(evidence){ const detail=cell('details'); detail.append(cell('summary','調査根拠')); detail.append(cell('small', '調査年度: '+(evidence.years||[]).join(', ')),cell('small',String(evidence.notes||''))); for(const source of (Array.isArray(evidence.sources)?evidence.sources:[])){try{const url=new URL(typeof source==='string'?source:source.url);if(!['https:','http:'].includes(url.protocol))continue;const link=cell('a',typeof source==='string'?source:(source.title||url.hostname));link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';detail.append(link,cell('small',''));}catch{}} info.append(detail); }
      details.append(completeCheck, info);
      heading.append(details);
      row.append(heading);

      for (const year of columns) {
        const td = cell('td');
        td.append(checkbox(selectedYears.has(year), name + ' ' + year + '年', checked => {
          if (checked) selectedYears.add(year);
          else selectedYears.delete(year);
          const next = [...selectedYears].sort((a, b) => b - a);
          const unchanged = next.length === originalYears.length && next.every((y, i) => y === originalYears[i]);
          stage(song, 'years', unchanged ? null : next, null);
          stage(song, 'completed', false, originalComplete);
          if(pending.get(song.id)?.research) { const e=pending.get(song.id); e.years=next; e.completed=false; e.research={...e.research,notes:(e.research.notes||'')+'（手動修正あり）'}; }
          render();
          if (yearFilter?.year === year) render();
        }));
        row.append(td);
      }
      rows.append(row);
    }
    $('visibleCount').textContent = rows.childElementCount+'曲表示';
    if (!rows.childElementCount) {
      const row = cell('tr');
      const td = cell('td', '条件に合う応援歌がありません。');
      td.className = 'year-empty';
      td.colSpan = columns.length + 1;
      row.append(td);
      rows.append(row);
    }
    $('rows').replaceChildren(rows);
  }

  async function load() {
    $('gate').hidden = true;
    $('content').hidden = false;
    status('読み込み中…');
    try {
      const response = await fetch(api + '/songs', {cache: 'no-store'});
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.songs)) throw Error('一覧取得失敗');
      if (data.songs.length && !Object.hasOwn(data.songs[0], 'usage_years_research')) {
        throw Error('年度登録の完了を保存するにはWorkerの更新が必要です。');
      }
      songs = data.songs.sort((a, b) =>
        String(a.reading || a.player_name).localeCompare(String(b.reading || b.player_name), 'ja') ||
        a.production_number - b.production_number);
      for (const team of [...new Set(songs.map(song => song.team))].sort()) {
        $('team').append(new Option(team, team));
      }
      render();
      status(songs.length + '曲を読み込みました。');
    } catch (error) {
      status(error.message);
    }
  }

  const latestField = $('latest');
  const oldestField = $('oldest');
  function updateOldest(latest, preferred) {
    oldestField.replaceChildren();
    for (let year = latest; year >= 1936; year--) oldestField.append(new Option(year, year));
    oldestField.value = String(Math.max(1936, Math.min(latest, preferred)));
  }
  for (let year = max; year >= 1936; year--) latestField.append(new Option(year, year));
  const latestKey = 'ouenkaUsageYearsLatestV1';
  let latest = max;
  try {
    const saved = Number(localStorage.getItem(latestKey));
    if (Number.isInteger(saved) && saved >= 1936 && saved <= max) latest = saved;
  } catch {}
  latestField.value = String(latest);
  updateOldest(latest, Math.max(1936, max - 26));
  latestField.onchange = () => {
    updateOldest(Number(latestField.value), Number(oldestField.value));
    try { localStorage.setItem(latestKey, latestField.value); } catch {}
    render();
  };
  $('oldest').onchange = $('team').onchange = $('completion').onchange = $('search').oninput = render;

  function exportSongs(list) {
    if(busy || !list.length) return;
    const rows=list.map(s=>({id:s.id,player_name:s.player_name,team:s.team,production_number:s.production_number,lyrics:s.lyrics||'',years:years(s),completed:Number(s.usage_years_completed)===1,research:research(s),is_generic:s.is_generic,is_chance_theme:s.is_chance_theme,is_other_theme:s.is_other_theme}));
    const url=URL.createObjectURL(new Blob([JSON.stringify({schema:'ouenka-usage-years-request-v1',rows},null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='ouenka-usage-years-request.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  $('exportAll').onclick=()=>exportSongs(songs);
  $('exportVisible').onclick=()=>exportSongs(visibleSongs);
  $('discard').onclick=()=>{if(!busy&&pending.size&&confirm('未保存の変更を取り消しますか？')){pending.clear();$('save').disabled=true;render();status('取り消しました。');}};
  $('importYears').onclick=()=>{if(!busy)$('yearFile').click();};
  $('yearFile').onchange=async()=>{
    const file=$('yearFile').files[0];$('yearFile').value='';if(!file||busy)return;
    try{
      const data=JSON.parse(await file.text());if(busy)return;
      if(data.schema!=='ouenka-usage-years-result-v1'||!Array.isArray(data.rows))throw Error('調査結果JSONの形式が違います。');
      const map=new Map(songs.map(s=>[s.id,s])), seen=new Set(), accepted=[], skipped=[];
      for(const r of data.rows){
        const s=map.get(r?.id);const label=s?.player_name||String(r?.id||'不明');
        if(!s||seen.has(r.id)||s.player_name!==r.player_name||s.team!==r.team||String(s.production_number)!==String(r.production_number)||String(s.lyrics||'')!==String(r.lyrics||'')||Number(s.usage_years_completed)===1||pending.has(s.id)||!Array.isArray(r.years)||!r.years.length||r.years.some(y=>!Number.isInteger(y)||y<1936||y>max)||!Array.isArray(r.sources)||!r.sources.length||!['確定','有力','推定'].includes(r.confidence)){skipped.push(label);continue;}
        seen.add(r.id);const ys=[...new Set(r.years)].sort((a,b)=>b-a);
        const evidence={years:ys,confidence:r.confidence,sources:r.sources,notes:String(r.notes||'')};if(JSON.stringify(evidence).length>20000){skipped.push(label);continue;}
        accepted.push([s.id,{years:ys,completed:false,research:evidence}]);
      }
      if(accepted.length&&confirm(accepted.length+'曲を仮登録します。既存の未確認年度は調査年度に置き換わります。除外 '+skipped.length+'曲。続行しますか？')){for(const [id,e] of accepted)pending.set(id,e);$('completion').value='researched';render();$('save').disabled=false;}
      status('未保存 '+pending.size+'曲。除外 '+skipped.length+'曲 '+skipped.join('、'));
    }catch(e){status('取り込み失敗：'+e.message);}
  };
  $('save').onclick = async () => {
    if (busy || !pending.size) return;
    busy = true;
    $('save').disabled = true;
    status('保存しています…');
    render();
    try {
      const entries = [...pending];
      const byId = new Map(songs.map(song => [song.id, song]));
      for (let i = 0; i < entries.length; i += 100) {
        const part = entries.slice(i, i + 100);
        const response = await OuenkaCreatorPassword.fetch(api + '/songs/usage-years', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({rows: part.map(([id, edit]) => ({id, ...edit}))})
        });
        const data = await response.json();
        if (!response.ok || !data.ok) throw Error(data.error || '保存失敗');
        for (const [id, edit] of part) {
          if (!Array.isArray(data.saved) || !data.saved.includes(id)) continue;
          const song = byId.get(id);
          if (edit.years !== undefined) song.usage_years = JSON.stringify(edit.years);
          if (edit.completed !== undefined) song.usage_years_completed = Number(edit.completed);
          if(edit.research !== undefined) song.usage_years_research=JSON.stringify(edit.research);
          pending.delete(id);
        }
      }
      status(pending.size ? '一部未保存です。本人確認済みの曲などを確認してください。' : '保存しました。');
    } catch (error) {
      status(error.message + ' 残り' + pending.size + '曲は未保存です。');
    } finally {
      busy = false;
      $('save').disabled = !pending.size;
      render();
    }
  };
  $('gate').querySelector('form').onsubmit = async event => {
    event.preventDefault();
    try {
      await OuenkaCreatorPassword.login(event.target.querySelector('input').value);
      await load();
    } catch (error) {
      $('error').textContent = error.message;
    }
  };
  window.addEventListener('beforeunload', event => {
    if (pending.size) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  if (OuenkaCreatorPassword.unlocked()) load();
})();
