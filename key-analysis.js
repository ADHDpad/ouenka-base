(()=>{'use strict';const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],keys=['major','minor'].flatMap(m=>names.map(n=>n+' '+m));const major=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],minor=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];function rank(ch){const corr=(a,b)=>{const ma=a.reduce((s,x)=>s+x,0)/12,mb=b.reduce((s,x)=>s+x,0)/12;let x=0,y=0,z=0;for(let i=0;i<12;i++){const p=a[i]-ma,q=b[i]-mb;x+=p*q;y+=p*p;z+=q*q}return x/Math.sqrt(y*z)||0};return keys.map((key,i)=>({key,score:corr(ch,Array.from({length:12},(_,j)=>(i<12?major:minor)[(j-i%12+12)%12]))})).sort((a,b)=>b.score-a.score)}
function chroma(buffer){const sr=buffer.sampleRate,n=8192,step=Math.max(n,Math.floor(sr*.25)),a=buffer.getChannelData(0),out=Array(12).fill(0),re=new Float64Array(n),im=new Float64Array(n);for(let start=0;start+n<=a.length;start+=step){for(let i=0;i<n;i++){re[i]=a[start+i]*(.5-.5*Math.cos(2*Math.PI*i/(n-1)));im[i]=0}for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]]}}for(let len=2;len<=n;len*=2){for(let j=0;j<len/2;j++){const c=Math.cos(-2*Math.PI*j/len),s=Math.sin(-2*Math.PI*j/len);for(let i=j;i<n;i+=len){const k=i+len/2,x=re[k]*c-im[k]*s,y=re[k]*s+im[k]*c;re[k]=re[i]-x;im[k]=im[i]-y;re[i]+=x;im[i]+=y}}}const mag=Array.from({length:Math.ceil(1800*n/sr)+2},(_,i)=>Math.hypot(re[i],im[i]));let frame=Array(12).fill(0);for(let i=Math.ceil(55*n/sr);i<mag.length-1;i++){if(mag[i]<=mag[i-1]||mag[i]<=mag[i+1])continue;const d=.5*(mag[i-1]-mag[i+1])/(mag[i-1]-2*mag[i]+mag[i+1]);const midi=69+12*Math.log2((i+d)*sr/n/440),p=Math.round(midi);if(Math.abs(midi-p)<.4)frame[(p%12+12)%12]+=Math.sqrt(mag[i])}const sum=frame.reduce((x,y)=>x+y,0);if(sum>1)frame.forEach((v,i)=>out[i]+=v/sum)}return out}
function audibleTail(buffer, seconds) {
  const samples = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const floor = Math.max(.001, peak * .012);
  let end = samples.length;
  while (end && Math.abs(samples[end - 1]) < floor) end--;
  return samples.subarray(Math.max(0, end - Math.round(sampleRate * seconds)), end);
}

function endingNote(buffer) {
  const {sampleRate} = buffer;
  const notes = OuenkaHummingMatch.extract(audibleTail(buffer, 2.3), sampleRate);
  const last = notes.at(-1);
  return last ? (Math.round(last[0]) % 12 + 12) % 12 : null;
}

function closingChroma(buffer) {
  const samples = audibleTail(buffer, .25);
  return chroma({sampleRate: buffer.sampleRate, getChannelData: () => samples});
}

function estimate(whole, ending, tonic, forceEnding = false) {
  const full = rank(whole);
  const [overall, runnerUp] = full;
  const peak = Math.max(...ending);
  const chordStrength = (root, third) => peak ? Math.min(
    ending[root], ending[(root + third) % 12], ending[(root + 7) % 12]
  ) / peak : 0;

  if (tonic === null) {
    if (forceEnding) return {key: 'unknown', candidate: null, endingNote: null};
    // Older songs may only have a mix. Use harmony without inferring a melody note.
    const [best, next] = full.map(({key, score}) => {
      const index = keys.indexOf(key);
      return {key, score: score + .2 * chordStrength(index % 12, index < 12 ? 4 : 3)};
    }).sort((a, b) => b.score - a.score);
    return {
      key: best.score >= .59 && best.score - next.score >= .09 ? best.key : 'unknown',
      candidate: best.score > 0 ? best.key : null,
      score: best.score,
      endingNote: null
    };
  }

  const [best, next] = [4, 3].map(third => {
    const key = keys[tonic + (third === 3 ? 12 : 0)];
    const {score: wholeScore} = full.find(item => item.key === key);
    const chord = chordStrength(tonic, third);
    return {key, wholeScore, chord, score: wholeScore + .35 * chord};
  }).sort((a, b) => b.score - a.score);

  const overallTonic = keys.indexOf(overall.key) % 12;
  const wholeAgrees = best.wholeScore >= .50 &&
    overall.score - best.wholeScore <= .13 &&
    best.wholeScore - next.wholeScore >= .07;
  const chordAgrees = best.chord >= .22 && best.chord - next.chord >= .16 &&
    best.wholeScore >= .30;
  const conflict = (overallTonic !== tonic && overall.score - runnerUp.score >= .13 &&
    overall.score - best.wholeScore >= .22) ||
    next.wholeScore - best.wholeScore >= .13 || next.chord - best.chord >= .16;
  const confirmed = !conflict && (wholeAgrees || chordAgrees) && best.score - next.score >= .065;
  return {key: forceEnding || confirmed ? best.key : 'unknown', candidate: best.key, score: best.score, endingNote: names[tonic]};
}

async function analyzeFile(file) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  try {
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    return estimate(chroma(buffer), closingChroma(buffer), null);
  } finally {
    ctx.close().catch(() => {});
  }
}

let melodyIndex;

function loadMelodyIndex() {
  melodyIndex ??= fetch('./humming-index.json?v=20261209', {signal: AbortSignal.timeout(10000)})
    .then(response => {
      if (!response.ok) throw new Error('MIDI一覧を取得できませんでした。');
      return response.json();
    })
    .then(data => new Map(data.songs.filter(song => song.source === 'midi').map(song => [String(song.id), song])))
    .catch(() => null);
  return melodyIndex;
}

async function registeredMelody(song) {
  const entry = (await loadMelodyIndex())?.get(String(song.id));
  if (!entry || entry.name !== song.player_name || entry.team !== song.team ||
      String(entry.number) !== String(song.production_number)) return null;
  // This indexed melody ends on F. The corresponding playback sample ends on B♭.
  if (entry.id === 220 && entry.name === '筒香嘉智' && entry.notes.at(-1)?.[0] === 77) return null;
  return entry.notes;
}

function estimateMidi(notes, forceEnding) {
  if (!Array.isArray(notes) || notes.length < 5 ||
      !notes.every(note => Number.isInteger(note?.[0]) && note[0] >= 0 && note[0] <= 127)) return null;
  const whole = Array(12).fill(0);
  for (const [pitch] of notes) whole[pitch % 12]++;
  return estimate(whole, Array(12).fill(0), notes.at(-1)[0] % 12, forceEnding);
}

async function analyze(song, ctx, forceEnding = false) {
  const midi = estimateMidi(await registeredMelody(song), forceEnding);
  if (midi) return midi;
  const urls = OuenkaMedleyCore.registeredAudioUrls(song);
  if (!urls) throw new Error('音源の登録情報がありません。');
  const response = await fetch(urls.audioUrl, {signal: AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error('再生用音源を取得できませんでした。');
  const playback = await ctx.decodeAudioData(await response.arrayBuffer());
  return estimate(chroma(playback), closingChroma(playback), endingNote(playback), forceEnding);
}

window.OuenkaKeys = {keys, rank, chroma, analyze, analyzeFile};
})();
