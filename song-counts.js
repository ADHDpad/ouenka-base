(()=>{'use strict';let counts=null,pending=null;const targets=new Map();
function label(el,value){let span=el.querySelector(':scope > .song-total-count');if(!span){span=document.createElement('span');span.className='song-total-count';span.style.cssText='font-size:.85em;white-space:nowrap;margin-inline-start:.2em';const anchor=el.querySelector("strong,.legacy-team-name");if(anchor)anchor.after(span);else el.append(span)}span.textContent=value;}
function paint(){for(const [el,team] of targets){if(!el.isConnected){targets.delete(el);continue}label(el,counts?'（'+(counts.get(team)||0)+'曲）':'（集計中）')}}
function load(){if(counts||pending)return;pending=window.OuenkaCatalog.load().then(songs=>{counts=new Map();for(const s of songs)counts.set(s.team,(counts.get(s.team)||0)+1);paint()}).catch(()=>{for(const el of targets.keys())label(el,'（取得不可）')}).finally(()=>pending=null)}
function team(el,name){targets.set(el,name);paint();load()}
window.OuenkaSongCounts={team};
function scan(){document.querySelectorAll('.team-button .team-info,.legacy-team-button').forEach(el=>{const name=el.dataset.team||el.querySelector('strong')?.textContent.trim();if(name)targets.set(el,name)});paint();load()}
function favorites(){const n=window.OuenkaFavorites?.list().length;if(n==null)return;document.querySelectorAll('.top-menu-button[onclick*="favorites.html"]').forEach(b=>{const el=b.querySelector('span:last-child');if(el)label(el,'（'+n+'曲）')});}
function refresh(){scan();favorites()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',refresh);else refresh();window.addEventListener('pageshow',refresh);window.addEventListener('ouenka-team-order-change',refresh);window.addEventListener('ouenka-favorites-change',favorites);
})();
