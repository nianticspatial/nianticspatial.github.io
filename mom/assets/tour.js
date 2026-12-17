/*
 * "Take a World Tour with MoM": an Earth that can be turned, with a marker on every city that has a video.
 * Original code written for this page; no third-party code, no library. The planet has the look of the
 * teaser video: dark, city lights, a glowing limb (the shading follows the teaser's own renderer).
 *
 * It sits on top of a sequence viewer (assets/sequences.js): the cities are that viewer's thumbnails, and the globe
 * covers the viewer's stage until a city is chosen.
 * - Drag to turn the globe (north stays up). It turns slowly by itself until it is touched.
 * - Zoom: pinch with two fingers (a trackpad or a touch screen), Ctrl + mouse wheel, the + / - buttons, or a double
 *   click. A plain two-finger scroll is left alone, so the page still scrolls over the globe.
 * - Cities that would overlap are shown as one numbered marker; clicking it zooms in until they come apart.
 * - Clicking a city's marker, or a city under the viewer, flies to the city, dives in and gives way to its video.
 * - A city can have several walks (thumbnails with the same data-city): it has one marker, with the number of walks
 *   after its name, and clicking it lists the walks.
 * - "World" (top right of the video) comes back to the globe.
 * - Keyboard: the markers are buttons; on the globe itself the arrow keys turn it and + / - zoom.
 * Without WebGL the globe is replaced by a still image; the cities under the viewer still work.
 *
 * Markup, inside the viewer's .ps-seq__stage:
 *   <div class="ps-tour" data-tour data-tour-texture="assets/img/earth_night.jpg" data-lon="8" data-lat="36"
 *        data-tour-texture-large="assets/img/earth_night_8k.jpg">
 *     <canvas class="ps-tour__canvas" tabindex="0" aria-label="..."></canvas>
 *     <div class="ps-tour__markers" data-tour-markers></div>
 *     <div class="ps-tour__zoom"><button data-tour-zoom="1">+</button><button data-tour-zoom="-1">-</button></div>
 *     <p class="ps-tour__hint">...</p>
 *   </div>
 *   <button class="ps-tour__back" data-tour-back>World</button>
 * data-lon / data-lat = the point of the Earth that faces the viewer at the start.
 * On each thumbnail of the viewer:  data-lat, data-lon, data-city (marker label), data-credit / data-credit-url
 * (shown as "Source video: ..." in an element [data-tour-credit] of the viewer, if there is one), and, where a city
 * has several walks, data-walk (the walk's name in the marker's list; default: data-title).
 * The texture is an equirectangular map (2:1, longitude -180 at the left edge, north at the top), its sides powers of
 * two. data-tour-texture-large (optional) = the same map with twice the side: it replaces the first one once it has
 * arrived, on a computer whose graphics card takes it (a phone or tablet keeps the first one).
 */
