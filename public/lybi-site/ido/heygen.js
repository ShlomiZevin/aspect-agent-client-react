'use strict';
/* Lybi for Ido — the live face (only with ?face=heygen; loaded by ido.js). HeyGen LiveAvatar draws her and moves
 * her lips; everything else is ours: Ido's recording → Libi → our ElevenLabs voice, and the server sends that same
 * voice to the avatar (aspect-agent-server/voiceChannel/avatar.js). This page only joins the avatar's room to watch
 * and listen, with the LiveKit client (vendor/livekit-client.umd.js, livekit-client 2.26.3, Apache-2.0).
 *
 * The avatar is billed by the minute, so she is live only while needed: the session starts as the page opens (a
 * cold server can take ~10 s to start one, and an answer that leaves before the face is ready is spoken by the page
 * instead, with the face standing still), and ends after quiet (WARM_MS before she has spoken, IDLE_MS after), when
 * the page is hidden or closed, and at the session's own limit. Until (and after) that, the photo is shown, as on
 * the plain page.
 *
 * When she stays a photo, the reason is said: always in the console ('[libi-face] …'), and on the page itself with
 * &debug=1 (a small line in the corner, readable on a phone).
 *
 * window.libiFace (ido.js calls it): wake() start if needed · ready(ms) → the ticket or null · unlock() (in a click)
 * · interrupt() · lost() · note(why) · state. */
