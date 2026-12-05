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
    if (previous?.entries === entries) return previous.output;
    const buffers = entries.map(({buffer}) => buffer);
    const peak = alignedMixPeak(buffers);
    let output = context.destination;
    if (peak > .98) {
      output = context.createGain();
      output.gain.value = .98 / peak;
      output.connect(context.destination);
    }
    mixOutputs.set(context, {entries,output});
    return output;
  }

  let semitones = 0;
  const shifted = new WeakMap();
  // Duration-preserving granular resampling with overlapping Hann windows.
  function shift(context, buffer) {
    if (!semitones) return buffer;
    const old = shifted.get(buffer);
    if (old?.key === semitones) return old.buffer;
    const ratio = 2 ** (semitones / 12), n = buffer.length;
    const out = context.createBuffer(buffer.numberOfChannels, n, buffer.sampleRate);
    const grain = Math.max(128, Math.round(buffer.sampleRate * .04 / 4) * 4), hop = grain / 4;
    const window = Float32Array.from({length:grain}, (_,i)=>.5-.5*Math.cos(2*Math.PI*i/grain));
    const weights = new Float32Array(n);
    const inputs = Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
    const outputs = inputs.map((_,i)=>out.getChannelData(i));
    for(let center=0;center<n+grain/2;center+=hop){
      for(let j=0;j<grain;j++){
        const t=center+j-grain/2;if(t<0||t>=n)continue;
        const pos=center+(j-grain/2)*ratio;
        if(pos<0||pos>=n-1)continue;
        const k=Math.floor(pos), f=pos-k, w=window[j];weights[t]+=w;
        for(let ch=0;ch<inputs.length;ch++)outputs[ch][t]+=w*(inputs[ch][k]*(1-f)+inputs[ch][k+1]*f);
      }
    }
    for(const data of outputs)for(let i=0;i<n;i++)if(weights[i]>1e-6)data[i]/=weights[i];
    shifted.set(buffer,{key:semitones,buffer:out});return out;
  }
  function source(context, buffer) {
    const node = context.createBufferSource();
    node.buffer = shift(context, buffer);
    return node;
  }

  window.OuenkaPlaybackSpeed = {source, getKey:()=>semitones, setKey:value=>{semitones=Math.max(-6,Math.min(6,Math.round(Number(value)||0)))}, bufferScale: () => 1, mixOutput, tuneAccompaniment};
})();
