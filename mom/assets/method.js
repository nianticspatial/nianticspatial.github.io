// Method section. [data-mtabs]: the tabs Model / Pseudo ground truth / Large-scale mapping. [data-mapseqs]: the
// large-scale mapping figure's right half, one sequence per tab.
(function () {
  document.querySelectorAll('[data-mapseqs]').forEach((root) => {
    const tabs = [...root.querySelectorAll('[data-mapseq-tab]')], views = root.querySelectorAll('[data-mapseq]');
    const show = (t) => {
      tabs.forEach((x) => { x.setAttribute('aria-selected', String(x === t)); x.tabIndex = x === t ? 0 : -1; });
      views.forEach((v) => { v.hidden = v.dataset.mapseq !== t.dataset.mapseqTab; });
    };
    tabs.forEach((t, i) => {
      t.tabIndex = t.getAttribute('aria-selected') === 'true' ? 0 : -1;
      t.addEventListener('click', () => show(t));
      t.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        const n = tabs[(i + d + tabs.length) % tabs.length]; show(n); n.focus();
      });
    });
  });

  document.querySelectorAll('[data-mtabs]').forEach((root) => {
    const list = root.querySelector('[role="tablist"]');
    const tabs = [...list.querySelectorAll('[role="tab"]')];   // its own tabs only (a figure in a panel has its own tabs)
    const panels = [...root.querySelectorAll('[role="tabpanel"]')];
    const ind = root.querySelector('.ps-tabs__ind');
    let cur = 0;
    const place = () => {            // the marker sits on the open tab: its box, from the tab's own box
      if (!ind) return;
      const t = tabs[cur];
      ind.style.setProperty('--ix', t.offsetLeft + 'px');
      ind.style.setProperty('--iy', t.offsetTop + 'px');
      ind.style.setProperty('--iw', t.offsetWidth + 'px');
      ind.style.setProperty('--ih', t.offsetHeight + 'px');
    };
    const open = (i, focus) => {
      cur = i;
      tabs.forEach((t, j) => { t.setAttribute('aria-selected', String(i === j)); t.tabIndex = i === j ? 0 : -1; });
      panels.forEach((p, j) => { p.hidden = i !== j; });
      place();
      if (focus) tabs[i].focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => open(i));
      t.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); open((i + 1) % tabs.length, true); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); open((i - 1 + tabs.length) % tabs.length, true); }
      });
    });
    // first placement and re-layouts (resize, fonts, the theme switch) move the marker without sliding
    const still = () => { list.classList.add('ps-tabs--still'); place(); requestAnimationFrame(() => requestAnimationFrame(() => list.classList.remove('ps-tabs--still'))); };
    if ('ResizeObserver' in window) new ResizeObserver(still).observe(list);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(still);
    open(0);
    still();
  });
})();
