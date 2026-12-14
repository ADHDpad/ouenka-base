(() => {
  'use strict';
  const selector = 'input[type="search"], input[data-search-clear]';
  const controls = new WeakMap();
  function install(input) {
    if (controls.has(input) || input.dataset.searchClear === 'off') return;
    const wrap = document.createElement('span');
    wrap.className = 'search-clear-field';
    input.before(wrap);
    wrap.append(input);
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'search-clear-button';
    clear.textContent = '×';
    clear.setAttribute('aria-label', '検索文字を消す');
    wrap.append(clear);
    const refresh = () => {clear.hidden = !input.value || input.disabled || input.readOnly};
    controls.set(input, refresh);
    clear.onclick = () => {
      input.value = '';
      input.dispatchEvent(new Event('input', {bubbles:true}));
      input.dispatchEvent(new Event('change', {bubbles:true}));
      input.focus({preventScroll:true});
      refresh();
    };
    input.addEventListener('input', refresh);
    input.addEventListener('change', refresh);
    input.addEventListener('focus', refresh);
    refresh();
  }
  function scan(root) {
    if (!(root instanceof Element)) return;
    if (root.matches(selector)) install(root);
    root.querySelectorAll(selector).forEach(install);
  }
  scan(document.body);
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') {
        if (controls.has(record.target)) controls.get(record.target)();
        else scan(record.target);
      } else for (const node of record.addedNodes) scan(node);
    }
  }).observe(document.body, {childList:true,subtree:true,attributes:true,attributeFilter:['type','disabled','readonly','data-search-clear']});
})();
