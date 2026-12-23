'use strict';
/* Lybi for Ido — the talking face (only with ?face=talk; loaded by ido.js). The portrait is the same
 * photo, drawn by a canvas in its exact place; on it her head comes alive: the mouth follows her voice, she
 * blinks, and her head sways and breathes a little. Shlomi's prototype, approved 2026-12-17
 * (lybi-website/art-source/ui/ido-landing/talking-prototype/README.md).
 *
 * Mouth: 5 shapes made from her own portrait (img/face/*.png, soft-edged, colour-matched), chosen from the
 * sound she is making right now — loudness → how open, the balance of low / mid / high frequencies → o / a / e
 * (s, sh: teeth). Read from libiVoice's audio graph (ido.js), so it follows every spoken answer and replay.
 * Reduce Motion: the mouth still talks; no sway, no blinking. */
(() => {
  const img = document.querySelector('.portrait img');
  if (!img || typeof libiVoice === 'undefined') return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // where things are, in the portrait's own pixels (2048 x 1152)
  const PATCH = { mouth: { x: 934, y: 495 }, blink: { x: 897, y: 368 } };
  const HEAD = { x: 740, y: 100, w: 550, h: 700, cx: 1015, cy: 430, rx: 255, ry: 335, pivotX: 1015, pivotY: 790 };
  const SHAPES = ['m', 'mid', 'e', 'a', 'o'];

  // The canvas takes the photo's own box and fade (mask) at every breakpoint and draws the WHOLE portrait at
  // screen resolution; the photo underneath is then hidden. (Drawing only the head over the photo left a seam
  // on Safari, which scales a canvas with a softer filter than an image.)
  const cv = document.createElement('canvas');
  cv.className = 'face'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:absolute;pointer-events:none';
  img.after(cv);
  const g = cv.getContext('2d');
  let sx = 1, sy = 1, painted = false;
  const MASK = ['maskImage', 'webkitMaskImage', 'maskComposite', 'webkitMaskComposite', 'maskSize', 'webkitMaskSize', 'maskRepeat', 'webkitMaskRepeat', 'maskPosition', 'webkitMaskPosition'];
  function fit() {
    // exact (fractional) position: offsetTop & co. round to whole pixels and the face would sit 1 px off
    const r = img.getBoundingClientRect(), p = img.offsetParent ? img.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
    cv.style.left = (r.left - p.left) + 'px'; cv.style.top = (r.top - p.top) + 'px';
    cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    const cs = getComputedStyle(img);
    for (const k of MASK) if (cs[k] !== undefined) cv.style[k] = cs[k];
    const dpr = Math.min(3, devicePixelRatio || 1), W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; painted = false; }
    sx = W / 2048; sy = H / 1152;
  }
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(img); else addEventListener('resize', fit);
  addEventListener('resize', fit);

  // the head layer: the photo's head region + the current mouth / eyes, soft-edged
  const layer = document.createElement('canvas'); layer.width = HEAD.w; layer.height = HEAD.h;
  const lg = layer.getContext('2d');
  const mask = document.createElement('canvas'); mask.width = HEAD.w; mask.height = HEAD.h;
  {
    const m = mask.getContext('2d');
    m.translate(HEAD.cx - HEAD.x, HEAD.cy - HEAD.y); m.scale(1, HEAD.ry / HEAD.rx);
    const r = m.createRadialGradient(0, 0, 0, 0, 0, HEAD.rx);
    r.addColorStop(0, '#000'); r.addColorStop(.8, '#000'); r.addColorStop(1, 'rgba(0,0,0,0)');
    m.fillStyle = r; m.beginPath(); m.arc(0, 0, HEAD.rx, 0, Math.PI * 2); m.fill();
  }
  const patches = {};
  const load = name => new Promise(ok => { const i = new Image(); i.onload = () => { patches[name] = i; ok(); }; i.onerror = ok; i.src = `/lybi-site/ido/img/face/${name}.png`; });

  // ---- her voice → the mouth ----
  let an = null, td = null, fd = null, rate = 44100;
  function listener() {
    if (an) return an;
    const gr = libiVoice.graph();
    if (!gr) return null;
    an = gr.ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = .35;
    const sink = gr.ctx.createGain(); sink.gain.value = 0;   // keeps the analyser pulled on every engine
    gr.out.connect(an); an.connect(sink); sink.connect(gr.ctx.destination);
    td = new Float32Array(an.fftSize); fd = new Float32Array(an.frequencyBinCount); rate = gr.ctx.sampleRate;
    return an;
  }
  /** This moment's sound → { rms, shape } (shape null = silent). Thresholds set from her voice (Danit, v4 turbo). */
  function hear() {
    an.getFloatTimeDomainData(td); an.getFloatFrequencyData(fd);
    let s = 0; for (let i = 0; i < td.length; i++) s += td[i] * td[i];
    const rms = Math.sqrt(s / td.length);
    if (rms < .018) return { rms, shape: null };
    const hz = rate / an.fftSize;
    const band = (lo, hi) => { let sum = 0; for (let i = Math.floor(lo / hz); i <= Math.ceil(hi / hz) && i < fd.length; i++) sum += Math.pow(10, fd[i] / 10); return sum; };
    const low = band(250, 1000), mid = band(1000, 2600), high = band(3500, 8000);
    const hiShare = high / (low + mid + high), r = mid / (low + 1e-12);
    const open = Math.min(1, Math.max(0, (rms - .02) / .11));
    let shape;
    if (hiShare > .1) shape = 'e';                // s / sh / ts: teeth together
    else if (open < .13) shape = 'mid';
    else if (r < .008) shape = 'o';               // dark, rounded: o / u
    else if (r > .6) shape = 'e';                 // bright: e / i
    else shape = open > .42 ? 'a' : 'mid';
    return { rms, shape };
  }

  // ---- alive: blinking, a slow sway, breathing ----
  const weight = { m: 0, mid: 0, e: 0, a: 0, o: 0 };
  let shape = null, since = 0, lastLoud = -1e9, energy = 0, lastNow = 0, lastDraw = -1e9;
  let nextBlink = performance.now() + 1800, blinkAt = -1;
  function blinkWeight(now) {
    if (blinkAt < 0 && now >= nextBlink) blinkAt = now;
    if (blinkAt < 0) return 0;
    const t = now - blinkAt;                      // close 70 ms, hold 40, open 110
    const w = t < 70 ? t / 70 : t < 110 ? 1 : t < 220 ? 1 - (t - 110) / 110 : 0;
    if (t >= 220) { blinkAt = -1; nextBlink = now + 2600 + Math.random() * 3600 - (Math.random() < .15 ? 2200 : 0); }
    return w;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (now - lastDraw < 1000 / 31) return;       // ~30 fps is plenty
    lastDraw = now;
    const t = now / 1000, dt = Math.min(100, Math.max(1, now - lastNow)); lastNow = now;
    const calm = reduced.matches;
    const heard = libiVoice.busy() && listener() ? hear() : null;
    let want = null;
    if (heard) {
      energy += (Math.min(1, heard.rms / .16) - energy) * Math.min(1, dt / 60);
      if (heard.shape) { lastLoud = now; want = heard.shape; } else want = now - lastLoud < 220 ? 'm' : null;   // short pause: lips close
    } else energy *= Math.pow(.9, dt / 16);
    if (want !== shape && now - since > 70) { shape = want; since = now; }
    const k1 = 1 - Math.pow(1 - .38, dt / 16.7);  // cross-fade, ~60 ms
    for (const k of SHAPES) weight[k] += ((shape === k ? 1 : 0) - weight[k]) * k1;
    const blinkW = calm ? 0 : blinkWeight(now);

    lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1;
    lg.clearRect(0, 0, HEAD.w, HEAD.h);
    lg.drawImage(img, -HEAD.x, -HEAD.y, 2048, 1152);
    for (const k of SHAPES.slice().sort((a, b) => weight[a] - weight[b])) {
      if (weight[k] < .02 || !patches[k]) continue;
      lg.globalAlpha = weight[k]; lg.drawImage(patches[k], PATCH.mouth.x - HEAD.x, PATCH.mouth.y - HEAD.y);
    }
    if (blinkW > .02 && patches.blink) { lg.globalAlpha = blinkW; lg.drawImage(patches.blink, PATCH.blink.x - HEAD.x, PATCH.blink.y - HEAD.y); }
    lg.globalAlpha = 1; lg.globalCompositeOperation = 'destination-in'; lg.drawImage(mask, 0, 0);

    const rot = calm ? 0 : (.45 * Math.sin(t * 2 * Math.PI / 7.3) + .22 * Math.sin(t * 2 * Math.PI / 3.7 + 1)) * Math.PI / 180 + energy * .003 * Math.sin(t * 5.1);
    const dx = calm ? 0 : 2.2 * Math.sin(t * 2 * Math.PI / 9.1);
    const dy = calm ? 0 : 1.8 * Math.sin(t * 2 * Math.PI / 4.4) - energy * 2.2;
    // in the portrait's pixels: the photo (whole once, then only the head's area again), then the head, moved
    g.setTransform(sx, 0, 0, sy, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (!painted) { g.drawImage(img, 0, 0, 2048, 1152); painted = true; img.style.opacity = '0'; }
    else { const x = HEAD.x - 30, y = HEAD.y - 30, w = HEAD.w + 60, h = HEAD.h + 60; g.drawImage(img, x, y, w, h, x, y, w, h); }
    g.translate(HEAD.pivotX + dx, HEAD.pivotY + dy); g.rotate(rot); g.translate(-HEAD.pivotX, -HEAD.pivotY);
    g.drawImage(layer, HEAD.x, HEAD.y);
  }

  const ready = img.complete ? Promise.resolve() : new Promise(r => img.addEventListener('load', r, { once: true }));
  Promise.all([ready, ...SHAPES.concat('blink').map(load)]).then(() => { fit(); requestAnimationFrame(frame); });
})();