(() => {
  const img = document.querySelector('.portrait img');
  if (!img || typeof libiVoice === 'undefined') return;
  const IDLE_MS = 90000;      // quiet after she has spoken: back to the photo
  const WARM_MS = 180000;     // started with the page, nothing said yet: time to read the page before pressing play
  const TRACK_MS = 15000;     // in the room, still no picture: say so
  const LIB = '/lybi-site/ido/vendor/livekit-client.umd.js';

  let lib = null, room = null, ticket = null, starting = null, idle = 0, limit = 0, resting = false, audioEl = null, heard = null, unheard = null;
  let spoke = false, noTrack = 0, state = 'photo';

  // ---- why she is (or isn't) live: the console always, the page with &debug=1 ----
  const DEBUG = /[?&]debug=1\b/.test(location.search);
  let badge = null;
  if (DEBUG) {
    badge = document.createElement('div');
    badge.setAttribute('aria-hidden', 'true');
    badge.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:50;max-width:92vw;padding:3px 7px;border-radius:6px;' +
      'background:#000a;color:#e8dcff;font:11px/1.35 ui-monospace,monospace;direction:ltr;text-align:left;pointer-events:none;white-space:pre-wrap';
    document.body.append(badge);
  }
  const t0 = performance.now();
  function note(why, live) {
    state = why;
    const line = `[libi-face] ${((performance.now() - t0) / 1000).toFixed(1)}s ${why}`;
    (live ? console.info : console.warn)(line);
    if (badge) badge.textContent = line;
  }

  // The video takes the photo's exact box and fade (mask), over the photo; it shows once she is on screen.
  const video = document.createElement('video');
  video.className = 'live-face'; video.muted = true; video.playsInline = true; video.autoplay = true;
  video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('autoplay', '');
  video.setAttribute('aria-hidden', 'true');
  img.after(video);
  const MASK = ['maskImage', 'webkitMaskImage', 'maskComposite', 'webkitMaskComposite', 'maskSize', 'webkitMaskSize', 'maskRepeat', 'webkitMaskRepeat', 'maskPosition', 'webkitMaskPosition'];
  function fit() {
    const r = img.getBoundingClientRect(), p = img.offsetParent ? img.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
    video.style.left = (r.left - p.left) + 'px'; video.style.top = (r.top - p.top) + 'px';
    video.style.width = r.width + 'px'; video.style.height = r.height + 'px';
    const cs = getComputedStyle(img);
    for (const k of MASK) if (cs[k] !== undefined) video.style[k] = cs[k];
  }
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(img);
  addEventListener('resize', fit);
  fit();
  video.addEventListener('playing', () => { clearTimeout(noTrack); video.classList.add('on'); note('live: her picture is playing', true); });

  // A phone may refuse to play the picture without a tap (iPhone in Low Power Mode refuses muted autoplay too):
  // try now, and if refused, again at the next tap anywhere.
  let retryArmed = false;
  function playVideo() {
    if (!video.srcObject) return;
    const p = video.play();
    if (p && p.catch) p.catch(err => {
      if (!room || (err && err.name === 'AbortError')) return;   // AbortError: an earlier play() replaced by a newer one
      note(`the browser would not play her picture (${err && err.name || 'refused'}); waiting for a tap`);
      if (retryArmed) return;
      retryArmed = true;
      const again = () => { retryArmed = false; removeEventListener('pointerdown', again, true); playVideo(); };
      addEventListener('pointerdown', again, true);
    });
  }

  function loadLib() {
    if (window.LivekitClient) return Promise.resolve(window.LivekitClient);
    if (!lib) lib = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = LIB;
      s.onload = () => (window.LivekitClient ? ok(window.LivekitClient) : no(new Error('no LivekitClient')));
      s.onerror = () => { lib = null; no(new Error('LiveKit did not load')); };
      document.head.append(s);
    });
    return lib;
  }

  const post = (path, body) => fetch(API + '/api/voice/face/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page: PAGE, visitorId: visitor, ...body }),
  });

  // Her sound, for her light (ido.js --voice): the room's audio track into an analyser that goes nowhere audible.
  // (Her audio graph exists only after the first click: until then the track waits in `unheard`.)
  function listenTo(track) {
    const g = libiVoice.graph();
    if (!g) { unheard = track; return; }
    if (heard === track) return;
    unheard = null; heard = track;
    try {
      const src = g.ctx.createMediaStreamSource(new MediaStream([track.mediaStreamTrack]));
      const an = g.ctx.createAnalyser(); an.fftSize = 512;
      const sink = g.ctx.createGain(); sink.gain.value = 0;
      src.connect(an); an.connect(sink); sink.connect(g.ctx.destination);
      libiVoice.listen(an);
    } catch { /* her light just stays calm */ }
  }

  function wake() {
    if (resting) return Promise.resolve(null);
    if (ticket && room) { touch(); return Promise.resolve(ticket); }
    if (starting) return starting;
    note('starting her face…', true);
    starting = (async () => {
      let L;
      try { L = await loadLib(); }   // first: a session is never opened for a page that can't show it
      catch (e) { note('the video library did not load (' + e.message + ')'); return null; }
      let res;
      try { res = await post('start', {}); }
      catch (e) { note('the server did not answer face/start (' + e.message + ')'); return null; }
      if (res.status === 429) { resting = true; note('the face is resting for today (daily starts used up)'); return null; }
      if (res.status === 409) { resting = true; note('there is no face on this page (server says off)'); return null; }
      if (!res.ok) { note('the server could not start the face (HTTP ' + res.status + ')'); return null; }
      const j = await res.json();
      const r = new L.Room({ adaptiveStream: false, dynacast: false });
      r.on(L.RoomEvent.TrackSubscribed, track => {
        // attach() plays it; if it still stands still a moment later, play it ourselves (and say why if refused).
        if (track.kind === 'video') { track.attach(video); setTimeout(() => { if (video.paused && !video.classList.contains('on')) playVideo(); }, 1200); }
        if (track.kind === 'audio') { audioEl = track.attach(); audioEl.hidden = true; document.body.append(audioEl); listenTo(track); }
      });
      r.on(L.RoomEvent.Disconnected, why => { if (room === r) { note('the face disconnected (' + (why ?? '') + ')'); end(false); } });
      try { await r.connect(j.livekitUrl, j.livekitClientToken); }
      catch (e) { stopSession(j.face); note('could not join her video room (' + (e && e.message || e) + ')'); return null; }
      room = r; ticket = j.face;
      note('in her room, waiting for her picture…', true);
      clearTimeout(noTrack);
      noTrack = setTimeout(() => { if (room === r && !video.classList.contains('on')) note('in her room, but no picture after ' + TRACK_MS / 1000 + ' s'); }, TRACK_MS);
      r.startAudio().catch(() => {});
      clearTimeout(limit);
      limit = setTimeout(() => { note('the session reached its time limit'); end(true); }, Math.max(20, (j.maxSeconds || 600) - 5) * 1000);
      touch();
      return ticket;
    })().catch(e => { note('starting failed (' + (e && e.message || e) + ')'); end(false); return null; }).finally(() => { starting = null; });
    return starting;
  }

  /** The ticket, once she is live — or null after `ms` (her answer then plays on the page, as always). */
  function ready(ms) {
    return Promise.race([wake(), new Promise(ok => setTimeout(() => ok(null), ms))]).then(t => {
      if (!t && !resting && starting) note('not ready after ' + (ms / 1000) + ' s: this answer is spoken by the page, the face stays still');
      return t;
    });
  }

  // Quiet (not speaking, not recording): she goes back to being a photo.
  function touch() {
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (libiVoice.busy() || ['waiting', 'recording', 'finishing', 'review'].includes(mode) || answering) touch();
      else { note('quiet for a while: back to the photo (the next press starts her again)', true); end(true); }
    }, spoke ? IDLE_MS : WARM_MS);
  }

  function stopSession(t, beacon) {
    if (!t) return;
    const body = JSON.stringify({ page: PAGE, visitorId: visitor, face: t });
    // Leaving the page: a beacon AND a keepalive request. A beacon alone was sometimes dropped on a reload
    // (the session then ran on until LiveAvatar's idle timeout); a second stop is harmless (ok:false).
    if (beacon && navigator.sendBeacon) { try { navigator.sendBeacon(API + '/api/voice/face/stop', new Blob([body], { type: 'text/plain' })); } catch { /* the request below still goes */ } }
    // text/plain: a simple request across origins (no preflight), which a page being left can still send.
    fetch(API + '/api/voice/face/stop', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body, keepalive: true }).catch(() => {});
  }

  function end(stop, beacon = false) {
    clearTimeout(idle); clearTimeout(limit); clearTimeout(noTrack);
    const t = ticket, r = room;
    ticket = null; room = null;
    if (stop) stopSession(t, beacon);
    video.classList.remove('on');
    libiVoice.listen(null); heard = unheard = null;
    if (audioEl) { audioEl.remove(); audioEl = null; }
    if (r) r.disconnect().catch(() => {});
  }

  addEventListener('pagehide', () => end(true, true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && ticket) { note('page hidden: back to the photo', true); end(true, true); }
  });

  // Started with the page: by the time he presses play she is (nearly always) live already.
  setTimeout(() => { if (document.visibilityState !== 'hidden') wake(); }, 300);

  window.libiFace = {
    wake,
    ready,
    /** In a click: browsers let her sound start only from a gesture; a play() in a tap also lets a phone show her
     *  picture later, when it arrives. */
    unlock() {
      spoke = true;
      if (room) room.startAudio().catch(() => {});
      if (unheard) listenTo(unheard);
      if (video.srcObject) playVideo();
      else { const p = video.play(); if (p && p.catch) p.catch(() => {}); }
    },
    interrupt() { if (ticket) post('interrupt', { face: ticket }).catch(() => {}); },
    /** The server says the face is gone: back to the photo (the next press starts a new one). */
    lost() { note('the server says the face is gone'); end(true); },
    note,
    get state() { return state; },
  };
})();
