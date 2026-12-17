// Comparison section (index.html; styles in assets/compare.css). Each sequence has two side-by-side clips, chase
// view and top-down view, the other method in the left half and MoM in the right half, same length, one above the
// other and played in step, and its input video, the same length, in the middle over both; the header over them shows
// both errors of the sequence on screen. Plays while on screen (not with reduced motion).
(function () {
  const root = document.querySelector('[data-cmp]');
  if (!root) return;
  const scoreMom = root.querySelector('[data-cmp-score-mom]'), scoreLm = root.querySelector('[data-cmp-score-lm]');

  const stage = root.querySelector('[data-cmp-stage]');
  const frames = root.querySelector('[data-cmp-frames]');
  const playBtn = root.querySelector('[data-cmp-play]');
  const seek = root.querySelector('[data-cmp-seek]');
  const timeEl = root.querySelector('[data-cmp-time]');
  const fullBtn = root.querySelector('[data-cmp-full]');
  const scenes = [...root.querySelectorAll('[data-cmp-scene]')];
  const cells = [...root.querySelectorAll('[data-col]')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const mkVideo = (label) => {
    const v = el('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none';
    v.setAttribute('aria-label', label);
    return v;
  };
  const video = {
    chase: mkVideo('Chase view, LoopMap left, MoM right'),
    top: mkVideo('Top-down view, LoopMap left, MoM right'),
    input: mkVideo('Input video'),
  };
  const mkFrame = () => { const f = el('div', 'ps-cmp__frame'); frames.append(f); return f; };

  // the two clips, one above the other
  for (const v of [video.chase, video.top]) {
    const f = mkFrame();
    f.append(v, el('div', 'ps-cmp__seam'));
  }
  frames.style.setProperty('--ar', 16 / 9);

  // the input video: a window in the middle, over the seam, shown when its first frame is there. The world tour's
  // window (sequences.js floatWindow): dragged to move it, the arrow in its corner resizes it, the button in its other
  // corner minimizes it to a chip (then it neither plays nor loads), a double click puts it back in the middle.
  const PIP_HEIGHT = 0.27;           // default height, of the viewer's height (as the world tour's input video)
  const pip = el('div', 'ps-cmp__pip');
  const pipName = el('span', 'ps-seq__name');
  pipName.textContent = 'Input';
  pip.append(video.input, pipName);
  frames.append(pip);
  const toggle = () => { wantPlay = !wantPlay; update(); };
  const follow = () => {
    const m = master();
    if (m.duration) video.input.currentTime = m.currentTime;
    update();
  };
  const pipWin = window.psFloatWindow && window.psFloatWindow(
    { stage: frames, controls: root.querySelector('.ps-cmp__controls'), follow, togglePlay: toggle },
    pip, video.input, 'Input video', (w, h) => ({ x: (1 - w) / 2, y: (1 - h) / 2 }));
  if (pipWin) {
    pipWin.onOpen = () => pip.classList.add('is-ready');   // the frame shows at once; the picture follows when it is loaded
    pipWin.float(true);
  } else pip.hidden = true;
  video.input.addEventListener('loadedmetadata', () => {
    const v = video.input;
    if (!pipWin || !v.videoWidth || !v.videoHeight) return;
    pipWin.ratio = v.videoWidth / v.videoHeight;
    pipWin.base = Math.min(0.4, PIP_HEIGHT * pipWin.ratio / (16 / 9));
    pipWin.place();
  });
  video.input.addEventListener('loadeddata', () => pip.classList.add('is-ready'));

  const master = () => video.chase;
  const followers = () => (pipWin && !pipWin.min ? [video.top, video.input] : [video.top]);
  let wantPlay = !reduce, inView = false, seeking = false, scene = null;

  function update() {
    const go = wantPlay && inView;
    const on = [master(), ...followers()];
    for (const v of Object.values(video)) {
      if (go && on.includes(v)) {
        if (v.preload !== 'auto') v.preload = 'auto';
        v.play().catch(() => { });
      } else if (!v.paused) v.pause();
    }
    stage.classList.toggle('is-paused', !wantPlay);
    playBtn.classList.toggle('is-playing', wantPlay);
    playBtn.setAttribute('aria-label', wantPlay ? 'Pause' : 'Play');
  }

  function setScene(btn) {
    if (btn === scene) return;
    scene = btn;
    const d = btn.dataset;
    for (const b of scenes) b.setAttribute('aria-pressed', String(b === btn));
    pip.classList.remove('is-ready');
    const on = [master(), ...followers()];
    for (const k of ['chase', 'top', 'input']) {
      const v = video[k];
      v.preload = inView && on.includes(v) ? 'auto' : 'none';
      v.poster = d[k + 'Poster'];
      v.src = d[k];
    }
    scoreMom.textContent = d.mom + ' m'; scoreLm.textContent = d.lm + ' m';
    for (const c of cells) c.classList.toggle('is-shown', c.dataset.col === d.col);
    seek.value = 0;
    update();
  }

  // a click on a clip pauses and resumes (the window handles its own clicks)
  for (const v of [video.chase, video.top]) v.addEventListener('click', toggle);

  // the bar
  const fmt = (s) => (isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '-:--');
  playBtn.addEventListener('click', () => { wantPlay = !wantPlay; update(); });
  seek.addEventListener('pointerdown', () => { seeking = true; });
  seek.addEventListener('pointerup', () => { seeking = false; });
  seek.addEventListener('change', () => { seeking = false; });
  seek.addEventListener('input', () => {
    const m = master();
    if (!m.duration) return;
    const t = (seek.value / 1000) * m.duration;
    for (const v of [m, ...followers()]) v.currentTime = t;
  });
  fullBtn.addEventListener('click', () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      (stage.requestFullscreen || stage.webkitRequestFullscreen).call(stage);
    }
  });
  for (const b of scenes) b.addEventListener('click', () => setScene(b));

  // every frame: the bar, the follower kept in step
  (function tick() {
    const m = master();
    if (m.duration) {
      if (!seeking) seek.value = Math.round((m.currentTime / m.duration) * 1000);
      seek.style.setProperty('--p', (seek.value / 10) + '%');
      timeEl.textContent = fmt(m.currentTime) + ' / ' + fmt(m.duration);
    }
    for (const f of followers()) {
      if (f.readyState >= 1 && !f.seeking && Math.abs(f.currentTime - m.currentTime) > 0.12) f.currentTime = m.currentTime;
    }
    requestAnimationFrame(tick);
  })();

  new IntersectionObserver((entries) => {
    for (const e of entries) inView = e.isIntersecting;
    if (inView) for (const v of [master(), ...followers()]) if (v.preload !== 'auto') v.preload = 'auto';
    update();
  }, { threshold: 0.35 }).observe(stage);

  // the table's "metric scale" note hangs out of the column: shown only while the table fits the column and the note,
  // about 9 em right of the table, fits the window (compare.css is-fit)
  const results = root.querySelector('.ps-cmp__results'), table = results && results.querySelector('table');
  if (table && 'ResizeObserver' in window) {
    const fit = () => {
      const em = parseFloat(getComputedStyle(table).fontSize);
      results.classList.toggle('is-fit', table.offsetWidth <= results.clientWidth &&
        table.getBoundingClientRect().right + 9 * em <= document.documentElement.clientWidth);
    };
    const ro = new ResizeObserver(fit); ro.observe(results); ro.observe(table);
    addEventListener('resize', fit);
  }

  setScene(scenes.find((b) => b.getAttribute('aria-pressed') === 'true') || scenes[0]);
})();
