'use strict';

// Radix-2 FFT. The inverse uses the same table with conjugated twiddles.
function transform(real, imag, order, cosine, sine, inverse) {
  const length = real.length;
  for (let i = 0; i < length; i++) {
    const j = order[i];
    if (j <= i) continue;
    const r = real[i], v = imag[i];
    real[i] = real[j];
    imag[i] = imag[j];
    real[j] = r;
    imag[j] = v;
  }
  for (let size = 2; size <= length; size *= 2) {
    const half = size / 2;
    const stride = length / size;
    for (let base = 0; base < length; base += size) {
      for (let k = 0; k < half; k++) {
        const a = base + k, b = a + half;
        const c = cosine[k * stride], s = sine[k * stride] * (inverse ? 1 : -1);
        const r = c * real[b] - s * imag[b], v = s * real[b] + c * imag[b];
        real[b] = real[a] - r;
        imag[b] = imag[a] - v;
        real[a] += r;
        imag[a] += v;
      }
    }
  }
}

function restoreTempo(samples, output, rate, ratio) {
  const size = 2 ** Math.round(Math.log2(rate * .046));
  const half = size / 2, hop = size / 4;
  const tau = 2 * Math.PI;
  const order = new Uint32Array(size);
  for (let i = 1; i < size; i++) order[i] = (order[i >> 1] >> 1) | ((i & 1) * half);
  const cosine = Float64Array.from(order, (_, i) => Math.cos(tau * i / size));
  const sine = Float64Array.from(order, (_, i) => Math.sin(tau * i / size));
  const window = Float64Array.from(cosine, value => Math.sqrt((1 - value) / 2));
  const spectra = samples.map(() => ({real: new Float64Array(size), imag: new Float64Array(size)}));
  const energies = samples.map(channel => {
    let sum = 0;
    for (let i = 0; i < channel.length; i += 47) sum += channel[i] ** 2;
    return sum;
  });
  const reference = energies.indexOf(Math.max(...energies));
  const magnitude = new Float64Array(half + 1);
  const angle = new Float64Array(half + 1);
  const previous = new Float64Array(half + 1);
  const phase = new Float64Array(half + 1);
  const rotation = new Float64Array(half + 1);
  const peaks = [];
  const length = output[0].length;
  let priorCenter = 0;

  for (let center = -hop; center < length + half; center += hop) {
    const inputCenter = Math.round(center / ratio);
    const inputHop = inputCenter - priorCenter;
    const first = center === -hop;
    for (let ch = 0; ch < samples.length; ch++) {
      const {real, imag} = spectra[ch];
      const input = samples[ch];
      for (let i = 0; i < size; i++) real[i] = (input[inputCenter - half + i] || 0) * window[i];
      imag.fill(0);
      transform(real, imag, order, cosine, sine, false);
      if (ch === reference) {
        for (let k = 0; k <= half; k++) {
          magnitude[k] = real[k] ** 2 + imag[k] ** 2;
          angle[k] = Math.atan2(imag[k], real[k]);
        }
      }
    }

    peaks.length = 0;
    for (let k = 1; k < half; k++) {
      if (magnitude[k] > magnitude[k - 1] && magnitude[k] >= magnitude[k + 1]) peaks.push(k);
    }
    let nearest = 0;
    for (let k = 0; k <= half; k++) {
      const expected = tau * k * inputHop / size;
      const difference = angle[k] - previous[k] - expected;
      const residual = difference - tau * Math.round(difference / tau);
      phase[k] = first ? angle[k] : phase[k] + (expected + residual) * hop / inputHop;
      phase[k] -= tau * Math.round(phase[k] / tau);
      previous[k] = angle[k];
    }
    // Rotate bins around each spectral peak together. Share the rotation
    // between channels so the left/right phase relationship is retained.
    for (let k = 1; k < half; k++) {
      while (nearest + 1 < peaks.length && 2 * k > peaks[nearest] + peaks[nearest + 1]) nearest++;
      const peak = peaks[nearest] ?? k;
      rotation[k] = phase[peak] - angle[peak];
    }
    for (let ch = 0; ch < samples.length; ch++) {
      const {real, imag} = spectra[ch];
      imag[0] = imag[half] = 0;
      for (let k = 1; k < half; k++) {
        const c = Math.cos(rotation[k]), s = Math.sin(rotation[k]);
        const r = c * real[k] - s * imag[k], v = s * real[k] + c * imag[k];
        real[k] = real[size - k] = r;
        imag[k] = v;
        imag[size - k] = -v;
      }
      transform(real, imag, order, cosine, sine, true);
      const start = center - half;
      const track = output[ch];
      // Four quarter-window hops sum to two after analysis and synthesis.
      for (let i = Math.max(0, -start); i < Math.min(size, length - start); i++) {
        track[start + i] += real[i] * window[i] / (2 * size);
      }
    }
    priorCenter = inputCenter;
  }
}

// Resample for exact pitch, then recover the original duration in the frequency domain.
function ouenkaTranspose(input, rate, steps, loopStart, reuseInput = false) {
  const ratio = 2 ** (steps / 12);
  const length = input[0].length;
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
    const result = new Float32Array(Math.ceil(length / ratio));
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

  const output = reuseInput ? input : input.map(() => new Float32Array(length));
  for (const channel of output) channel.fill(0);
  restoreTempo(samples, output, rate, ratio);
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
  let peak = 0;
  for (const channel of output) {
    for (const sample of channel) peak = Math.max(peak, Math.abs(sample));
  }
  if (peak > 1) {
    for (const channel of output) {
      for (let i = 0; i < channel.length; i++) channel[i] /= peak;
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
