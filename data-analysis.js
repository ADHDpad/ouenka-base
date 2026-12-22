(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const team = $('analysisTeam');
  const usage = $('analysisUse');
  const totals = $('analysisTotals');
  const breakdowns = $('analysisBreakdowns');
  const status = $('analysisStatus');
  const retry = $('analysisRetry');
  const countLabel = new Intl.NumberFormat('ja-JP');
  const inUse = window.OuenkaSongRegistrationFlags.inUse;
  const favorites = window.OuenkaFavorites;
  const stats = window.OuenkaStats;
  const keys=window.OuenkaKeyFilter;
  let songs = [], selectedKey = '';
  const details=window.OuenkaAnalysisDetails;
  const detail=(target,title,rows,options={})=>details?.attach(target,{title,rows,hint:options.hint},options);
  const playHint='再生履歴は選手名単位です。同じ名前の別制作番号は候補として表示します。';
  const normalizedName=value=>String(value??'').normalize('NFKC').trim();
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja',{granularity:'word'}) : null;
  const wordCache = new Map();
  const commonWords = new Set('この その あの どの これ それ あれ こと もの ため よう ここ そこ いる ある なる する できる です ます ない たい そして から まで でも'.split(' '));

  function lyricWords(lyrics) {
    if (wordCache.has(lyrics)) return wordCache.get(lyrics);
    const text = String(lyrics ?? '').normalize('NFKC').toLowerCase()
      .replace(/<[^>]*>|&(?:#\d+|#x[0-9a-f]+|[a-z]+);/gi,' ');
    const tokens = segmenter
      ? [...segmenter.segment(text)].filter(item => item.isWordLike).map(item => item.segment)
      : text.match(/[\p{Script=Han}]{1,}|[\p{Script=Katakana}ー]{2,}|[a-z]+/gu) || [];
    const words = tokens.filter(word => !commonWords.has(word) &&
      (/\p{Script=Han}/u.test(word) || (/^[\p{L}ー]+$/u.test(word) && word.length >= 2)));
    wordCache.set(lyrics,words);
    return words;
  }

  function renderLyrics(filtered) {
    const counts = new Map();
    for (const song of filtered) {
      const words = lyricWords(song.lyrics);
      for (const word of words) {
        if (!counts.has(word)) counts.set(word,{occurrences:0,songs:0});
        counts.get(word).occurrences++;
      }
      for (const word of new Set(words)) counts.get(word).songs++;
    }
    const ranked = [...counts].sort(([a,x],[b,y]) =>
      y.occurrences-x.occurrences || y.songs-x.songs || a.localeCompare(b,'ja'));
    showRows('analysisLyrics',['単語','使用曲数','登場回数'],ranked.slice(0,30).map(([word,count]) =>
      [word,countLabel.format(count.songs)+'曲',countLabel.format(count.occurrences)+'回']),
      '対象曲に集計できる歌詞がありません。',
      word=>({title:'歌詞「'+word+'」を含む曲',rows:()=>filtered.filter(song=>lyricWords(song.lyrics).includes(word))}));
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function group(rows, label) {
    const counts = new Map();
    for (const row of rows) {
      const key = label(row);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts].sort(([a,x],[b,y]) => y-x || a.localeCompare(b,'ja',{numeric:true}));
  }

  const shortTeams = {
    '読売ジャイアンツ':'巨人','阪神タイガース':'阪神','横浜DeNAベイスターズ':'DeNA',
    '広島東洋カープ':'広島','中日ドラゴンズ':'中日','東京ヤクルトスワローズ':'ヤクルト',
    '北海道日本ハムファイターズ':'日本ハム','東北楽天ゴールデンイーグルス':'楽天',
    '埼玉西武ライオンズ':'西武','千葉ロッテマリーンズ':'ロッテ','オリックス・バファローズ':'オリックス',
    '福岡ソフトバンクホークス':'ソフトバンク'
  };
  const percent=(count,total)=>total?Number((count/total*100).toFixed(1))+'%':'—';
  const teamName=song=>song.team||'球団未設定';
  const teamChartColor=name=>{
    const color=window.OuenkaTeamColors?.get(name)?.[0];
    return /^#[0-9a-f]{6}$/i.test(color||'')?color:'#8293a0';
  };
  function showTeamShare(groups,total,filtered){
    const ring=$('analysisTeamShareRing');
    let offset=0;
    const stops=groups.flatMap(([name,count])=>{
      const start=offset/total*100;
      offset+=count;
      const end=offset/total*100;
      const color=teamChartColor(name);
      return [color+' '+start+'%',color+' '+end+'%'];
    });
    ring.style.setProperty('--team-share-background',total?'conic-gradient('+stops.join(', ')+')':'rgba(127,158,185,.34)');
    $('analysisTeamShareCount').textContent=total?countLabel.format(groups.length)+'球団':'—';
    const summary=groups.map(([name,count])=>(shortTeams[name]||name)+' '+countLabel.format(count)+'曲・'+percent(count,total)).join('、');
    detail(ring,'球団別割合',filtered);
    ring.setAttribute('aria-label',total?'球団別割合：'+summary+'。該当曲を表示':'球団別割合：対象曲なし');
  }

  function scopeSongs(){
    return songs.filter(song=>(!team.value||song.team===team.value)&&
      (usage.value==='all'||inUse(song)===(usage.value==='active')));
  }
  function buildKeyButtons() {
    const choices=['',...keys.options(songs)];
    if(!choices.includes(selectedKey))selectedKey='';
    const buttons=choices.map(key=>{
      const button=element('button',key?keys.label(key):'全キー');
      button.type='button';
      button.dataset.key=key;
      button.className='key-filter-button';
      button.setAttribute('aria-label',key?keys.label(key):'全キー');
      button.setAttribute('aria-pressed',String(key===selectedKey));
      button.onclick=()=>{
        selectedKey=selectedKey===key?'':key;
        for(const other of buttons)other.setAttribute('aria-pressed',String(other.dataset.key===selectedKey));
        render();
      };
      detail(button,key?keys.label(key)+'の応援歌':'全キーの応援歌',()=>scopeSongs().filter(song=>keys.matches(song,key)),{preserveClick:true});
      return button;
    });
    $('analysisKeyButtons').replaceChildren(...buttons);
    $('analysisKeyFilter').hidden=false;
  }

  // This breakdown intentionally stays on the team/use scope, independent of the selected key.
  function showTeamKeys(base) {
    const target=$('analysisTeamKeys');
    if(!base.length){target.replaceChildren(element('p','対象曲なし'));return}
    const grid=element('div');grid.className='team-key-grid';
    const keyColors=new Map(keys.options(songs).map((key,i)=>[key,
      key==='未確定'?'#8293a0':key==='未登録'?'#b9c4ce':`hsl(${(i*137.508)%360}, 62%, 43%)`]));
    const byTeam=new Map();
    for(const song of base){
      const name=teamName(song);
      if(!byTeam.has(name))byTeam.set(name,[]);
      byTeam.get(name).push(song);
    }
    for(const [name,rows] of byTeam){
      const card=element('article');card.className='team-key-card';
      const color=window.OuenkaTeamColors?.get(name)?.[0];
      if(/^#[0-9a-f]{6}$/i.test(color||''))card.style.setProperty('--team-key-color',color);
      const head=element('div');head.className='team-key-head';
      const heading=element('strong',shortTeams[name]||name);heading.title=name;
      head.append(heading,element('span',countLabel.format(rows.length)+'曲'));
      const bar=element('div');bar.className='team-key-stack';
      detail(head,(shortTeams[name]||name)+'の応援歌',rows);
      const legend=element('ul');legend.className='team-key-legend';
      for(const [key,count] of group(rows,keys.keyOf)){
        const shade=keyColors.get(key)||'#8293a0';
        const segment=element('span');
        segment.style.setProperty('flex-grow',String(count));
        segment.style.setProperty('background-color',shade);
        segment.title=keys.label(key)+' '+percent(count,rows.length);
        const matches=()=>rows.filter(song=>keys.keyOf(song)===key);
        const title=(shortTeams[name]||name)+'｜'+keys.label(key);
        detail(segment,title,matches,{pointerOnly:true});
        bar.append(segment);
        const item=element('li');
        const dot=element('span');dot.className='team-key-dot';dot.style.setProperty('background-color',shade);
        item.append(dot,element('span',keys.label(key)),element('strong',percent(count,rows.length)),element('small',countLabel.format(count)+'曲'));
        detail(item,title,matches);
        legend.append(item);
      }
      card.append(head,bar,legend);grid.append(card);
    }
    target.replaceChildren(grid);
  }

  function showBars(id, label, groups, total, source, labelOf) {
    const target = $(id);
    if (!groups.length || !total) {
      const empty=element('p','対象曲なし');
      empty.className='analysis-empty';
      target.replaceChildren(empty);
      return;
    }
    const makeList = entries => {
      const list = element('ul');
      list.className='chart-list';
      list.setAttribute('aria-label',label+'の曲数');
      for (const [name,count] of entries) {
        const item=element('li');
        if(id==='analysisTeams'){
          item.style.setProperty('--chart-color',teamChartColor(name));
        }
        const line=element('div');
        line.className='chart-line';
        const title=element('span',id==='analysisTeams'?(shortTeams[name]||name):keys.label(name));
        title.className='chart-name';
        const accessibleName=id==='analysisTeams'?name:keys.label(name);
        title.title=accessibleName;
        title.setAttribute('aria-label',accessibleName);
        const amount=element('span',countLabel.format(count)+'曲'+(id==='analysisTeams'?' · '+percent(count,total):''));
        amount.className='chart-count';
        line.append(title,amount);
        const track=element('progress');
        track.max=total;
        track.value=count;
        track.setAttribute('aria-label',accessibleName+' '+count+'曲、'+Math.round(count/total*100)+'%');
        item.append(line,track);
        detail(item,(id==='analysisTeams'?(shortTeams[name]||name):keys.label(name))+'の応援歌',()=>source.filter(song=>labelOf(song)===name));
        list.append(item);
      }
      return list;
    };
    const children=[makeList(groups.slice(0,5))];
    if(groups.length>5){
      const rest=element('details');rest.className='chart-rest';
      const summary=element('summary','残り'+(groups.length-5)+'件を表示');
      rest.append(summary,makeList(groups.slice(5)));
      children.push(rest);
    }
    target.replaceChildren(...children);
  }

  function showRows(id, columns, rows, empty = '該当する応援歌はありません。', detailForRow) {
    const target = $(id);
    if (!rows.length) {
      target.replaceChildren(element('p',empty));
      return;
    }
    const table = element('table');
    const head = table.createTHead().insertRow();
    for (const label of columns) {
      const cell = element('th',label);
      cell.scope = 'col';
      head.append(cell);
    }
    const body = table.createTBody();
    for (const [index,[label,...values]] of rows.entries()) {
      const title = element('th',label);
      title.scope = 'row';
      const row=body.insertRow();row.append(title,...values.map(value => element('td',value)));
      const info=detailForRow?.(label,index);
      if(info)detail(row,info.title,info.rows,{hint:info.hint});
    }
    target.replaceChildren(table);
  }

  function playEvents() {
    try {
      const events = JSON.parse(localStorage.getItem('ouenkaReviewEventsV1') || '[]');
      return Array.isArray(events) ? events.filter(event => event?.kind === 'play' && typeof event.name === 'string') : [];
    } catch {
      return [];
    }
  }

  function showFavoriteRings(rates,favoriteSongs) {
    const target=$('analysisFavorites');
    if(!rates.length){
      const empty=element('p','対象曲なし');
      empty.className='analysis-empty';
      target.replaceChildren(empty);
      return;
    }
    const grid=element('ul');
    grid.className='favorite-ring-grid';
    grid.setAttribute('aria-label','球団ごとのお気に入り割合');
    for(const {name,total,count} of rates){
      const item=element('li');
      item.className='favorite-ring-card';
      const label=element('div',shortTeams[name]||name);
      label.className='favorite-ring-name';
      label.title=name;
      label.setAttribute('aria-label',name);
      const percentage=total?count/total*100:0;
      const rate=Number(percentage.toFixed(1))+'%';
      const ring=element('div');ring.className='favorite-team-ring';
      ring.style.setProperty('--favorite-angle',(percentage*3.6)+'deg');
      const color=window.OuenkaTeamColors?.get(name)?.[0];
      if(/^#[0-9a-f]{6}$/i.test(color||''))ring.style.setProperty('--favorite-team-color',color);
      ring.setAttribute('role','img');
      ring.setAttribute('aria-label',name+'のお気に入り割合 '+rate+'、'+count+'曲／'+total+'曲');
      const center=element('div');center.className='favorite-team-ring-inner';
      center.append(element('strong',rate));
      ring.append(center);
      const countLabelText=element('div',countLabel.format(count)+' / '+countLabel.format(total)+'曲');
      countLabelText.className='favorite-ring-count';
      item.append(label,ring,countLabelText);
      detail(item,(shortTeams[name]||name)+'のお気に入り',()=>favoriteSongs.filter(song=>teamName(song)===name));
      grid.append(item);
    }
    target.replaceChildren(grid);
  }

  function renderExtra(filtered) {
    const pitchers = filtered.filter(song => window.OuenkaSongRegistrationFlags.pitcher(song) &&
      !['1','true'].includes(String(song.is_generic ?? song.isGeneric ?? '').trim().toLowerCase()));
    showRows('analysisPitchers',['選手','球団','制作番号'],
      pitchers.map(song => [song.name,teamName(song),song.productionNumber]),undefined,
      (name,index)=>({title:name+'の応援歌',rows:[pitchers[index]]}));

    const favoriteKeys = new Set(favorites.list().map(favorites.key));
    const favoriteSongs = filtered.filter(song => favoriteKeys.has(favorites.key(stats?.currentSong?.(song) || song)));
    const favoriteCounts = new Map(group(favoriteSongs,teamName));
    const rates = group(filtered,teamName).map(([name,total]) => ({
      name,total,count:favoriteCounts.get(name) ?? 0
    })).sort((a,b) => b.count/b.total - a.count/a.total || b.count-a.count);
    showFavoriteRings(rates,favoriteSongs);
    const overall=$('analysisFavoriteOverall');
    const overallRate=percent(favoriteSongs.length,filtered.length);
    const ring=element('div');ring.className='favorite-team-ring';
    ring.style.setProperty('--favorite-angle',(filtered.length?favoriteSongs.length/filtered.length*360:0)+'deg');
    ring.setAttribute('role','img');
    ring.setAttribute('aria-label','お気に入り割合 '+overallRate);
    const center=element('div');center.className='favorite-team-ring-inner';
    center.append(element('strong',overallRate));ring.append(center);
    const summary=element('div');summary.className='favorite-overall-label';
    summary.append(element('strong',(selectedKey?keys.label(selectedKey):'全キー')+'のお気に入り割合'),
      element('span',countLabel.format(favoriteSongs.length)+' / '+countLabel.format(filtered.length)+'曲'));
    overall.replaceChildren(ring,summary);
    detail(overall,(selectedKey?keys.label(selectedKey):'全キー')+'のお気に入り',favoriteSongs);
    const names = new Set(filtered.map(song => normalizedName(song.name)));
    const plays = group(playEvents().map(event => normalizedName(event.name))
      .filter(name => names.has(name)),name => name);
    const playNames=new Set(plays.map(([name])=>name));
    const playSongs=filtered.filter(song=>playNames.has(normalizedName(song.name)));
    showRows('analysisPlays',['選手','再生回数'],plays.map(([name,count]) => [name,countLabel.format(count)+'回']),
      '対象曲の再生履歴はありません。',
      name=>({title:name+'の再生履歴に該当する曲',rows:()=>playSongs.filter(song=>normalizedName(song.name)===name),hint:playHint}));

    renderLyrics(filtered);
    return {favorites:favoriteSongs.length,favoriteSongs,playSongs,plays:plays.reduce((sum,[,count])=>sum+count,0)};
  }

  function render() {
    details?.close();
    const base=scopeSongs();
    const filtered=base.filter(song=>keys.matches(song,selectedKey));
    $('analysisKeySelection').textContent=selectedKey?keys.label(selectedKey):'全キー';
    showBars('analysisKeys','キー',group(base,keys.keyOf),base.length,base,keys.keyOf);
    showTeamKeys(base);
    $('analysisTeamScope').textContent=selectedKey?keys.label(selectedKey)+'の球団構成比':'対象曲全体の球団構成比';
    const activeSongs=filtered.filter(inUse),inactiveSongs=filtered.filter(song=>!inUse(song));
    const active=activeSongs.length;
    detail($('analysisTotalDetail'),'登録曲数',filtered);
    const total = filtered.length;
    $('analysisTotalNumber').textContent=countLabel.format(total);
    const scope = [team.value||'全球団',usage.value==='active'?'使用中のみ':usage.value==='inactive'?'現在未使用のみ':'全曲'];
    if(selectedKey)scope.push(keys.label(selectedKey));
    $('analysisScope').textContent=scope.join(' ・ ');
    const teamGroups=group(filtered,teamName);
    showTeamShare(teamGroups,total,filtered);
    showBars('analysisTeams','球団',teamGroups,total,filtered,teamName);
    const extra=renderExtra(filtered);
    const metrics = [
      ['使用中',active,'曲','active',activeSongs],
      ['現在未使用',total-active,'曲','inactive',inactiveSongs],
      ['お気に入り',extra.favorites,'曲','favorite',extra.favoriteSongs],
      ['再生回数',extra.plays,'回','plays',extra.playSongs]
    ];
    $('analysisMetrics').replaceChildren(...metrics.map(([label,count,unit,kind,rows]) => {
      const metric=element('div');metric.dataset.kind=kind;
      const value=element('dd');value.append(element('strong',countLabel.format(count)),element('span',unit));
      metric.append(element('dt',label),value);
      detail(metric,kind==='plays'?'再生履歴に該当する曲':label+'の応援歌',rows,{hint:kind==='plays'?playHint:undefined});
      return metric;
    }));
    totals.hidden = breakdowns.hidden = $('analysisMetrics').hidden = $('analysisExtra').hidden = false;
    status.textContent = total ? '' : '絞り込み条件に合う応援歌はありません。';
  }

  async function load() {
    status.textContent = '登録曲を読み込み中…';
    retry.hidden = true;
    try {
      songs = await window.OuenkaCatalog.load();
      wordCache.clear();
      const teams = [...new Set(songs.map(song => song.team).filter(Boolean))].sort((a,b) => a.localeCompare(b,'ja'));
      team.replaceChildren(new Option('全球団',''), ...teams.map(name => new Option(name,name)));
      team.disabled = usage.disabled = false;
      buildKeyButtons();
      render();
    } catch (error) {
      status.textContent = error.message || '登録曲を読み込めませんでした。';
      retry.hidden = false;
    }
  }

  window.addEventListener('ouenka-favorites-change',render);
  window.addEventListener('pageshow',event => { if (event.persisted) render(); });
  team.addEventListener('change',render);
  usage.addEventListener('change',render);
  retry.addEventListener('click',load);
  for(const id of ['analysisKeyFilter','analysisFavoritePanel','analysisTeamKeyPanel'])$(id).addEventListener('toggle',()=>details?.close());
  load();
})();
