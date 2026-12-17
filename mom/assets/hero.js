/*
 * Immersive full-screen video intro for the project page.
 * Original code written for this page. No third-party code, no dependencies.
 *
 * Markup: <header data-hero> ... </header> (see index.html), clips configured as JSON in
 * <script type="application/json" id="hero-clips">, one object per clip:
 *   { "label": "Teaser",                     tab text
 *     "caption": "...",                      one line under the title (optional)
 *     "poster": "assets/video/x.jpg",        first frame (optional)
 *     "main":  { "sd": "...720p.mp4", "hd": "...1080p.mp4" },
 *              each entry a URL or a list [{ "src": "...", "type": "video/mp4; codecs=..." }, ...]: the first the
 *              browser can play is used (e.g. AV1 10-bit first, H.264 as the fallback),
 *     "input": { "sd": "...", "hd": "..." }, same clip with the input images shown (optional; needs "input" below)
 *     "controls": ["hd", "rate", "fullscreen"],   buttons offered for this clip, any of
 *                                            "play", "input", "hd", "rate", "sound", "fullscreen" ([] = none)
 *     "end": "hold",                         at the end: "hold" = stop on the last frame, "loop", "next" = next clip
 *     "still": "assets/video/x_last.webp" }  "hold" only: full-quality image of the last frame, faded in at the end
 * There is no progress bar / seeking. The clip tabs are always available (when there is more than one clip).
 * Clips without an "hd" button pick 720p / 1080p from the screen size; with the button, the viewer's choice is kept.
 * Keyboard (while the intro is on screen): Left/Right previous/next clip, and for clips that offer them:
 * Space/K play-pause, I input, H HD, M sound, F full screen.
 */
