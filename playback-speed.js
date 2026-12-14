(() => {
  'use strict';

  const adjustedAccompaniments = new WeakMap();

  function tuneAccompaniment(context, song, buffer) {
    const name = String(song?.name || song?.player_name || song?.playerName || '')
      .normalize('NFKC').replace(/\s+/g, '');
    if (name !== '西川龍馬(天賦)' || !buffer) return buffer;
    const cached = adjustedAccompaniments.get(buffer);
    if (cached) return cached;
    // First-order high shelf: keep the bass and body, gently attenuate the upper band.
    const cutoff = Math.min(6200, buffer.sampleRate * .4);
    const g = Math.tan(Math.PI * cutoff / buffer.sampleRate);
    const weight = g / (1 + g);
    const highGain = 10 ** (-3 / 20);
    const output = context.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const input = buffer.getChannelData(ch), result = output.getChannelData(ch);
      let lowState = 0;
      for (let i = 0; i < input.length; i++) {
        const delta = (input[i] - lowState) * weight;
        const low = lowState + delta;
        lowState = low + delta;
        result[i] = low + (input[i] - low) * highGain;
      }
    }
    adjustedAccompaniments.set(buffer, output);
    return output;
  }

  const mixOutputs = new WeakMap();

  function alignedMixPeak(buffers) {
    let peak = 0;
    const channels = Math.max(...buffers.map(buffer => buffer.numberOfChannels));
    const length = Math.max(...buffers.map(buffer => buffer.length));
    for (let ch = 0; ch < channels; ch++) {
      const tracks = buffers.map(buffer => buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1)));
      for (let i = 0; i < length; i++) {
        let sample = 0;
        for (const track of tracks) if (i < track.length) sample += track[i];
        const magnitude = Math.abs(sample);
        if (magnitude > peak) peak = magnitude;
      }
    }
    return peak;
  }

  function mixOutput(context, entries) {
    if (!entries.length || entries.some(entry => entry.start !== entries[0].start)) return context.destination;
    const previous = mixOutputs.get(context);
    if (previous?.entries === entries && previous.key === semitones) return previous.output;
    const buffers = entries.map(({buffer}) => shift(context, buffer));
    const peak = alignedMixPeak(buffers);
    let output = context.destination;
    if (peak > .98) {
      output = context.createGain();
      output.gain.value = .98 / peak;
      output.connect(context.destination);
    }
    mixOutputs.set(context, {entries,key:semitones,output});
    return output;
  }

  let semitones = 0;
  const cache = new Map();
  const loopStarts = new WeakMap();
  const workerURL = new URL('pitch-worker.js?v=20261208-pitch-continuity', document.currentScript.src);
  let cacheBytes = 0;
  let worker;
  let requestId = 0;
  const jobs = new Map();

  function cached(buffer, steps) {
    const record = cache.get(buffer);
    const result = record?.get(steps);
    if (result) {
      record.delete(steps);
      record.set(steps, result);
      cache.delete(buffer);
      cache.set(buffer, record);
    }
    return result;
  }

  function remember(buffer, steps, output) {
    if (cached(buffer, steps)) return;
    const record = cache.get(buffer) || new Map();
    cache.delete(buffer);
    cache.set(buffer, record);
    record.set(steps, output);
    const bytes = item => item.length * item.numberOfChannels * 4;
    cacheBytes += bytes(output);
    while (cacheBytes > 48 * 1024 * 1024 && cache.size > 1) {
      const [oldBuffer, oldRecord] = cache.entries().next().value;
      for (const item of oldRecord.values()) cacheBytes -= bytes(item);
      cache.delete(oldBuffer);
    }
    while (cacheBytes > 48 * 1024 * 1024 && record.size > 1) {
      const [oldKey, oldOutput] = record.entries().next().value;
      record.delete(oldKey);
      cacheBytes -= bytes(oldOutput);
    }
  }

  function channels(buffer, copy = false) {
    return Array.from({length: buffer.numberOfChannels}, (_, index) => {
      const data = buffer.getChannelData(index);
      return copy ? data.slice() : data;
    });
  }

  function makeBuffer(context, buffer, data) {
    const result = context.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    data.forEach((channel, index) => result.copyToChannel(channel, index));
    return result;
  }

  function render(context, buffer, steps, signal) {
    signal?.throwIfAborted();
    if (!worker) {
      worker = new Worker(workerURL);
      worker.onmessage = ({data: {id, output, error}}) => {
        const job = jobs.get(id);
        jobs.delete(id);
        if (error) job?.reject(Error(error));
        else job?.resolve(output);
      };
      worker.onerror = error => {
        for (const job of jobs.values()) job.reject(Error(error.message));
        jobs.clear();
        worker.terminate();
        worker = null;
      };
    }
    const id = ++requestId;
    const input = channels(buffer, true);
    return new Promise((resolve, reject) => {
      const abort = () => {
        // A synchronous worker transform cannot process cancellation messages.
        // Terminate it so CPU work stops immediately, then recreate on demand.
        const previous = worker;
        worker = null;
        previous?.terminate();
        for (const job of jobs.values()) job.reject(signal.reason);
        jobs.clear();
      };
      const finish = callback => value => {
        signal?.removeEventListener('abort', abort);
        callback(value);
      };
      jobs.set(id, {resolve:finish(resolve), reject:finish(reject)});
      signal?.addEventListener('abort', abort, {once:true});
      try {
        worker.postMessage({id, input, rate: buffer.sampleRate, steps, loopStart: loopStarts.get(buffer)},
          input.map(channel => channel.buffer));
      } catch (error) {
        const job = jobs.get(id);
        jobs.delete(id);
        job?.reject(error);
      }
    }).then(data => {
      signal?.throwIfAborted();
      return makeBuffer(context, buffer, data);
    });
  }

  function needsKeyRender(entries, steps) {
    return !!steps && !!entries?.some(({buffer}) => !cache.get(buffer)?.has(steps));
  }

  async function prepareKey(context, entries, steps, loopStart, signal) {
    signal?.throwIfAborted();
    if (!context || !entries?.length || !steps) return;
    const buffers = [...new Set(entries.map(({buffer}) => buffer))];
    if (loopStart > 0 && buffers.length === 1) loopStarts.set(buffers[0], loopStart);
    for (const buffer of buffers) {
      if (cached(buffer, steps)) continue;
      const output = await render(context, buffer, steps, signal);
      signal?.throwIfAborted();
      remember(buffer, steps, output);
    }
  }

  function shift(context, buffer) {
    if (!semitones) return buffer;
    const ready = cached(buffer, semitones);
    if (ready) return ready;
    const data = ouenkaTranspose(channels(buffer), buffer.sampleRate, semitones, loopStarts.get(buffer));
    const output = makeBuffer(context, buffer, data);
    remember(buffer, semitones, output);
    return output;
  }

  function prepare(context, entries) {
    if (semitones) for (const {buffer} of entries || []) shift(context, buffer);
  }

  function source(context, buffer) {
    const node = context.createBufferSource();
    node.buffer = shift(context, buffer);
    return node;
  }

  const switchLead = .04;
  const fadeTime = .015;
  const connections = new WeakMap();
  let switching = false;

  function duringSwitch(action) {
    switching = true;
    try { return action(); }
    finally { switching = false; }
  }

  function startTime(context, delay) {
    return context.currentTime + (switching ? switchLead : delay);
  }

  function connect(node, context, output, when) {
    const gain = context.createGain();
    connections.set(node, gain);
    node.connect(gain);
    gain.connect(output);
    if (switching && context.state === 'running' && when !== undefined) {
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(1, when + fadeTime);
    }
    node.addEventListener('ended', () => gain.disconnect(), {once: true});
  }

  function retire(sources, context, when) {
    for (const node of sources) {
      try {
        const gain = connections.get(node)?.gain;
        if (switching && gain && context.state === 'running') {
          gain.setValueAtTime(1, when);
          gain.linearRampToValueAtTime(0, when + fadeTime);
          node.stop(when + fadeTime);
        } else {
          node.stop();
          node.disconnect();
        }
      } catch {}
    }
  }

  window.OuenkaPlaybackSpeed = {source, prepare, prepareKey, needsKeyRender, connect, retire, startTime, duringSwitch, switchLead, getKey:()=>semitones, setKey:value=>{semitones=Math.max(-6,Math.min(6,Math.round(Number(value)||0)))}, bufferScale: () => 1, mixOutput, tuneAccompaniment};
})();
