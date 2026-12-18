(() => {
  'use strict';
  const dialog=document.getElementById('homeHummingDialog');
  const button=document.getElementById('humming-record');
  const label=button.querySelector('span');
  const status=document.getElementById('humming-status');
  const progress=document.getElementById('humming-progress');
  const coverage=document.getElementById('humming-coverage');
  const results=document.getElementById('humming-results');
  const list=document.getElementById('humming-list');
  const preview=document.getElementById('humming-preview');
  const maxSeconds=12;
  let recording=null;
  let indexPromise=null;
  let indexRefresh=null;
  let playing=null;
  let sessionGeneration=0;

  function showCoverage(index) {
    coverage.textContent='検索対象 '+index.songs.length+'曲 ／ 登録 '+index.total+'曲';
  }

  async function addNewSongs(index) {
    const catalog=await window.OuenkaCatalog.load();
    if (!catalog.length) return;
    const currentIds=new Set(catalog.map(song=>song.id));
    index.songs=index.songs.filter(song=>currentIds.has(song.id));
    index.total=catalog.length;
    const knownIds=new Set(index.knownIds || index.songs.map(song=>song.id));
    const unseen=catalog.filter(song=>!knownIds.has(song.id));
    if (!unseen.length) { showCoverage(index); return; }

    let cached={};
    const cacheKey='ouenkaHummingNewMelodiesV1';
    try { cached=JSON.parse(localStorage.getItem(cacheKey)||'{}') || {}; } catch {}
    const toLoad=[];
    function add(song,notes) {
      const {audioUrl}=window.OuenkaMedleyCore.registeredAudioUrls(song);
      index.songs.push({id:song.id,name:song.name,team:song.team,number:song.productionNumber,audio:audioUrl,notes,source:'midi'});
    }
    for (const song of unseen) {
      if (cached[song.id]?.length>=3) add(song,cached[song.id]);
      else toLoad.push(song);
    }
    showCoverage(index);
    if (!toLoad.length) return;
    await new Promise((resolve,reject)=>{
      if (window.JSZip) { resolve(); return; }
      const script=document.createElement('script');
      script.src='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
      script.onload=resolve;
      script.onerror=reject;
      document.head.append(script);
    });
    let cursor=0;
    async function worker() {
      while (cursor<toLoad.length) {
        const song=toLoad[cursor++];
        try {
          const notes=await window.OuenkaGarageBandMidi.readMelody(song);
          if (notes.length<3) continue;
          add(song,notes);
          cached[song.id]=notes;
          showCoverage(index);
        } catch {}
      }
    }
    await Promise.all(Array.from({length:Math.min(3,toLoad.length)}, worker));
    try { localStorage.setItem(cacheKey,JSON.stringify(cached)); } catch {}
  }

  function loadIndex() {
    if (indexPromise) return indexPromise;
    indexPromise=fetch('./humming-index.json?v=20261209')
      .then(response=>{
        if (!response.ok) throw Error('検索用の応援歌データを読み込めませんでした。');
        return response.json();
      })
      .then(index=>{
        if (!index.songs?.length) throw Error('検索用の応援歌データがありません。');
        showCoverage(index);
        indexRefresh=addNewSongs(index).catch(()=>{}).finally(()=>{indexRefresh=null;});
        return index;
      }).catch(error=>{indexPromise=null;throw error});
    return indexPromise;
  }

  function clearPreview() {
    preview.pause();
    if (playing) {
      playing.textContent='▶ 試聴';
      playing.setAttribute('aria-pressed','false');
    }
    playing=null;
  }

  function showResults(ranked, count, songs) {
    if (count<3) {
      status.textContent='音程を3音以上拾えませんでした。音が変化する2小節程度を、はっきり歌ってみてください。';
      return;
    }
    if (!ranked.length) {
      status.textContent='似ている曲が見つかりませんでした。別のフレーズでもう一度歌ってみてください。';
      return;
    }
    const byId=new Map(songs.map(song=>[song.id,song]));
    list.replaceChildren();
    for (const {id} of ranked) {
      const song=byId.get(id);
      if (!song) continue;
      const row=document.createElement('li');row.className='search-candidate lyric-search-candidate';row.style.listStyle='none';row.onclick=()=>{if(typeof selectSearchCandidate==='function'){const id='d1_'+song.id;const player=typeof d1Players!=='undefined'?d1Players[id]:null;if(player)selectSearchCandidate(id,player);else selectSearchCandidate(id,{name:song.name,team:song.team,productionNumber:song.number});}};
      const colors=window.OuenkaTeamColors;
      if(colors){row.style.setProperty('background',colors.css(colors.get(song.team),colors.getWidth(song.team)),'important');}
      const info=document.createElement('div');
      const title=document.createElement('strong');
      const team=document.createElement('small');
      const play=document.createElement('button');
      title.className="candidate-name";team.className="candidate-team";title.textContent=song.name;
      team.textContent=song.team+(Number(song.number)>1?' ・ 制作番号 '+song.number:'');
      play.type='button';
      play.className='humming-play';
      play.textContent='▶ 試聴';
      play.setAttribute('aria-pressed','false');
      play.setAttribute('aria-label',song.name+'の試聴');
      play.addEventListener('click',async(event)=>{event.stopPropagation();
        const wasPlaying=playing===play;
        clearPreview();
        if (wasPlaying) return;
        preview.src=song.audio;
        playing=play;
        play.textContent='■ 停止';
        play.setAttribute('aria-pressed','true');
        try { await preview.play(); }
        catch {
          if (playing!==play) return;
          clearPreview();
          status.textContent='試聴用の音源を再生できませんでした。';
        }
      });
      info.append(title,team);
      row.append(info,play);
      list.append(row);
    }
    results.hidden=false;
    results.scrollIntoView({block:"nearest"});
    status.textContent=ranked.length+'件の候補が見つかりました。'+(count<=4?' 短い鼻歌のため、試聴して確認してください。':'');
  }

  function analyze(samples,sampleRate,songs) {
    return new Promise((resolve,reject)=>{
      const worker=new Worker('./humming-worker.js?v=20261218-two-bars');
      const timeout=setTimeout(()=>finish(Error('検索に時間がかかりすぎました。もう一度お試しください。')),22000);
      function finish(error,value) {
        clearTimeout(timeout);
        worker.terminate();
        if (error) reject(error);
        else resolve(value);
      }
      worker.onmessage=({data})=>finish(data.error?Error(data.error):null,data);
      worker.onerror=()=>finish(Error('音程の解析を開始できませんでした。'));
      worker.postMessage({samples,sampleRate,songs:songs.map(({id,notes})=>({id,notes}))},[samples.buffer]);
    });
  }

  function release(session) {
    clearInterval(session.timer);
    session.processor.onaudioprocess=null;
    session.source.disconnect();
    session.processor.disconnect();
    session.gain.disconnect();
    session.stream.getTracks().forEach(track=>track.stop());
    session.context.close().catch(()=>{});
    restoreAudioSession(session.previousMode);
  }

  function restoreAudioSession(mode) {
    try { if (mode) navigator.audioSession.type=mode; } catch {}
  }

  async function finishCapture(session, error) {
    if (recording!==session) return;
    const generation=sessionGeneration;
    recording=null;
    release(session);
    progress.hidden=true;
    button.disabled=true;
    button.dataset.recording='false';
    label.textContent='録音を始める';
    status.textContent='録音から音程を読み取り中…';
    try {
      if (error) throw error;
      if (!session.length) throw Error('マイクの音が届きませんでした。使用する入力機器を確認してください。');
      const samples=new Float32Array(session.length);
      let offset=0;
      for (const chunk of session.chunks) {
        samples.set(chunk,offset);
        offset+=chunk.length;
      }
      const index=await loadIndex();
      // Give newly registered songs a brief chance to finish indexing without
      // making the user wait for all GarageBand downloads on every search.
      if(indexRefresh) {
        status.textContent='検索対象を確認中…';
        await Promise.race([indexRefresh,new Promise(resolve=>setTimeout(resolve,3500))]);
      }
      if (generation!==sessionGeneration) return;
      status.textContent='音程とリズムを照合中…';
      const songs=index.songs.slice();
      const {results,count}=await analyze(samples,session.sampleRate,songs);
      if (generation===sessionGeneration) showResults(results,count,songs);
    } catch (failure) {
      if (generation===sessionGeneration) status.textContent=failure.message;
    } finally {
      button.disabled=false;
    }
  }

  function microphoneMessage(error) {
    const messages={
      NotAllowedError:'マイクの使用が許可されていません。ブラウザのサイト設定でマイクを許可してください。',
      NotFoundError:'マイクが見つかりません。端末の入力機器を確認してください。',
      NotReadableError:'マイクを起動できませんでした。通話や他の録音アプリを閉じてからお試しください。',
      AbortError:'マイクの起動が中断されました。もう一度お試しください。',
      SecurityError:'このブラウザではマイクの使用が制限されています。SafariやChromeで直接開いてください。'
    };
    return messages[error.name] || '録音を開始できませんでした。' + (error.name ? '（'+error.name+'）' : '');
  }

  let pageActive=true;
  button.addEventListener('click',async()=>{
    if (recording) { finishCapture(recording); return; }
    if (!navigator.mediaDevices?.getUserMedia) {
      status.textContent='マイクを使えるHTTPSページをSafariやChromeで直接開いてください。';
      return;
    }
    clearPreview();
    results.hidden=true;
    button.disabled=true;
    status.textContent='マイクの許可を確認中…';
    const generation=sessionGeneration;
    let context,stream,previousMode;
    try {
      try {
        previousMode=navigator.audioSession?.type;
        if (previousMode) navigator.audioSession.type='play-and-record';
      } catch {}
      const AudioContextClass=window.AudioContext||window.webkitAudioContext;
      context=new AudioContextClass();
      context.resume().catch(()=>{});
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if (!pageActive || generation!==sessionGeneration) throw new DOMException('Page closed','AbortError');
      const source=context.createMediaStreamSource(stream);
      const processor=context.createScriptProcessor(2048,1,1);
      const gain=context.createGain();
      gain.gain.value=0;
      const session={context,stream,source,processor,gain,previousMode,chunks:[],length:0,sampleRate:context.sampleRate};
      processor.onaudioprocess=({inputBuffer})=>{
        if (recording!==session) return;
        const samples=inputBuffer.getChannelData(0);
        const remaining=maxSeconds*session.sampleRate-session.length;
        if (remaining<=0) return;
        const chunk=samples.slice(0,remaining);
        session.chunks.push(chunk);
        session.length+=chunk.length;
      };
      source.connect(processor);
      processor.connect(gain);
      gain.connect(context.destination);
      recording=session;
      context.resume().catch(()=>{});
      stream.getAudioTracks().forEach(track=>track.addEventListener('ended',()=>{
        finishCapture(session,Error('マイクの接続が切れました。もう一度お試しください。'));
      },{once:true}));
      const start=performance.now();
      session.timer=setInterval(()=>{
        const elapsed=(performance.now()-start)/1000;
        progress.value=elapsed;
        if (elapsed>=maxSeconds) finishCapture(session);
      },100);
      progress.value=0;
      progress.hidden=false;
      button.disabled=false;
      button.dataset.recording='true';
      label.textContent='録音を止めて検索';
      status.textContent='録音中。まずは2小節（3〜4秒程度）歌ったら停止して検索。最長12秒。';
    } catch (error) {
      stream?.getTracks().forEach(track=>track.stop());
      context?.close().catch(()=>{});
      restoreAudioSession(previousMode);
      if (generation===sessionGeneration) status.textContent=microphoneMessage(error);
      button.disabled=false;
    }
  });

  preview.addEventListener('ended',clearPreview);
  function closeSearch() {
    sessionGeneration++;
    if (recording) {
      const session=recording;
      recording=null;
      release(session);
      button.disabled=false;
    }
    progress.hidden=true;
    button.dataset.recording='false';
    label.textContent='録音を始める';
    status.textContent='';
    clearPreview();
  }
  function prepare() {
    loadIndex().catch(error=>{if (!recording && !button.disabled) status.textContent=error.message;});
  }
  if (dialog) {
    document.getElementById('humming-close').onclick=()=>{dialog.hidden=true;closeSearch()};
    dialog.addEventListener('close',closeSearch);
    document.addEventListener('click',event=>{
      const link=event.target.closest('a[href="humming.html"]');
      if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const menu=link.closest('dialog');
      if (menu?.open) menu.close();
      dialog.hidden=false;dialog.scrollIntoView({block:"center"});
      prepare();
    });
  } else {
    prepare();
  }
  window.addEventListener('pagehide',()=>{
    pageActive=false;
    closeSearch();
  });
  window.addEventListener('pageshow',()=>{pageActive=true;});
})();
