(()=>{'use strict';
const KEY='ouenkaSiteThemeV1',valid=c=>/^#[0-9a-f]{6}$/i.test(c||''),defaults={main:'#0b2f55',background:'#ffffff',buttonText:'#ffffff',barText:'#ffffff',titleText:'#ffffff',textDefaultsVersion:227};
const textDefaults=t=>t?{...t,...(t.gradient&&valid(t.main)&&valid(t.end)&&luminance(t.main)>luminance(t.end)?{main:t.end,end:t.main}:{}),buttonText:'#ffffff',barText:'#ffffff',titleText:'#ffffff',textDefaultsVersion:227}:t;
const read=()=>{try{const t=JSON.parse(localStorage.getItem(KEY));return valid(t?.main)&&valid(t?.background)?textDefaults(t):null}catch{return null}};
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const mix=(a,b,t)=>'#'+rgb(a).map((n,i)=>Math.round(n*(1-t)+rgb(b)[i]*t).toString(16).padStart(2,'0')).join('');
const luminance=c=>{const v=rgb(c).map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4});return v[0]*.2126+v[1]*.7152+v[2]*.0722};
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
// Choose the foreground with the strongest minimum contrast across gradient stops.
const ink=(a,b=a)=>{const samples=Array.from({length:9},(_,i)=>mix(a,b,i/8));return Math.min(...samples.map(c=>contrast(c,'#000000')))>=Math.min(...samples.map(c=>contrast(c,'#ffffff')))?'#000000':'#ffffff'};
const gradientCSS=t=>{const w=Math.max(5,Math.min(100,Number(t.gradientWidth)||100))/100,a=(50-50*w),b=(50+50*w),mid=50+20*w;return `linear-gradient(${[90,110,135,180].includes(Number(t.angle))?Number(t.angle):135}deg,${t.main} ${a}%,${valid(t.end)?t.end:'#168ac0'} ${valid(t.gradientTail)?mid:b}%${valid(t.gradientTail)?','+t.gradientTail+' '+b+'%':''})`};
const gradientInk=t=>{if(!valid(t.gradientTail))return ink(t.main,valid(t.end)?t.end:t.main);const samples=[...Array.from({length:9},(_,i)=>mix(t.main,t.end,i/8)),...Array.from({length:9},(_,i)=>mix(t.end,t.gradientTail,i/8))];return Math.min(...samples.map(c=>contrast(c,'#000000')))>=Math.min(...samples.map(c=>contrast(c,'#ffffff')))?'#000000':'#ffffff'};
function apply(t){t=textDefaults(t);const root=document.documentElement;if(!t){delete root.dataset.siteTheme;delete root.dataset.titlebarBlend;delete root.dataset.buttonBorder;delete root.dataset.customTitleText;delete root.dataset.lightPage;document.querySelector('meta[name="theme-color"]')?.setAttribute('content',document.querySelector('meta[name="theme-color"]').dataset.original||'#071d33');return}root.dataset.siteTheme='custom';if(t.menuButton==='transparent'||t.menuButton==='bar')root.dataset.titlebarBlend='true';else delete root.dataset.titlebarBlend;root.dataset.buttonBorder=t.buttonBorder===false?'off':'on';const text=ink(t.background),values={'--site-bar-background':t.gradient&&valid(t.end)?gradientCSS(t):t.main,'--site-main':t.main,'--site-main-dark':mix(t.main,ink(t.main)==='#ffffff'?'#000000':'#ffffff',ink(t.main)==='#ffffff'?.32:.12),'--site-main-ink':valid(t.buttonText)?t.buttonText:ink(t.main),'--site-dark-ink':ink(mix(t.main,ink(t.main)==='#ffffff'?'#000000':'#ffffff',ink(t.main)==='#ffffff'?.32:.12)),'--site-bar-ink':t.gradient&&valid(t.end)?gradientInk(t):ink(t.main),'--site-bg':t.background,'--site-text':text,'--site-muted':mix(text,t.background,.28),'--site-surface':mix(t.background,text,.04),'--site-line':mix(t.background,text,.22),'--site-menu-background':t.menuBar==='white'?'#ffffff':(t.gradient&&valid(t.end)?gradientCSS(t):t.main),'--site-menu-ink':t.menuBar==='white'?'#102030':(t.gradient&&valid(t.end)?gradientInk(t):ink(t.main)),'--site-menu-button':t.menuButton==='white'?'#ffffff':t.main,'--site-menu-button-ink':valid(t.buttonText)?t.buttonText:(t.menuButton==='white'?'#102030':ink(t.main)),'--site-button-text':valid(t.buttonText)?t.buttonText:ink(t.main),'--site-custom-bar-text':valid(t.barText)?t.barText:ink(mix(t.main,ink(t.main)==='#ffffff'?'#000000':'#ffffff',ink(t.main)==='#ffffff'?.32:.12)),'--site-title-text':valid(t.titleText)?t.titleText:''};const buttonGradient=gradientCSS(t);values['--site-action-background']=t.buttonBackground==='titlebar'?values['--site-menu-background']:t.buttonBackground==='gradient'?buttonGradient:t.main;if(t.menuButton==='gradient')values['--site-menu-button']=buttonGradient;if(t.menuButton==='bar'){values['--site-menu-button']=values['--site-menu-background'];values['--site-menu-button-ink']=valid(t.buttonText)?t.buttonText:values['--site-menu-ink']}const barInk=t.gradient&&valid(t.end)?gradientInk(t):ink(t.main),menuInk=t.menuBar==='white'?'#000000':barInk;
const actionInk=t.buttonBackground==='titlebar'?menuInk:(t.buttonBackground==='gradient'?gradientInk(t):ink(t.main));
values['--site-main-ink']=valid(t.buttonText)?t.buttonText:actionInk;
values['--site-button-text']=values['--site-main-ink'];
values['--site-menu-button-ink']=valid(t.buttonText)?t.buttonText:(['transparent','bar'].includes(t.menuButton)?menuInk:t.menuButton==='white'?'#000000':(t.menuButton==='gradient'?gradientInk(t):ink(t.main)));
values['--site-blended-button-ink']=valid(t.buttonText)?t.buttonText:menuInk;
values['--site-heading-ink']=valid(t.titleText)?t.titleText:barInk;
values['--site-league-ink']=valid(t.titleText)?t.titleText:ink(t.main);
if(valid(t.barText)){values['--site-bar-ink']=t.barText;values['--site-menu-ink']=t.barText;values['--site-dark-ink']=t.barText}const light=c=>luminance(c)>=.72,lightBar=light(t.main)&&(!t.gradient||!valid(t.end)||light(t.end))&&(!valid(t.gradientTail)||light(t.gradientTail)),lightMenu=t.menuBar==='white'||lightBar;
if(light(t.background))root.dataset.lightPage='true';else delete root.dataset.lightPage;
values['--site-main-title-ink']=lightBar?'#000000':'#ffffff';
if(lightBar){values['--site-bar-ink']='#000000';values['--site-heading-ink']='#000000'}
if(light(t.main))values['--site-league-ink']='#000000';
if(lightMenu)values['--site-menu-ink']='#000000';
const lightAction=t.buttonBackground==='titlebar'?lightMenu:light(t.main)&&(t.buttonBackground!=='gradient'||!valid(t.end)||light(t.end))&&(!valid(t.gradientTail)||light(t.gradientTail));
if(lightAction){values['--site-main-ink']='#000000';values['--site-button-text']='#000000'}
if(t.menuButton==='white'||(['transparent','bar'].includes(t.menuButton)?lightMenu:light(t.main)&&(t.menuButton!=='gradient'||!valid(t.end)||light(t.end))&&(!valid(t.gradientTail)||light(t.gradientTail))))values['--site-menu-button-ink']='#000000';
if(lightMenu)values['--site-blended-button-ink']='#000000';
if(valid(t.titleText))root.dataset.customTitleText='true';else delete root.dataset.customTitleText;for(const [k,v]of Object.entries(values))root.style.setProperty(k,v);const meta=document.querySelector('meta[name="theme-color"]');if(meta){meta.dataset.original ||=meta.content;meta.content=t.main}}
const randomPresets=[
  {main:'#183dff',end:'#35fcff',gradientTail:null,gradient:true,angle:110,gradientWidth:56},
  {"main": "#00c5ef", "end": "#ffee00", "gradientTail": null, "gradient": true, "angle": 90, "gradientWidth": 55},
  {"main": "#ff0600", "end": "#00c5ef", "gradientTail": null, "gradient": true, "angle": 90, "gradientWidth": 100},
  {"main": "#fb00ff", "end": "#08c9ef", "gradientTail": null, "gradient": true, "angle": 110, "gradientWidth": 34},
  {"main": "#00c600", "end": "#08c9ef", "gradientTail": null, "gradient": true, "angle": 110, "gradientWidth": 34},
  {"main": "#193dff", "end": "#c5ff00", "gradientTail": null, "gradient": true, "angle": 110, "gradientWidth": 48},
  {"main": "#ff007c", "end": "#ff8700", "gradientTail": null, "gradient": true, "angle": 90, "gradientWidth": 60},
  {"main": "#8200ff", "end": "#faff00", "gradientTail": null, "gradient": true, "angle": 110, "gradientWidth": 54},
  {"main": "#ff3200", "end": "#00ffab", "gradientTail": null, "gradient": true, "angle": 90, "gradientWidth": 66},
  {"main": "#0036ff", "end": "#ff00e8", "gradientTail": null, "gradient": true, "angle": 110, "gradientWidth": 44},
  {"main": "#6200e8", "end": "#ff48b8", "gradientTail": null, "gradient": true, "angle": 110, "gradientWidth": 48},
  {"main": "#ff6500", "end": "#00dcff", "gradientTail": null, "gradient": true, "angle": 90, "gradientWidth": 70},
  {"main": "#ff008d", "end": "#ffe500", "gradientTail": null, "gradient": true, "angle": 110, "gradientWidth": 48},
  {"main": "#0050ff", "end": "#00e989", "gradientTail": null, "gradient": true, "angle": 90, "gradientWidth": 56},
  {"main": "#a000ff", "end": "#ff8a00", "gradientTail": null, "gradient": true, "angle": 110, "gradientWidth": 50},
  {"main": "#c31c35", "end": "#ff8fbd", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#07549a", "end": "#38bdf8", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#62428b", "end": "#d85d95", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#159447", "end": "#98db39", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#c31c35", "end": "#ee8534", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#087dc2", "end": "#72dcff", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#c49b12", "end": "#fff070", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#087c89", "end": "#62ddd0", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#a7316b", "end": "#ff9cce", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#503491", "end": "#aa87ed", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#df6422", "end": "#ffcf57", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#164080", "end": "#61b8f5", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#624398", "end": "#c3a1ed", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#277345", "end": "#a9d979", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#a53b4c", "end": "#f99b91", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#146c82", "end": "#77dadd", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#9d691c", "end": "#f3d477", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#24645e", "end": "#82c9b3", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#893c70", "end": "#e89bc5", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#374c68", "end": "#a4b7d0", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#9c5035", "end": "#ecb084", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#167044", "end": "#f1cc38", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#165cb0", "end": "#239c69", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#b92538", "end": "#edbf35", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#b62c48", "end": "#285cb6", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#163b70", "end": "#16a085", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#633f91", "end": "#e48a43", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#b64d82", "end": "#56b4d6", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#205caf", "end": "#8858bc", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#21694f", "end": "#d7973c", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#b52d46", "end": "#7144a1", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#137c85", "end": "#e4ca46", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#243d75", "end": "#d976a5", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#68428f", "end": "#53b6a0", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#792841", "end": "#c99736", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#185b48", "end": "#55b5d0", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#bf6028", "end": "#dd7195", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#244d91", "end": "#c6a13d", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#70365b", "end": "#db7a69", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#155b70", "end": "#a0bb38", "gradientTail": null, "gradient": true, "angle": 135}, {"main": "#353b85", "end": "#30a9b5", "gradientTail": null, "gradient": true, "angle": 135},
  {"main": "#38bdf8", "end": "#ffe45e", "gradientTail": null, "gradient": true, "angle": 135},
  {"main": "#38bdf8", "end": "#b9eb57", "gradientTail": null, "gradient": true, "angle": 135},
  {"main": "#38bdf8", "end": "#ffb0d5", "gradientTail": null, "gradient": true, "angle": 135}
];
const STARTED_KEY='ouenkaThemeSessionStartedV1';
const FAVORITES_KEY='ouenkaThemeFavoritesV1';
const SOURCE_KEY='ouenkaThemeRandomSourceV1';
function paletteSnapshot(value){
  const t=textDefaults(value);
  const gradient=!!t.gradient&&valid(t.end);
  return {
    main:t.main.toLowerCase(),background:t.background.toLowerCase(),gradient,
    end:gradient?t.end.toLowerCase():null,
    gradientTail:gradient&&valid(t.gradientTail)?t.gradientTail.toLowerCase():null,
    angle:gradient&&[90,110,135,180].includes(Number(t.angle))?Number(t.angle):135,
    gradientWidth:gradient?Math.max(5,Math.min(100,Number(t.gradientWidth)||100)):100,
  };
}
const paletteKey=palette=>JSON.stringify(paletteSnapshot(palette));
function readFavorites(){
  try{
    const saved=JSON.parse(localStorage.getItem(FAVORITES_KEY));
    return Array.isArray(saved)?saved.filter(item=>valid(item?.palette?.main)&&valid(item.palette.background))
      .map(item=>({name:typeof item.name==='string'?item.name:'カスタム配色',palette:paletteSnapshot(item.palette)})):[];
  }catch{return []}
}
function randomSource(){
  try{return localStorage.getItem(SOURCE_KEY)==='favorites'?'favorites':'all'}catch{return 'all'}
}
function applyOpeningTheme(){
  let t=read();
  let firstOpen=false;
  try{
    firstOpen=sessionStorage.getItem(STARTED_KEY)!=='1';
    sessionStorage.setItem(STARTED_KEY,'1');
  }catch{}
  if(firstOpen&&t?.randomOnOpen){
    const pool=randomSource()==='favorites'?readFavorites().map(item=>item.palette):randomPresets;
    const currentKey=paletteKey(t);
    const different=pool.filter(palette=>paletteKey({...t,...palette,gradientWidth:palette.gradientWidth??100})!==currentKey);
    const choices=different.length?different:pool;
    const palette=choices[Math.floor(Math.random()*choices.length)];
    if(palette){
      t={...t,gradientWidth:100,...palette};
      try{localStorage.setItem(KEY,JSON.stringify(t))}catch{}
    }
  }
  apply(t);
}
window.OuenkaSiteTheme={apply,read,defaults,ink,contrast,gradientCSS,gradientInk};applyOpeningTheme();
window.addEventListener('pageshow',e=>{if(e.persisted)apply(read())});
window.addEventListener('storage',e=>{if(e.key===KEY)apply(read())});
document.addEventListener('DOMContentLoaded',()=>{
const main=document.getElementById('siteThemeMain'),bg=document.getElementById('siteThemeBackground');if(!main||!bg)return;
const status=document.getElementById('siteThemeStatus'),toggle=document.getElementById('siteThemeGradientToggle'),fields=document.getElementById('siteThemeGradientFields'),end=document.getElementById('siteThemeEnd'),angle=document.getElementById('siteThemeAngle'),swatch=document.getElementById('siteThemePreview');const menuBar=document.getElementById('siteThemeMenuBar'),menuButton=document.getElementById('siteThemeMenuButton');const buttonBackground=document.getElementById('siteThemeButtonBackground');const border=document.getElementById('siteThemeButtonBorder');let gradient=false,gradientTail=null;const tail=document.getElementById('siteThemeTail'),tailField=document.getElementById('siteThemeTailField');
const widthLabel=document.createElement('label');widthLabel.innerHTML='グラデーションの太さ <input id="siteThemeWidth" type="range" min="5" max="100" value="100"><output id="siteThemeWidthValue">100%</output><small> 狭いほどくっきり、広いほどなめらか</small>';fields.append(widthLabel);const width=widthLabel.querySelector('input');
const randomOnOpen=document.getElementById('siteThemeRandomOnOpen');
const source=document.getElementById('siteThemeRandomSource');
const allGrid=document.getElementById('siteThemePalettes');
const favoritesGrid=document.getElementById('siteThemeFavorites');
const empty=document.getElementById('siteThemeFavoritesEmpty');
const hint=document.getElementById('siteThemeRandomHint');
const showAll=document.getElementById('siteThemeShowAll');
const showFavorites=document.getElementById('siteThemeShowFavorites');
const saveFavorite=document.getElementById('siteThemeSaveFavorite');
let favorites=readFavorites();
let favoritesOnly=false;
let presetCards=[];
let favoriteCards=[];

function selectPalette(palette){
  main.value=palette.main;
  bg.value=palette.background;
  gradient=palette.gradient;
  gradientTail=palette.gradientTail;
  if(gradient){
    end.value=palette.end;
    angle.value=palette.angle;
    width.value=palette.gradientWidth;
  }
  preview();
}
function makeCard(button,name,palette){
  const item=document.createElement('div');
  item.className='palette-item';
  const star=document.createElement('button');
  star.type='button';
  star.className='palette-star';
  item.append(button,star);
  const key=paletteKey(palette);
  star.onclick=()=>toggleFavorite(name,palette,star);
  button.onclick=()=>selectPalette(palette);
  return {item,button,star,name,key};
}
function renderFavorites(){
  favoriteCards=favorites.map(({name,palette})=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='palette-choice';
    button.innerHTML='<span class="palette-swatch" aria-hidden="true"><span class="palette-check">✓</span></span><span class="palette-label"></span>';
    button.querySelector('.palette-swatch').style.background=palette.gradient?gradientCSS(palette):palette.main;
    button.querySelector('.palette-label').textContent=name;
    return makeCard(button,name,palette);
  });
  favoritesGrid.replaceChildren(...favoriteCards.map(card=>card.item));
}
function toggleFavorite(name,palette,trigger){
  const key=paletteKey(palette);
  const exists=favorites.some(item=>paletteKey(item.palette)===key);
  const updated=exists?favorites.filter(item=>paletteKey(item.palette)!==key):[...favorites,{name,palette}];
  try{localStorage.setItem(FAVORITES_KEY,JSON.stringify(updated))}
  catch{status.textContent='お気に入りを保存できませんでした。';return}
  const restoreFocus=favoritesGrid.contains(trigger);
  favorites=updated;
  renderFavorites();
  draw();
  if(restoreFocus)(favoriteCards[0]?.star||showFavorites).focus();
  status.textContent=exists?'お気に入りから外しました。':'お気に入りに登録しました。';
}
function drawFavorites(palette){
  const key=paletteKey(palette);
  const keys=new Set(favorites.map(item=>paletteKey(item.palette)));
  for(const card of [...presetCards,...favoriteCards]){
    const saved=keys.has(card.key);
    card.button.setAttribute('aria-pressed',String(card.key===key));
    card.star.setAttribute('aria-pressed',String(saved));
    card.star.setAttribute('aria-label',card.name+(saved?'をお気に入りから外す':'をお気に入りに登録'));
    card.star.textContent=saved?'★':'☆';
  }
  const saved=keys.has(key);
  saveFavorite.setAttribute('aria-pressed',String(saved));
  saveFavorite.textContent=saved?'★ 登録済み・解除':'☆ 現在の配色を登録';
  showFavorites.textContent='★ お気に入り ('+favorites.length+')';
  showAll.setAttribute('aria-pressed',String(!favoritesOnly));
  showFavorites.setAttribute('aria-pressed',String(favoritesOnly));
  allGrid.hidden=favoritesOnly;
  favoritesGrid.hidden=!favoritesOnly||!favorites.length;
  empty.hidden=!favoritesOnly||!!favorites.length;
  source.disabled=!randomOnOpen.checked;
  hint.hidden=!(randomOnOpen.checked&&source.value==='favorites'&&!favorites.length);
}
const current=()=>({gradientWidth:Number(width.value),randomOnOpen:randomOnOpen.checked,textDefaultsVersion:227,buttonText:'#ffffff',barText:'#ffffff',titleText:'#ffffff',main:main.value,background:bg.value,gradient,gradientTail,end:end.value,angle:Number(angle.value),menuBar:menuBar.value,menuButton:menuButton.value,buttonBorder:border.checked,buttonBackground:buttonBackground.value});
function draw(){document.getElementById('siteThemeWidthValue').textContent=width.value+'%';drawFavorites(current());if(tailField)tailField.hidden=!valid(gradientTail);if(tail&&valid(gradientTail))tail.value=gradientTail;fields.hidden=!gradient&&buttonBackground.value!=='gradient'&&menuButton.value!=='gradient';toggle.textContent=gradient?'− グラデーションを解除':'＋ グラデーションを追加';toggle.setAttribute('aria-expanded',String(gradient));swatch.style.background=gradient?gradientCSS(textDefaults(current())):main.value;swatch.style.color=current().titleText||current().barText||(gradient?gradientInk(current()):ink(main.value))}
function load(){const t=read()||defaults;source.value=randomSource();width.value=t.gradientWidth||100;randomOnOpen.checked=!!t.randomOnOpen;main.value=t.main;bg.value=t.background;end.value=valid(t.end)?t.end:'#168ac0';angle.value=String([90,110,135,180].includes(Number(t.angle))?t.angle:135);gradient=!!t.gradient;gradientTail=valid(t.gradientTail)?t.gradientTail:null;menuBar.value=t.menuBar==='white'?'white':'main';menuButton.value=t.menuButton==='bar'?'transparent':['white','gradient','transparent'].includes(t.menuButton)?t.menuButton:'main';border.checked=t.buttonBorder!==false;buttonBackground.value=['gradient','titlebar'].includes(t.buttonBackground)?t.buttonBackground:'solid';draw()}
const preview=()=>{const t=current();apply(t);draw();try{localStorage.setItem(KEY,JSON.stringify(t));status.textContent='配色を自動保存しました。この端末の各画面に反映します。'}catch{status.textContent='配色を反映しましたが、保存できませんでした。'}};
width.oninput=preview;randomOnOpen.onchange=preview;
source.onchange=()=>{
  try{localStorage.setItem(SOURCE_KEY,source.value);status.textContent='起動時の設定を保存しました。'}
  catch{source.value=randomSource();status.textContent='起動時の設定を保存できませんでした。'}
  draw();
};
showAll.onclick=()=>{favoritesOnly=false;draw()};
showFavorites.onclick=()=>{favoritesOnly=true;draw()};
saveFavorite.onclick=()=>{
  const palette=paletteSnapshot(current());
  const preset=presetCards.find(card=>card.key===paletteKey(palette));
  toggleFavorite(preset?.name||'カスタム配色',palette,saveFavorite);
};
window.addEventListener('storage',event=>{
  if(event.key===FAVORITES_KEY){favorites=readFavorites();renderFavorites();draw()}
  if(event.key===SOURCE_KEY){source.value=randomSource();draw()}
});
if(tail)tail.oninput=()=>{gradientTail=tail.value;preview()};
main.oninput=bg.oninput=end.oninput=angle.onchange=menuBar.onchange=menuButton.onchange=preview;toggle.onclick=()=>{gradient=!gradient;preview()};
buttonBackground.onchange=preview;document.getElementById('siteThemeMatchAll').onclick=()=>{buttonBackground.value='titlebar';menuButton.value='transparent';preview();status.textContent='タイトルバーとボタンの背景を揃えて自動保存しました。'};border.onchange=preview;
presetCards=Array.from(allGrid.querySelectorAll('button.palette-choice'),button=>{
  const {themeMain,themeBackground,themeTail,themeEnd,themeAngle,themeWidth}=button.dataset;
  const palette=paletteSnapshot({
    main:themeMain,background:themeBackground||'#ffffff',gradient:valid(themeEnd),end:themeEnd,
    gradientTail:themeTail,angle:Number(themeAngle)||(themeTail?110:135),gradientWidth:Number(themeWidth)||100,
  });
  const name=button.querySelector('.palette-label').textContent;
  const card=makeCard(button,name,palette);
  button.querySelector('.palette-swatch').style.background=gradientCSS(palette);
  allGrid.append(card.item);
  return card;
});
renderFavorites();
document.getElementById('siteThemeReset').onclick=()=>{try{localStorage.removeItem(KEY);apply(null);load();status.textContent='標準の配色に戻しました。'}catch{status.textContent='配色を戻せませんでした。'}};load();
});
})();

(()=>{function sync(){const meta=document.querySelector('meta[name="theme-color"]');if(meta){const color=getComputedStyle(document.documentElement).getPropertyValue('--site-main').trim();if(color)meta.content=color}}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',sync,{once:true});else sync();new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['style','data-site-theme']})})();
