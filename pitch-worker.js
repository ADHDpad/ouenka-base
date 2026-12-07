'use strict';

// Resample for exact pitch, then restore the original duration by matching
// overlapping waveforms. All channels use the same offsets.
function ouenkaTranspose(input, rate, steps, loopStart, reuseInput = false) {
  const ratio = 2 ** (steps / 12);
  const length = input[0].length;
  const width = Math.max(16, Math.round(rate * .024));
  const search = Math.round(rate * .012);
  const stride = Math.max(2, Math.round(rate / 6500));
  const radius = 12;
  const phases = 256;
  const cutoff = Math.min(1, 1 / ratio) * .94;
  const kernel = new Float32Array(phases * radius * 2);
  for (let phase = 0; phase < phases; phase++) {
    const start = phase * radius * 2;
    let sum = 0;
    for (let tap = 0; tap < radius * 2; tap++) {
      const x = tap - radius + 1 - phase / phases;
      const sinc = x ? Math.sin(Math.PI * x * cutoff) / (Math.PI * x) : cutoff;
      const weight = .5 + .5 * Math.cos(Math.PI * x / radius);
      kernel[start + tap] = sinc * weight;
      sum += kernel[start + tap];
    }
    for (let tap = 0; tap < radius * 2; tap++) kernel[start + tap] /= sum;
  }

  const samples = input.map(channel => {
    const padded = new Float32Array(length + 2 * radius);
    padded.set(channel, radius);
    const result = new Float32Array(Math.ceil(length / ratio) + 2 * width + search + 2);
    const count = Math.ceil(length / ratio);
    for (let i = 0; i < count; i++) {
      const position = i * ratio;
      const left = Math.floor(position);
      const weights = Math.floor((position - left) * phases) * radius * 2;
      let value = 0;
      for (let tap = 0; tap < radius * 2; tap++) {
        value += padded[left + 1 + tap] * kernel[weights + tap];
      }
      result[i] = value;
    }
    return result;
  });

  // Use the strongest channel as the reference to avoid cancellations when
  // the left and right channels have opposite polarity.
  const reference = samples.reduce((best, channel) => {
    const energy = values => {
      let total = 0;
      for (let i = 0; i < values.length; i += 53) total += values[i] ** 2;
      return total;
    };
    return energy(channel) > energy(best) ? channel : best;
  });
  const output = reuseInput ? input : input.map(() => new Float32Array(length));
  const fade = Float32Array.from({length: width}, (_, i) => .5 - .5 * Math.cos(Math.PI * i / width));
  let previous = 0;
  for (let at = 0; at < length; at += width) {
    const expected = Math.round(at / ratio);
    const remaining = Math.min(width, length - at);
    let selected = expected;
    if (at) {
      const before = previous + width;
      let referenceEnergy = 0;
      for (let j = 0; j < remaining; j += stride) referenceEnergy += reference[before + j] ** 2;
      if (referenceEnergy > 1e-8) {
        let best = -Infinity;
        const score = candidate => {
          let dot = 0;
          let energy = 0;
          for (let j = 0; j < remaining; j += stride) {
            const sample = reference[candidate + j];
            dot += reference[before + j] * sample;
            energy += sample * sample;
          }
          return dot / Math.sqrt(referenceEnergy * energy + 1e-20) -
            .07 * Math.abs(candidate - expected) / search;
        };
        const low = Math.max(0, expected - search);
        const high = expected + search;
        for (let candidate = low; candidate <= high; candidate += stride) {
          const value = score(candidate);
          if (value > best) {
            best = value;
            selected = candidate;
          }
        }
        const coarse = selected;
        for (let candidate = Math.max(low, coarse - stride + 1); candidate <= Math.min(high, coarse + stride - 1); candidate++) {
          const value = score(candidate);
          if (value > best) {
            best = value;
            selected = candidate;
          }
        }
      }
    }
    for (let ch = 0; ch < input.length; ch++) {
      for (let j = 0; j < remaining; j++) {
        const next = samples[ch][selected + j];
        const old = samples[ch][previous + width + j];
        output[ch][at + j] = at ? old + (next - old) * fade[j] : next;
      }
    }
    previous = selected;
  }

  const split = Math.round(loopStart * rate);
  if (split > 0 && split < length) {
    const tail = Math.min(Math.round(rate * .003), length - split);
    for (const channel of output) {
      const difference = channel[split] - channel[length - 1];
      for (let i = 0; i < tail; i++) {
        channel[length - 1 - i] += difference * (.5 + .5 * Math.cos(Math.PI * i / tail));
      }
    }
  }
  return output;
}

if (typeof document === 'undefined') {
  self.onmessage = ({data: {id, input, rate, steps, loopStart}}) => {
    try {
      const output = ouenkaTranspose(input, rate, steps, loopStart, true);
      self.postMessage({id, output}, output.map(channel => channel.buffer));
    } catch (error) {
      self.postMessage({id, error: error.message});
    }
  };
}
