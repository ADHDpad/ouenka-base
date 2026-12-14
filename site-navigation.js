(() => {
  'use strict';
  const raw=window.location;
  let shell=null;
  try{if(window.parent!==window)shell=window.parent.OuenkaSiteShell||null}catch{}
  function go(value,replace=false){
    if(shell?.navigate(window.frameElement,value,replace))return;
    if(replace)raw.replace(value);else raw.assign(value);
  }
  let borrowed=null,desired=null,loading=false;
  function reflect(proxy){
    desired=proxy;
    const transport=window.OuenkaTransport;
    if(!transport){
      if(!proxy||loading)return;
      loading=true;
      const script=document.createElement('script');
      script.src=new URL('ouenka-transport.js?v=20261215-unified-controls',document.baseURI).href;
      script.onload=()=>{loading=false;reflect(desired)};
      script.onerror=()=>{loading=false};
      document.head.append(script);
      return;
    }
    if(proxy===borrowed||!document.body)return;
    borrowed=proxy;
    if(proxy)transport.mount(proxy);
    else if(transport.borrowed())transport.hide();
  }
  window.OuenkaNavigation={
    get href(){return raw.href},
    set href(value){go(value)},
    assign:go,replace:value=>go(value,true),
    reload:()=>shell?shell.reload(window.frameElement):raw.reload(),
    back:()=>shell?shell.back():history.back(),
    setHash(hash){
      history.replaceState(null,'',hash);
      shell?.screenChanged(window.frameElement,raw.href);
    },
    reflect,
    claim:(adapter,proxy)=>shell?.claim(window.frameElement,adapter,proxy),
    release:adapter=>shell?.release(window.frameElement,adapter)
  };
  if(!shell&&window.parent===window&&/^https?:$/.test(raw.protocol)){
    const target=new URL('playback-shell.html',document.baseURI);
    target.searchParams.set('screen',raw.href);
    raw.replace(target.href);
    return;
  }
  if(!shell)return;
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const link=event.target.closest?.('a[href]');
    if(!link||link.hasAttribute('download')||(link.target&&link.target!=='_self'))return;
    // Same-document anchors stay in the current screen.
    const url=new URL(link.href,raw.href);
    if(url.pathname===raw.pathname&&url.search===raw.search&&url.hash)return;
    if(shell.navigate(window.frameElement,url.href))event.preventDefault();
  });
  document.addEventListener('DOMContentLoaded',()=>shell.ready(window.frameElement),{once:true});
})();
