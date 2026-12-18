'use strict';

// Waveform-similarity overlap-add (WSOLA). Unlike resampling, samples inside
// each grain play at the original sample rate, preserving musical pitch.
// A shared splice location for every channel preserves the stereo image.
function stretchSection(input, rate, speed, length) {
  const size = input[0].length;
  const output = input.map(() => new Float32Array(length));
  if (!size || !length) return output;
  const overlap = Math.max(16, Math.round(rate * .020));
  const window = 2 * overlap;
  const search = Math.round(rate * .012);
  const stride = Math.max(1, Math.round(rate / 11025));
  const first = Math.min(window, length, size);
  for (let ch = 0; ch < input.length; ch++) output[ch].set(input[ch].subarray(0, first));
  if (length <= first) return output;
  // Use both channels in the score; anti-phase stereo must not cancel.
  for (let at = overlap; at < length; at += overlap) {
    const ideal = Math.round(at * speed);
    const lo = Math.max(0, ideal - search);
    const hi = Math.min(size - 1, ideal + search);
    const count = Math.min(overlap, length - at);
    let best = Math.min(size - 1, Math.max(0, ideal)), bestScore = -Infinity;
    const score = candidate => {
      let xx = 0, yy = 0, xy = 0;
      for (let ch = 0; ch < input.length; ch++) {
        const a = input[ch], b = output[ch];
        for (let i = 0; i < count; i += stride) {
          const x = a[candidate + i] || 0, y = b[at + i];
          xx += x * x; yy += y * y; xy += x * y;
        }
      }
      const distance = Math.abs(candidate - ideal) / Math.max(1, search);
      return (xx * yy > 1e-16 ? xy / Math.sqrt(xx * yy) : 0) - .025 * distance;
    };
    const coarse = stride * 2;
    for (let c = lo; c <= hi; c += coarse) {
      const value = score(c);
      if (value > bestScore) {bestScore = value; best = c;}
    }
    const center = best;
    for (let c = Math.max(lo, center - coarse); c <= Math.min(hi, center + coarse); c++) {
      const value = score(c);
      if (value > bestScore) {bestScore = value; best = c;}
    }
    for (let ch = 0; ch < input.length; ch++) {
      const a = input[ch], b = output[ch];
      for (let i = 0; i < Math.min(window, length - at); i++) {
        const x = a[best + i] || 0;
        if (i < count) {
          const weight = .5 - .5 * Math.cos(Math.PI * i / overlap);
          b[at + i] = b[at + i] * (1 - weight) + x * weight;
        } else b[at + i] = x;
      }
    }
  }
  return output;
}
function stretch(input, rate, speed, loopStart = 0) {
  if (!input.length || !Number.isFinite(speed) || speed < .4 || speed > 2 ||
      !Number.isFinite(rate) || rate < 8000) throw Error('テンポが範囲外です。');
  const count = Math.max(1, Math.round(input[0].length / speed));
  if (count * input.length * 4 > 128 * 1024 * 1024) throw Error('音源が長すぎます。曲数を減らしてください。');
  if (speed === 1) return input;
  const split = Math.round(loopStart * rate);
  if (!(split > 0 && split < input[0].length)) return stretchSection(input,rate,speed,count);
  const outSplit = Math.round(split / speed);
  const first = stretchSection(input.map(ch=>ch.subarray(0,split)),rate,speed,outSplit);
  const loop = stretchSection(input.map(ch=>ch.subarray(split)),rate,speed,count-outSplit);
  return first.map((ch,i)=>{
    const b = new Float32Array(count);
    b.set(ch); b.set(loop[i],outSplit);
    // Match the sample at each join without moving the original loop boundary.
    for (const end of [outSplit,count]) {
      if (end < 2 || outSplit >= count) continue;
      const next = b[outSplit];
      const difference = next - b[end-1];
      const tail = Math.min(Math.round(rate*.003),end===count?count-outSplit:outSplit);
      for(let j=0;j<tail;j++) b[end-1-j] += difference*(.5+.5*Math.cos(Math.PI*j/tail));
    }
    for(let j=0;j<b.length;j++) b[j]=Math.max(-1,Math.min(1,b[j]));
    return b;
  });
}
if (typeof self !== 'undefined') self.onmessage = ({data:{input,rate,speed,loopStart}})=>{
  try {
    const output=stretch(input,rate,speed,loopStart);
    self.postMessage({output},output.map(ch=>ch.buffer));
  } catch(error) {self.postMessage({error:error.message});}
};
if (typeof module !== 'undefined') module.exports={stretch};
