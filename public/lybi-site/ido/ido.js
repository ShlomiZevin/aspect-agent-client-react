/* Lybi for Ido — the gift page's behaviour.
 *
 * - Boot: enter with or without sound (the click that unlocks audio). With sound,
 *   Libi's hello video starts talking right away.
 * - "What Libi does": pick one of three, watch a short WhatsApp-style exchange.
 * - Talk: the chat on the page goes to the page's agent through the server's voice
 *   channel (POST /api/voice/chat, SSE) — the same conversation as a future live
 *   voice talk. A voice message is transcribed (POST /api/voice/transcribe) and sent
 *   as text. If the server isn't reachable (local preview), the chat says so and
 *   points to WhatsApp.
 * - WhatsApp: Lybi's number with a ready first message.
 * - "Talk now" (live voice) stays off until /api/voice/pages/ido says voice is on.
 */
(function () {
  'use strict';

  // Lybi Staging's server; a local preview relays /api itself (same origin).
  var API = new URLSearchParams(location.search).get('api') ||
    (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin : 'https://lybi-server-700084613835.me-west1.run.app');
  var PAGE = 'ido';
  var WHATSAPP = '972559880607';
  var FIRST_MESSAGE = 'היי ליבי, מה חשוב לדעת היום?';
  var CONTINUE_MESSAGE = 'היי ליבי, אני לא יכול לחכות להמשיך איתך את השיחה';

  var CAPS = [
    { num: '01', title: 'בוקר וערב', line: 'סקירות קצרות ב־7:00 וב־18:00 על מה שחשוב, ועל הפרט הקטן ששווה לשים לב אליו.',
      you: 'מה יש בסקירת הבוקר?', libi: 'הנה מה שחשוב הבוקר, וגם מה שהכותרות כמעט פספסו.' },
    { num: '02', title: 'מחקר לפי בקשה', line: 'תן לי נושא, שאלה או ידיעה, ואצלול פנימה.',
      you: 'תבדקי מה עומד מאחורי העסקה הזאת.', libi: 'בשמחה. תשלח לי קישור ואתחיל לחפור.' },
    { num: '03', title: 'שיחה פתוחה', line: 'בטקסט או בקול, על מה שמעניין אותך.',
      you: 'נדבר על הריבית?', libi: 'בטח. מה מסקרן אותך יותר: ההחלטה או מה שיקרה אחריה?' }
  ];

  var REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, REDUCED ? 0 : ms); }); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function waUrl(text) { return 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(text); }

  /* ================= Sound ================= */
  var soundOn = false;
  var sfx = {};
  ['enter', 'select'].forEach(function (k) { var a = new Audio('/lybi-site/team/audio/' + k + '.mp3'); a.preload = 'auto'; a.volume = 0.5; sfx[k] = a; });
  function play(name) { if (!soundOn || !sfx[name]) return; try { sfx[name].currentTime = 0; sfx[name].play().catch(function () {}); } catch (e) { /* never breaks */ } }
  var video = $('#hello');
  function setSound(v) {
    soundOn = v;
    store.set('lybi-ido-sound', v ? 'on' : 'off');
    $('#sound').setAttribute('aria-pressed', String(v));
    video.muted = !v;
  }
  $('#sound').addEventListener('click', function () { setSound(!soundOn); });

  /* ================= Light filaments (boot + hero) — the team page's ================= */
  function filaments(canvas, opts) {
    var g = canvas.getContext('2d'), w = 0, h = 0, dpr = 1, t = 0, raf = 0, visible = true, last = 0, lines = [];
    for (var i = 0; i < opts.count; i++) {
      lines.push({
        y: opts.yMin + Math.random() * (opts.yMax - opts.yMin), amp: 0.04 + Math.random() * 0.11, freq: 1.1 + Math.random() * 2.2,
        speed: 0.22 + Math.random() * 0.38, phase: Math.random() * Math.PI * 2, swell: 0.07 + Math.random() * 0.1, tilt: (Math.random() - 0.5) * 0.4,
        alpha: i < 3 ? 0.42 + Math.random() * 0.18 : 0.06 + Math.random() * 0.16,
        hue: Math.random() < 0.55 ? '174,128,255' : (Math.random() < 0.5 ? '158,80,239' : '216,190,255'),
        width: i < 3 ? 1.4 + Math.random() * 0.6 : 0.7 + Math.random() * 1.0
      });
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      lines.forEach(function (L) {
        // Right-to-left page: the light flows from the right edge.
        var x0 = w * (1 - opts.fadeFrom);
        var core = g.createLinearGradient(x0, 0, 0, 0);
        core.addColorStop(0, 'rgba(' + L.hue + ',0)'); core.addColorStop(0.35, 'rgba(' + L.hue + ',' + L.alpha + ')');
        core.addColorStop(0.8, 'rgba(' + L.hue + ',' + (L.alpha * 0.8) + ')'); core.addColorStop(1, 'rgba(' + L.hue + ',0)');
        var glow = g.createLinearGradient(x0, 0, 0, 0);
        glow.addColorStop(0, 'rgba(' + L.hue + ',0)'); glow.addColorStop(0.4, 'rgba(' + L.hue + ',' + (L.alpha * 0.22) + ')'); glow.addColorStop(1, 'rgba(' + L.hue + ',0)');
        L.core = core; L.glow = glow;
      });
    }
    function draw() {
      g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
      for (var i = 0; i < lines.length; i++) {
        var L = lines[i], path = new Path2D(), base = L.y + Math.sin(t * L.swell + L.phase) * 0.025;
        for (var s = 0; s <= 60; s++) {
          var x = s / 60;
          var y = base + L.tilt * (x - 0.5) + Math.sin(x * L.freq * Math.PI - t * L.speed + L.phase) * L.amp * (0.35 + 0.65 * (1 - x));
          if (s === 0) path.moveTo(x * w, y * h); else path.lineTo(x * w, y * h);
        }
        g.strokeStyle = L.glow; g.lineWidth = L.width * 5; g.stroke(path);
        g.strokeStyle = L.core; g.lineWidth = L.width; g.stroke(path);
      }
      g.globalCompositeOperation = 'source-over';
    }
    function frame(now) {
      t += last ? Math.min(0.05, (now - last) / 1000) : 0; last = now; draw();
      raf = visible ? requestAnimationFrame(frame) : 0; if (!raf) last = 0;
    }
    resize(); draw();
    window.addEventListener('resize', function () { resize(); draw(); });
    if (REDUCED) return { stop: function () {} };
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible && !raf) { last = 0; raf = requestAnimationFrame(frame); } }).observe(canvas);
    raf = requestAnimationFrame(frame);
    return { stop: function () { visible = false; cancelAnimationFrame(raf); raf = 0; } };
  }

  /* ================= Boot ================= */
  var bootLines = filaments($('.boot__lines'), { count: 30, yMin: 0.18, yMax: 0.88, fadeFrom: 0 });
  var heroLines = null;
  function enter(withSound) {
    document.body.classList.remove('is-booting');
    $('#boot').classList.add('is-gone');
    setTimeout(function () { bootLines.stop(); var b = $('#boot'); if (b) b.remove(); }, 1000);
    setSound(withSound);
    if (!heroLines) heroLines = filaments($('.hero__lines'), { count: 22, yMin: 0.45, yMax: 0.95, fadeFrom: 0.3 });
    if (withSound) { play('enter'); setTimeout(function () { startHello(); }, REDUCED ? 0 : 900); }
    $('.hero__actions .site-action').focus({ preventScroll: true });
  }
  $('#enter-sound').addEventListener('click', function () { enter(true); });
  $('#enter-quiet').addEventListener('click', function () { enter(false); });
  $('#enter-sound').focus();

  /* ================= Hello video ================= */
  var card = $('#card');
  function startHello() {
    video.muted = !soundOn;
    if (!soundOn) setSound(true); // pressing play means "let me hear her"
    video.play().then(function () { card.classList.add('is-playing'); card.classList.remove('is-paused'); }).catch(function () { /* stays on the poster */ });
  }
  $('#hello-play').addEventListener('click', function () {
    if (video.ended) video.currentTime = 0;
    startHello();
  });
  video.addEventListener('click', function () { if (video.paused) startHello(); else video.pause(); });
  video.addEventListener('pause', function () { card.classList.add('is-paused'); });
  video.addEventListener('play', function () { card.classList.remove('is-paused'); });
  video.addEventListener('ended', function () {
    card.classList.add('is-paused');
    $('.card__play-label').textContent = 'לשמוע שוב';
  });
  card.addEventListener('pointermove', function (e) {
    var r = card.getBoundingClientRect();
    card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
    card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
  });

  /* ================= Nav ================= */
  window.addEventListener('scroll', function () { $('#nav').classList.toggle('is-solid', window.scrollY > 40); }, { passive: true });

  /* ================= WhatsApp links ================= */
  $$('.wa-link').forEach(function (a) { a.href = waUrl(a.classList.contains('wa-link--continue') ? CONTINUE_MESSAGE : FIRST_MESSAGE); });

  /* ================= What Libi does ================= */
  var roster = $('#roster'), demoLog = $('#demo-log'), demoTicket = 0, demoTouched = false;
  CAPS.forEach(function (c, i) {
    var b = el('button', 'tab'); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', 'false');
    b.appendChild(el('span', 'tab__num', c.num)); b.appendChild(el('span', 'tab__title', c.title)); b.appendChild(el('span', 'tab__line', c.line));
    b.addEventListener('click', function () { demoTouched = true; play('select'); showDemo(i); });
    roster.appendChild(b);
  });
  function bubble(log, who, text) {
    var m = el('div', 'msg msg--' + who);
    if (who === 'agent') m.appendChild(el('span', 'msg__from', 'ליבי'));
    m.appendChild(el('p', null, text));
    log.appendChild(m); log.scrollTop = log.scrollHeight;
    return m;
  }
  function typingDots(log) {
    var m = el('div', 'msg msg--agent'); m.appendChild(el('span', 'msg__from', 'ליבי'));
    var d = el('span', 'dots'); d.innerHTML = '<i></i><i></i><i></i>'; m.appendChild(d);
    log.appendChild(m); log.scrollTop = log.scrollHeight; return m;
  }
  async function showDemo(i) {
    var n = ++demoTicket, c = CAPS[i];
    $$('.tab', roster).forEach(function (t, j) { t.setAttribute('aria-selected', String(i === j)); });
    demoLog.textContent = '';
    bubble(demoLog, 'you', c.you);
    await wait(500); if (n !== demoTicket) return;
    var dots = typingDots(demoLog);
    await wait(1100); if (n !== demoTicket) return;
    dots.remove();
    var m = bubble(demoLog, 'agent', ''), p = $('p', m);
    m.classList.add('msg--typing');
    for (var k = 1; k <= c.libi.length; k++) {
      if (n !== demoTicket) return;
      p.textContent = c.libi.slice(0, k);
      await wait(22);
    }
    m.classList.remove('msg--typing');
  }
  // First demo when the section comes into view; then it rotates until touched.
  new IntersectionObserver(function (es, obs) {
    if (!es[0].isIntersecting) return;
    obs.disconnect();
    var i = 0; showDemo(0);
    var timer = setInterval(function () { if (demoTouched) { clearInterval(timer); return; } i = (i + 1) % CAPS.length; showDemo(i); }, 6500);
  }, { threshold: 0.35 }).observe($('#what'));

  /* ================= Talk: the chat ================= */
  var chatLog = $('#chat-log'), input = $('#chat-input'), sendBtn = $('#chat-send'), micBtn = $('#chat-mic'), statusLine = $('#chat-status');
  var live = null; // null = not known yet, true = the server answers, false = preview
  var busy = false;
  var visitor = store.get('lybi-ido-visitor');
  if (!visitor) {
    var bytes = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(bytes);
    visitor = 'v' + Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    store.set('lybi-ido-visitor', visitor);
  }

  // The agent writes stage directions for its voice ("[בחיוך, טון חם]") at the start of a line.
  // They belong to speech, not to the text chat: drop them from what is shown here (display only).
  function forChat(t) {
    return String(t || '')
      .replace(/^[ \t]*(?:\[[^\]\n]*\][ \t]*)+/gm, '')   // [..] at the start of a line (or a line of only [..])
      .replace(/(^|\n)[ \t]*\[[^\]\n]*$/, '$1')         // still streaming: an unclosed [.. at a line start
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  function setStatus(t) { statusLine.textContent = t || ''; }
  function refreshSend() { sendBtn.disabled = busy || !input.value.trim(); }
  function grow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 140) + 'px'; }
  input.addEventListener('input', function () { grow(); refreshSend(); updateContinue(); });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!sendBtn.disabled) $('#composer').requestSubmit(); } });
  function updateContinue() {
    var t = input.value.trim();
    $('.wa-link--continue').href = waUrl(t || CONTINUE_MESSAGE);
  }

  // Is the chat on? (and is live voice on, for "talk now")
  fetch(API + '/api/voice/pages/' + PAGE).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    live = !!(j && j.chat);
    if (j && j.voice) { $('#talk-now').disabled = false; $('#talk-now-soon').hidden = true; }
    if (live) loadHistory(); else micBtn.disabled = true;
  }).catch(function () { live = false; micBtn.disabled = true; });

  function loadHistory() {
    fetch(API + '/api/voice/chat/history?page=' + PAGE + '&visitorId=' + encodeURIComponent(visitor))
      .then(function (r) { return r.ok ? r.json() : { messages: [] }; })
      .then(function (j) {
        (j.messages || []).forEach(function (m) {
          var mine = m.role === 'user', text = mine ? m.text : forChat(m.text);
          if (text) bubble(chatLog, mine ? 'you' : 'agent', text);
        });
      }).catch(function () {});
  }

  async function ask(text) {
    busy = true; refreshSend();
    var dots = typingDots(chatLog);
    if (!live) {
      await wait(900); dots.remove();
      bubble(chatLog, 'agent', 'השיחה כאן תיפתח ממש בקרוב. בינתיים אפשר להמשיך בוואטסאפ, ההודעה כבר מוכנה.');
      busy = false; refreshSend(); return;
    }
    var m = null, p = null, got = '';
    try {
      var res = await fetch(API + '/api/voice/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page: PAGE, visitorId: visitor, text: text })
      });
      if (!res.ok || !res.body) throw new Error('status ' + res.status);
      var reader = res.body.getReader(), dec = new TextDecoder(), buf = '';
      for (;;) {
        var step = await reader.read(); if (step.done) break;
        buf += dec.decode(step.value, { stream: true });
        var cut;
        while ((cut = buf.indexOf('\n\n')) !== -1) {
          var line = buf.slice(0, cut).trim(); buf = buf.slice(cut + 2);
          if (line.indexOf('data:') !== 0) continue;
          var ev; try { ev = JSON.parse(line.slice(5)); } catch (e) { continue; }
          if (ev.type === 'text') {
            got += ev.text;
            var shown = forChat(got);
            if (!shown) continue; // only a stage direction so far: keep the typing dots
            if (!m) { dots.remove(); m = bubble(chatLog, 'agent', ''); p = $('p', m); m.classList.add('msg--typing'); }
            p.textContent = shown; chatLog.scrollTop = chatLog.scrollHeight;
          } else if (ev.type === 'error') {
            throw new Error(ev.message || 'error');
          }
        }
      }
      if (!m) { dots.remove(); bubble(chatLog, 'agent', 'לא הצלחתי לענות הפעם. אפשר לנסות שוב?'); }
      else m.classList.remove('msg--typing');
    } catch (err) {
      if (dots.parentNode) dots.remove();
      if (m) m.classList.remove('msg--typing');
      setStatus('משהו השתבש. אפשר לנסות שוב, או להמשיך בוואטסאפ.');
    } finally {
      busy = false; refreshSend();
    }
  }

  $('#composer').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text || busy) return;
    setStatus('');
    bubble(chatLog, 'you', text);
    input.value = ''; grow(); refreshSend(); updateContinue();
    ask(text);
  });

  /* ================= Talk: a voice message ================= */
  var recorder = null, stream = null, chunks = [], recStart = 0, recTick = 0, ctx = null, analyser = null, samples = null;
  var meter = $('#rec-meter');
  for (var b = 0; b < 32; b++) meter.appendChild(document.createElement('i'));
  function stopStream() {
    clearInterval(recTick);
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    if (ctx) ctx.close().catch(function () {});
    stream = null; ctx = null; analyser = null;
  }
  function recordingUi(on) {
    $('#rec').hidden = !on; input.hidden = on;
    micBtn.classList.toggle('is-on', on);
    micBtn.setAttribute('aria-label', on ? 'עצירה ושליחה' : 'הקלטת הודעה קולית');
    micBtn.title = micBtn.getAttribute('aria-label');
  }
  micBtn.addEventListener('click', async function () {
    if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
    if (busy || !live) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { setStatus('הקלטה לא זמינה בדפדפן הזה. אפשר לכתוב.'); return; }
    setStatus('כדי לדבר עם ליבי, צריך לאשר גישה למיקרופון.');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      setStatus(err && err.name === 'NotAllowedError' ? 'אין גישה למיקרופון. אפשר לאשר בהגדרות הדפדפן, או לכתוב.' : 'המיקרופון לא זמין כרגע. אפשר לכתוב.');
      return;
    }
    chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = function () {
      var type = recorder.mimeType || (chunks[0] && chunks[0].type) || 'audio/webm';
      stopStream(); recordingUi(false); recorder = null;
      if (!chunks.length) { setStatus('לא נקלט כלום. אפשר לנסות שוב.'); return; }
      sendVoice(new Blob(chunks, { type: type }));
    };
    try { ctx = new AudioContext(); analyser = ctx.createAnalyser(); analyser.fftSize = 512; ctx.createMediaStreamSource(stream).connect(analyser); samples = new Uint8Array(analyser.fftSize); } catch (e) { analyser = null; }
    recorder.start(); recordingUi(true); setStatus('מקשיבים. לחיצה נוספת שולחת.');
    recStart = performance.now();
    recTick = setInterval(function () {
      var s = Math.floor((performance.now() - recStart) / 1000);
      $('#rec-time').textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      if (s >= 90) { recorder.stop(); return; }
      if (!analyser) return;
      analyser.getByteTimeDomainData(samples);
      $$('i', meter).forEach(function (bar, i) {
        var peak = 0; for (var z = i * 16; z < i * 16 + 16; z++) peak = Math.max(peak, Math.abs(samples[z] - 128));
        bar.style.height = (4 + Math.min(20, peak * 0.6)) + 'px';
      });
    }, 80);
  });

  async function sendVoice(blob) {
    var you = bubble(chatLog, 'you', '');
    var audio = document.createElement('audio'); audio.controls = true; audio.src = URL.createObjectURL(blob);
    you.insertBefore(audio, you.firstChild);
    var p = $('p', you); p.textContent = 'מתמלל…';
    busy = true; refreshSend(); setStatus('');
    try {
      var fd = new FormData();
      var ext = /mp4|m4a/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
      fd.append('audio', blob, 'ido-voice.' + ext);
      var r = await fetch(API + '/api/voice/transcribe', { method: 'POST', body: fd });
      var j = await r.json();
      var text = (j && j.text || '').trim();
      if (!r.ok || !text) throw new Error('no text');
      p.textContent = text;
      busy = false;
      ask(text);
    } catch (err) {
      p.textContent = '';
      busy = false; refreshSend();
      setStatus('לא הצלחתי להבין את ההקלטה. אפשר לנסות שוב, או לכתוב.');
    }
  }
})();