(() => {
  'use strict';

  const hero = document.querySelector('[data-hero]');
  const config = document.getElementById('hero-clips');
  if (!hero || !config) return;

  const pick = (name) => hero.querySelector(`[data-hero-${name}]`);
  const video = pick('video');
  const ui = {
    tabs: pick('tabs'), buttons: pick('buttons'), play: pick('play'), input: pick('input'), hd: pick('hd'),
    rate: pick('rate'), sound: pick('sound'), full: pick('fullscreen'), caption: pick('caption'),
    bigPlay: pick('bigplay'), scroll: pick('scroll'), still: pick('still'),
  };
  let clips = [];
  try { clips = JSON.parse(config.textContent); } catch (err) { console.error('hero-clips: invalid JSON', err); }
  if (!video || !clips.length) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  const bigScreen = () => window.innerWidth * (window.devicePixelRatio || 1) >= 1600;
  const RATES = [0.5, 1, 1.5, 2];

  // Per-viewer preferences (HD, input); the page works the same when storage is unavailable.
  const prefs = {
    read(key, fallback) {
      try { const v = window.localStorage.getItem(`hero:${key}`); return v === null ? fallback : JSON.parse(v); }
      catch (err) { return fallback; }
    },
    write(key, value) { try { window.localStorage.setItem(`hero:${key}`, JSON.stringify(value)); } catch (err) { /* ignore */ } },
  };

  const state = {
    index: 0,
    hd: !saveData && prefs.read('hd', false),
    input: prefs.read('input', false),
    rate: 1,
    wantPlay: !reduceMotion,      // what the viewer asked for; scrolling away pauses without changing it
    pausedByScroll: false,
  };

  const clip = () => clips[state.index];
  const offers = (name, c = clip()) => Array.isArray(c.controls) && c.controls.includes(name);
  const endOf = (c = clip()) => c.end || 'loop';

  // ---------- sources ----------
  function playable(entry) {                // a URL, or a list of {src, type}: the first type this browser plays
    if (!entry) return '';
    if (typeof entry === 'string') return entry;
    const ok = entry.find((e) => !e.type || video.canPlayType(e.type) !== '');
    return ok ? ok.src : '';
  }
  function sourceFor(c) {
    const set = offers('input', c) && state.input && c.input ? c.input : c.main;
    const hd = offers('hd', c) ? state.hd : (!saveData && bigScreen());
    return (hd ? playable(set.hd) || playable(set.sd) : playable(set.sd) || playable(set.hd)) || '';
  }

  // "hold" clips: a full-quality still of the last frame replaces the decoded (compressed) one once the clip ends.
  function showStill(on) {
    if (!ui.still) return;
    const c = clip();
    if (on && c.still) { ui.still.src = c.still; hero.classList.add('is-held'); }
    else hero.classList.remove('is-held');
  }
  const rateFor = (c) => (offers('rate', c) ? state.rate : 1);

  function setLoading(on) { hero.classList.toggle('is-loading', on); }

  function showBigPlay(on) { if (ui.bigPlay) ui.bigPlay.hidden = !on; }

  function attemptPlay() {
    const p = video.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        state.wantPlay = false; showBigPlay(true); setLoading(false); hero.classList.remove('is-rolling'); render();
      });
    }
  }

  function load({ keepTime }) {
    const c = clip();
    const src = sourceFor(c);
    if (!src || video.getAttribute('src') === src) return;
    const t = keepTime ? video.currentTime : 0;
    if (!keepTime) showStill(false);
    if (c.still) { const pre = new Image(); pre.src = c.still; }      // ready before the clip ends
    video.loop = endOf(c) === 'loop';
    video.muted = !(offers('sound', c) && !video.muted);
    if (c.poster && !keepTime) video.poster = c.poster;
    setLoading(true);
    video.setAttribute('src', src);
    video.load();
    video.addEventListener('loadedmetadata', () => {
      if (t > 0 && Number.isFinite(video.duration)) video.currentTime = Math.min(t, video.duration - 0.05);
      video.defaultPlaybackRate = rateFor(c);
      video.playbackRate = rateFor(c);
      if (state.wantPlay) attemptPlay(); else setLoading(false);
    }, { once: true });
  }

  // ---------- rendering of the controls ----------
  function buildTabs() {
    if (!ui.tabs) return;
    ui.tabs.textContent = '';
    clips.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ps-hero__tab';
      b.setAttribute('role', 'tab');
      b.textContent = c.label || `Clip ${i + 1}`;
      b.addEventListener('click', () => select(i));
      ui.tabs.appendChild(b);
    });
    ui.tabs.hidden = clips.length < 2;
  }

  function render() {
    const c = clip();
    if (ui.tabs) {
      [...ui.tabs.children].forEach((b, i) => {
        b.setAttribute('aria-selected', String(i === state.index));
        b.tabIndex = i === state.index ? 0 : -1;
      });
    }
    if (ui.caption) ui.caption.textContent = c.caption || '';
    const show = { play: ui.play, input: ui.input, hd: ui.hd, rate: ui.rate, sound: ui.sound, fullscreen: ui.full };
    Object.entries(show).forEach(([name, el]) => { if (el) el.hidden = !offers(name, c) || (name === 'input' && !c.input); });
    if (ui.buttons) ui.buttons.hidden = !Object.values(show).some((el) => el && !el.hidden);
    if (ui.play) {
      const playing = !video.paused && !video.ended;
      ui.play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      ui.play.classList.toggle('is-playing', playing);
    }
    if (ui.input) ui.input.setAttribute('aria-pressed', String(Boolean(state.input && c.input)));
    if (ui.hd) ui.hd.setAttribute('aria-pressed', String(state.hd));
    if (ui.rate) ui.rate.textContent = `${rateFor(c).toFixed(1)}x`;
    if (ui.sound) {
      ui.sound.setAttribute('aria-pressed', String(!video.muted));
      ui.sound.querySelector('[data-label]').textContent = video.muted ? 'Sound off' : 'Sound on';
    }
    hero.classList.toggle('is-playing', !video.paused);
  }

  // ---------- actions ----------
  function select(i) {
    state.index = (i + clips.length) % clips.length;
    state.wantPlay = true;
    showBigPlay(false);
    video.removeAttribute('src');               // re-selecting the current clip restarts it
    load({ keepTime: false });
    render();
  }

  function togglePlay() {
    if (video.paused || video.ended) { state.wantPlay = true; showBigPlay(false); attemptPlay(); }
    else { state.wantPlay = false; video.pause(); hero.classList.remove('is-rolling'); }
  }

  function toggleInput() {
    if (!offers('input') || !clip().input) return;
    state.input = !state.input; prefs.write('input', state.input);
    load({ keepTime: true }); render();
  }

  function toggleHD() {
    if (!offers('hd')) return;
    state.hd = !state.hd; prefs.write('hd', state.hd);
    load({ keepTime: true }); render();
  }

  function cycleRate() {
    if (!offers('rate')) return;
    state.rate = RATES[(RATES.indexOf(state.rate) + 1) % RATES.length];
    video.defaultPlaybackRate = state.rate; video.playbackRate = state.rate; render();
  }

  function toggleSound() {
    if (!offers('sound')) return;
    video.muted = !video.muted; render();
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    if (!offers('fullscreen')) return;
    if (hero.requestFullscreen) hero.requestFullscreen().catch(() => {});
    else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();       // iOS Safari: video element only
  }

  function scrollToContent() {
    const target = document.getElementById(hero.dataset.heroNext || 'content');
    if (target) target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  // ---------- idle: fade the controls while the video plays untouched ----------
  let idleTimer = 0;
  function wake() {
    hero.classList.remove('is-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      // keyboard users keep the controls (a mouse click leaves focus on a button, but not :focus-visible)
      const busy = hero.querySelector('.ps-hero__more[open]') || hero.querySelector(':focus-visible');
      if (!video.paused && !busy) hero.classList.add('is-idle');
    }, performance.now() < 8000 ? 6000 : 2800);     // first visit: leave the controls up a little longer
  }

  // ---------- wiring ----------
  video.muted = true;                      // autoplay policies require muted playback
  video.playsInline = true;
  video.addEventListener('play', () => { render(); wake(); });
  video.addEventListener('pause', () => { render(); hero.classList.remove('is-idle'); });
  // The centred title shows until a clip actually starts playing and comes back when a "hold" clip ends (or the
  // viewer pauses); it stays hidden while switching clips, buffering or paused by scrolling away.
  video.addEventListener('playing', () => { setLoading(false); hero.classList.add('is-rolling'); });
  video.addEventListener('canplay', () => { if (video.paused) setLoading(false); });
  video.addEventListener('waiting', () => setLoading(true));
  video.addEventListener('ended', () => {
    if (endOf() === 'next') select(state.index + 1);
    else { state.wantPlay = false; showStill(true); hero.classList.remove('is-rolling'); render(); }   // "hold": last frame stays
  });
  video.addEventListener('error', () => {
    setLoading(false);
    if (ui.caption) ui.caption.textContent = 'This video could not be loaded.';
  });
  video.addEventListener('click', () => { if (offers('play')) togglePlay(); });

  if (ui.play) ui.play.addEventListener('click', togglePlay);
  if (ui.bigPlay) ui.bigPlay.addEventListener('click', togglePlay);
  if (ui.input) ui.input.addEventListener('click', toggleInput);
  if (ui.hd) ui.hd.addEventListener('click', toggleHD);
  if (ui.rate) ui.rate.addEventListener('click', cycleRate);
  if (ui.sound) ui.sound.addEventListener('click', toggleSound);
  if (ui.full) ui.full.addEventListener('click', toggleFullscreen);
  if (ui.scroll) ui.scroll.addEventListener('click', (e) => { e.preventDefault(); scrollToContent(); });
  if (ui.tabs) {                              // arrow keys move between tabs (ARIA tablist pattern)
    ui.tabs.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); e.stopPropagation();
      select(state.index + (e.key === 'ArrowRight' ? 1 : -1));
      ui.tabs.children[state.index].focus();
    });
  }
  ['pointermove', 'pointerdown', 'focusin', 'keydown'].forEach((t) => hero.addEventListener(t, wake, { passive: true }));
  document.addEventListener('fullscreenchange', () => hero.classList.toggle('is-fullscreen', Boolean(document.fullscreenElement)));

  // "More research" menu: close when clicking elsewhere or pressing Escape.
  const more = hero.querySelector('.ps-hero__more');
  if (more) {
    // capture phase: a click outside only closes the menu (it must not also act on the video underneath)
    document.addEventListener('click', (e) => {
      if (more.open && !more.contains(e.target)) { more.open = false; e.preventDefault(); e.stopPropagation(); }
    }, true);
    more.addEventListener('keydown', (e) => { if (e.key === 'Escape') { more.open = false; more.querySelector('summary').focus(); } });
  }

  // Keyboard shortcuts while the intro is mostly on screen.
  let heroOnScreen = true;
  document.addEventListener('keydown', (e) => {
    if (!heroOnScreen || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const several = clips.length > 1;                            // with one clip the arrows would only restart it
    const act = {
      ArrowRight: several && (() => select(state.index + 1)), ArrowLeft: several && (() => select(state.index - 1)),
      ' ': offers('play') && togglePlay, k: offers('play') && togglePlay, i: offers('input') && toggleInput,
      h: offers('hd') && toggleHD, m: offers('sound') && toggleSound, f: offers('fullscreen') && toggleFullscreen,
    }[key];
    if (!act) return;
    if (key === ' ' && t && t.tagName === 'BUTTON') return;      // let Space press the focused button
    e.preventDefault(); act();
  });

  // Pause when scrolled away (saves the viewer's GPU / battery), resume when back.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      heroOnScreen = entry.intersectionRatio >= 0.5;
      if (entry.intersectionRatio < 0.15) {
        if (!video.paused) { state.pausedByScroll = true; video.pause(); }
      } else if (state.pausedByScroll) {
        state.pausedByScroll = false;
        if (state.wantPlay && !video.ended) attemptPlay();
      }
    }, { threshold: [0, 0.15, 0.5, 1] }).observe(hero);
  }

  // Scroll progress through the intro (0 at the top, 1 once scrolled past): CSS uses --hero-p for a light
  // parallax / fade, and the page shows its sticky navigation bar once the intro is gone.
  let scrollQueued = false;
  function onScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      const h = hero.offsetHeight || 1;
      const p = Math.min(1, Math.max(0, window.scrollY / h));
      hero.style.setProperty('--hero-p', p.toFixed(4));
      document.body.classList.toggle('hero-passed', p > 0.85);
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  // ---------- start ----------
  buildTabs();
  if (!state.wantPlay) showBigPlay(true);
  load({ keepTime: false });
  render();
  onScroll();
})();
