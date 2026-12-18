(() => {
  'use strict';
  const rate = 8000;
  const hop = 80;
  const frameLength = 288;
  const minimumLag = 9;
  const maximumLag = 123;
  const median = values => values.slice().sort((a,b) => a-b)[Math.floor(values.length/2)];

  function estimatePitch(samples, offset, difference, energyFloor) {
    let energy = 0;
    for (let i=0; i<frameLength; i++) energy += samples[offset+i] ** 2;
    const amplitude = Math.sqrt(energy/frameLength);
    if (amplitude < energyFloor) return {amplitude};
    let sum = 0;
    for (let lag=1; lag<=maximumLag; lag++) {
      let delta = 0;
      for (let i=0; i<frameLength; i++) delta += (samples[offset+i] - samples[offset+i+lag]) ** 2;
      sum += delta;
      difference[lag] = sum ? delta*lag/sum : 1;
    }
    let selected = 0;
    for (let lag=minimumLag; lag<maximumLag; lag++) {
      if (difference[lag] < .19) {
        while (lag+1<maximumLag && difference[lag+1]<difference[lag]) lag++;
        selected = lag;
        break;
      }
    }
    // Breathier or quieter humming may have a less pronounced periodic minimum.
    // Use the first reasonably confident local minimum instead of an octave-later minimum.
    if (!selected) {
      for (let lag=minimumLag; lag<maximumLag; lag++) {
        if (difference[lag]<.28 && difference[lag]<difference[lag-1] && difference[lag]<=difference[lag+1]) {selected=lag;break;}
      }
    }
    if (!selected) return {amplitude};
    const left=difference[selected-1], center=difference[selected], right=difference[selected+1];
    const correction=(left-right)/(2*(left-2*center+right));
    const period=selected+(Number.isFinite(correction)&&Math.abs(correction)<1 ? correction : 0);
    return {pitch:69+12*Math.log2(rate/period/440), amplitude};
  }

  function extract(samples, sampleRate) {
    const length=Math.floor(samples.length*rate/sampleRate);
    const signal=new Float32Array(length);
    let mean=0;
    for (let i=0; i<length; i++) {
      const start=Math.floor(i*sampleRate/rate), end=Math.max(start+1,Math.floor((i+1)*sampleRate/rate));
      let sum=0;
      for (let j=start; j<end; j++) sum+=samples[j];
      const value=sum/(end-start);
      mean+=.06*(value-mean);
      signal[i]=value-mean;
    }
    const difference=new Float32Array(maximumLag+1);
    const frames=[];
    let peak=0;
    for (const sample of signal) peak=Math.max(peak,Math.abs(sample));
    for (let offset=0; offset+frameLength+maximumLag<length; offset+=hop) {
      frames.push(estimatePitch(signal,offset,difference,Math.max(.0025,peak*.012)));
    }
    const smoothed=frames.map(({pitch,amplitude},i) => {
      if (pitch===undefined) return {amplitude};
      const nearby=frames.slice(Math.max(0,i-2),i+3).map(f=>f.pitch).filter(Number.isFinite);
      return {pitch:median(nearby),amplitude};
    });
    const groups=[];
    let group=null;
    for (let i=0; i<smoothed.length; i++) {
      const {pitch,amplitude}=smoothed[i];
      if (pitch===undefined) continue;
      const close=group && i-group.last<=3 && Math.abs(pitch-median(group.values.slice(-7)))<.95;
      const reattack=close && i-group.start>=7 && amplitude>group.lastAmplitude*1.65 &&
        group.lastAmplitude<group.peak*.42;
      if (!close || reattack) {
        group={start:i,last:i,values:[],peak:amplitude,lastAmplitude:amplitude};
        groups.push(group);
      }
      group.values.push(pitch);
      group.last=i;
      group.peak=Math.max(amplitude,group.peak);
      group.lastAmplitude=amplitude;
    }
    return groups.filter(group=>group.values.length>=4 && group.last-group.start>=3)
      .map(group=>[median(group.values),group.start*hop/rate]).slice(0,32);
  }

  function rhythmPenalty(path, query, reference) {
    const ratios=[];
    for (let i=1; i<path.length; i++) {
      const [a,b]=path[i-1], [c,d]=path[i];
      if (c-a!==1 || d-b!==1) continue;
      const written=reference[d][1]-reference[b][1];
      const hummed=query[c][1]-query[a][1];
      if (written>0 && hummed>0) ratios.push(Math.log2(hummed/written));
    }
    if (ratios.length<3) return 0;
    const typical=median(ratios);
    return ratios.reduce((sum,value)=>sum+Math.min(1.6,Math.abs(value-typical)),0)/ratios.length*.31;
  }

  function match(query, reference) {
    const rows=query.length, width=reference.length+1;
    if (reference.length<Math.max(4,rows*.45)) return Infinity;
    const cost=new Float32Array((rows+1)*width);
    const steps=new Uint8Array(cost.length);
    const offsets=new Set();
    for (const [pitch] of query.slice(0,3)) {
      for (const [target] of reference) offsets.add(Math.round(pitch-target));
    }
    let best=Infinity;
    for (const offset of offsets) {
      for (let i=1; i<=rows; i++) {
        const row=i*width;
        cost[row]=i*.93;
        steps[row]=2;
        for (let j=1; j<width; j++) {
          const diff=Math.abs(query[i-1][0]-reference[j-1][0]-offset);
          const error=diff<=.55 ? 0 : diff<=1.4 ? .33 : Math.min(1.7,diff*.43);
          const same=cost[row-width+j-1]+error;
          const repeatedInput=i>1 && Math.abs(query[i-1][0]-query[i-2][0])<.7;
          const skippedInput=cost[row-width+j]+(repeatedInput ? .53 : .93);
          const repeatedSong=j>1 && reference[j-1][0]===reference[j-2][0];
          const skippedSong=cost[row+j-1]+(repeatedSong ? .34 : .76);
          const value=Math.min(same,skippedInput,skippedSong);
          cost[row+j]=value;
          steps[row+j]=value===same ? 1 : value===skippedInput ? 2 : 3;
        }
      }
      const bottom=rows*width;
      for (let j=1; j<width; j++) {
        const mean=cost[bottom+j]/rows;
        if (mean>=best || mean>.82) continue;
        const path=[];
        let a=rows,b=j;
        while (a>0 && b>0) {
          const step=steps[a*width+b];
          if (step===1) path.push([--a,--b]);
          if (step===2) a--;
          if (step===3) b--;
        }
        if (path.length>=Math.max(4,rows*.6)) best=Math.min(best,mean+rhythmPenalty(path.reverse(),query,reference));
      }
    }
    return best;
  }

  // Short phrases need more discrimination than unrestricted edit distance.
  // Compare a contiguous portion of each melody, ignoring transposition and
  // absolute tempo. Permit one missed or extra note, but charge for the edit.
  function shortMatch(query, reference) {
    const n=query.length;
    let best=Infinity;
    const offsets=new Float64Array(n),ratios=new Float64Array(n-1);
    function compare(start, skipQuery=-1, skipRef=-1) {
      const matched=n-(skipQuery>=0?1:0), span=matched+(skipRef>=0?1:0);
      if (start+span>reference.length||matched<3) return;
      let i=0,j=start,k=0,priorQ=-1,priorR=-1,r=0;
      while(i<n&&j<start+span) {
        if(i===skipQuery){i++;continue;}
        if(j-start===skipRef){j++;continue;}
        offsets[k++]=query[i][0]-reference[j][0];
        if(priorQ>=0){
          const a=query[i][1]-query[priorQ][1],b=reference[j][1]-reference[priorR][1];
          if(a>0&&b>0)ratios[r++]=Math.log2(a/b);
        }
        priorQ=i++;priorR=j++;
      }
      if(k!==matched)return;
      // Estimate a single fractional semitone shift for the whole fragment.
      const center=median(Array.from(offsets.subarray(0,k)));
      let pitch=0;
      for(let a=0;a<k;a++)pitch+=Math.min(2.6,Math.max(0,Math.abs(offsets[a]-center)-.28)*.68);
      pitch/=k;
      let edit=0;
      if(skipQuery>=0) {
        const p=query[skipQuery][0];
        const duplicate=(skipQuery>0&&Math.abs(p-query[skipQuery-1][0])<.8)||(skipQuery+1<n&&Math.abs(p-query[skipQuery+1][0])<.8);
        edit=(duplicate ? .60 : 1.20)/n;
      }
      if(skipRef>=0) {
        const pos=start+skipRef,p=reference[pos][0];
        const duplicate=(pos>start&&p===reference[pos-1][0])||(pos+1<start+span&&p===reference[pos+1][0]);
        edit=(duplicate ? .52 : 1.07)/n;
      }
      if(pitch+edit>=best)return;
      let rhythm=0;
      if(r>=2){
        const tempo=median(Array.from(ratios.subarray(0,r)));
        for(let a=0;a<r;a++)rhythm+=Math.min(2,Math.max(0,Math.abs(ratios[a]-tempo)-.09));
        rhythm=rhythm/r*.68;
      }
      best=Math.min(best,pitch+rhythm+edit);
    }
    for(let start=0;start<reference.length;start++){
      compare(start);
      if(n>=4){
        // Reference note missed by the singer (especially same-pitch syllables).
        for(let skip=1;skip<n;skip++)compare(start,-1,skip);
      }
      if(n>=5){
        // A brief extra detected note (e.g. reattack or vocal slide).
        for(let skip=0;skip<n;skip++)compare(start,skip);
      }
    }
    return best;
  }

  function rank(query, songs) {
    if (query.length<3) return [];
    const duration=query.at(-1)[1]-query[0][1];
    const short=query.length<=10||(query.length<=20&&duration<=4.7);
    // Three notes often match multiple songs. Keep more candidates without
    // claiming that any one result is uniquely identified.
    const limit=short?(query.length<=4?12:10):6;
    return songs.filter(song=>Array.isArray(song.notes)&&song.notes.length>=3)
      .map(song=>({song,distance:short?shortMatch(query,song.notes):match(query,song.notes)}))
      .filter(result=>result.distance<(short ? .68 : .64))
      .sort((a,b)=>a.distance-b.distance)
      .slice(0,limit);
  }

  globalThis.OuenkaHummingMatch={extract,rank};
})();
