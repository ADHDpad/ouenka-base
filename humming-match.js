(() => {
  'use strict';
  const rate = 8000;
  const hop = 80;
  const frameLength = 288;
  const minimumLag = 9;
  const maximumLag = 106;
  const median = values => values.slice().sort((a,b) => a-b)[Math.floor(values.length/2)];

  function estimatePitch(samples, offset, difference, energyFloor, threshold) {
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
      if (difference[lag] < threshold) {
        while (lag+1<maximumLag && difference[lag+1]<difference[lag]) lag++;
        selected = lag;
        break;
      }
    }
    if (!selected) return {amplitude};
    const left=difference[selected-1], center=difference[selected], right=difference[selected+1];
    const correction=(left-right)/(2*(left-2*center+right));
    const period=selected+(Number.isFinite(correction)&&Math.abs(correction)<1 ? correction : 0);
    return {pitch:69+12*Math.log2(rate/period/440), amplitude};
  }

  function extract(samples, sampleRate, {threshold=.19, minFrames=5}={}) {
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
      frames.push(estimatePitch(signal,offset,difference,Math.max(.0025,peak*.012),threshold));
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
      const reattack=close && i-group.start>=7 && amplitude>group.lastAmplitude*1.9 &&
        group.lastAmplitude<group.peak*.33;
      if (!close || reattack) {
        group={start:i,last:i,values:[],peak:amplitude,lastAmplitude:amplitude};
        groups.push(group);
      }
      group.values.push(pitch);
      group.last=i;
      group.peak=Math.max(amplitude,group.peak);
      group.lastAmplitude=amplitude;
    }
    return groups.filter(group=>group.values.length>=minFrames && group.last-group.start>=minFrames-1)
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

  function rank(query, songs) {
    if (query.length<5) return [];
    return songs.map(song=>({song,distance:match(query,song.notes)}))
      .filter(result=>result.distance<.64)
      .sort((a,b)=>a.distance-b.distance)
      .slice(0,6);
  }

  function search(samples, sampleRate, songs) {
    const clear = extract(samples,sampleRate);
    const soft = extract(samples,sampleRate,{threshold:.25,minFrames:4});
    function tune(notes) {
      const drift = median(notes.map(([pitch])=>pitch-Math.round(pitch))) || 0;
      return notes.map(([pitch,time])=>[pitch-drift,time]);
    }
    const main = tune(clear), alternate = tune(soft);
    const same = main.length===alternate.length && main.every(([pitch,time],i)=>
      Math.abs(pitch-alternate[i][0])<.18 && Math.abs(time-alternate[i][1])<.04);
    const rankings = rank(main,songs);
    if (!same) {
      const candidates = new Map(rankings.map(result=>[result.song.id,result]));
      for (const result of rank(alternate,songs)) {
        const existing = candidates.get(result.song.id);
        const distance = existing ? Math.min(existing.distance,result.distance) - .035 :
          result.distance + (main.length>=5 ? .08 : 0);
        candidates.set(result.song.id,{...result,distance});
      }
      return {count:Math.max(clear.length,soft.length),results:[...candidates.values()]
        .sort((a,b)=>a.distance-b.distance).slice(0,6)};
    }
    return {count:clear.length,results:rankings};
  }

  globalThis.OuenkaHummingMatch={extract,rank,search};
})();
