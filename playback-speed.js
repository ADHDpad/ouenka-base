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
  function shift(context, buffer, reference = null, positions = null) {
    if (!semitones) return buffer;
    const old = shifted.get(buffer);
    if (!positions && old?.key === semitones) return old.buffer;
    const ratio = 2 ** (semitones / 12), n = buffer.length;
    const out = context.createBuffer(buffer.numberOfChannels, n, buffer.sampleRate);
    // Waveform-aligned overlap-add: align adjacent grains before crossfading.
    const hop = Math.max(128, Math.round(buffer.sampleRate * .025));
    const search = Math.round(buffer.sampleRate * .012);
    const inputs = Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
    const outputs = inputs.map((_,i)=>out.getChannelData(i));
    function sample(x,p){
      if(p<0||p>=n)return 0;
      const k=Math.floor(p), f=p-k;
      const a=x[Math.max(0,k-1)], b=x[k], c=x[Math.min(n-1,k+1)], d=x[Math.min(n-1,k+2)];
      return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
    }
    const ref=reference || inputs[0];
    let previous=0;
    for(let t=0;t<n;t+=hop){
      let best=t;
      if(positions && positions[t/hop] !== undefined){best=positions[t/hop];}
      else if(t){
        let score=-Infinity;
        const stride=Math.max(4,Math.round(buffer.sampleRate/8000));
        const step=Math.max(2,Math.round(buffer.sampleRate/12000));
        for(let p=Math.max(0,t-search);p<=Math.min(n-1,t+search);p+=step){
          let xy=0,xx=0,yy=0;
          for(let j=0;j<hop;j+=stride){
            const x=sample(ref,previous+(hop+j)*ratio), y=sample(ref,p+j*ratio);
            xy+=x*y;xx+=x*x;yy+=y*y;
          }
          const v=xy/Math.sqrt(xx*yy+1e-12)-.025*Math.abs(p-t)/Math.max(1,search);
          if(v>score){score=v;best=p;}
        }
      }
      if(positions)positions[t/hop]=best;
      for(let j=0;j<hop&&t+j<n;j++){
        const w=t? .5-.5*Math.cos(Math.PI*j/hop):1;
        for(let ch=0;ch<inputs.length;ch++){
          const x=inputs[ch];
          outputs[ch][t+j]=w*sample(x,best+j*ratio)+(t?(1-w)*sample(x,previous+(hop+j)*ratio):0);
        }
      }
      previous=best;
    }
    shifted.set(buffer,{key:semitones,buffer:out});return out;
  }
  const prepared = new WeakMap();
  function prepare(context, entries) {
    if (!semitones || !entries?.length) return;
    if (prepared.get(entries) === semitones && entries.every(e=>shifted.get(e.buffer)?.key===semitones)) return;
    const groups = new Map();
    for (const e of entries) {
      const key = `${e.start}:${e.buffer.sampleRate}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e.buffer);
    }
    for (const buffers of groups.values()) {
      if (buffers.length===1) {shift(context,buffers[0]);continue;}
      buffers.sort((a,b)=>b.length-a.length);
      const reference = new Float32Array(buffers[0].length);
      for (const b of buffers) for(let ch=0;ch<b.numberOfChannels;ch++) {
        const x=b.getChannelData(ch);for(let i=0;i<x.length;i++) reference[i]+=x[i]/b.numberOfChannels;
      }
      const positions=[];
      for(const b of buffers) shift(context,b,reference,positions);
    }
    prepared.set(entries,semitones);
  }
  function source(context, buffer) {
    const node = context.createBufferSource();
    node.buffer = shift(context, buffer);
    return node;
  }

  window.OuenkaPlaybackSpeed = {source, prepare, getKey:()=>semitones, setKey:value=>{semitones=Math.max(-6,Math.min(6,Math.round(Number(value)||0)))}, bufferScale: () => 1, mixOutput, tuneAccompaniment};
})();
