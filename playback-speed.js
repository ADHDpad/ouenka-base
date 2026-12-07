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
  const shifted = new WeakMap();
  const tau = 2 * Math.PI;
  const wrapPhase = phase => phase - tau * Math.round(phase / tau);
  const plans = new Map();

  function fftPlan(size) {
    if (plans.has(size)) return plans.get(size);
    const reverse = new Uint16Array(size);
    const cos = new Float64Array(size / 2);
    const sin = new Float64Array(size / 2);
    const window = new Float64Array(size);
    for (let i = 1; i < size; i++) reverse[i] = (reverse[i >> 1] >> 1) | ((i & 1) * (size / 2));
    for (let i = 0; i < size; i++) {
      window[i] = .5 - .5 * Math.cos(tau * i / size);
      if (i < size / 2) {
        cos[i] = Math.cos(tau * i / size);
        sin[i] = Math.sin(tau * i / size);
      }
    }
    const plan = {reverse, cos, sin, window};
    plans.set(size, plan);
    return plan;
  }

  function fft(real, imag, {reverse, cos, sin}, inverse = false) {
    const size = real.length;
    for (let i = 0; i < size; i++) {
      const j = reverse[i];
      if (j <= i) continue;
      const r = real[i], q = imag[i];
      real[i] = real[j]; imag[i] = imag[j];
      real[j] = r; imag[j] = q;
    }
    for (let length = 2; length <= size; length *= 2) {
      const half = length / 2;
      const step = size / length;
      for (let start = 0; start < size; start += length) {
        for (let i = 0; i < half; i++) {
          const a = start + i, b = a + half;
          const c = cos[i * step], s = sin[i * step] * (inverse ? 1 : -1);
          const r = real[b] * c - imag[b] * s;
          const q = imag[b] * c + real[b] * s;
          real[b] = real[a] - r;
          imag[b] = imag[a] - q;
          real[a] += r;
          imag[a] += q;
        }
      }
    }
  }

  function shift(context, buffer) {
    if (!semitones) return buffer;
    const cached = shifted.get(buffer);
    if (cached?.key === semitones) return cached.buffer;

    const ratio = 2 ** (semitones / 12);
    const size = buffer.sampleRate > 50000 ? 4096 : 2048;
    const half = size / 2;
    const hop = size / 4;
    const plan = fftPlan(size);
    const out = context.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    const channels = Array.from({length:buffer.numberOfChannels}, (_, ch) => ({
      input:buffer.getChannelData(ch), output:out.getChannelData(ch),
      real:new Float64Array(size), imag:new Float64Array(size)
    }));
    const previous = new Float64Array(half + 1);
    const synthesis = new Float64Array(half + 1);
    const phaseOffset = new Float64Array(half + 1);
    const magnitude = new Float64Array(half + 1);
    const indices = [];
    const blend = [];
    const windowWeight = [];
    const radius = Math.ceil(half / ratio) - 1;
    const normalization = new Float64Array(hop);
    for (let offset = -radius; offset <= radius; offset++) {
      const position = half + offset * ratio;
      const index = Math.floor(position);
      const fraction = position - index;
      const weight = plan.window[index] * (1 - fraction) + (plan.window[index + 1] ?? 0) * fraction;
      indices.push(index);
      blend.push(fraction);
      windowWeight.push(weight);
      normalization[(offset % hop + hop) % hop] += weight * weight;
    }
    const cutoff = Math.min(half, half / ratio);
    const peaks = new Int32Array(half + 2);
    const first = -Math.ceil(radius / hop) * hop;

    // Stretch with a phase vocoder, then resample each synthesis window onto the
    // original timeline. A shared phase correction keeps the stereo image aligned.
    for (let center = first; center < buffer.length + radius; center += hop) {
      const start = center - half;
      for (const {input, real, imag} of channels) {
        for (let i = 0; i < size; i++) {
          real[i] = (input[start + i] ?? 0) * plan.window[i];
          imag[i] = 0;
        }
        fft(real, imag, plan);
      }
      for (let bin = 0; bin <= half; bin++) {
        let real = 0, imag = 0;
        for (const channel of channels) {
          real += channel.real[bin];
          imag += channel.imag[bin];
        }
        const firstChannel = channels[0];
        const firstPower = firstChannel.real[bin] ** 2 + firstChannel.imag[bin] ** 2;
        if (real * real + imag * imag < .01 * firstPower) {
          real = firstChannel.real[bin];
          imag = firstChannel.imag[bin];
        }
        magnitude[bin] = real * real + imag * imag;
        const phase = Math.atan2(imag, real);
        const advance = tau * bin * hop / size;
        const deviation = wrapPhase(phase - previous[bin] - advance);
        synthesis[bin] = center === first ? phase : wrapPhase(synthesis[bin] + ratio * (advance + deviation));
        previous[bin] = phase;
        phaseOffset[bin] = synthesis[bin] - phase;
      }
      let count = 1;
      peaks[0] = 0;
      for (let bin = 1; bin < half; bin++) {
        if (magnitude[bin] > magnitude[bin - 1] && magnitude[bin] >= magnitude[bin + 1]) peaks[count++] = bin;
      }
      peaks[count] = half;
      let peak = 0;
      for (let bin = 0; bin <= half; bin++) {
        if (peak < count && 2 * bin > peaks[peak] + peaks[peak + 1]) peak++;
        const correction = phaseOffset[peaks[peak]];
        const gain = Math.max(0, Math.min(1, (cutoff - bin) / 8));
        const c = Math.cos(correction) * gain, s = Math.sin(correction) * gain;
        for (const {real, imag} of channels) {
          const r = real[bin] * c - imag[bin] * s;
          const q = real[bin] * s + imag[bin] * c;
          real[bin] = r;
          imag[bin] = bin === 0 || bin === half ? 0 : q;
          if (bin > 0 && bin < half) {
            real[size - bin] = r;
            imag[size - bin] = -q;
          }
        }
      }
      for (const {real, imag, output} of channels) {
        fft(real, imag, plan, true);
        const low = Math.max(-radius, -center);
        const high = Math.min(radius, output.length - 1 - center);
        for (let offset = low; offset <= high; offset++) {
          const i = offset + radius;
          const from = indices[i], f = blend[i];
          const interpolated = real[from] * (1 - f) + (real[from + 1] ?? 0) * f;
          output[center + offset] += interpolated * windowWeight[i] /
            (size * normalization[(offset % hop + hop) % hop]);
        }
      }
    }
    shifted.set(buffer, {key:semitones, buffer:out});
    return out;
  }

  function prepare(context, entries) {
    if (semitones) for (const {buffer} of entries || []) shift(context, buffer);
  }

  function source(context, buffer) {
    const node = context.createBufferSource();
    node.buffer = shift(context, buffer);
    return node;
  }

  window.OuenkaPlaybackSpeed = {source, prepare, getKey:()=>semitones, setKey:value=>{semitones=Math.max(-6,Math.min(6,Math.round(Number(value)||0)))}, bufferScale: () => 1, mixOutput, tuneAccompaniment};
})();