(() => {
  'use strict';
  const RAD = Math.PI / 180;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
  // One full-screen quad; every pixel is either on the sphere (orthographic view) or in the dark sky around it
  // (only the glow of the limb, no stars).
  // The map's longitude changes very fast from pixel to pixel near a pole, and jumps at the 180th meridian. Left to
  // work that out from neighbouring pixels, the graphics card reads a much coarser copy of the map there: the Arctic
  // was blurred, with a thin line along the meridian. So the shader (grad = true, where the graphics card has
  // texture2DGradEXT) hands over how the map's coordinates change per pixel, computed from the sphere itself; with the
  // anisotropic filter switched on (see upload) the map then stays sharp up to about 86 degrees of latitude.
  const frag = (grad) => [
    grad ? '#extension GL_EXT_shader_texture_lod : enable' : '',
    'precision highp float;',
    'uniform vec2 uCenter; uniform float uRadius; uniform mat3 uRot; uniform sampler2D uTex; uniform vec3 uSun;',
    'void main() {',
    '  vec2 p = (gl_FragCoord.xy - uCenter) / uRadius;',
    '  float r2 = dot(p, p);',
    '  vec3 col;',
    '  if (r2 < 1.0) {',
    '    float z = sqrt(1.0 - r2);',
    '    vec3 n = vec3(p, z);',
    '    vec3 w = uRot * n;',                                   // view -> world (uRot holds the transpose)
    '    vec2 uv = vec2(atan(w.x, w.z) / 6.28318530718 + 0.5, 0.5 - asin(clamp(w.y, -1.0, 1.0)) / 3.14159265359);',
    !grad ? '    vec3 base = texture2D(uTex, uv).rgb;' : [
      '    float zs = max(z, 0.02);',                           // at the very edge the sphere is seen edge-on
      '    vec3 wx = uRot * vec3(1.0, 0.0, -p.x / zs) / uRadius;',   // change of w one pixel to the right, one pixel up
      '    vec3 wy = uRot * vec3(0.0, 1.0, -p.y / zs) / uRadius;',
      '    float h2 = max(w.x * w.x + w.z * w.z, 1e-6);',       // squared distance from the Earth\'s axis
      '    vec2 k = vec2(1.0 / (6.28318530718 * h2), -1.0 / (3.14159265359 * sqrt(h2)));',
      '    vec3 base = texture2DGradEXT(uTex, uv, k * vec2(w.z * wx.x - w.x * wx.z, wx.y),',
      '      k * vec2(w.z * wy.x - w.x * wy.z, wy.y)).rgb;',
    ].join('\n'),
    '    float g = 1.0 - z;',
    '    vec3 rim = vec3(1.0, 0.42, 0.14) * pow(g, 7.0) * 1.2 + vec3(1.0, 0.95, 0.9) * pow(g, 22.0) * 1.5;',
    '    float lit = 0.15 + 0.85 * clamp(dot(n, uSun) + 0.2, 0.0, 1.2);',
    '    col = base * (0.9 + 0.3 * max(dot(n, uSun), 0.0)) + rim * lit;',
    '  } else {',
    '    float h = sqrt(r2) - 1.0;',
    '    vec3 glow = vec3(1.0, 0.97, 0.92) * exp(-h / 0.007) * 1.4 + vec3(0.74, 0.60, 1.0) * exp(-h / 0.024) * 0.85',
    '      + vec3(0.32, 0.18, 0.85) * exp(-h / 0.08) * 0.6;',
    '    float lit = 0.2 + 0.8 * pow(clamp(dot(normalize(vec3(p, 0.0)), uSun) + 0.3, 0.0, 1.3), 1.5);',
    '    col = glow * lit;',                                    // a plain dark sky, as in the teaser: no stars
    '  }',
    '  gl_FragColor = vec4(col, 1.0);',
    '}',
  ].join('\n');

  function setup(tour) {
    const stage = tour.closest('.ps-seq__stage');
    const root = tour.closest('[data-seq]');
    const canvas = tour.querySelector('canvas');
    const layer = tour.querySelector('[data-tour-markers]');
    if (!stage || !root || !canvas || !layer) return;
    const back = stage.querySelector('[data-tour-back]');
    const credit = root.querySelector('[data-tour-credit]');
    const mainVideo = root.querySelector('[data-seq-video]');
    const thumbs = Array.from(root.querySelectorAll('.ps-seq__thumb')).filter((t) => t.dataset.lat);
    if (!thumbs.length) return;

    // ---- view state: the point of the Earth at the centre (lon, lat in degrees) and the zoom ----
    const HOME = { lon: parseFloat(tour.dataset.lon) || 8, lat: parseFloat(tour.dataset.lat) || 34, zoom: 1 };
    const view = { lon: HOME.lon, lat: HOME.lat, zoom: HOME.zoom };
    const ZOOM_MIN = 0.8;
    const LARGE_TEXTURE = 8192;        // width of data-tour-texture-large: the graphics card must take a texture this wide
    const GROUP_PX = 30;               // markers closer than this on screen are shown as one numbered marker
    let size = { w: 0, h: 0, dpr: 1 };
    let dirty = true;
    let onScreen = false;
    let running = false;
    let auto = !reduceMotion;          // slow turn until the viewer touches the globe
    let vel = { lon: 0, lat: 0 };      // drag inertia, degrees per second
    let anim = null;                   // a flight in progress
    let fade = 0;                      // 0 = globe shown ... 1 = faded out (during the dive)
    let last = 0;
    let dragging = false;
    let grab = null;

    // the globe's radius in pixels is base() * zoom; the limits are set in pixels, so that a small stage (a phone)
    // can zoom in as far as a large one
    const base = () => Math.max(40, 0.44 * Math.min(size.w, size.h));
    const radius = () => base() * view.zoom;
    const center = () => [size.w / 2, size.h * 0.52];
    const zoomMax = () => Math.max(5, 1800 / base());   // 1800 px: Dresden and Prague (116 km) come apart, 33 px > GROUP_PX
    const cityZoom = () => Math.max(3.2, 900 / base());
    const clampZoom = (z) => Math.max(ZOOM_MIN, Math.min(zoomMax(), z));
    const clampLat = (a) => Math.max(-70, Math.min(78, a));

    // rows of the rotation world -> view (world: x = east at lon 90, y = north pole, z = lon 0; view: x right, y up, z out)
    function rotation() {
      const cl = Math.cos(view.lon * RAD), sl = Math.sin(view.lon * RAD);
      const cp = Math.cos(view.lat * RAD), sp = Math.sin(view.lat * RAD);
      return [cl, 0, -sl, -sp * sl, cp, -sp * cl, cp * sl, sp, cp * cl];
    }

    // ---- WebGL ----
    let gl = null;
    let uni = null;
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    } catch (e) { gl = null; }
    if (gl) {
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
      };
      const vs = sh(gl.VERTEX_SHADER, VERT);
      const fs = (gl.getExtension('EXT_shader_texture_lod') && sh(gl.FRAGMENT_SHADER, frag(true)))
        || sh(gl.FRAGMENT_SHADER, frag(false));
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      const prog = gl.createProgram();
      if (vs && fs) {
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
      }
      if (!vs || !fs || !gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl = null;
      } else {
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'p');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        uni = {};
        ['uCenter', 'uRadius', 'uRot', 'uTex', 'uSun'].forEach((n) => { uni[n] = gl.getUniformLocation(prog, n); });
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([6, 8, 14, 255]));
        const upload = (img) => {
          if (!gl) return;
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          // near the poles and at the globe's edge a pixel covers a long, thin piece of the map: average along it
          // instead of reading a coarser copy (as far as the graphics card goes, usually 16 to 1)
          if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
          tour.classList.add('is-ready');
          wake();
        };
        const load = (src, then) => {
          const img = new Image();
          img.src = src;
          // decode() unpacks the picture off the main thread, so that the globe does not stop while a large one arrives
          const ready = img.decode ? img.decode() : new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; });
          ready.then(() => { upload(img); if (then) then(); }).catch(() => {});
        };
        const large = tour.dataset.tourTextureLarge;
        const takesLarge = !!large && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= LARGE_TEXTURE
          && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
        load(tour.dataset.tourTexture, takesLarge ? () => load(large) : null);
        // the graphics context can be taken away (a phone in the background): fall back to the still image
        canvas.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          gl = null;
          tour.classList.add('no-gl');
        });
      }
    }
    if (!gl) tour.classList.add('no-gl');

    function resize() {
      const r = tour.getBoundingClientRect();
      if (!r.width || !r.height) return;                 // hidden (the video is shown)
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      size = { w: r.width, h: r.height, dpr };
      const W = Math.max(1, Math.round(r.width * dpr));
      const H = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
        if (gl) gl.viewport(0, 0, W, H);
      }
      view.zoom = clampZoom(view.zoom);
      wake();
    }

    // ---- markers: one button per city, placed by the same rotation as the shader. Thumbnails with the same
    //      data-city are walks in one city: they share a marker, and clicking it lists the walks ----
    const place = (el, x, y) => { el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; };
    const markers = [];
    thumbs.forEach((t) => {
      const name = t.dataset.city || t.dataset.title || '';
      let k = markers.find((o) => o.name === name);
      if (!k) {
        k = { el: document.createElement('button'), thumbs: [], name, left: false, labelWidth: 0, v: [0, 0, 0] };
        markers.push(k);
      }
      k.thumbs.push(t);
      const lat = parseFloat(t.dataset.lat) * RAD;
      const lon = parseFloat(t.dataset.lon) * RAD;
      k.v[0] += Math.cos(lat) * Math.sin(lon);
      k.v[1] += Math.sin(lat);
      k.v[2] += Math.cos(lat) * Math.cos(lon);
    });
    markers.forEach((k) => {
      const n = Math.hypot(k.v[0], k.v[1], k.v[2]) || 1;      // the marker sits in the middle of the city's walks
      k.v = [k.v[0] / n, k.v[1] / n, k.v[2] / n];
      const many = k.thumbs.length > 1;
      const b = k.el;
      b.type = 'button';
      b.className = 'ps-tour__marker';
      b.innerHTML = '<span class="ps-tour__dot"></span><span class="ps-tour__label"></span>';
      b.lastChild.textContent = k.name;
      if (many) {
        const count = document.createElement('span');
        count.className = 'ps-tour__count';
        count.textContent = k.thumbs.length + ' walks';
        b.lastChild.appendChild(count);
        b.setAttribute('aria-label', k.name + ', ' + k.thumbs.length + ' walks: choose one');
        b.setAttribute('aria-haspopup', 'true');
        b.setAttribute('aria-expanded', 'false');
      } else {
        b.setAttribute('aria-label', 'Go to ' + k.name);
      }
      b.addEventListener('click', () => {
        if (!many) visit(k.thumbs[0]);
        else if (menu.anchor === k) closeMenu();
        else openMenu(k, k.thumbs, true);
      });
      layer.appendChild(b);
    });
    const groups = [];                 // numbered markers, made when needed
    function groupMarker(i) {
      while (groups.length <= i) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ps-tour__marker ps-tour__marker--group';
        b.innerHTML = '<span class="ps-tour__dot"></span>';
        b.hidden = true;
        const g = { el: b, members: [], count: 0, names: '' };
        b.addEventListener('click', () => openGroup(g));
        layer.appendChild(b);
        groups.push(g);
      }
      return groups[i];
    }

    // ---- a short list next to a marker: the walks of one city, or cities too close together to come apart ----
    const menu = { el: document.createElement('div'), anchor: null, at: null };
    menu.el.className = 'ps-tour__menu';
    menu.el.setAttribute('role', 'group');
    menu.el.hidden = true;
    layer.appendChild(menu.el);
    function closeMenu(refocus) {
      const a = menu.anchor;
      if (!a) return;
      const hadFocus = menu.el.contains(document.activeElement);
      menu.anchor = null;
      menu.el.hidden = true;
      menu.el.textContent = '';
      if (a.el.hasAttribute('aria-expanded')) a.el.setAttribute('aria-expanded', 'false');
      if (refocus && hadFocus) a.el.focus({ preventScroll: true });
    }
    function openMenu(anchor, list, oneCity) {
      if (anim) return;
      closeMenu();
      touched();
      vel = { lon: 0, lat: 0 };
      list.forEach((t) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = (oneCity && t.dataset.walk) || t.dataset.title || t.dataset.city || '';
        b.addEventListener('click', () => visit(t));
        menu.el.appendChild(b);
      });
      menu.el.setAttribute('aria-label', oneCity ? anchor.name + ': choose a walk' : 'Choose a city');
      menu.anchor = anchor;
      menu.at = { lon: view.lon, lat: view.lat, zoom: view.zoom, w: size.w, h: size.h };   // it closes when the globe moves
      menu.el.hidden = false;
      if (anchor.el.hasAttribute('aria-expanded')) anchor.el.setAttribute('aria-expanded', 'true');
      // under the marker's name; above it or further left where the stage ends
      const w = menu.el.offsetWidth;
      const h = menu.el.offsetHeight;
      const off = anchor.members ? 20 : 15;
      const x = anchor.left ? anchor.px - 13 - w : anchor.px + 13;
      const y = anchor.py + off + h > size.h - 8 ? anchor.py - off - h : anchor.py + off;
      place(menu.el, Math.max(8, Math.min(size.w - w - 8, x)), Math.max(8, y));
      menu.el.firstChild.focus({ preventScroll: true });
    }
    menu.el.addEventListener('keydown', (e) => {
      const items = Array.from(menu.el.children);
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const i = items.indexOf(document.activeElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus({ preventScroll: true });
      }
    });
    // it closes when the pointer goes down anywhere else, or when the keyboard leaves it (a click on its marker
    // is left to the marker, which closes it)
    document.addEventListener('pointerdown', (e) => {
      if (menu.anchor && !menu.el.contains(e.target) && !menu.anchor.el.contains(e.target)) closeMenu();
    });
    menu.el.addEventListener('focusout', (e) => {
      if (menu.anchor && e.relatedTarget && !menu.el.contains(e.relatedTarget) && e.relatedTarget !== menu.anchor.el) closeMenu();
    });

    function draw() {
      const R = radius();
      const c = center();
      const m = rotation();
      if (menu.anchor && (view.lon !== menu.at.lon || view.lat !== menu.at.lat || view.zoom !== menu.at.zoom
        || size.w !== menu.at.w || size.h !== menu.at.h)) closeMenu();
      if (gl) {
        gl.uniform2f(uni.uCenter, c[0] * size.dpr, (size.h - c[1]) * size.dpr);
        gl.uniform1f(uni.uRadius, R * size.dpr);
        gl.uniformMatrix3fv(uni.uRot, false, new Float32Array(m));   // rows passed as columns = the transpose
        gl.uniform3f(uni.uSun, -0.42, 0.52, 0.74);
        gl.uniform1i(uni.uTex, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      // where every city is on screen
      const seen = [];
      markers.forEach((k) => {
        const x = m[0] * k.v[0] + m[1] * k.v[1] + m[2] * k.v[2];
        const y = m[3] * k.v[0] + m[4] * k.v[1] + m[5] * k.v[2];
        const z = m[6] * k.v[0] + m[7] * k.v[1] + m[8] * k.v[2];
        k.px = c[0] + R * x;
        k.py = c[1] - R * y;
        k.alone = false;
        if (z > 0.1 && k.px > -20 && k.px < size.w + 20 && k.py > -20 && k.py < size.h + 20) seen.push(k);
      });
      // cities that would overlap are gathered into one numbered marker (chains of neighbours end up together)
      const head = seen.map((_, i) => i);
      const find = (i) => { while (head[i] !== i) { head[i] = head[head[i]]; i = head[i]; } return i; };
      for (let i = 0; i < seen.length; i++) {
        for (let j = i + 1; j < seen.length; j++) {
          if (Math.hypot(seen[i].px - seen[j].px, seen[i].py - seen[j].py) < GROUP_PX) head[find(i)] = find(j);
        }
      }
      const sets = new Map();
      seen.forEach((k, i) => {
        const h = find(i);
        if (!sets.has(h)) sets.set(h, []);
        sets.get(h).push(k);
      });
      const shown = [];                // everything that is drawn: single cities and numbered markers
      let used = 0;
      sets.forEach((set) => {
        if (set.length === 1) {
          set[0].alone = true;
          shown.push(set[0]);
          return;
        }
        const g = groupMarker(used++);
        g.members = set;
        g.px = set.reduce((a, k) => a + k.px, 0) / set.length;
        g.py = set.reduce((a, k) => a + k.py, 0) / set.length;
        const names = set.map((k) => k.name).join(', ');
        if (g.count !== set.length || g.names !== names) {
          g.count = set.length;
          g.names = names;
          g.el.firstChild.textContent = String(set.length);
          g.el.setAttribute('aria-label', set.length + ' cities: ' + names + '. Zoom in');
          g.el.title = names;
        }
        g.el.hidden = false;
        place(g.el, g.px, g.py);
        shown.push(g);
      });
      for (let i = used; i < groups.length; i++) groups[i].el.hidden = true;
      markers.forEach((k) => {
        k.el.hidden = !k.alone;
        if (!k.alone) return;
        place(k.el, k.px, k.py);
        // the name goes to the right of the dot, unless a neighbour at the same height or the edge is in the way
        if (!k.labelWidth) k.labelWidth = k.el.lastChild.offsetWidth || 90;
        let side = 0;
        let nearest = 140;
        shown.forEach((o) => {
          if (o === k || Math.abs(o.py - k.py) > (o.members ? 32 : 22)) return;
          const dx = o.px - k.px;
          if (Math.abs(dx) < nearest) { nearest = Math.abs(dx); side = dx > 0 ? -1 : 1; }
        });
        if (k.px + 20 + k.labelWidth > size.w) side = -1;
        if (k.px - 20 - k.labelWidth < 0) side = 1;
        const left = side ? side < 0 : false;
        if (left !== k.left) {
          k.left = left;
          k.el.classList.toggle('is-left', left);
        }
      });
      tour.style.opacity = String(1 - fade);
    }

    // ---- animation loop: runs only while the globe is on screen, shown, and something moves ----
    const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
    const turn = (a, b, u) => a + (((b - a + 540) % 360) - 180) * u;
    const coasting = () => Math.abs(vel.lon) > 0.5 || Math.abs(vel.lat) > 0.5;

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      if (anim) {
        const u = Math.min(1, (now - anim.t0) / anim.ms);
        const e = ease(u);
        view.lon = turn(anim.from.lon, anim.to.lon, e);
        view.lat = anim.from.lat + (anim.to.lat - anim.from.lat) * e;
        view.zoom = Math.exp(Math.log(anim.from.zoom) + (Math.log(anim.to.zoom) - Math.log(anim.from.zoom)) * e);
        if (anim.fade) fade = anim.fade[0] + (anim.fade[1] - anim.fade[0]) * Math.max(0, (u - 0.35) / 0.65);
        dirty = true;
        if (u >= 1) {
          const done = anim.done;
          anim = null;
          if (done) done();
        }
      } else if (dragging || pinch) {
        // the hand moves the globe (pointer events below)
      } else if (coasting()) {
        view.lon += vel.lon * dt;
        view.lat = clampLat(view.lat + vel.lat * dt);
        const k = Math.exp(-3.2 * dt);
        vel.lon *= k;
        vel.lat *= k;
        dirty = true;
      } else if (auto) {
        view.lon += 4 * dt;
        dirty = true;
      }
      if (dirty) {
        dirty = false;
        draw();
      }
      const moving = anim || dragging || pinch || auto || coasting();
      if (moving && onScreen && !stage.classList.contains('is-video')) requestAnimationFrame(frame);
      else running = false;                      // nothing moves: stop until the next wake()
    }
    function wake() {
      dirty = true;
      if (!running && onScreen && !stage.classList.contains('is-video')) {
        running = true;
        last = performance.now();
        requestAnimationFrame(frame);
      }
    }
    function fly(to, ms, extra) {
      anim = Object.assign({ t0: performance.now(), ms: reduceMotion ? 1 : ms,
        from: { lon: view.lon, lat: view.lat, zoom: view.zoom }, to }, extra || {});
      wake();
    }
    function touched() {               // the viewer takes over: no more turning by itself
      auto = false;
      tour.classList.add('is-used');
    }

    // ---- turning the globe by hand; two fingers on a touch screen zoom ----
    const fingers = new Map();
    let pinch = null;
    const spread = () => {
      const p = Array.from(fingers.values());
      return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button || anim) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ }
      touched();
      vel = { lon: 0, lat: 0 };
      if (fingers.size === 2) {
        pinch = { spread: spread(), zoom: view.zoom };
        dragging = false;
      } else if (fingers.size === 1) {
        dragging = true;
        grab = { x: e.clientX, y: e.clientY, t: performance.now() };
      }
      tour.classList.add('is-grabbing');
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && fingers.size >= 2) {
        view.zoom = clampZoom(pinch.zoom * spread() / pinch.spread);
        wake();
        return;
      }
      if (!dragging) return;
      const now = performance.now();
      const k = 1 / (radius() * RAD);                      // degrees per pixel: the surface follows the pointer
      const dlon = -(e.clientX - grab.x) * k / Math.max(0.35, Math.cos(view.lat * RAD));
      const dlat = (e.clientY - grab.y) * k;
      view.lon += dlon;
      view.lat = clampLat(view.lat + dlat);
      const dt = Math.max(0.008, (now - grab.t) / 1000);
      const cap = (a) => Math.max(-200, Math.min(200, a));
      vel = { lon: cap(0.6 * vel.lon + 0.4 * dlon / dt), lat: cap(0.6 * vel.lat + 0.4 * dlat / dt) };   // for the coasting after release
      grab = { x: e.clientX, y: e.clientY, t: now };
      wake();
    });
    const release = (e) => {
      if (!fingers.delete(e.pointerId)) return;
      const now = performance.now();
      if (fingers.size >= 2) return;
      pinch = null;
      if (fingers.size === 1) {                             // one finger of a pinch stays down: it drags
        const p = Array.from(fingers.values())[0];
        dragging = true;
        grab = { x: p.x, y: p.y, t: now };
        vel = { lon: 0, lat: 0 };
        return;
      }
      if (dragging && now - grab.t > 120) vel = { lon: 0, lat: 0 };   // the pointer rested before letting go
      if (!dragging) vel = { lon: 0, lat: 0 };
      dragging = false;
      tour.classList.remove('is-grabbing');
      wake();
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);

    // ---- zoom ----
    // A pinch on a trackpad reaches the page as a wheel event with the Ctrl key set (Chrome, Firefox, Edge), or as
    // gesture events (Safari). A wheel event without Ctrl is a scroll and is not touched.
    tour.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();                                   // otherwise the browser zooms the whole page
      if (anim) return;
      touched();
      vel = { lon: 0, lat: 0 };
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      view.zoom = clampZoom(view.zoom * Math.exp(-Math.max(-60, Math.min(60, d)) * 0.012));
      wake();
    }, { passive: false });
    let gestureZoom = 0;
    tour.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      gestureZoom = view.zoom;
      touched();
    });
    tour.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      if (anim || !gestureZoom) return;
      view.zoom = clampZoom(gestureZoom * (e.scale || 1));
      wake();
    });
    tour.addEventListener('gestureend', (e) => { e.preventDefault(); gestureZoom = 0; });

    function zoomBy(f) {
      touched();
      vel = { lon: 0, lat: 0 };
      fly({ lon: view.lon, lat: view.lat, zoom: clampZoom(view.zoom * f) }, 350);
    }
    tour.querySelectorAll('[data-tour-zoom]').forEach((b) => {
      b.addEventListener('click', () => { if (!anim) zoomBy(parseFloat(b.dataset.tourZoom) > 0 ? 1.6 : 1 / 1.6); });
    });
    canvas.addEventListener('dblclick', () => { if (!anim) zoomBy(1.8); });
    canvas.addEventListener('keydown', (e) => {
      if (anim) return;
      const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
      if (e.key === '+' || e.key === '=') { zoomBy(1.6); e.preventDefault(); return; }
      if (e.key === '-') { zoomBy(1 / 1.6); e.preventDefault(); return; }
      if (!step) return;
      e.preventDefault();
      touched();
      view.lon += step[0] / view.zoom;
      view.lat = clampLat(view.lat + step[1] / view.zoom);
      wake();
    });

    // ---- a numbered marker: zoom in until its cities come apart (or as far as they still fit in the stage);
    //      cities that are too close together to come apart at any zoom are listed instead ----
    function openGroup(g) {
      const members = g.members;
      if (anim || members.length < 2) return;
      if (menu.anchor === g) { closeMenu(); return; }
      touched();
      vel = { lon: 0, lat: 0 };
      const mid = [0, 0, 0];
      members.forEach((k) => { mid[0] += k.v[0]; mid[1] += k.v[1]; mid[2] += k.v[2]; });
      const n = Math.hypot(mid[0], mid[1], mid[2]) || 1;
      const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      let closest = Infinity;
      let widest = 0;
      let farthest = 0;
      members.forEach((a, i) => {
        farthest = Math.max(farthest, dist(a.v, [mid[0] / n, mid[1] / n, mid[2] / n]));
        for (let j = i + 1; j < members.length; j++) {
          closest = Math.min(closest, dist(a.v, members[j].v));
          widest = Math.max(widest, dist(a.v, members[j].v));
        }
      });
      const list = () => members.reduce((all, k) => all.concat(k.thumbs), []);
      if (GROUP_PX / (base() * Math.max(widest, 1e-9)) > zoomMax()) { openMenu(g, list(), false); return; }
      const apart = 1.3 * GROUP_PX / (base() * Math.max(closest, 1e-6));
      const fits = 0.4 * Math.min(size.w, size.h) / (base() * Math.max(farthest, 1e-6));
      const zoom = clampZoom(Math.max(view.zoom * 1.4, Math.min(apart, fits)));
      if (zoom < view.zoom * 1.05) { openMenu(g, list(), false); return; }   // as close as it gets
      fly({ lon: Math.atan2(mid[0], mid[2]) / RAD, lat: clampLat(Math.asin(mid[1] / n) / RAD), zoom }, 750);
    }

    // ---- going to a city: fly, dive, and give way to the video ----
    function showCredit(t) {
      if (!credit) return;
      credit.textContent = '';
      if (!t || !t.dataset.credit) return;
      credit.appendChild(document.createTextNode('Source video: '));
      if (t.dataset.creditUrl) {
        const a = document.createElement('a');
        a.href = t.dataset.creditUrl;
        a.rel = 'noopener';
        a.textContent = t.dataset.credit;
        credit.appendChild(a);
      } else {
        credit.appendChild(document.createTextNode(t.dataset.credit));
      }
    }

    function reveal(t) {                         // the video takes over the stage
      const hadFocus = tour.contains(document.activeElement);
      view.lon = parseFloat(t.dataset.lon);
      view.lat = clampLat(parseFloat(t.dataset.lat));
      view.zoom = cityZoom();
      fade = 0;
      stage.classList.add('is-video');
      stage.classList.remove('is-covered');
      showCredit(t);
      stage.dispatchEvent(new Event('ps-seq:refresh'));
      if (hadFocus && back) back.focus({ preventScroll: true });
    }

    function visit(t) {
      closeMenu();
      touched();
      vel = { lon: 0, lat: 0 };
      if (!t.classList.contains('is-active')) t.click();      // the viewer loads the city's video (it stays paused while covered)
      if (mainVideo) mainVideo.preload = 'auto';              // start loading during the flight
      if (reduceMotion || !gl) { reveal(t); return; }
      const to = { lon: parseFloat(t.dataset.lon), lat: clampLat(parseFloat(t.dataset.lat)), zoom: cityZoom() };
      const far = Math.abs(((to.lon - view.lon + 540) % 360) - 180) + Math.abs(to.lat - view.lat);
      fade = 0;
      fly(to, 650 + Math.min(700, far * 9), { done: () => {
        fly({ lon: to.lon, lat: to.lat, zoom: to.zoom * 4.4 }, 520, { fade: [0, 1], done: () => reveal(t) });
      } });
    }

    thumbs.forEach((t) => {
      t.addEventListener('click', (e) => {
        if (stage.classList.contains('is-video')) {            // already watching: the viewer just switches city
          showCredit(t);
          view.lon = parseFloat(t.dataset.lon);
          view.lat = clampLat(parseFloat(t.dataset.lat));
          return;
        }
        if (e.isTrusted) visit(t);                             // chosen under the viewer while the globe is shown: the same flight
      });
    });

    if (back) {
      back.addEventListener('click', () => {
        stage.classList.remove('is-video');
        stage.classList.add('is-covered');
        showCredit(null);
        stage.dispatchEvent(new Event('ps-seq:refresh'));
        fade = 0;
        anim = null;
        resize();
        view.zoom = cityZoom();
        if (!tour.classList.contains('no-gl')) canvas.focus({ preventScroll: true });
        fly({ lon: view.lon, lat: view.lat, zoom: HOME.zoom }, 900);     // pull back from the city to the whole Earth
      });
    }

    // ---- the cities under the viewer: where they do not fit in one row (a wide screen; a phone scrolls them
    //      sideways instead), they wrap into rows of equal length. The style sheet reads --tour-row ----
    const track = root.querySelector('.ps-seq__track');
    function balance() {
      const all = track ? track.children.length : 0;
      const each = all ? track.children[0].offsetWidth : 0;
      if (!each) return;
      const cs = getComputedStyle(track);
      const gap = parseFloat(cs.columnGap) || 0;
      const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const fit = Math.max(1, Math.floor((track.parentElement.clientWidth - pad + gap) / (each + gap)));
      const perRow = Math.ceil(all / Math.ceil(all / fit));
      track.style.setProperty('--tour-row', (perRow * (each + gap) - gap + pad + 1) + 'px');
    }
    if (track && 'ResizeObserver' in window) new ResizeObserver(() => { balance(); requestAnimationFrame(rows); }).observe(track.parentElement);
    balance();

    // ---- the cities as a film gallery: the strip shows two rows (--tour-rows-h, read by the style
    //      sheet); the arrows at the top and bottom of the frame move it a page (two rows) at a time; a city chosen
    //      on the globe, in the strip or with the keyboard brings its row into view ----
    const strip = track && track.parentElement;
    const gallery = root.querySelector('.ps-tour__cities');
    const SHOW = 2;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, glide = still ? 'auto' : 'smooth';
    let rowH = 0, nRows = 0;
    function rowOf(t) { return rowH ? Math.round((t.offsetTop - track.children[0].offsetTop) / rowH) : 0; }
    function maxTop() { return Math.max(0, strip.scrollHeight - strip.clientHeight); }
    function starts() {                  // scroll positions of the pages: rows 1-2, 3-4, ...; the last page ends at the last row
      const out = [];
      for (let r = 0; r < nRows; r += SHOW) out.push(Math.min(maxTop(), r * rowH));
      return [...new Set(out)];
    }
    function update() {
      if (!gallery || !gallery.classList.contains('has-more')) return;
      const top = strip.scrollTop, end = maxTop();
      // aria-disabled, not disabled: a disabled button loses the focus (keyboard users would be thrown out of the strip)
      gallery.querySelector('[data-tour-rows="-1"]').setAttribute('aria-disabled', top <= 1);
      gallery.querySelector('[data-tour-rows="1"]').setAttribute('aria-disabled', top >= end - 1);
    }
    function rows() {
      if (!strip || !gallery || !track.children.length) return;
      const kids = [...track.children];
      const tops = [...new Set(kids.map((t) => t.offsetTop))].sort((x, y) => x - y);
      const cs = getComputedStyle(track);
      rowH = tops.length > 1 ? tops[1] - tops[0] : kids[0].offsetHeight + (parseFloat(cs.rowGap) || 0);
      nRows = tops.length;
      const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      strip.style.setProperty('--tour-rows-h', (pad + (SHOW - 1) * rowH + kids[0].offsetHeight) + 'px');
      gallery.classList.toggle('has-more', nRows > SHOW && strip.clientHeight < strip.scrollHeight);
      // a resize reflows the rows: keep the chosen city in view
      const on = track.querySelector('[aria-pressed="true"]');
      if (on) show(on, 'auto');
      update();
    }
    function show(t, behavior) {
      if (!gallery.classList.contains('has-more') || !rowH) return;
      const r = rowOf(t), first = Math.round(strip.scrollTop / rowH);
      if (r < first || r >= first + SHOW) strip.scrollTo({ top: Math.min(maxTop(), Math.floor(r / SHOW) * SHOW * rowH), behavior });
    }
    if (strip && gallery) {
      gallery.addEventListener('click', (e) => {
        const b = e.target.closest('[data-tour-rows]');
        if (!b || !rowH) return;
        const top = strip.scrollTop, st = starts();
        const to = +b.dataset.tourRows > 0 ? st.find((x) => x > top + 1) : [...st].reverse().find((x) => x < top - 1);
        if (to !== undefined) strip.scrollTo({ top: to, behavior: glide });
      });
      strip.addEventListener('scroll', update, { passive: true });
      new MutationObserver((ms) => {
        for (const m of ms) if (m.target.getAttribute('aria-pressed') === 'true') show(m.target, glide);
      }).observe(track, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
      rows();

      // it rolls by itself, slowly (ROLL px/s; down, a rest at either end, then back up), while it is on screen and the
      // mouse is not over it. The first touch, click or key on the page, or a wheel over the strip, stops it for good.
      // Not with reduced motion
      const ROLL = 16, REST = 1500;
      let rolling = !still, seen = !('IntersectionObserver' in window), hover = false;
      let raf = 0, last = 0, pos = 0, dir = 1, restUntil = 0;
      function roll(now) {
        raf = 0;
        if (!rolling || !seen) return;
        raf = requestAnimationFrame(roll);
        const dt = last ? Math.min(now - last, 100) : 0;
        last = now;
        if (hover || now < restUntil || !gallery.classList.contains('has-more')) return;
        if (Math.abs(strip.scrollTop - pos) > 2) pos = strip.scrollTop;   // moved by a resize or a chosen city
        const end = maxTop();
        pos = Math.min(end, Math.max(0, pos + dir * ROLL * dt / 1000));
        strip.scrollTop = pos;
        if (dir > 0 ? pos >= end : pos <= 0) { dir = -dir; restUntil = now + REST; }
      }
      function kick() { if (rolling && seen && !raf) { last = 0; raf = requestAnimationFrame(roll); } }
      function halt() { rolling = false; }
      if (rolling) {
        for (const ev of ['pointerdown', 'keydown', 'touchstart']) document.addEventListener(ev, halt, { capture: true, passive: true, once: true });
        gallery.addEventListener('wheel', halt, { passive: true, once: true });
        gallery.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hover = true; });
        gallery.addEventListener('pointerleave', () => { hover = false; });
        if (!seen) new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; kick(); }, { threshold: 0.5 }).observe(gallery);
        kick();
      }
    }

    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(tour);
    if (back && 'ResizeObserver' in window) {     // "World" sits right of the viewer's title: tell the style sheet how wide it is
      new ResizeObserver(() => {
        if (back.offsetWidth) stage.style.setProperty('--tour-back', back.offsetWidth + 'px');
      }).observe(back);
    }
    else window.addEventListener('resize', resize);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        onScreen = entries[entries.length - 1].isIntersecting;
        if (onScreen) wake();
      }, { threshold: 0.05 }).observe(stage);
    } else {
      onScreen = true;
    }
    stage.classList.add('is-covered');
    stage.dispatchEvent(new Event('ps-seq:refresh'));
    resize();
    wake();
  }

  document.querySelectorAll('[data-tour]').forEach(setup);
})();
