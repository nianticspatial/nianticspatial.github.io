/*
 * Sequence gallery: one large viewer, and under it a strip of thumbnails, one per sequence.
 * Original code written for this page; no third-party code.
 *
 * - Clicking a thumbnail shows that sequence's video in the viewer.
 * - The viewer also shows the sequence's input video in its top-left corner, kept in step with the main video.
 *   Both files must have the same frame timing.
 * - A sequence can have a second view (data-top, here the top-down render, same frame timing again). The viewer then
 *   shows the two views side by side with a divider between them. Dragging the divider (or the arrow keys on its
 *   handle) gives one view more room, up to showing it alone; a double click puts it back. Each view keeps its
 *   centre in the middle of its part, so nothing is cut at the divider. The position is kept across sequences.
 * - The input video in the corner can be dragged to another place, resized by the arrow in its lower right corner
 *   and minimized to a small chip by the button in its upper left corner (double click: back to the corner;
 *   keyboard: arrow keys, + and -, 0). Place, size and minimized or not stay for the next sequences.
 * - The visitor can have the second view as such a window too (picture in picture): a button in the bar at the
 *   bottom (and one under the divider's handle) switches between the two layouts, and a button on the window puts
 *   it back beside the first view. The
 *   first view then fills the viewer; the window starts in the top left corner, right of the input video. The
 *   choice stays for the next sequences.
 * - Resting the pointer on a thumbnail (or focusing it with the keyboard) plays the sequence's input video inside the
 *   thumbnail. The clip is loaded only then, and its download is given up when the pointer leaves.
 * - The viewer plays muted and loops, only while it is on screen. Clicking it pauses and resumes.
 *   With "prefers-reduced-motion" it starts paused.
 * - A sequence can carry a dashboard (data-telemetry, a small JSON file): a speed dial, a compass and the distance
 *   travelled, each showing ours with the ground truth marked on it, updated on every frame. It sits in the top
 *   right corner under the sequence's name, and is larger in full screen.
 * - The bar at the bottom of the viewer has play / pause, a progress bar that can be dragged, the time, the speed,
 *   the layout of the two views (made here, only for a second view) and full screen. The bar hides while the
 *   pointer is away or has not moved for a moment.
 * - Speed works like a volume control: pointing at the speed label slides out a bar that is dragged between its min
 *   and max (0.5x to 3x). Clicking the label switches between 1x and the last speed chosen, as a sound button mutes
 *   and unmutes. On touch screens, tapping the label opens and closes the bar. The speed is kept when another
 *   sequence is selected.
 * - Time-lapse videos (data-timelapse="32" on the viewer: its videos run 32 times as fast as they were filmed): the
 *   viewer counts in the time of the footage. An hour's walk reads 1:00:00 and plays at "32x"; the clock is also
 *   shown on the video (data-seq-clock), where it stays while the bar is hidden; the progress bar has a ruler of
 *   the footage's minutes under it (data-seq-ruler) and tells the time under the pointer (data-seq-at).
 * - Distance walked (data-distance="distance.json" on the viewer, one file for all its sequences): a second line in
 *   the clock, a bar and the kilometres walked so far and in all. The file: {rate, walks: {name: {n, m}}}, name =
 *   the video's file name without its extension, m = metres walked at every rate-th sample of the footage and at the
 *   last one (n samples, rate samples per second of video).
 * - A thumbnail with data-length (its video's seconds) carries the sequence's length, as video thumbnails do.
 *
 * Markup:
 *   <div class="ps-seq" data-seq>                               (data-timelapse="32": see above)
 *     <div class="ps-seq__stage" data-split="50">              (data-split: the divider's start, % from the left)
 *       <div class="ps-seq__pane ps-seq__pane--a"><video data-seq-video muted playsinline loop preload="none"></video></div>
 *       <div class="ps-seq__pane ps-seq__pane--b"><video data-seq-video-b muted playsinline preload="none"
 *         aria-label="Top-down view"></video></div>            (the label is the view's name on its window)
 *       <div class="ps-seq__line" data-seq-line></div>
 *       <button type="button" class="ps-seq__handle" data-seq-divider role="slider">...</button>
 *                                                               (the three lines above: only for a second view)
 *       <div class="ps-seq__inset" data-seq-inset><video muted playsinline preload="none"></video>
 *         <span class="ps-seq__name">Input</span></div>            (optional: the input video in the corner)
 *       <div class="ps-seq__tele" data-seq-tele hidden></div>          (optional: the dashboard, filled in here)
 *       <span class="ps-seq__title" data-seq-title></span>
 *       <span class="ps-seq__clock" data-seq-clock></span>           (optional: time and speed on the video)
 *       <div class="ps-seq__controls">
 *         <button type="button" class="ps-seq__btn" data-seq-play>...</button>
 *         <input type="range" class="ps-seq__seek" data-seq-seek min="0" max="1000" value="0">
 *                             (for a ruler, in a box with it, and .ps-seq__controls--ruler on the bar:
 *                              <div class="ps-seq__seekbox"><input ...><div class="ps-seq__ruler" data-seq-ruler></div>
 *                              <span class="ps-seq__at" data-seq-at></span></div>)
 *         <span class="ps-seq__time" data-seq-time></span>
 *         <div class="ps-seq__speed" data-seq-speed>
 *           <input type="range" class="ps-seq__rate" data-seq-rate-bar min="0.5" max="3" step="0.1" value="1">
 *           <button type="button" class="ps-seq__btn" data-seq-rate>1x</button>
 *         </div>
 *         <button type="button" class="ps-seq__btn" data-seq-full>...</button>
 *       </div>                                                       (each control is optional)
 *     </div>
 *     <div class="ps-seq__strip"><div class="ps-seq__track">
 *       <button type="button" class="ps-seq__thumb"
 *         data-src="chase.mp4"        video for the viewer (required)
 *         data-poster="chase.jpg"     its poster
 *         data-length="151.80"        (optional) the video's length in seconds: shown on the thumbnail, and the
 *                                     clock's total (tools/site.py check compares it with the file)
 *         data-top="topdown.mp4"      second view (optional), shown right of the divider or as a window
 *         data-top-poster="top.jpg"   its poster
 *         data-input="input.mp4"      input video: shown in the corner of the viewer, and played in the thumbnail
 *                                     on hover
 *         data-input-start="52"       second at which that clip starts: the time of the thumbnail image, so that
 *                                     the image comes to life without a jump (default 0)
 *         data-input-view="158 0 644 540"   (optional) the input video is only this part of the clip's frame
 *                                     (x y width height in the clip's pixels), e.g. the left image of a
 *                                     side-by-side video; the clip may then be the main video's own file. The part
 *                                     must have the shape of the thumbnail image.
 *         data-input-height="0.38"   (optional) default height of the input video, as a share of the viewer's
 *                                     height (default INSET_HEIGHT, 0.27)
 *         data-fit="right"            (optional) the main video is the right-hand part of a wider frame (a
 *                                     side-by-side video): it fills the stage from its right edge (style.css)
 *         data-title="Boreas">        label shown in the viewer
 *         data-telemetry="tele.json"  dashboard data (optional): {dt, vmax, major, minor, speed, speed_gt, dist,
 *                                     dist_gt, head, head_gt}: one sample per dt seconds of video; km/h, m and
 *                                     compass degrees; vmax / major / minor = the speed dial's scale
 *         <img src="input.jpg" width="286" height="240" alt="">
 *         <span class="ps-seq__name">Boreas</span>
 *       </button>
 *       ...
 *     </div></div>
 *   </div>
 * The thumbnail and the input video in the corner take the aspect ratio of the thumbnail's <img>, so give the image
 * its width and height. Thumbnails are at most 286:240 wide (style.css): wider ones (KITTI) are cropped at the sides; the
 * input video in the corner is not.
 */
