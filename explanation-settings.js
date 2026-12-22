(() => {
  'use strict';
  const STORAGE = 'ouenka-explanations', BACKUP = STORAGE + '-backup';
  const API = 'https://ouenka-base-data.ninzin5600.workers.dev/songs';
  const key = s => String(s.player_name || s.name || '').trim() + '#' + String(s.production_number ?? s.productionNumber ?? 1);
  const validKey = k => /^.+#\d+$/.test(k);
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const flag = v => ['1','true'].includes(String(v ?? '').trim().toLowerCase());
  const active = s => ['現在使用','使用中','現役','active','current'].includes(String(s.player_type ?? s.playerType ?? s.active ?? s.isActive ?? '').trim()) || flag(s.player_type ?? s.active ?? s.isActive);
  const fields = ['summary','lyrics','music','melody','chords','rhythm','character','recommendations','sources','ratings','ratingReasons'];
  const instructions = '各曲のkeyをキーとするJSONオブジェクトを返す。各曲について次の項目を日本語で丁寧に解説する。summary（総評）、lyrics（フレーズごとの意味・言葉選び・選手との関係）、music（確認したキーなど音楽の総評）、melody（旋律・音域・音の動き）、chords（和音・コード進行）、rhythm（テンポ・リズムと盛り上がり）、character（応援歌としての個性・他曲との違い）、recommendations（実際に確認できた似た曲と推薦理由の配列）、sources（参照した出典の配列）、ratings（項目名をキーとする0〜100の主観評価）、ratingReasons（同じ項目名をキーとする評価理由）。各文章は複数段落で、十分な根拠がある場合は合計1000〜1800字程度を目安に、単なる要約ではなく具体的に説明する。一括でも同じ水準を維持する。キーやテンポは登録値として扱う。音源・MIDIのファイル名だけでは音楽分析済みとみなさない。未確認の旋律・コード進行・来歴・制作者の意図等は推測せず未確認と明記し、評価が困難な項目は省く。推薦根拠がない場合は空配列。架空の出典や評価理由を作らない。既存JSON互換のためsummary, lyrics, musicは文字列、recommendationsとsourcesは文字列配列、ratingsは数値オブジェクト、追加項目は文字列（ratingReasonsのみ文字列オブジェクト）。選手名・制作番号を変更せず、JSONのみ返す。';
  function map(raw) {
    const data = JSON.parse(raw || '{}');
    if (!record(data)) throw Error('既存解説データの形式が不正です。変更せず中止しました。');
    return data;
  }
  function save(data,name) {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    a.href=url; a.download=name; document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  async function fetchJson(url) {
    const controller = new AbortController(), timer = setTimeout(()=>controller.abort(),20000);
    try { const r=await fetch(url,{cache:'no-store',signal:controller.signal}); if(!r.ok)throw Error('データを取得できません（HTTP '+r.status+'）'); return await r.json(); }
    finally { clearTimeout(timer); }
  }
  async function published() {
    const data=await fetchJson('song-explanations.json');
    if(!record(data))throw Error('公開解説の形式が不正です。');
    return data;
  }
  function canonical(x) {
    if(Array.isArray(x))return x.map(canonical);
    if(record(x))return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
    return x;
  }
  const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
  function validate(entry) {
    if(!record(entry)||!fields.some(k=>own(entry,k)))return false;
    for(const [k,v] of Object.entries(entry)) {
      if(['__proto__','constructor','prototype'].includes(k))return false;
      if(['summary','lyrics','music','melody','chords','rhythm','character'].includes(k) && typeof v!=='string')return false;
      if(['recommendations','sources'].includes(k) && !(typeof v==='string'||Array.isArray(v)&&v.every(x=>typeof x==='string'||record(x))))return false;
      if(k==='ratings' && !(record(v)&&Object.values(v).every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100)))return false;
      if(k==='ratingReasons' && !(record(v)&&Object.values(v).every(x=>typeof x==='string')))return false;
    }
    return fields.some(k=>own(entry,k)&&(typeof entry[k]==='string'?entry[k].trim():Array.isArray(entry[k])?entry[k].length:record(entry[k])?Object.keys(entry[k]).length:0));
  }
  function plan(data,songs,existing,protect) {
    if(!record(data)||!Object.keys(data).length)throw Error('解説JSONは曲キーを持つ空でないオブジェクトにしてください。');
    const counts=Object.create(null);
    for(const s of songs)counts[key(s)]=(counts[key(s)]||0)+1;
    return Object.entries(data).map(([k,v])=>{
      let status='新規登録';
      if(!validKey(k)||!validate(v))status='形式エラー';
      else if(counts[k]!==1)status=counts[k]?'識別キー重複':'未登録曲';
      else if(own(existing,k))status=equal(existing[k],v)?'変更なし':protect?'保護（スキップ）':'更新';
      return {key:k,value:v,status};
    });
  }
  const accepted = x=>['新規登録','更新'].includes(x.status);
  function install(admin) {
    if(document.getElementById('songExplanationSettings'))return;
    const section=document.createElement('section'); section.id='songExplanationSettings';section.className='card';
    section.innerHTML=`<h2>応援歌解説設定</h2><div class="share-body oe-admin">
      <section class="oe-panel"><h3>一括AI解説データ作成</h3><p>対象曲を選び、依頼JSONをChatGPTへ送ってください。</p>
      <label>対象球団<select data-team><option value="">全12球団・その他</option></select></label>
      <label>選手名・読み<input type="search" data-query placeholder="選手名で絞り込み"></label>
      <label>解説作成状況<select data-filter><option value="missing">未作成のみ</option><option value="all">すべて</option><option value="done">作成済みのみ</option></select></label>
      <div class="oe-checks"><label><input type="checkbox" data-active>現在使用中のみ</label><label><input type="checkbox" data-generic>汎用応援歌を除く</label><label><input type="checkbox" data-pitcher>投手応援歌を除く</label></div>
      <div class="oe-count" data-count>データ読み込み待ち</div><details><summary>対象曲一覧</summary><div data-list class="oe-list"></div></details>
      <button type="button" data-request disabled>一括解説依頼JSONを出力</button><button type="button" data-reload>再読み込み</button></section>
      <section class="oe-panel"><h3>解説データ一括取り込み</h3><p>JSONを選択し、登録対象と差分を確認してから保存します。</p>
      <label>解説JSONファイル<input type="file" accept=".json,application/json" data-file></label>
      <div class="oe-checks"><label><input type="checkbox" data-protect checked>既存の解説データを保護する</label></div>
      <div data-preview aria-live="polite"></div><button type="button" data-apply disabled>確認して一括登録</button></section>
      <section class="oe-panel"><h3>バックアップ・公開用データ</h3><p>保存はこの端末内のみです。公開するには出力したJSONを確認し、手動でサイトへ配置してください。</p>
      <button type="button" data-backup disabled>現在の解説をバックアップJSONに出力</button><button type="button" data-previous>直前の端末バックアップを出力</button><button type="button" data-export disabled>公開用 song-explanations.json を出力</button></section>
      <p role="status" class="oe-status"></p></div>`;
    const css=document.createElement('style');css.textContent=`
      #songExplanationSettings .oe-admin{display:grid;gap:14px;max-width:850px;margin:auto;color:#18334b}
      #songExplanationSettings .oe-panel{padding:16px;background:#fff;color:#18334b;border:1px solid #d7e2eb;border-radius:14px;min-width:0}
      #songExplanationSettings .oe-panel h3{margin:0 0 8px;font-size:19px;color:inherit}
      #songExplanationSettings .oe-panel p{font-size:14px;margin:8px 0;color:inherit}
      #songExplanationSettings .oe-panel :is(select,input[type=search],input[type=file]){display:block;width:100%;box-sizing:border-box;min-height:44px;padding:9px;border:1px solid #b9cadb;border-radius:8px;font-size:16px;background:#fff;color:#18334b}
      #songExplanationSettings .oe-panel button{display:block;width:100%;height:auto;min-height:44px;white-space:normal;overflow-wrap:anywhere;margin-top:10px;padding:10px;border-radius:8px;border:1px solid #b4c9dc;background:#edf4fa;color:#163a60;font-size:15px}
      #songExplanationSettings .oe-panel :is([data-request],[data-apply]){background:#095b96;color:#fff;border-color:#095b96;font-weight:bold}
      #songExplanationSettings .oe-panel button:disabled{opacity:.48;cursor:not-allowed}
      #songExplanationSettings .oe-checks label{display:flex;align-items:center;gap:9px;line-height:1.5}
      #songExplanationSettings .oe-checks input[type=checkbox]{width:22px!important;height:22px!important;min-width:22px;padding:0;margin:0;accent-color:#095b96}
      #songExplanationSettings .oe-count{background:#edf5fb;padding:12px;border-radius:8px;margin:14px 0;font-weight:bold}
      #songExplanationSettings .oe-list{max-height:280px;overflow:auto}
      #songExplanationSettings .oe-row{display:flex;align-items:start;justify-content:space-between;gap:8px;padding:9px 0;border-bottom:1px solid #e3ebf1;font-size:14px;overflow-wrap:anywhere}
      #songExplanationSettings .oe-row span:last-child{flex-shrink:0;font-size:12px;color:#385775}
      #songExplanationSettings summary{cursor:pointer;padding:9px 0;font-weight:bold}
      #songExplanationSettings .oe-preview-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}
      #songExplanationSettings .oe-preview-grid>div{padding:10px;border-radius:8px;background:#edf5fb;font-size:14px}
      #songExplanationSettings .oe-status{white-space:pre-wrap;overflow-wrap:anywhere;padding:10px;background:#edf5fb;border-radius:8px}
      @media(min-width:700px){#songExplanationSettings .oe-preview-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}`;
    document.head.append(css); admin.append(section);
    const $=s=>section.querySelector(s), status=$('[role=status]'), team=$('[data-team]'), query=$('[data-query]'), filter=$('[data-filter]'), protect=$('[data-protect]'), file=$('[data-file]'), apply=$('[data-apply]');
    let songs=[],remote={},raw=null,local={},ready=false,pending=null,rows=[],busy=false,fileToken=0;
    const merged=()=>({...remote,...local});
    const selected=()=>{const all=merged();return songs.filter(s=>{const k=key(s),has=own(all,k);return validKey(k)&&(!team.value||String(s.team||'')===team.value)&&(!query.value.trim()||String((s.player_name||s.name||'')+' '+(s.reading||'')).normalize('NFKC').includes(query.value.trim().normalize('NFKC')))&&(filter.value==='all'||(filter.value==='done'?has:!has))&&(!$('[data-active]').checked||active(s))&&(!$('[data-generic]').checked||!flag(s.is_generic??s.isGeneric))&&(!$('[data-pitcher]').checked||!flag(s.is_pitcher_song??s.isPitcherSong));});};
    const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
    function row(container,left,right){const r=node('div');r.className='oe-row';r.append(node('span',left),node('span',right));container.append(r);}
    function render(){
      const list=$('[data-list]');list.replaceChildren();
      const current=ready?selected():[], all=merged(), done=songs.filter(s=>own(all,key(s))).length;
      $('[data-count]').textContent=ready?'対象 '+current.length+'曲 ／ 全登録 '+songs.length+'曲（作成済 '+done+'・未作成 '+(songs.length-done)+'）':'データ読み込み待ち';
      const seen=new Set();let duplicate=false;
      for(const s of current){const k=key(s);if(seen.has(k))duplicate=true;seen.add(k);row(list,(s.player_name||s.name)+' #'+(s.production_number??s.productionNumber??1)+' ／ '+(s.team||''),own(all,k)?'作成済':'未作成');}
      if(!current.length)list.textContent='対象曲はありません。';
      $('[data-request]').disabled=busy||!ready||!current.length||duplicate;
      $('[data-backup]').disabled=$('[data-export]').disabled=busy||!ready;
      if(duplicate)status.textContent='対象曲の識別キーが重複しています。登録データを確認してください。';
    }
    function preview(){
      const host=$('[data-preview]');host.replaceChildren();rows=[];apply.disabled=true;
      if(!ready||!pending)return;
      rows=plan(pending,songs,merged(),protect.checked);
      const counts={新規登録:0,更新:0,変更なし:0,'保護（スキップ）':0,エラー:0};
      for(const r of rows)counts[own(counts,r.status)?r.status:'エラー']++;
      const grid=node('div');grid.className='oe-preview-grid';for(const [label,count] of Object.entries(counts))grid.append(node('div',label+' '+count+'曲'));host.append(grid);
      const detail=node('details');detail.open=true;detail.append(node('summary','取り込み対象 '+rows.length+'曲'));const list=node('div');list.className='oe-list';
      for(const r of rows)row(list,r.key,r.status);detail.append(list);host.append(detail);
      apply.disabled=busy||!rows.some(accepted)||counts.エラー>0;
      if(counts.エラー)host.append(node('p','エラーのあるJSONは登録できません。修正して再度選択してください。'));
    }
    async function refresh(){
      if(busy)return;busy=true;ready=false;render();preview();status.textContent='登録曲と既存解説を読み込み中…';
      try{
        const [catalog,pub]=await Promise.all([fetchJson(API),published()]);
        if(!Array.isArray(catalog.songs))throw Error('登録曲の形式が不正です。');
        raw=localStorage.getItem(STORAGE);local=map(raw);remote=pub;songs=catalog.songs.filter(s=>record(s)&&validKey(key(s)));
        const old=team.value;team.replaceChildren(new Option('全12球団・その他',''),...[...new Set(songs.map(s=>String(s.team||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja')).map(t=>new Option(t,t)));team.value=Array.from(team.options).some(o=>o.value===old)?old:'';
        ready=true;status.textContent='登録曲を読み込みました。';
      }catch(e){status.textContent='読み込み失敗：'+e.message+'。再読み込みしてください。';}
      finally{busy=false;render();preview();}
    }
    function run(fn){return async()=>{try{await fn()}catch(e){status.textContent=e.message}};}
    for(const input of [team,query,filter,$('[data-active]'),$('[data-generic]'),$('[data-pitcher]')])input.addEventListener('input',render);
    protect.addEventListener('change',preview);
    section.addEventListener('settings-open',refresh);$('[data-reload]').onclick=refresh;
    $('[data-request]').onclick=run(()=>{if(!ready)return;const list=selected();if(!list.length||new Set(list.map(key)).size!==list.length)return;save({instructions,songs:list.map(s=>({...s,key:key(s)}))},'ouenka-explanation-request.json');status.textContent=list.length+'曲の依頼JSONを出力しました。';});
    file.onchange=run(async()=>{const token=++fileToken;pending=null;preview();if(!file.files[0])return;const v=JSON.parse(await file.files[0].text());if(token!==fileToken)return;plan(v,[],{},true);pending=v;preview();status.textContent='JSONを確認してください。まだ保存していません。';});
    apply.onclick=run(async()=>{
      if(busy||!ready||!pending)return;
      const candidate=pending, keep=protect.checked, before=raw, reviewedRemote=remote;
      const reviewed=rows.filter(accepted);
      if(!reviewed.length||apply.disabled)return;
      busy=true;apply.disabled=true;render();
      try{
        const fresh=await published();
        if(candidate!==pending||keep!==protect.checked||before!==localStorage.getItem(STORAGE)||!equal(fresh,reviewedRemote))throw Error('確認後にデータまたは選択が変更されました。再読み込みして確認してください。');
        const changes=plan(candidate,songs,{...fresh,...local},keep);
        if(changes.some(r=>['形式エラー','未登録曲','識別キー重複'].includes(r.status)))throw Error('エラーがあるため保存を中止しました。');
        const writes=changes.filter(accepted), updates=writes.filter(r=>r.status==='更新').length;
        if(!writes.length)return;
        if(!confirm(writes.length+'曲をこの端末に保存します。'+(updates?'既存解説 '+updates+'曲を上書きします。':'既存解説は上書きしません。')+'\n保存前にバックアップを作成します。続けますか？')){status.textContent='取り込みを中止しました。';return;}
        if(before!==localStorage.getItem(STORAGE))throw Error('別画面で解説が変更されたため中止しました。');
        // Do not commit if the backup cannot be stored. Only the explanation key is modified.
        const backup={createdAt:new Date().toISOString(),local:map(before),published:fresh};
        localStorage.setItem(BACKUP,JSON.stringify(backup));
        const next={...local,...Object.fromEntries(writes.map(r=>[r.key,r.value]))};
        localStorage.setItem(STORAGE,JSON.stringify(next));
        raw=localStorage.getItem(STORAGE);local=next;remote=fresh;pending=null;file.value='';
        status.textContent=writes.length+'曲を保存しました（上書き '+updates+'曲）。直前のバックアップを保存済みです。';
      }finally{busy=false;render();preview();}
    });
    $('[data-backup]').onclick=run(async()=>{const pub=await published();save({...pub,...map(localStorage.getItem(STORAGE))},'ouenka-explanations-backup-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');status.textContent='バックアップJSONを出力しました。';});
    $('[data-previous]').onclick=run(()=>{const b=JSON.parse(localStorage.getItem(BACKUP)||'null');if(!b||!record(b.local)||!record(b.published))throw Error('直前のバックアップはありません。');save({...b.published,...b.local},'ouenka-explanations-before-import.json');status.textContent='直前のバックアップを出力しました。';});
    $('[data-export]').onclick=run(async()=>{save({...await published(),...map(localStorage.getItem(STORAGE))},'song-explanations.json');status.textContent='公開用JSONを出力しました。まだ公開していません。';});
    render();
  }
  window.OuenkaExplanationSettings={install,plan,validate,key,instructions};
})();
