(() => {
  'use strict';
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
  let playing=null;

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
      if (cached[song.id]?.length>=5) add(song,cached[song.id]);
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
          if (notes.length<5) continue;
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
        addNewSongs(index).catch(()=>{});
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
    if (count<5) {
      status.textContent='音程を5音以上拾えませんでした。少し長めに、はっきり歌ってみてください。';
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
      const row=document.createElement('li');
      const info=document.createElement('div');
      const title=document.createElement('strong');
      const team=document.createElement('small');
      const play=document.createElement('button');
      title.textContent=song.name;
      team.textContent=song.team+(Number(song.number)>1?' ・ 制作番号 '+song.number:'');
      play.type='button';
      play.className='humming-play';
      play.textContent='▶ 試聴';
      play.setAttribute('aria-pressed','false');
      play.setAttribute('aria-label',song.name+'の試聴');
      play.addEventListener('click',async()=>{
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
    status.textContent=ranked.length+'件の候補が見つかりました。';
  }

  function analyze(buffer,songs) {
    return new Promise((resolve,reject)=>{
      const worker=new Worker('./humming-worker.js?v=20261209');
      const timeout=setTimeout(()=>finish(Error('検索に時間がかかりすぎました。もう一度お試しください。')),15000);
      function finish(error,value) {
        clearTimeout(timeout);
        worker.terminate();
        if (error) reject(error);
        else resolve(value);
      }
      worker.onmessage=({data})=>finish(data.error?Error(data.error):null,data);
      worker.onerror=()=>finish(Error('音程の解析を開始できませんでした。'));
      const samples=buffer.getChannelData(0).slice();
      worker.postMessage({samples,sampleRate:buffer.sampleRate,songs:songs.map(({id,notes})=>({id,notes}))},[samples.buffer]);
    });
  }

  function stopCapture(session) {
    if (session.recorder.state!=='inactive') session.recorder.stop();
    session.stream.getTracks().forEach(track=>track.stop());
    clearInterval(session.timer);
  }

  async function finishCapture(session, error) {
    if (recording!==session) return;
    recording=null;
    session.stream.getTracks().forEach(track=>track.stop());
    clearInterval(session.timer);
    progress.hidden=true;
    button.disabled=true;
    button.dataset.recording='false';
    label.textContent='録音を始める';
    status.textContent='録音から音程を読み取り中…';
    try {
      if (error) throw error;
      if (!session.chunks.length) throw Error('録音できませんでした。マイクを確認してください。');
      const index=await loadIndex();
      const audio=new Blob(session.chunks,{type:session.recorder.mimeType});
      const buffer=await session.context.decodeAudioData(await audio.arrayBuffer());
      const songs=index.songs.slice();
      const {results,count}=await analyze(buffer,songs);
      showResults(results,count,songs);
    } catch (failure) {
      status.textContent=failure.name==='EncodingError'?'録音を読み取れませんでした。少し長めに歌ってみてください。':failure.message;
    } finally {
      session.context.close().catch(()=>{});
      button.disabled=false;
    }
  }

  button.addEventListener('click',async()=>{
    if (recording) {
      stopCapture(recording);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      status.textContent='マイク録音が使えるブラウザで開いてください。';
      return;
    }
    clearPreview();
    results.hidden=true;
    button.disabled=true;
    status.textContent='マイクの許可を確認中…';
    let context,stream;
    try {
      const AudioContextClass=window.AudioContext||window.webkitAudioContext;
      context=new AudioContextClass();
      context.resume().catch(()=>{});
      stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}});
      const recorder=new MediaRecorder(stream);
      const session={context,stream,recorder,chunks:[],timer:null};
      recorder.ondataavailable=event=>{if(event.data.size)session.chunks.push(event.data)};
      recorder.onerror=()=>finishCapture(session,Error('録音中にエラーが発生しました。'));
      recorder.onstop=()=>finishCapture(session);
      recorder.start();
      recording=session;
      const start=performance.now();
      session.timer=setInterval(()=>{
        const elapsed=(performance.now()-start)/1000;
        progress.value=elapsed;
        if (elapsed>=maxSeconds) stopCapture(session);
      },100);
      progress.value=0;
      progress.hidden=false;
      button.disabled=false;
      button.dataset.recording='true';
      label.textContent='録音を止めて検索';
      status.textContent='録音中です。最長12秒で検索を始めます。';
    } catch (error) {
      stream?.getTracks().forEach(track=>track.stop());
      context?.close().catch(()=>{});
      status.textContent=error.name==='NotAllowedError'?'ブラウザの設定でマイクを許可してください。':'マイクを開けませんでした。';
      button.disabled=false;
    }
  });

  preview.addEventListener('ended',clearPreview);
  window.addEventListener('pagehide',()=>{
    const session=recording;
    if (session) {
      recording=null;
      stopCapture(session);
      session.context.close().catch(()=>{});
    }
    clearPreview();
  });
  loadIndex().catch(error=>{status.textContent=error.message});
})();