(() => {
  'use strict';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function attempt(video) {
    const p = video.play();
    if (p && p.catch) p.catch(() => {});
  }

  const INSET_MAX_WIDTH = 0.4;   // of the viewer's width: the widest default size of an input video

  // ---- windows over the main video: the input video and, in the picture-in-picture layout, the second view ----
  // The visitor drags a window to move it, drags the arrow in its lower right corner to resize it, and double
  // clicks to put it back. The button in its upper left corner minimizes it to a chip with its name; a click on
  // the chip brings it back. With the keyboard (it takes the focus): arrow keys, + and -, 0. Place, size and
  // minimized or not stay for the next sequences: the place as the position of its upper left corner in the stage
  // (0..1), the size as a factor on its default width.
  const FLOAT_SCALE = [0.5, 2.6];  // limits of that factor
  const FLOAT_MIN_HEIGHT = 70;     // px: the default size is never lower, so that its name and marks fit (phones)

  // ctx: { stage: the element it lies in, controls: the control bar over the stage (its strip stays free), follow(seek):
  // puts its video back in step with the main video, togglePlay() }; box: the window; clip: its video; name: what
  // its labels call it; home(w, h, S): where it is until the visitor moves it (none: the corner given by style.css).
  // The box is a window while float() has made it one. Also used by compare.js (window.psFloatWindow).
  function floatWindow(ctx, box, clip, name, home) {
    const { stage, controls, follow, togglePlay } = ctx;
    const f = {
      base: 0.24,                  // default width, as a share of the stage's width
      ratio: 4 / 3,                // width : height
      scale: 1,
      at: null,                    // { x, y }; null: its home
      min: false,                  // minimized: only the chip is shown, and the video neither plays nor loads
      onOpen: null,                // called when it is brought back from the chip
      placed: null,                // called when it has been placed
    };
    let toggled = 0;               // when it was last minimized or brought back
    const floating = () => !box.hidden && box.classList.contains('ps-seq__float');
    // its default width in a stage of width sw (px), as a share of it: base, but at least FLOAT_MIN_HEIGHT high
    // (wide pictures not wider than INSET_MAX_WIDTH for it)
    f.baseWidth = (sw) => Math.max(f.base, Math.min(INSET_MAX_WIDTH, FLOAT_MIN_HEIGHT * f.ratio / sw));

    const grip = document.createElement('span');
    grip.className = 'ps-seq__grip';
    grip.setAttribute('aria-hidden', 'true');
    grip.title = 'Drag to make it larger or smaller';
    grip.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 12V6h6M18 12v6h-6M6 6l12 12"/></svg>';
    box.appendChild(grip);
    const minBtn = document.createElement('button');
    minBtn.type = 'button';
    minBtn.className = 'ps-seq__min';
    minBtn.innerHTML = '<svg class="icon-min" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>' +
      '<svg class="icon-open" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/>' +
      '<rect class="is-solid" x="5.5" y="7.5" width="8" height="6" rx="1"/></svg>';
    box.appendChild(minBtn);
    if (!box.querySelector('.ps-seq__name')) {
      const label = document.createElement('span');
      label.className = 'ps-seq__name';
      label.textContent = name;
      box.appendChild(label);
    }
    const lower = name.toLowerCase();
    const nameButton = () => {
      minBtn.setAttribute('aria-expanded', String(!f.min));
      minBtn.setAttribute('aria-label', f.min ? 'Show the ' + lower : 'Minimize the ' + lower);
      minBtn.title = f.min ? 'Show the ' + lower : 'Minimize';
    };

    f.place = () => {
      if (!floating()) return;
      const S = stage.getBoundingClientRect();
      if (!S.width || !S.height) return;
      // The control bar lies over it and would take the pointer, so the strip of the bar stays free: the chip and
      // the arrow in the corner can always be reached.
      const bar = controls ? controls.getBoundingClientRect() : null;
      const strip = bar && bar.height ? Math.min(0.5, (S.bottom - bar.top + 4) / S.height) : 0;
      let w;
      let h;
      if (f.min) {                 // the chip has the size style.css gives it
        box.style.width = '';
        box.style.aspectRatio = '';
        if (home) box.style.left = '0';   // measured where it has room for its name
        const B = box.getBoundingClientRect();
        w = B.width / S.width;
        h = B.height / S.height;
      } else {                     // never more than 90 % of the stage in either direction
        w = Math.min(f.baseWidth(S.width) * f.scale, 0.9, Math.min(0.9, 0.97 - strip) * S.height * f.ratio / S.width);
        h = w * S.width / f.ratio / S.height;
        box.style.width = (100 * w).toFixed(2) + '%';
        box.style.aspectRatio = String(f.ratio);
      }
      const at = f.at || (home && home(w, h, S));
      if (at) {                    // never outside the stage
        at.x = Math.min(Math.max(0, at.x), 1 - w);
        at.y = Math.min(Math.max(0, at.y), Math.max(0, 1 - strip - h));
      }
      box.style.left = at ? (100 * at.x).toFixed(2) + '%' : '';
      box.style.top = at ? (100 * at.y).toFixed(2) + '%' : '';
      if (f.placed) f.placed();
    };

    // makes the box a window, or what it was before
    f.float = (on) => {
      box.classList.toggle('ps-seq__float', on);
      box.classList.toggle('is-min', on && f.min);
      nameButton();
      if (on) {
        box.tabIndex = 0;
        box.setAttribute('role', 'group');
        box.setAttribute('aria-label', name + '. Drag it to move it, drag the arrow in its lower right corner to ' +
          'resize it. Keyboard: arrow keys move it, plus and minus resize it, 0 puts it back.');
        box.title = 'Drag to move, drag the arrow in the corner to resize, double click to put it back';
        f.place();
      } else {
        ['tabindex', 'role', 'aria-label', 'title'].forEach((a) => box.removeAttribute(a));
        ['left', 'top', 'width', 'aspectRatio'].forEach((k) => { box.style[k] = ''; });
      }
    };

    f.setMin = (on) => {
      f.min = on;
      toggled = performance.now();
      box.classList.toggle('is-min', on);
      nameButton();
      if (on) clip.pause();
      else if (f.onOpen) f.onOpen();
      f.place();
      if (!on) follow(true);   // back in step with the main video, loaded if it was not yet
    };
    // Enter or Space on the button (a click that comes from no pointer); the pointer is handled below
    minBtn.addEventListener('click', (e) => { if (e.detail === 0) f.setMin(!f.min); });

    const where = () => {          // where its upper left corner is drawn now, as a share of the stage
      const S = stage.getBoundingClientRect();
      const B = box.getBoundingClientRect();
      return { x: (B.left - S.left) / S.width, y: (B.top - S.top) / S.height };
    };
    const limit = (k) => Math.min(FLOAT_SCALE[1], Math.max(FLOAT_SCALE[0], k));
    const reset = () => { f.at = null; f.scale = 1; f.place(); };
    // The chip can be somewhere else than the button that made it. The click that follows the tap then finds the
    // main video under the finger, which would pause: that one click is dropped.
    const dropClick = () => {
      const drop = (e) => { e.stopPropagation(); e.preventDefault(); };
      stage.addEventListener('click', drop, true);
      setTimeout(() => stage.removeEventListener('click', drop, true), 350);
    };

    box.addEventListener('pointerdown', (e) => {
      if (e.button || !floating()) return;     // main button or touch only
      const button = e.target.closest('button');
      if (button && button !== minBtn) return; // another button of the window: an ordinary click
      e.preventDefault();
      const onButton = button === minBtn;
      const resizing = !f.min && grip.contains(e.target);
      const S = stage.getBoundingClientRect();
      const B = box.getBoundingClientRect();
      const from = where();
      let moved = false;
      box.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const dx = ev.clientX - e.clientX;
        const dy = ev.clientY - e.clientY;
        if (!moved && Math.hypot(dx, dy) < 4) return;        // still a click
        if (!moved) {
          moved = true;
          box.classList.add(resizing ? 'is-resizing' : 'is-moving');
        }
        if (resizing) {
          // the box keeps its shape: the larger of what the pointer asks for in width and in height counts
          const width = Math.max(B.width + dx, (B.height + dy) * f.ratio);
          f.scale = limit(width / (f.baseWidth(S.width) * S.width));
        } else {
          f.at = { x: from.x + dx / S.width, y: from.y + dy / S.height };
        }
        f.place();
      };
      const end = (ev) => {
        box.classList.remove('is-moving', 'is-resizing');
        box.removeEventListener('pointermove', move);
        box.removeEventListener('pointerup', end);
        box.removeEventListener('pointercancel', end);
        if (moved || ev.type !== 'pointerup') return;
        if (onButton || f.min) {
          f.setMin(!f.min);        // the button, or anywhere on the chip
          dropClick();
        } else if (!resizing && performance.now() - toggled > 500) {
          togglePlay();            // a click on the picture pauses and resumes, like a click on the video around it
        }
      };
      box.addEventListener('pointermove', move);
      box.addEventListener('pointerup', end);
      box.addEventListener('pointercancel', end);
    });
    box.addEventListener('dblclick', (e) => {
      if (!floating()) return;
      if (!f.min && performance.now() - toggled > 500) reset();     // not the second click of a double click on the chip
    });
    box.addEventListener('keydown', (e) => {
      if (!floating()) return;
      const step = e.shiftKey ? 0.1 : 0.02;
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (dir) {
        const at = f.at || where();
        f.at = { x: at.x + dir[0] * step, y: at.y + dir[1] * step };
      } else if (e.key === '+' || e.key === '=') {
        f.scale = limit(f.scale * 1.1);
      } else if (e.key === '-' || e.key === '_') {
        f.scale = limit(f.scale / 1.1);
      } else if (e.key === '0' || e.key === 'Home') {
        f.at = null;
        f.scale = 1;
      } else {
        return;
      }
      e.preventDefault();
      f.place();
    });
    if ('ResizeObserver' in window) new ResizeObserver(f.place).observe(stage);   // full screen, a narrower window
    return f;
  }
  window.psFloatWindow = floatWindow;

  function setup(root) {
    const stage = root.querySelector('.ps-seq__stage');
    const video = root.querySelector('[data-seq-video]');
    const title = root.querySelector('[data-seq-title]');
    const playBtn = root.querySelector('[data-seq-play]');
    const fullBtn = root.querySelector('[data-seq-full]');
    const seek = root.querySelector('[data-seq-seek]');
    const timeLabel = root.querySelector('[data-seq-time]');
    const rateBtn = root.querySelector('[data-seq-rate]');
    const rateBar = root.querySelector('[data-seq-rate-bar]');
    const speedBox = root.querySelector('[data-seq-speed]');
    const inset = root.querySelector('[data-seq-inset]');
    const insetVideo = inset && inset.querySelector('video');
    const controls = root.querySelector('.ps-seq__controls');
    const second = root.querySelector('[data-seq-video-b]');
    const divider = root.querySelector('[data-seq-divider]');
    const line = root.querySelector('[data-seq-line]');
    const tele = root.querySelector('[data-seq-tele]');
    const clockLabel = root.querySelector('[data-seq-clock]');
    const ruler = root.querySelector('[data-seq-ruler]');
    const pointerTime = root.querySelector('[data-seq-at]');
    const thumbs = Array.from(root.querySelectorAll('.ps-seq__thumb'));
    if (!stage || !video || !thumbs.length) return;
    // time-lapse videos: how many times as fast as they were filmed (0: the videos' own time)
    const lapse = Math.max(0, parseFloat(root.dataset.timelapse) || 0);

    let current = -1;
    let wantPlay = !reduceMotion;   // what the viewer asked for; playback also needs the stage to be on screen
    let onScreen = false;
    let scrubbing = false;          // the progress bar is being dragged: hold the video still meanwhile

    // ---- what a pane shows while its video has no frame of the chosen sequence yet: the sequence's poster, in an
    //      image of our own. (The video's own poster attribute keeps the previous poster on screen until the new one
    //      has arrived, so on a slow connection the sequence before stayed visible under the new title.)
    //      The video itself is hidden until its first frame is there; until the poster is there the pane is empty. ----
    const posters = new Map();
    function posterOf(v) {
      let p = posters.get(v);
      if (!p) {
        const img = document.createElement('img');
        img.className = 'ps-seq__poster';
        img.alt = '';
        img.setAttribute('aria-hidden', 'true');
        v.removeAttribute('poster');
        v.insertAdjacentElement('afterend', img);
        p = { img, turn: 0, ready: false };
        posters.set(v, p);
        const show = () => {                             // the video has nothing to show: poster, if it is there
          v.classList.add('is-stale');
          img.classList.toggle('is-shown', p.ready);
        };
        v.addEventListener('emptied', show);             // a new source, or the same one loaded again
        v.addEventListener('loadeddata', () => {         // the first frame is there
          v.classList.remove('is-stale');
          img.classList.remove('is-shown');
        });
      }
      return p;
    }
    function setSource(v, src, poster) {
      const p = posterOf(v);
      const turn = ++p.turn;
      p.ready = false;
      p.img.classList.remove('is-shown');
      v.classList.add('is-stale');
      if (poster) {
        const arrived = () => {
          if (p.turn !== turn) return;                   // another sequence was chosen meanwhile
          p.ready = true;
          if (v.classList.contains('is-stale')) p.img.classList.add('is-shown');
        };
        if (p.img.getAttribute('src') === poster && p.img.complete && p.img.naturalWidth) {
          arrived();
        } else {
          p.img.onload = arrived;
          p.img.src = poster;
        }
      } else {
        p.img.onload = null;
        p.img.removeAttribute('src');
      }
      if (src) {
        v.src = src;
      } else {
        v.removeAttribute('src');
        v.load();
      }
    }

    // a ring in the middle of the stage while the viewer wants to play and the video has not arrived
    const spin = document.createElement('span');
    spin.className = 'ps-seq__spin';
    spin.setAttribute('aria-hidden', 'true');
    stage.appendChild(spin);
    function waiting() {
      stage.classList.toggle('is-waiting', wantPlay && onScreen && !stage.classList.contains('is-covered') && video.readyState < 2);
    }
    video.addEventListener('loadeddata', waiting);
    video.addEventListener('emptied', waiting);

    function apply() {
      // "is-covered": something lies over the stage (the globe of assets/tour.js), so nothing plays underneath
      if (wantPlay && onScreen && !scrubbing && !stage.classList.contains('is-covered')) attempt(video);
      else video.pause();
      waiting();
      stage.classList.toggle('is-paused', !wantPlay);
      if (playBtn) {
        playBtn.classList.toggle('is-playing', wantPlay);
        playBtn.setAttribute('aria-label', wantPlay ? 'Pause' : 'Play');
      }
    }

    function select(i, byViewer) {
      if (i === current) {
        // selecting the shown sequence again restarts it
        if (byViewer) { video.currentTime = 0; wantPlay = true; apply(); }
        return;
      }
      current = i;
      thumbs.forEach((t, k) => {
        t.classList.toggle('is-active', k === i);
        t.setAttribute('aria-pressed', k === i ? 'true' : 'false');
      });
      const t = thumbs[i];
      stage.classList.toggle('fit-right', t.dataset.fit === 'right');
      setSource(video, t.dataset.src, t.dataset.poster);
      showSecond(t);
      showInset(t);
      showTele(t);
      showDistance(t);
      showProgress();
      drawRuler();
      if (title) {
        title.textContent = t.dataset.title || '';
        title.hidden = !t.dataset.title;
      }
      if (secondFloat) secondFloat.place();   // its place depends on the name's length (small screens)
      if (byViewer) {
        wantPlay = true;
        t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
      }
      apply();
    }

    // ---- the input video in the corner of the viewer, kept in step with the main video ----
    const INSET_HEIGHT = 0.27;   // of the viewer's height; wide input videos are limited to INSET_MAX_WIDTH instead

    // data-input-view: show only a part of the clip's frame. The clip is made larger than its box and shifted, so
    // that the part fills the box (the box hides the rest); without the attribute the clip fills the box as usual.
    function frameView(clip, t) {
      const v = (t.dataset.inputView || '').trim().split(/[\s,]+/).map(Number);
      const st = clip.style;
      if (v.length !== 4 || !(v[2] > 0) || !(v[3] > 0) || !clip.videoWidth) {
        ['position', 'left', 'top', 'right', 'bottom', 'width', 'height', 'maxWidth', 'objectFit'].forEach((k) => { st[k] = ''; });
        return;
      }
      st.position = 'absolute';
      st.right = 'auto';
      st.bottom = 'auto';
      st.maxWidth = 'none';
      st.objectFit = 'fill';
      st.width = (100 * clip.videoWidth / v[2]).toFixed(3) + '%';
      st.height = (100 * clip.videoHeight / v[3]).toFixed(3) + '%';
      st.left = (-100 * v[0] / v[2]).toFixed(3) + '%';
      st.top = (-100 * v[1] / v[3]).toFixed(3) + '%';
    }

    function showInset(t) {
      if (!insetVideo) return;
      inset.classList.remove('is-ready');
      insetVideo.pause();
      if (!t.dataset.input) {
        insetVideo.removeAttribute('src');
        insetVideo.load();
        inset.hidden = true;
        return;
      }
      const img = t.querySelector('img');
      const ratio = (img && img.getAttribute('width') / img.getAttribute('height')) || 4 / 3;
      const stageRatio = 16 / 9;
      insetFloat.ratio = ratio;
      insetFloat.base = Math.min(INSET_MAX_WIDTH, (+t.dataset.inputHeight || INSET_HEIGHT) * ratio / stageRatio);
      inset.hidden = false;
      insetFloat.place();
      insetVideo.src = t.dataset.input;
    }

    const floatCtx = { stage, controls, follow: followMain, togglePlay };
    const insetFloat = insetVideo ? floatWindow(floatCtx, inset, insetVideo, 'Input video') : null;
    if (insetFloat) {
      insetFloat.onOpen = () => inset.classList.add('is-ready');   // the frame shows at once; the picture follows when it is loaded
      insetFloat.float(true);
    }

    // ---- the dashboard: speed dial, compass and distance travelled, ours with the ground truth marked on each ----
    // Drawn as one SVG (viewBox 240 x 178) and updated on every frame from the sequence's telemetry file.
    const OURS = '#6aa5ff';
    const TRUTH = '#ffb648';
    const SP = { cx: 58, cy: 72, r: 46 };       // speed dial: 270 degrees, from 135 (bottom left) clockwise to 405
    const CP = { cx: 182, cy: 72, r: 46 };      // compass, north up
    const SWEEP = SP.r * 1.5 * Math.PI;
    const teleCache = new Map();
    let teleData = null;
    let dash = null;                             // the SVG elements that move
    const polar = (c, r, deg) => [c.cx + r * Math.cos(deg * Math.PI / 180), c.cy + r * Math.sin(deg * Math.PI / 180)];
    const f1 = (v) => v.toFixed(1);

    function buildDash(d) {
      const p0 = polar(SP, SP.r, 135);
      const p1 = polar(SP, SP.r, 405);
      const arc = 'M' + f1(p0[0]) + ' ' + f1(p0[1]) + 'A' + SP.r + ' ' + SP.r + ' 0 1 1 ' + f1(p1[0]) + ' ' + f1(p1[1]);
      let ticks = '';
      for (let v = 0; v <= d.vmax + 1e-6; v += d.minor) {
        const major = Math.abs(v / d.major - Math.round(v / d.major)) < 1e-6;
        const ang = 135 + 270 * v / d.vmax;
        const a = polar(SP, SP.r - (major ? 12 : 9), ang);
        const b = polar(SP, SP.r - 5.5, ang);
        ticks += '<line x1="' + f1(a[0]) + '" y1="' + f1(a[1]) + '" x2="' + f1(b[0]) + '" y2="' + f1(b[1]) + '" class="' + (major ? 'tk tk--major' : 'tk') + '"/>';
        if (v < 1e-6 || v > d.vmax - 1e-6) {       // only the two ends of the scale are labelled, under the ends of the arc
          const t = polar(SP, SP.r, ang);
          ticks += '<text x="' + f1(t[0] + (v < 1e-6 ? -1.5 : 1.5)) + '" y="' + f1(t[1] + 14.5) + '" class="tx tx--tick">' + Math.round(v) + '</text>';
        }
      }
      let rose = '';
      for (let k = 0; k < 12; k++) {
        const a = polar(CP, CP.r - (k % 3 ? 5 : 7), k * 30 - 90);
        const b = polar(CP, CP.r - 1.5, k * 30 - 90);
        rose += '<line x1="' + f1(a[0]) + '" y1="' + f1(a[1]) + '" x2="' + f1(b[0]) + '" y2="' + f1(b[1]) + '" class="' + (k % 3 ? 'tk' : 'tk tk--major') + '"/>';
      }
      ['N', 'E', 'S', 'W'].forEach((c, k) => {
        const t = polar(CP, CP.r - 15.5, k * 90 - 90);
        rose += '<text x="' + f1(t[0]) + '" y="' + f1(t[1] + 4) + '" class="tx tx--card' + (k ? '' : ' tx--north') + '">' + c + '</text>';
      });
      const sx = SP.cx + SP.r;
      const cy0 = CP.cy - CP.r;
      tele.innerHTML =
        '<svg viewBox="0 0 240 178" focusable="false">' +
        '<defs><radialGradient id="psDial" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity="0.10"/>' +
        '<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
        // speed dial
        '<circle cx="' + SP.cx + '" cy="' + SP.cy + '" r="' + (SP.r - 3) + '" fill="url(#psDial)"/>' +
        '<path d="' + arc + '" class="tr"/><path d="' + arc + '" class="tr tr--ours" data-d="arc" stroke-dasharray="0 ' + f1(SWEEP) + '"/>' + ticks +
        '<g data-d="vg"><path d="M' + (sx + 3.5) + ' ' + SP.cy + 'l7.5 -4.2v8.4z" class="mk"/></g>' +
        '<g data-d="v"><circle cx="' + sx + '" cy="' + SP.cy + '" r="3.6" class="pt"/></g>' +
        '<text x="' + SP.cx + '" y="' + (SP.cy + 7) + '" class="tx tx--big' + (d.vmax < 15 ? ' tx--big3' : '') + '" data-d="vt"></text>' +
        '<text x="' + SP.cx + '" y="' + (SP.cy + 18) + '" class="tx tx--unit">km/h</text>' +
        '<text x="' + SP.cx + '" y="' + (SP.cy + 39) + '" class="tx tx--gt" data-d="vgt"></text>' +
        // compass
        '<circle cx="' + CP.cx + '" cy="' + CP.cy + '" r="' + (CP.r - 3) + '" fill="url(#psDial)"/>' +
        '<circle cx="' + CP.cx + '" cy="' + CP.cy + '" r="' + CP.r + '" class="rg"/>' + rose +
        '<g data-d="hg"><path d="M' + CP.cx + ' ' + (cy0 + 4) + 'l-4.2 -7.5h8.4z" class="mk"/></g>' +
        '<g data-d="h"><path d="M' + CP.cx + ' ' + (CP.cy - 22) + 'l8 32 -8 -5.5 -8 5.5z" class="ar"/></g>' +
        // legend: its own row above the dials (beside them it would meet the ground-truth markers on the rims)
        '<circle cx="82" cy="9.2" r="3.9" class="pt"/><text x="89" y="13" class="tx tx--key">OURS</text>' +
        '<path d="M137 14.2l-4.8 -8.4h9.6z" class="mk"/><text x="145" y="13" class="tx tx--key">GT</text>' +
        // numbers under the dials
        '<text x="' + SP.cx + '" y="138" class="tx tx--label">DISTANCE</text>' +
        '<text x="' + SP.cx + '" y="156" class="tx tx--val" data-d="dt"></text>' +
        '<text x="' + SP.cx + '" y="171" class="tx tx--gt" data-d="dgt"></text>' +
        '<text x="' + CP.cx + '" y="138" class="tx tx--label">HEADING</text>' +
        '<text x="' + CP.cx + '" y="156" class="tx tx--val" data-d="ht"></text>' +
        '<text x="' + CP.cx + '" y="171" class="tx tx--gt" data-d="hgt"></text>' +
        '</svg>';
      dash = {};
      tele.querySelectorAll('[data-d]').forEach((el) => { dash[el.dataset.d] = el; });
    }

    const put = (key, text) => {
      const el = dash[key];
      if (el.textContent !== text) el.textContent = text;
    };
    const WINDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

    function placeTele() {      // top right, under the sequence's name
      if (!tele) return;
      tele.style.top = (title && !title.hidden ? title.offsetTop + title.offsetHeight + 8 : 12) + 'px';
    }

    function updateTele() {
      if (!teleData || !dash) return;
      const d = teleData;
      const n = d.speed.length;
      const x = Math.min(Math.max(video.currentTime / d.dt, 0), n - 1);
      const i = Math.floor(x);
      const j = Math.min(i + 1, n - 1);
      const w = x - i;
      const at = (a) => a[i] + (a[j] - a[i]) * w;
      const turn = (a) => (a[i] + (((a[j] - a[i] + 540) % 360) - 180) * w + 360) % 360;    // along the shorter arc
      const v = at(d.speed);
      const vg = at(d.speed_gt);
      const h = turn(d.head);
      const hg = turn(d.head_gt);
      const frac = (s) => Math.min(Math.max(s / d.vmax, 0), 1);
      const kmh = (s) => (d.vmax < 15 ? s.toFixed(1) : String(Math.round(s)));
      const metres = (m) => Math.round(m).toLocaleString('en-US') + ' m';
      const deg = (b) => (Math.round(b) % 360) + '°';
      dash.arc.setAttribute('stroke-dasharray', f1(SWEEP * frac(v)) + ' ' + f1(SWEEP));
      dash.v.setAttribute('transform', 'rotate(' + f1(135 + 270 * frac(v)) + ' ' + SP.cx + ' ' + SP.cy + ')');
      dash.vg.setAttribute('transform', 'rotate(' + f1(135 + 270 * frac(vg)) + ' ' + SP.cx + ' ' + SP.cy + ')');
      dash.h.setAttribute('transform', 'rotate(' + f1(h) + ' ' + CP.cx + ' ' + CP.cy + ')');
      dash.hg.setAttribute('transform', 'rotate(' + f1(hg) + ' ' + CP.cx + ' ' + CP.cy + ')');
      put('vt', kmh(v));
      put('vgt', 'GT ' + kmh(vg));
      put('dt', metres(at(d.dist)));
      put('dgt', 'GT ' + metres(at(d.dist_gt)));
      put('ht', deg(h) + ' ' + WINDS[Math.round(h / 45) % 8]);
      put('hgt', 'GT ' + deg(hg));
    }

    function showTele(t) {
      if (!tele) return;
      teleData = null;
      tele.hidden = true;
      const url = t.dataset.telemetry;
      if (!url) return;
      const use = (data) => {
        if (thumbs[current] !== t) return;       // another sequence was selected meanwhile
        buildDash(data);
        teleData = data;
        tele.hidden = false;
        placeTele();
        updateTele();
        if (secondFloat) secondFloat.place();
      };
      if (teleCache.has(url)) { use(teleCache.get(url)); return; }
      fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((data) => {
        teleCache.set(url, data);
        use(data);
      }).catch(() => {});
    }
    if (tele && 'ResizeObserver' in window) new ResizeObserver(placeTele).observe(stage);

    // ---- the second view (top-down): right of the divider or, if the visitor chooses so, a window over the first
    //      view like the input video (picture in picture). The choice is kept for the next sequences. ----
    const PIP_RATIO = 16 / 9;        // the window's shape: the shape of the second views' videos
    const SIDE_BY_SIDE = 'Show the two views side by side';
    const ICON_PIP = '<svg class="icon-pip" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path fill-rule="evenodd" d="M3 5h18v14H3zm2 2v10h14V7z"/><path d="M11 11h7v5h-7z"/></svg>';
    const secondName = (second && second.getAttribute('aria-label')) || 'Second view';
    const AS_WINDOW = 'Show the ' + secondName.toLowerCase() + ' as a small window';
    let pip = false;             // the visitor's choice of layout
    let secondFloat = null;
    let layoutBtn = null;
    if (second) {
      const pane = second.parentElement;
      // The window's home is the top left corner, right of the input video, so that the two pictures sit side by
      // side: beside the input video while that is in its corner (whatever its size, also as a chip), beside its
      // default place while it is moved away, and in the corner itself when the sequence has no input video. Where
      // that place would reach the labels on the right (name, World, clock and distance, dashboard: small screens), the
      // window goes under the input video instead.
      let corner = 12;               // the margin of the input video's corner (style.css), measured when it is there
      const labels = [title, clockLabel, tele, root.querySelector('[data-tour-back]')];
      secondFloat = floatWindow(floatCtx, pane, second, secondName, (w, h, S) => {
        let I = null;                // the input video's right and bottom edges, in px from the stage's corner
        if (insetFloat && !inset.hidden) {
          if (!insetFloat.at) {
            const r = inset.getBoundingClientRect();
            corner = r.top - S.top;
            I = { right: r.right - S.left, bottom: r.bottom - S.top };
          } else {
            const iw = insetFloat.baseWidth(S.width) * S.width;
            I = { right: corner + iw, bottom: corner + iw / insetFloat.ratio };
          }
        }
        const W = w * S.width;
        const H = h * S.height;
        const free = (x, y) => !labels.some((e) => {
          if (!e || !e.getClientRects().length) return false;    // not shown
          const r = e.getBoundingClientRect();
          return r.left - S.left < x + W && x < r.right - S.left && r.top - S.top < y + H && y < r.bottom - S.top;
        });
        let x = I ? I.right + corner : corner;
        let y = corner;
        if (I && !free(x, y)) {
          x = corner;
          y = I.bottom + corner;
        }
        return { x: x / S.width, y: y / S.height };
      });
      secondFloat.base = INSET_HEIGHT * PIP_RATIO / (16 / 9);   // as high as the input video's default (16:9 viewer)
      secondFloat.ratio = PIP_RATIO;
      if (insetFloat) insetFloat.placed = () => secondFloat.place();   // it stays beside the input video
      stage.addEventListener('ps-seq:refresh', () => secondFloat.place());   // the World button comes or goes
      // the way back to the divider, on the window itself
      const dock = document.createElement('button');
      dock.type = 'button';
      dock.className = 'ps-seq__dock';
      dock.setAttribute('aria-label', SIDE_BY_SIDE);
      dock.title = SIDE_BY_SIDE;
      dock.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/>' +
        '<path d="M12 5v14"/></svg>';
      dock.addEventListener('click', () => {
        setLayout(false);
        if (layoutBtn) layoutBtn.focus({ preventScroll: true });   // the button that had the focus is gone
      });
      pane.appendChild(dock);
      if (controls) {                // and the switch between the two layouts, in the control bar
        layoutBtn = document.createElement('button');
        layoutBtn.type = 'button';
        layoutBtn.className = 'ps-seq__btn ps-seq__layout';
        layoutBtn.innerHTML = ICON_PIP + '<svg class="icon-split" viewBox="0 0 24 24" aria-hidden="true">' +
          '<path fill-rule="evenodd" d="M3 5h18v14H3zm2 2v10h6V7zm8 0v10h6V7z"/></svg>';
        layoutBtn.addEventListener('click', () => setLayout(!pip));
        controls.insertBefore(layoutBtn, fullBtn && fullBtn.parentElement === controls ? fullBtn : null);
      }
      if (divider) {                 // and a button under the divider's handle, where the eye already is
        const pipBtn = document.createElement('button');
        pipBtn.type = 'button';
        pipBtn.className = 'ps-seq__pip';
        pipBtn.setAttribute('aria-label', AS_WINDOW);
        pipBtn.title = AS_WINDOW;
        pipBtn.innerHTML = ICON_PIP;
        pipBtn.addEventListener('click', () => {
          setLayout(true);
          if (layoutBtn) layoutBtn.focus({ preventScroll: true });   // the button that had the focus is gone
        });
        divider.insertAdjacentElement('afterend', pipBtn);
      }
    }

    function showLayout() {
      if (!secondFloat) return;
      const has = stage.classList.contains('has-split');
      stage.classList.toggle('is-pip', has && pip);
      secondFloat.float(has && pip);
      if (!layoutBtn) return;
      const label = pip ? SIDE_BY_SIDE : AS_WINDOW;
      layoutBtn.hidden = !has;
      layoutBtn.classList.toggle('is-pip', pip);
      layoutBtn.setAttribute('aria-label', label);
      layoutBtn.title = label;
    }

    function setLayout(on) {
      pip = on;
      secondFloat.min = false;       // the visitor asked for the view itself, not for its chip
      showLayout();
      followMain(true);
    }

    function showSecond(t) {
      if (!second) return;
      second.pause();
      const has = !!t.dataset.top;
      stage.classList.toggle('has-split', has);
      showLayout();
      setSource(second, has ? t.dataset.top : '', has ? t.dataset.topPoster : '');
    }

    // ---- the videos kept in step with the main one: the input video in the corner and the second view ----
    function followers() {
      const list = [];
      if (insetVideo && !inset.hidden && !insetFloat.min) list.push(insetVideo);
      if (second && stage.classList.contains('has-split') && !(pip && secondFloat.min)) list.push(second);
      return list;
    }

    // Small differences are closed by playing a follower slightly faster or slower, large ones by seeking.
    function followMain(seek) {
      const rate = video.playbackRate;
      const running = !video.paused && video.readyState > 2;
      followers().forEach((f) => {
        const lag = video.currentTime - f.currentTime;
        if (seek || Math.abs(lag) > 0.4) {
          if (!running && f.readyState === 0 && f.networkState !== 2 && video.readyState > 0) {
            f.preload = 'auto';      // the viewer is paused and this video never played: load it to show the frame
            f.load();
          }
          try { f.currentTime = video.currentTime; } catch (e) { /* not loaded yet */ }
          f.playbackRate = rate;
        } else if (Math.abs(lag) > 0.02) {
          f.playbackRate = rate * (lag > 0 ? 1.15 : 0.87);
        } else {
          f.playbackRate = rate;
        }
        if (running && f.paused) attempt(f);
        else if (!running && !f.paused) f.pause();
      });
    }

    if (insetVideo) {
      insetVideo.addEventListener('loadedmetadata', () => frameView(insetVideo, thumbs[current]));
      insetVideo.addEventListener('loadeddata', () => inset.classList.add('is-ready'));
    }
    video.addEventListener('playing', () => followMain(false));
    video.addEventListener('timeupdate', () => followMain(false));
    video.addEventListener('ratechange', () => followMain(false));
    video.addEventListener('seeked', () => followMain(true));
    video.addEventListener('waiting', () => followers().forEach((f) => f.pause()));
    video.addEventListener('pause', () => followMain(true));   // paused: show exactly the same frame

    // ---- the divider between the two views ----
    if (divider) {
      const START = parseFloat(stage.dataset.split) || 50;
      const setSplit = (v) => {
        v = Math.min(100, Math.max(0, v));
        if (v < 3) v = 0;            // near an edge: that view alone
        if (v > 97) v = 100;
        stage.style.setProperty('--split', v.toFixed(2) + '%');
        divider.setAttribute('aria-valuenow', String(Math.round(v)));
      };
      const drag = (e) => {
        if (e.button) return;        // main button or touch only
        e.preventDefault();
        const grip = e.currentTarget;
        grip.setPointerCapture(e.pointerId);
        stage.classList.add('is-splitting');
        const move = (ev) => {
          const r = stage.getBoundingClientRect();
          setSplit(100 * (ev.clientX - r.left) / r.width);
        };
        const end = () => {
          stage.classList.remove('is-splitting');
          grip.removeEventListener('pointermove', move);
          grip.removeEventListener('pointerup', end);
          grip.removeEventListener('pointercancel', end);
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', end);
        grip.addEventListener('pointercancel', end);
      };
      divider.addEventListener('pointerdown', drag);
      if (line) line.addEventListener('pointerdown', drag);
      divider.addEventListener('dblclick', () => setSplit(START));
      divider.addEventListener('keydown', (e) => {
        const now = parseFloat(divider.getAttribute('aria-valuenow'));
        const to = { ArrowLeft: now - 5, ArrowDown: now - 5, ArrowRight: now + 5, ArrowUp: now + 5, Home: 0, End: 100 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        setSplit(to);
      });
      setSplit(START);
    }

    // ---- hover preview of the input video inside a thumbnail ----
    // A preview costs a connection and bandwidth for as long as its file loads (a browser opens about six
    // connections to a server, and the viewer needs up to three of them), so: it starts only when the pointer rests
    // on the thumbnail, not when it crosses it; its download is given up when the pointer leaves; and the sequence
    // on show is not previewed from the viewer's own file, whose input view already plays in the viewer's corner.
    const PREVIEW_AFTER = 250;       // ms the pointer has to rest on a thumbnail
    const hovering = new WeakSet();
    const resting = new WeakMap();   // thumbnail -> timer until its preview starts

    const startOf = (t) => parseFloat(t.dataset.inputStart) || 0;
    const onShow = (t) => t === thumbs[current] && !stage.classList.contains('is-covered') && t.dataset.input === t.dataset.src;

    function startPreview(t) {
      if (!hovering.has(t) || onShow(t)) return;
      let clip = t.querySelector('video');
      if (!clip) {
        clip = document.createElement('video');
        clip.muted = true;
        clip.loop = true;
        clip.playsInline = true;
        clip.preload = 'auto';
        clip.tabIndex = -1;
        clip.setAttribute('muted', '');
        clip.setAttribute('playsinline', '');
        clip.setAttribute('aria-hidden', 'true');
        clip.addEventListener('loadedmetadata', () => frameView(clip, t));
        clip.addEventListener('playing', () => { if (hovering.has(t)) t.classList.add('is-previewing'); });
        t.insertBefore(clip, t.querySelector('.ps-seq__name'));
      }
      if (!clip.getAttribute('src')) {
        clip.src = t.dataset.input;
        clip.currentTime = startOf(t);   // before the clip has loaded, this sets where playback starts
      }
      attempt(clip);
    }

    function stopPreview(t) {
      clearTimeout(resting.get(t));
      t.classList.remove('is-previewing');
      const clip = t.querySelector('video');
      if (!clip || !clip.getAttribute('src')) return;
      clip.pause();
      clip.removeAttribute('src');       // a paused video would go on loading its file and keep its connection
      clip.load();
    }

    function previewOn(t) {
      if (!t.dataset.input) return;
      hovering.add(t);
      clearTimeout(resting.get(t));
      resting.set(t, setTimeout(() => startPreview(t), PREVIEW_AFTER));
    }

    function previewOff(t) {
      hovering.delete(t);
      stopPreview(t);
    }

    thumbs.forEach((t, i) => {
      t.addEventListener('click', () => {
        if (t.dataset.input === t.dataset.src) stopPreview(t);   // the viewer takes over this file
        select(i, true);
      });
      t.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') previewOn(t); });
      t.addEventListener('pointerleave', () => previewOff(t));
      t.addEventListener('focus', () => { if (t.matches(':focus-visible')) previewOn(t); });
      t.addEventListener('blur', () => previewOff(t));
    });

    // ---- viewer: play / pause and full screen ----
    function togglePlay() {
      wantPlay = !wantPlay;
      apply();
    }
    video.addEventListener('click', togglePlay);
    if (second) second.addEventListener('click', togglePlay);
    if (playBtn) playBtn.addEventListener('click', togglePlay);

    // ---- viewer: progress bar and time ----
    const clock = (s) => {
      s = Math.max(0, Math.floor(s));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    };
    // with the hour (0:21:20): the time of time-lapse footage, whose text then keeps its width
    const longClock = (s) => {
      s = Math.max(0, Math.floor(s));
      return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    };
    const told = lapse ? (s) => longClock(s * lapse) : clock;   // a time of the video, as the viewer tells it

    // the shown video's length in seconds: the thumbnail's data-length (the number on the thumbnail), or else what
    // the video says once it has loaded (0 before)
    function length() {
      const own = current >= 0 ? parseFloat(thumbs[current].dataset.length) : 0;
      const d = video.duration;
      return own > 0 ? own : (d > 0 && isFinite(d) ? d : 0);
    }

    // the clock on the video: the time and the speed (set by setRate below)
    const clockTime = clockLabel && document.createElement('span');
    const clockSpeed = clockLabel && document.createElement('span');
    if (clockLabel) clockLabel.append(clockTime, clockSpeed);

    function showProgress() {
      const d = video.duration;
      const known = d > 0 && isFinite(d);
      const frac = known ? Math.min(1, video.currentTime / d) : 0;
      if (seek && !scrubbing) {
        seek.value = Math.round(frac * 1000);
        seek.style.setProperty('--p', (frac * 100).toFixed(2) + '%');
      }
      const all = length();
      const text = told(all ? Math.min(video.currentTime, all) : video.currentTime) + ' / ' +
        (all ? told(all) : (lapse ? '-:--:--' : '-:--'));
      if (timeLabel) timeLabel.textContent = text;
      if (clockTime) clockTime.textContent = text;
      updateTele();
      updateDistance();
    }

    // ---- distance walked, a second line in the clock (data-distance): a bar and the kilometres ----
    let walks = null;            // the file's walks, once loaded
    let walksLoad = null;
    let walk = null;             // the shown sequence's: { n, m }
    let rate = 1;
    const kmLine = clockLabel && root.dataset.distance ? document.createElement('span') : null;
    const kmBar = kmLine && document.createElement('span');
    const kmText = kmLine && document.createElement('span');
    if (kmLine) {
      kmLine.className = 'ps-seq__km';
      kmLine.hidden = true;
      kmBar.className = 'ps-seq__kmbar';
      kmLine.append(kmBar, kmText);
      clockLabel.append(kmLine);
    }
    function showDistance(t) {
      walk = null;
      if (!kmLine) return;
      kmLine.hidden = true;
      if (!walksLoad) {
        walksLoad = fetch(root.dataset.distance).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
          .then((d) => {
            walks = d.walks || {};
            rate = d.rate || 1;
          });
      }
      walksLoad.then(() => {
        if (thumbs[current] !== t) return;       // another sequence was selected meanwhile
        const name = (t.dataset.src || '').split('/').pop().replace(/\.[^.]*$/, '');
        walk = walks[name] || null;
        kmLine.hidden = !walk;
        updateDistance();
        if (secondFloat) secondFloat.place();    // the clock is one line taller or shorter
      }).catch(() => {});
    }
    function updateDistance() {
      if (!walk) return;
      const m = walk.m;
      const k = m.length - 1;
      const all = length();
      const s = Math.max(0, all ? Math.min(video.currentTime, all) : video.currentTime) * rate;   // samples of footage
      // m[i] is at sample i * rate, the last one at sample n - 1
      const i = Math.min(Math.floor(s / rate), k - 1);
      const a = i * rate;
      const b = i + 1 === k ? walk.n - 1 : a + rate;
      const at = m[i] + (m[i + 1] - m[i]) * Math.min(1, Math.max(0, (s - a) / Math.max(1, b - a)));
      const text = (at / 1000).toFixed(2) + ' / ' + (m[k] / 1000).toFixed(2) + ' km';
      if (kmText.textContent !== text) kmText.textContent = text;
      kmBar.style.setProperty('--p', (100 * at / Math.max(1, m[k])).toFixed(2) + '%');
    }

    // ---- thumbnails: the sequence's length (data-length), as video thumbnails carry it ----
    thumbs.forEach((t) => {
      const s = parseFloat(t.dataset.length) * (lapse || 1);
      if (!(s > 0)) return;
      const stamp = document.createElement('span');
      stamp.className = 'ps-seq__len';
      stamp.textContent = s < 3600 ? clock(s) : longClock(s);
      t.appendChild(stamp);
    });

    // ---- viewer: a ruler of minutes under the progress bar, and the time under the pointer ----
    const RULER_STEPS = [[5, 5], [10, 5], [15, 5], [20, 10], [30, 10], [60, 30]];   // minutes from label to label, and from mark to mark
    const RULER_LABEL = 64;      // px of the bar that a label takes
    let ruled = '';
    function drawRuler() {
      if (!ruler) return;
      const minutes = length() * (lapse || 1) / 60;
      const width = ruler.clientWidth;
      const key = minutes.toFixed(2) + ' ' + width;
      if (key === ruled) return;
      ruled = key;
      ruler.textContent = '';
      if (!(minutes > 0) || width < 2 * RULER_LABEL) return;
      const fit = Math.floor(width / RULER_LABEL);
      const [step, small] = RULER_STEPS.find((s) => minutes / s[0] <= fit) || RULER_STEPS[RULER_STEPS.length - 1];
      for (let m = small; m < minutes; m += small) {
        const mark = document.createElement('span');
        mark.style.left = (100 * m / minutes).toFixed(3) + '%';
        if (m % step === 0) {
          mark.className = 'is-major';
          if ((1 - m / minutes) * width > 16) {       // no label where it would reach past the bar's end
            mark.dataset.label = m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) : '');
          }
        }
        ruler.appendChild(mark);
      }
    }
    if (ruler) {
      if ('ResizeObserver' in window) new ResizeObserver(drawRuler).observe(ruler);
      video.addEventListener('loadedmetadata', drawRuler);
    }
    if (seek && pointerTime) {
      const KNOB = 12;           // px, the bar's knob (style.css): its centre travels the bar's width less this
      seek.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const box = seek.getBoundingClientRect();
        const frac = Math.min(1, Math.max(0, (e.clientX - box.left - KNOB / 2) / (box.width - KNOB)));
        pointerTime.textContent = told(frac * length());
        pointerTime.style.left = (KNOB / 2 + frac * (box.width - KNOB)).toFixed(1) + 'px';
        pointerTime.classList.add('is-shown');
      });
      seek.addEventListener('pointerleave', () => pointerTime.classList.remove('is-shown'));
    }

    let frame = 0;
    function tick() {
      showProgress();
      followMain(false);
      frame = video.paused ? 0 : requestAnimationFrame(tick);
    }
    video.addEventListener('playing', () => { if (!frame) frame = requestAnimationFrame(tick); });
    ['loadedmetadata', 'durationchange', 'timeupdate', 'seeked', 'pause', 'emptied'].forEach((name) => {
      video.addEventListener(name, showProgress);
    });

    if (seek) {
      let queued = null;         // the newest position asked for while the video was still seeking
      let wanted = null;         // a position (0..1) asked for before the video's length was known
      const jump = (t) => {
        if (video.seeking) queued = t;
        else video.currentTime = t;
      };
      video.addEventListener('seeked', () => {
        if (queued === null) return;
        const t = queued;
        queued = null;
        video.currentTime = t;
      });
      video.addEventListener('loadedmetadata', () => {
        if (wanted === null) return;
        video.currentTime = wanted * video.duration;
        wanted = null;
      });
      seek.addEventListener('input', () => {
        const frac = seek.value / 1000;
        seek.style.setProperty('--p', (frac * 100).toFixed(2) + '%');
        scrubbing = true;
        apply();
        if (video.duration > 0 && isFinite(video.duration)) {
          jump(frac * video.duration);
        } else {                 // nothing loaded yet (the viewer never played): load, then go there
          wanted = frac;
          video.preload = 'auto';
          if (video.networkState !== 2) video.load();
        }
      });
      seek.addEventListener('change', () => {
        scrubbing = false;
        apply();
      });
      // arrow keys: 5 s steps (the bar's own step is far too fine for the keyboard)
      seek.addEventListener('keydown', (e) => {
        const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key];
        const d = video.duration;
        if (!step || !(d > 0 && isFinite(d))) return;
        e.preventDefault();
        const from = queued !== null ? queued : video.currentTime;
        jump(Math.min(d - 0.05, Math.max(0, from + step)));
      });
    }

    // ---- viewer: speed, set with a slide-out bar like a volume control ----
    const RATE_MIN = rateBar ? parseFloat(rateBar.min) : 0.5;
    const RATE_MAX = rateBar ? parseFloat(rateBar.max) : 3;
    let chosen = null;   // the last speed other than 1x, for the label's 1x <-> chosen switch

    function setRate(r) {
      r = Math.min(RATE_MAX, Math.max(RATE_MIN, Math.round(r * 10) / 10));
      video.defaultPlaybackRate = r;   // kept when another sequence is loaded
      video.playbackRate = r;
      if (r !== 1) chosen = r;
      // time-lapse videos: the speed against the footage (32x at the video's own speed)
      const shown = (lapse ? Math.round(r * lapse) : r) + '\u00d7';
      const said = lapse ? Math.round(r * lapse) + ' times real time' : r + ' times';
      if (rateBtn) {
        rateBtn.textContent = shown;
        rateBtn.setAttribute('aria-label', 'Playback speed: ' + said);
      }
      if (rateBar) {
        rateBar.value = r;
        rateBar.style.setProperty('--p', (100 * (r - RATE_MIN) / (RATE_MAX - RATE_MIN)).toFixed(1) + '%');
        rateBar.setAttribute('aria-valuetext', said);
      }
      if (clockSpeed) clockSpeed.textContent = shown;
    }

    if (rateBar) {
      rateBar.addEventListener('input', () => setRate(parseFloat(rateBar.value)));
      // keep the bar out while it is dragged, also when the pointer strays off it
      rateBar.addEventListener('pointerdown', () => {
        if (speedBox) speedBox.classList.add('is-dragging');
      });
      ['pointerup', 'pointercancel'].forEach((name) => window.addEventListener(name, () => {
        if (speedBox) speedBox.classList.remove('is-dragging');
      }));
    }
    if (rateBtn) {
      let pointer = '';
      rateBtn.addEventListener('pointerdown', (e) => { pointer = e.pointerType; });
      rateBtn.addEventListener('click', () => {
        if (speedBox && rateBar && (pointer === 'touch' || pointer === 'pen')) {
          speedBox.classList.toggle('is-open');           // no hover on touch screens: a tap opens the bar
        } else if (video.playbackRate !== 1) {
          setRate(1);
        } else if (chosen !== null) {
          setRate(chosen);
        }
        pointer = '';
      });
    }
    if (speedBox) {
      speedBox.addEventListener('focusin', (e) => speedBox.classList.toggle('has-focus', e.target.matches(':focus-visible')));
      speedBox.addEventListener('focusout', () => speedBox.classList.remove('has-focus'));
      document.addEventListener('pointerdown', (e) => {
        if (!speedBox.contains(e.target)) speedBox.classList.remove('is-open');
      });
    }
    setRate(1);
    chosen = null;

    // ---- viewer: the control bar hides while the pointer rests ----
    let idleTimer = 0;
    function wake() {
      stage.classList.remove('is-idle');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => stage.classList.add('is-idle'), 2500);
    }
    ['pointermove', 'pointerdown', 'keydown'].forEach((name) => stage.addEventListener(name, wake));
    stage.addEventListener('focusin', (e) => stage.classList.toggle('has-focus', e.target.matches(':focus-visible')));
    stage.addEventListener('focusout', () => stage.classList.remove('has-focus'));

    if (fullBtn) {
      const canFull = stage.requestFullscreen || stage.webkitRequestFullscreen || video.webkitEnterFullscreen;
      if (!canFull) fullBtn.hidden = true;
      fullBtn.addEventListener('click', () => {
        const active = document.fullscreenElement || document.webkitFullscreenElement;
        if (active) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        else if (stage.requestFullscreen) stage.requestFullscreen().catch(() => {});
        else if (stage.webkitRequestFullscreen) stage.webkitRequestFullscreen();
        else video.webkitEnterFullscreen();   // iPhone: only the video element can go full screen
      });
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        onScreen = entries[entries.length - 1].isIntersecting;
        apply();
      }, { threshold: 0.25 }).observe(stage);
    } else {
      onScreen = true;
    }

    stage.addEventListener('ps-seq:refresh', apply);    // sent by tour.js when it covers or uncovers the stage

    const first = thumbs.findIndex((t) => t.getAttribute('aria-pressed') === 'true');
    select(first < 0 ? 0 : first, false);
  }

  document.querySelectorAll('[data-seq]').forEach(setup);
})();
