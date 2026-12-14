(() => {
  'use strict';
  function paint(node, key) {
    const colors=window.OuenkaTeamColors;
    const palette=colors?.defaults[key] ? colors.get(key) : null;
    const hex=/^#[a-f\d]{6}$/i.test(key||'') ? key : null;
    node.style.setProperty('background',palette?colors.css(palette,colors.getWidth(key)):hex||'var(--site-action-background,#0b2f55)','important');
    node.style.setProperty('color',palette||hex ? colors?.ink(palette||[hex,hex,hex])||'#fff' : 'var(--site-action-ink,#fff)','important');
  }
  function options(select, first) {
    select.replaceChildren(new Option(first.label,first.value));
    for(const team of Object.keys(window.OuenkaTeamColors?.defaults||{}))select.add(new Option(team,team));
  }
  function choose(title, defaultTitle, initialColor) {
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');
      dialog.className='saved-song-dialog';
      dialog.setAttribute('aria-label',title);
      dialog.innerHTML='<form method="dialog"><h2></h2><label>保存名<input required maxlength="200"></label><label>保存する色<select></select></label><label class="saved-custom-color" hidden>その他の色<input type="color" value="#254b70"></label><div class="saved-color-preview" aria-live="polite"></div><div class="saved-song-actions"><button type="submit">保存</button><button type="button">キャンセル</button></div></form>';
      const form=dialog.querySelector('form'),name=dialog.querySelector('input'),select=dialog.querySelector('select');
      const preview=dialog.querySelector('.saved-color-preview');
      const custom=dialog.querySelector('.saved-custom-color'),picker=custom.querySelector('input');
      dialog.querySelector('h2').textContent=title;
      name.value=defaultTitle;
      options(select,{label:'テーマ色',value:'theme'});
      select.add(new Option('その他（色を指定）','custom'));
      const isHex=/^#[a-f\d]{6}$/i.test(initialColor||'');
      if(isHex)picker.value=initialColor;
      select.value=isHex?'custom':window.OuenkaTeamColors?.defaults[initialColor]?initialColor:'theme';
      const color=()=>select.value==='custom'?picker.value:select.value;
      const refresh=()=>{custom.hidden=select.value!=='custom';preview.textContent=select.selectedOptions[0].textContent;paint(preview,color())};
      select.onchange=picker.oninput=refresh;refresh();
      let value=null;
      form.onsubmit=event=>{
        event.preventDefault();
        if(!name.value.trim()){name.focus();return}
        value={name:name.value.trim(),color:color()};dialog.close();
      };
      dialog.querySelector('button[type="button"]').onclick=()=>dialog.close();
      dialog.addEventListener('close',()=>{dialog.remove();resolve(value)},{once:true});
      document.body.append(dialog);dialog.showModal();
    });
  }
  window.OuenkaSavedSongColors={paint,options,choose};
})();
