'use strict';
importScripts('humming-match.js?v=20261210');
self.onmessage=({data})=>{
  const {samples,sampleRate,songs}=data;
  try {
    const {count,results}=OuenkaHummingMatch.search(samples,sampleRate,songs);
    self.postMessage({count,results:results.map(({song,distance})=>({id:song.id,distance}))});
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
