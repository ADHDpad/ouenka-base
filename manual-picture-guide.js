(() => {
  "use strict";
  const guide = document.getElementById("picture-guide");
  if (!guide) return;
  const picture = document.getElementById("manual-picture");
  const index = document.getElementById("manual-picture-hotspots");
  const chapter = document.getElementById("manual-chapter");
  const status = document.getElementById("manual-picture-status");
  const hint = document.getElementById("manual-picture-hint");
  const enlarge = document.getElementById("manual-picture-enlarge");
  const error = document.getElementById("manual-picture-error");
  const retry = document.getElementById("manual-picture-retry");
  const titles = [...chapter.options].map(option => option.textContent.replace(/^\d{2} /, ""));
  const pageCount = titles.length - 1;
  const pathFor = page => "manual-images/" + String(page).padStart(2, "0") + ".png";
  let current = 0;

  function show(page, scroll = true) {
    if (!Number.isInteger(page) || page < 0 || page > pageCount) return;
    const changed = page !== current;
    current = page;
    const title = titles[page];
    if (changed) {
      error.hidden = true;
      picture.src = pathFor(page);
    }
    picture.alt = "応援歌BASEの使い方マニュアル " + title;
    enlarge.href = pathFor(page);
    chapter.value = String(page);
    index.hidden = page !== 0;
    status.textContent = page === 0 ? "目次" : String(page).padStart(2, "0") + " / " + pageCount + "　" + title;
    hint.textContent = page === 0 ? "目次の項目をタップして、使い方を確認できます。" : "前へ・次へでページ移動、目次で一覧に戻ります。";
    guide.querySelectorAll("[data-manual-step]").forEach(button => {
      button.disabled = page + Number(button.dataset.manualStep) < 0 || page + Number(button.dataset.manualStep) > pageCount;
    });
    if (scroll && changed) guide.scrollIntoView({block:"start", behavior:"auto"});
  }

  guide.querySelectorAll("[data-manual-controls]").forEach(element => { element.hidden = false; });
  guide.addEventListener("click", event => {
    const control = event.target.closest("[data-manual-page], [data-manual-step]");
    if (!control || !guide.contains(control) || control.disabled) return;
    if (control.tagName === "A" && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
    event.preventDefault();
    const page = control.hasAttribute("data-manual-page")
      ? Number(control.dataset.manualPage)
      : current + Number(control.dataset.manualStep);
    const wasHotspot = control.classList.contains("manual-hotspot");
    show(page);
    if (wasHotspot) chapter.focus({preventScroll:true});
  });
  chapter.addEventListener("change", () => show(Number(chapter.value)));
  picture.addEventListener("load", () => { error.hidden = true; });
  picture.addEventListener("error", () => { error.hidden = false; });
  retry.addEventListener("click", () => {
    error.hidden = true;
    picture.src = pathFor(current) + "?retry=" + Date.now();
  });
  if (picture.complete && !picture.naturalWidth) error.hidden = false;
  show(0, false);
})();
