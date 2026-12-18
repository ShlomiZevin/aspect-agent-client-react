'use strict';
/* Lybi for Ido — the live face (only with ?face=heygen; loaded by ido.js). HeyGen LiveAvatar draws her and moves
 * her lips; everything else is ours: Ido's recording → Libi → our ElevenLabs voice, and the server sends that same
 * voice to the avatar (aspect-agent-server/voiceChannel/avatar.js). This page only joins the avatar's room to watch
 * and listen, with the LiveKit client (vendor/livekit-client.umd.js, livekit-client 2.26.3, Apache-2.0).
 *
 * The avatar is billed by the minute, so she is live only while needed: the session starts when Ido starts
 * recording or presses play, and ends after IDLE_MS of quiet, when the page is hidden or closed, and at the
 * session's own limit. Until (and after) that, the photo is shown, as on the plain page.
 *
 * window.libiFace (ido.js calls it): wake() start if needed · ready(ms) → the ticket or null · unlock() (in a click)
 * · interrupt() · lost(). */
(() => {
  const img = document.querySelector('.portrait img');
  if (!img || typeof libiVoice === 'undefined') return;
  const IDLE_MS = 90000;
  const LIB = '/lybi-site/ido/vendor/livekit-client.umd.js';

  let lib = null, room = null, ticket = null, starting = null, idle = 0, limit = 0, resting = false, audioEl = null, heard = null, unheard = null;

  // The video takes the photo's exact box and fade (mask), over the photo; it shows once she is on screen.
  const video = document.createElement('video');
  video.className = 'live-face'; video.muted = true; video.playsInline = true; video.autoplay = true;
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
  video.addEventListener('playing', () => video.classList.add('on'));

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
  // Ready before the first press (a static file; costs nothing).
  setTimeout(() => loadLib().catch(() => {}), 1500);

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
    starting = (async () => {
      const L = await loadLib();   // first: a session is never opened for a page that can't show it
      const res = await post('start', {});
      if (res.status === 429 || res.status === 409) { resting = true; return null; }   // not today / not on this page
      if (!res.ok) return null;
      const j = await res.json();
      const r = new L.Room({ adaptiveStream: false, dynacast: false });
      r.on(L.RoomEvent.TrackSubscribed, track => {
        if (track.kind === 'video') track.attach(video);
        if (track.kind === 'audio') { audioEl = track.attach(); audioEl.hidden = true; document.body.append(audioEl); listenTo(track); }
      });
      r.on(L.RoomEvent.Disconnected, () => { if (room === r) end(false); });
      try { await r.connect(j.livekitUrl, j.livekitClientToken); } catch (e) { stopSession(j.face); throw e; }
      room = r; ticket = j.face;
      r.startAudio().catch(() => {});
      clearTimeout(limit);
      limit = setTimeout(() => end(true), Math.max(20, (j.maxSeconds || 600) - 5) * 1000);
      touch();
      return ticket;
    })().catch(() => { end(false); return null; }).finally(() => { starting = null; });
    return starting;
  }

  /** The ticket, once she is live — or null after `ms` (her answer then plays on the page, as always). */
  function ready(ms) {
    return Promise.race([wake(), new Promise(ok => setTimeout(() => ok(null), ms))]);
  }

  // Quiet for IDLE_MS (not speaking, not recording): she goes back to being a photo.
  function touch() {
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (libiVoice.busy() || ['waiting', 'recording', 'finishing', 'review'].includes(mode) || answering) touch();
      else end(true);
    }, IDLE_MS);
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
    clearTimeout(idle); clearTimeout(limit);
    const t = ticket, r = room;
    ticket = null; room = null;
    if (stop) stopSession(t, beacon);
    video.classList.remove('on');
    libiVoice.listen(null); heard = unheard = null;
    if (audioEl) { audioEl.remove(); audioEl = null; }
    if (r) r.disconnect().catch(() => {});
  }

  addEventListener('pagehide', () => end(true, true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && ticket) end(true, true); });

  window.libiFace = {
    wake,
    ready,
    /** In a click: browsers let her sound start only from a gesture. */
    unlock() { if (room) room.startAudio().catch(() => {}); if (unheard) listenTo(unheard); },
    interrupt() { if (ticket) post('interrupt', { face: ticket }).catch(() => {}); },
    /** The server says the face is gone: back to the photo (the next press starts a new one). */
    lost() { end(true); },
  };
})();
