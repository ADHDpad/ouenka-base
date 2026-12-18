'use strict';

// Offline, two-pass Rubber Band R3. The same analysis/processing engine handles
// both the requested time ratio and pitch ratio, avoiding a second transform.
const blockSize = 4096;
const offlineFinerStereo = 0x20000000 | 0x10000000 | 0x02000000;
const outputLimit = 128 * 1024 * 1024;
let enginePromise;
async function getBrowserEngine() {
  if (!enginePromise) enginePromise = (async () => {
    importScripts('./vendor/rubberband/index.umd.js');
    const response = await fetch('./vendor/rubberband/rubberband.wasm');
    if (!response.ok) throw Error('高音質エンジンを読み込めませんでした。');
    const module = await WebAssembly.compile(await response.arrayBuffer());
    return rubberband.RubberBandInterface.initialize(module);
  })();
  return enginePromise;
}

function renderSection(rb,input,rate,speed,pitch,start,end,output,onProgress) {
  if (end<=start) return;
  const channels=input.length;
  const state=rb.rubberband_new(rate,channels,offlineFinerStereo,1/speed,pitch);
  if (!state) throw Error('高音質エンジンを起動できませんでした。');
  let table=0;
  const pointers=[];
  try {
    table=rb.malloc(channels*4);
    if (!table) throw Error('音源変換用のメモリを確保できませんでした。');
    for (let ch=0;ch<channels;ch++) {
      const ptr=rb.malloc(blockSize*4);
      if (!ptr) throw Error('音源変換用のメモリを確保できませんでした。');
      pointers.push(ptr);
      rb.memWritePtr(table+ch*4,ptr);
    }
    rb.rubberband_set_expected_input_duration(state,end-start);
    rb.rubberband_set_max_process_size(state,blockSize);
    const outStart=Math.round(start/speed);
    const outLength=Math.round(end/speed)-outStart;
    let written=0;
    for (const study of [true,false]) {
      for (let offset=start;offset<end;offset+=blockSize) {
        const stop=Math.min(offset+blockSize,end);
        for (let ch=0;ch<channels;ch++) rb.memWrite(pointers[ch],input[ch].subarray(offset,stop));
        const final=Number(stop===end);
        if (study) rb.rubberband_study(state,table,stop-offset,final);
        else {
          rb.rubberband_process(state,table,stop-offset,final);
          let available;
          while ((available=rb.rubberband_available(state))>0) {
            const count=rb.rubberband_retrieve(state,table,Math.min(available,blockSize));
            if (!count) throw Error('変換音源を取得できませんでした。');
            const remain=Math.max(0,Math.min(count,outLength-written));
            if (remain) for (let ch=0;ch<channels;ch++) {
              output[ch].set(rb.memReadF32(pointers[ch],remain),outStart+written);
            }
            written+=count;
          }
        }
        onProgress?.(((study?0:1)+(stop-start)/(end-start))/2);
      }
    }
    // Independent rounding at a loop boundary may differ by a single sample.
    // Never silently truncate a meaningfully incorrect render.
    if (Math.abs(written-outLength)>2) throw Error('変換後の音源の長さが合いませんでした。');
    if (written<outLength && written>0) for (const ch of output) {
      ch.fill(ch[outStart+written-1],outStart+written,outStart+outLength);
    }
  } finally {
    rb.rubberband_delete(state);
    for (const ptr of pointers) rb.free(ptr);
    if (table) rb.free(table);
  }
}

function smoothLoop(output,rate,split) {
  const length=output[0].length;
  for (const ch of output) {
    const next=ch[split];
    for (const end of [split,length]) {
      const tail=Math.min(Math.round(rate*.003),end===split?split:length-split);
      if (tail<2) continue;
      const difference=next-ch[end-1];
      for (let j=0;j<tail;j++) ch[end-1-j]+=difference*(.5+.5*Math.cos(Math.PI*j/tail));
    }
  }
}

function renderR3(rb,input,rate,speed,pitch=1,loopStart=0,onProgress) {
  if (!Array.isArray(input)||!input.length||!input[0].length||
      input.some(ch=>ch.length!==input[0].length)||
      !Number.isFinite(rate)||rate<8000||
      !Number.isFinite(speed)||speed<.4||speed>2||
      !Number.isFinite(pitch)||pitch<.5||pitch>2) throw Error('音源または変換設定が不正です。');
  const length=input[0].length, count=Math.max(1,Math.round(length/speed));
  if (count*input.length*4>outputLimit) throw Error('音源が長すぎます。曲数を減らしてください。');
  if (speed===1&&pitch===1) return input;
  const output=input.map(()=>new Float32Array(count));
  const split=Math.round(loopStart*rate), outSplit=Math.round(split/speed);
  if (split>0&&split<length) {
    const share=split/length;
    renderSection(rb,input,rate,speed,pitch,0,split,output,p=>onProgress?.(p*share));
    renderSection(rb,input,rate,speed,pitch,split,length,output,p=>onProgress?.(share+p*(1-share)));
    if (outSplit>0&&outSplit<count) smoothLoop(output,rate,outSplit);
  } else {
    renderSection(rb,input,rate,speed,pitch,0,length,output,onProgress);
  }
  // R3 can create inter-sample peaks after time/pitch processing.
  // Use a single linear gain for all channels, never clip samples or compress.
  let peak=0;
  for (const ch of output) for (const sample of ch) {
    if (!Number.isFinite(sample)) throw Error('変換音源が不正です。');
    peak=Math.max(peak,Math.abs(sample));
  }
  // Keep a little headroom even when later encoded with a lossy codec.
  if(peak>.98) for(const ch of output) for(let i=0;i<ch.length;i++) ch[i]*=.98/peak;
  return output;
}

if (typeof self!=='undefined') self.onmessage=async ({data:{input,rate,speed,pitch=1,loopStart}})=>{
  try {
    const rb=await getBrowserEngine();
    let last=-1;
    const output=renderR3(rb,input,rate,speed,pitch,loopStart,p=>{
      const progress=Math.floor(p*100);
      if(progress>last){last=progress;self.postMessage({progress});}
    });
    self.postMessage({output},output.map(ch=>ch.buffer));
  } catch(error){self.postMessage({error:error.message||'高音質変換に失敗しました。'});}
};
if(typeof module!=='undefined') module.exports={renderR3};
