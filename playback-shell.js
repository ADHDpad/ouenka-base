(() => {
  'use strict';
  const host=document.getElementById('screens');
  const scope=new URL('./',location.href);
  let current=null,owner=null;
  function urlFor(value,base=location.href){
    try{
      const url=new URL(value,base);
      const page=url.pathname.slice(scope.pathname.length);
      if(url.origin===scope.origin&&url.pathname.startsWith(scope.pathname)&&
         /^(?:[\w-]+\.html)?$/.test(page)&&page!=='playback-shell.html')return url;
    }catch{}
    return null;
  }
  function syncControls(){
    const bridge=current?.contentWindow?.OuenkaNavigation;
    if(!bridge)return;
    bridge.reflect(owner&&owner.frame!==current?owner.proxy:null);
  }
  function clean(){
    for(const frame of host.children){
      const active=frame===current;
      frame.classList.toggle('retained',!active);
      frame.inert=!active;
      frame.setAttribute('aria-hidden',String(!active));
    }
    for(const frame of [...host.children])if(frame!==current&&frame!==owner?.frame)frame.remove();
  }
  function show(url,mode){
    if(mode==='push')history.pushState({ouenkaScreen:url.href},'',url.href);
    else if(mode==='replace')history.replaceState({ouenkaScreen:url.href},'',url.href);
    if(mode!=='reload'&&owner?.frame.dataset.screen===url.href)current=owner.frame;
    else if(current?.dataset.screen!==url.href||mode==='reload'){
      const frame=document.createElement('iframe');
      frame.title='応援歌BASE';
      frame.dataset.screen=url.href;
      frame.allow='autoplay; microphone';
      frame.src=url.href;
      frame.addEventListener('load',()=>{
        if(frame===current){
          document.title=frame.contentDocument?.title||'応援歌BASE';
          syncControls();
        }
      });
      current=frame;host.append(frame);
    }
    clean();syncControls();
  }
  function claim(frame,adapter,proxy){
    if(frame!==current&&frame!==owner?.frame)return;
    const previous=owner;
    owner={frame,adapter,proxy};
    if(previous&&previous.frame!==frame){
      try{Promise.resolve(previous.proxy.stop?.()).catch(()=>{})}catch{}
      clean();
    }
    syncControls();
  }
  function release(frame,adapter){
    if(owner?.frame!==frame||owner.adapter!==adapter)return;
    owner=null;
    syncControls();
    const retained=frame!==current;
    if(retained)setTimeout(clean,0);
  }
  window.OuenkaSiteShell={
    navigate(frame,value,replace=false){
      if(frame!==current)return false;
      const url=urlFor(value,frame.contentWindow.location.href);
      if(!url)return false;
      show(url,replace?'replace':'push');
      return true;
    },
    ready(frame){if(frame===current)syncControls()},
    screenChanged(frame,value){
      if(frame!==current)return;
      const url=urlFor(value);
      if(!url)return;
      frame.dataset.screen=url.href;
      history.replaceState({ouenkaScreen:url.href},'',url.href);
    },
    reload(frame){if(frame===current)show(urlFor(frame.contentWindow.location.href),'reload')},
    back(){history.back()},
    claim,release
  };
  addEventListener('popstate',event=>{
    const url=urlFor(event.state?.ouenkaScreen||location.href);
    if(url)show(url,'restore');
  });
  const initial=urlFor(new URLSearchParams(location.search).get('screen')||'index.html')||urlFor('index.html');
  show(initial,'replace');
})();
