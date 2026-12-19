'use strict';
importScripts('humming-match.js?v=20261219-humming-original');
self.onmessage=({data})=>{
  const {samples,sampleRate,songs}=data;
  try {
    const query=OuenkaHummingMatch.extract(samples,sampleRate);
    const results=OuenkaHummingMatch.rank(query,songs).map(({song,distance})=>({id:song.id,distance}));
    self.postMessage({count:query.length,results});
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
