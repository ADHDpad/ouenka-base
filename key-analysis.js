(()=>{'use strict';const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],keys=['major','minor'].flatMap(m=>names.map(n=>n+' '+m));const major=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],minor=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];function rank(ch){const corr=(a,b)=>{const ma=a.reduce((s,x)=>s+x,0)/12,mb=b.reduce((s,x)=>s+x,0)/12;let x=0,y=0,z=0;for(let i=0;i<12;i++){const p=a[i]-ma,q=b[i]-mb;x+=p*q;y+=p*p;z+=q*q}return x/Math.sqrt(y*z)||0};return keys.map((key,i)=>({key,score:corr(ch,Array.from({length:12},(_,j)=>(i<12?major:minor)[(j-i%12+12)%12]))})).sort((a,b)=>b.score-a.score)}
function chroma(buffer){const sr=buffer.sampleRate,n=8192,step=Math.max(n,Math.floor(sr*.25)),a=buffer.getChannelData(0),out=Array(12).fill(0),re=new Float64Array(n),im=new Float64Array(n);for(let start=0;start+n<=a.length;start+=step){for(let i=0;i<n;i++){re[i]=a[start+i]*(.5-.5*Math.cos(2*Math.PI*i/(n-1)));im[i]=0}for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]]}}for(let len=2;len<=n;len*=2){for(let j=0;j<len/2;j++){const c=Math.cos(-2*Math.PI*j/len),s=Math.sin(-2*Math.PI*j/len);for(let i=j;i<n;i+=len){const k=i+len/2,x=re[k]*c-im[k]*s,y=re[k]*s+im[k]*c;re[k]=re[i]-x;im[k]=im[i]-y;re[i]+=x;im[i]+=y}}}const mag=Array.from({length:Math.ceil(1800*n/sr)+2},(_,i)=>Math.hypot(re[i],im[i]));let frame=Array(12).fill(0);for(let i=Math.ceil(55*n/sr);i<mag.length-1;i++){if(mag[i]<=mag[i-1]||mag[i]<=mag[i+1])continue;const d=.5*(mag[i-1]-mag[i+1])/(mag[i-1]-2*mag[i]+mag[i+1]);const midi=69+12*Math.log2((i+d)*sr/n/440),p=Math.round(midi);if(Math.abs(midi-p)<.4)frame[(p%12+12)%12]+=Math.sqrt(mag[i])}const sum=frame.reduce((x,y)=>x+y,0);if(sum>1)frame.forEach((v,i)=>out[i]+=v/sum)}return out}
// Crop trailing silence without letting a single click or peak select the ending.
// All registration paths use the untransposed, registered playback recording.
function audibleTail(buffer, seconds) {
  const samples = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const block = Math.max(1, Math.round(sampleRate * .01));
  const levels = [];
  let peak = 0;
  for (let start = 0; start < samples.length; start += block) {
    let energy = 0;
    const end = Math.min(samples.length, start + block);
    for (let i = start; i < end; i++) energy += samples[i] ** 2;
    const rms = Math.sqrt(energy / (end - start));
    levels.push(rms);
    peak = Math.max(peak, rms);
  }
  const floor = Math.max(.001, peak * .022);
  let end = levels.length;
  // Two adjacent audible blocks avoid using isolated percussion/clicks as the end.
  while (end > 1 && (levels[end - 1] < floor || levels[end - 2] < floor)) end--;
  if (end <= 1) return samples.subarray(0, 0);
  const last = Math.min(samples.length, end * block);
  return samples.subarray(Math.max(0, last - Math.round(sampleRate * seconds)), last);
}

function endingNote(buffer) {
  const {sampleRate} = buffer;
  // Look only at the final audible window, rather than a long phrase which
  // might yield an earlier note when the final pitch cannot be detected.
  const tail = audibleTail(buffer, .105);
  if (!tail.length) return null;
  const padded = new Float32Array(tail.length + Math.round(sampleRate * .06));
  padded.set(tail);
  const notes = globalThis.OuenkaHummingMatch.extract(padded, sampleRate);
  const last = notes.at(-1);
  if (!last || !Number.isFinite(last[0])) return null;
  const nearest = Math.round(last[0]);
  if (Math.abs(last[0] - nearest) > .45) return null;
  return (nearest % 12 + 12) % 12;
}

function closingChroma(buffer) {
  const samples = audibleTail(buffer, .25);
  if (!samples.length) return Array(12).fill(0);
  const padded = samples.length < 8192 ? new Float32Array(8192) : samples;
  if (padded !== samples) padded.set(samples, Math.floor((padded.length - samples.length) / 2));
  return chroma({sampleRate: buffer.sampleRate, getChannelData: () => padded});
}

function estimate(whole, ending, tonic, previousKey = '') {
  if (!Number.isInteger(tonic) || tonic < 0 || tonic > 11) {
    // Never substitute the whole-song key or an earlier MIDI recording.
    return {key: 'unknown', candidate: null, endingNote: null};
  }
  const full = rank(whole);
  const peak = Math.max(...ending);
  const chordStrength = third => peak ? Math.min(
    ending[tonic], ending[(tonic + third) % 12], ending[(tonic + 7) % 12]
  ) / peak : 0;
  // The final pitch fixes the tonic; harmony only distinguishes its major
  // and minor variants. A key with a different tonic is never a candidate.
  const [best] = [4, 3].map(third => {
    const key = keys[tonic + (third === 3 ? 12 : 0)];
    const {score} = full.find(item => item.key === key);
    return {key, score: score + .35 * chordStrength(third)};
  }).sort((a,b) => b.score-a.score || Number(b.key===previousKey)-Number(a.key===previousKey));
  return {key: best.key, candidate: best.key, score: best.score, endingNote: names[tonic]};
}

function analyzeBuffer(buffer, previousKey = '') {
  const tonic = endingNote(buffer);
  if (tonic === null) return {key:'unknown', candidate:null, endingNote:null};
  return estimate(chroma(buffer), closingChroma(buffer), tonic, previousKey);
}

async function analyzeFile(file) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  try {
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    return analyzeBuffer(buffer);
  } finally {
    ctx.close().catch(() => {});
  }
}

async function analyze(song, ctx) {
  const urls = OuenkaMedleyCore.registeredAudioUrls(song);
  if (!urls) throw new Error('音源の登録情報がありません。');
  const response = await fetch(urls.audioUrl, {cache:'no-store', signal: AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error('再生用音源を取得できませんでした。');
  const playback = await ctx.decodeAudioData(await response.arrayBuffer());
  return analyzeBuffer(playback, song.musical_key);
}

window.OuenkaKeys = {keys, rank, chroma, analyze, analyzeFile, analyzeBuffer, endingNote, estimate, registrationMethod:"playback-ending-note"};
})();
