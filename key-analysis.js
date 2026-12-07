(()=>{'use strict';const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],keys=['major','minor'].flatMap(m=>names.map(n=>n+' '+m));const major=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],minor=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];function rank(ch){const corr=(a,b)=>{const ma=a.reduce((s,x)=>s+x,0)/12,mb=b.reduce((s,x)=>s+x,0)/12;let x=0,y=0,z=0;for(let i=0;i<12;i++){const p=a[i]-ma,q=b[i]-mb;x+=p*q;y+=p*p;z+=q*q}return x/Math.sqrt(y*z)||0};return keys.map((key,i)=>({key,score:corr(ch,Array.from({length:12},(_,j)=>(i<12?major:minor)[(j-i%12+12)%12]))})).sort((a,b)=>b.score-a.score)}
function chroma(buffer){const sr=buffer.sampleRate,n=8192,step=Math.max(n,Math.floor(sr*.25)),a=buffer.getChannelData(0),out=Array(12).fill(0),re=new Float64Array(n),im=new Float64Array(n);for(let start=0;start+n<=a.length;start+=step){for(let i=0;i<n;i++){re[i]=a[start+i]*(.5-.5*Math.cos(2*Math.PI*i/(n-1)));im[i]=0}for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]]}}for(let len=2;len<=n;len*=2){for(let j=0;j<len/2;j++){const c=Math.cos(-2*Math.PI*j/len),s=Math.sin(-2*Math.PI*j/len);for(let i=j;i<n;i+=len){const k=i+len/2,x=re[k]*c-im[k]*s,y=re[k]*s+im[k]*c;re[k]=re[i]-x;im[k]=im[i]-y;re[i]+=x;im[i]+=y}}}const mag=Array.from({length:Math.ceil(1800*n/sr)+2},(_,i)=>Math.hypot(re[i],im[i]));let frame=Array(12).fill(0);for(let i=Math.ceil(55*n/sr);i<mag.length-1;i++){if(mag[i]<=mag[i-1]||mag[i]<=mag[i+1])continue;const d=.5*(mag[i-1]-mag[i+1])/(mag[i-1]-2*mag[i]+mag[i+1]);const midi=69+12*Math.log2((i+d)*sr/n/440),p=Math.round(midi);if(Math.abs(midi-p)<.4)frame[(p%12+12)%12]+=Math.sqrt(mag[i])}const sum=frame.reduce((x,y)=>x+y,0);if(sum>1)frame.forEach((v,i)=>out[i]+=v/sum)}return out}
function estimate(buffer) {
  const full = rank(chroma(buffer));
  const samples = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  let end = samples.length;
  // Skip trailing silence before measuring the closing chord.
  while (end > 0 && Math.abs(samples[end - 1]) < .003) end--;
  const closing = samples.subarray(Math.max(0, end - Math.floor(sampleRate * 1.5)), end);
  const ending = chroma({sampleRate, getChannelData: () => closing});
  const peak = Math.max(...ending);
  const ranked = peak ? rank(ending).map(({key, score}) => {
    const tonic = keys.indexOf(key) % 12;
    const wholeScore = full.find(item => item.key === key).score;
    return {key, score: .63 * score + .37 * wholeScore + .24 * ending[tonic] / peak};
  }).sort((a, b) => b.score - a.score) : full;
  const [best, next] = ranked;
  const key = best.score >= .55 && best.score - next.score >= .055 ? best.key : 'unknown';
  return {key, candidate: best.key, score: best.score};
}

async function analyzeFile(file) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  try {
    return estimate(await ctx.decodeAudioData(await file.arrayBuffer()));
  } finally {
    ctx.close().catch(() => {});
  }
}

async function analyze(song, ctx) {
  const urls = OuenkaMedleyCore.registeredAudioUrls(song);
  if (!urls) throw new Error('音源の登録情報がありません。');
  for (const url of [urls.accompanimentUrl, urls.audioUrl]) {
    try {
      const response = await fetch(url, {signal: AbortSignal.timeout(30000)});
      if (!response.ok) continue;
      return estimate(await ctx.decodeAudioData(await response.arrayBuffer()));
    } catch {}
  }
  throw new Error('音源取得失敗');
}

window.OuenkaKeys = {keys, rank, chroma, analyze, analyzeFile};
})();
