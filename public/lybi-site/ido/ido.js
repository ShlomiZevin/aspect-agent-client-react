'use strict';
/* Lybi for Ido — a birthday gift (#1097, #1098). Two recorded videos of Libi, no agent on the page:
 * - the page opens on video 1 with a big play; pressed, video 1 plays (no transcript);
 * - Ido can write to her in the box; each message he sends is emailed to Hila and Noa
 *   (POST /api/voice/note — the addresses live in the server's VOICE_PAGES, never here);
 * - when video 1 ends: no typing within 5 s → video 2 plays by itself; if he is typing, video 2 plays when he sends;
 * - between the videos (the pause), "Libi is waiting" replaces the video; it goes when video 2 starts (#1099);
 * - from video 2 on: only the WhatsApp button — the write box and the "or" divider are removed (#1099).
 * The live face / voice code (heygen.js, face.js, /api/voice/chat…) is not used by this page. */

// Lybi's WhatsApp number, digits only, with the country code.
const LYBI_WHATSAPP = '972559880607';
const OPENING_MESSAGE = 'היי ליבי, אני לא יכול לחכות להמשיך איתך את השיחה';

// Lybi Staging's server; a local preview relays /api itself (same origin).
const API = new URLSearchParams(location.search).get('api') ||
  (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin : 'https://lybi-server-700084613835.me-west1.run.app');
const PAGE = 'ido';
const VIDEO_2 = { src: '/lybi-site/ido/video/libi-2.mp4', poster: '/lybi-site/ido/video/libi-2.webp' };
const TYPING_WAIT_MS = 5000; // after video 1: this long without typing → video 2

function whatsappURL(number) {
  const recipient = /^[1-9]\d{6,14}$/.test(number) ? number : '';
  return 'https://wa.me/' + recipient + '?text=' + encodeURIComponent(OPENING_MESSAGE);
}
const byId = id => document.getElementById(id);

// Her video stays intact. Only the light filaments move.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = byId('filaments');
const pen = canvas.getContext('2d');
let W = 0, H = 0, frameId = 0, lastFrame = -100, time = 0, energy = 0;
function measure() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  W = canvas.clientWidth;
  H = canvas.clientHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  if (!pen || !(W && H)) return;
  pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  paint();
}
function paint() {
  if (!pen || !W || !H) return;
  pen.clearRect(0,0,W,H);
  const small = W <= 660;
  const span = Math.max(0.28*W, W*0.5 - (small ? .26 : .28)*H);
  const phase = time * 0.42, amp = (small ? .115 : .139) * H * (1 + energy*.5);
  for (let side=0;side<2;side++) {
    pen.save();
    if (side){pen.translate(W,0);pen.scale(-1,1)}
    const stroke = pen.createLinearGradient(0,0,span,0);
    stroke.addColorStop(0,'#9358ff');
    stroke.addColorStop(.31,side ? '#a76bf6':'#b18dff');
    stroke.addColorStop(.62,side ? '#b38aff':'#9657ff');
    stroke.addColorStop(.87,'#7b42d970');
    stroke.addColorStop(1,'#a550ff00');
    const points = small ? 34 : 86;
    function strand(u,k){
      const y0 = H * (side ? .48 : .49);
      const a = u*5.2 + (side ? 2.35 : -.14);
      const b = u*7.1 + phase*.23 + (side ? 1.48 : .25);
      return y0 + amp * (.58*Math.sin(a + .32*Math.sin(phase)+k*.53)
        + k*.66*Math.cos(b + .18*Math.cos(phase)) + .20*Math.sin(k*2.4+u*7+phase)
        + .65*k*k*Math.cos(phase*.53+k*1.45+u*1.4));
    }
    pen.strokeStyle = stroke;
    const count = small ? 17 : 33;
    for(let i=0;i<=count;i++){
      const k = (i/count-.5)*2, hot = i===3 || i===Math.floor(count*.7);
      pen.beginPath();
      for(let j=0;j<=points;j++){
        const u=j/points, y=strand(u,k);
        if(j===0)pen.moveTo(0,y);else pen.lineTo(span*u,y);
      }
      if(hot){
        pen.globalAlpha = .07;
        pen.lineWidth = 7;
        pen.stroke();
      }
      pen.globalAlpha=(hot ? .78 : .10+.21*Math.pow(Math.sin(i*13.42),6)) * (small?.64:.94) * (1+energy*.26);
      pen.lineWidth=hot ? 1.15 : .72;
      pen.stroke();
    }
    for(let j=1;j<=(small?13:39);j++){
      const u=(j*.6180339 + side*.12)%1*.86;
      const k=Math.sin(j*462.99);
      const x=u*span;
      const y=strand(u,k) + Math.cos(j*18.73) * amp * (j%3===0?.85:.22);
      const r=(.6+.85*Math.pow(Math.sin(j*13.2),4))*(small?.74:1);
      pen.globalAlpha=(.32+.6*(.5+.5*Math.sin(j*1.21+phase*2.1)))*(1-.6*u);
      pen.fillStyle='#eedfff';
      pen.beginPath();pen.arc(x,y,r,0,Math.PI*2);pen.fill();
      if(j%5===0){
        const g = pen.createRadialGradient(x,y,0,x,y,r*7);
        g.addColorStop(0,'#d7b6ff99');g.addColorStop(1,'#a75aff00');
        pen.fillStyle=g;pen.fillRect(x-7*r,y-7*r,r*14,r*14);
      }
    }
    pen.restore();
  }
}
function animate(now){
  if (document.hidden || reducedMotion.matches) return;
  const elapsed = now-lastFrame;
  if(elapsed>=1000/24){
    lastFrame=now;
    time+=Math.min(.07,elapsed/1000)*(1+energy*2.35);
    paint();
  }
  frameId=requestAnimationFrame(animate);
}
function motion(){
  cancelAnimationFrame(frameId);
  if(reducedMotion.matches){time=0;energy=0;paint()}
  else if(!document.hidden) frameId=requestAnimationFrame(animate);
}
measure();
if('ResizeObserver' in window)new ResizeObserver(measure).observe(canvas);
else addEventListener('resize',measure);
reducedMotion.addEventListener('change',motion);
document.addEventListener('visibilitychange',motion);
motion();

// ---- The videos ----
const video = byId('libi'), startBtn = byId('start'), waitingNote = byId('waiting');
let part = 0;           // 0: not started, 1: video 1, 2: video 2
let typing = false, wait = 0, firstEnded = false;
function play() {
  const p = video.play();
  // a browser that refuses to play by itself: the big play comes back, a tap plays
  if (p) p.catch(e => { if (e.name !== 'AbortError') startBtn.hidden = false; });
}
startBtn.addEventListener('click', () => {
  startBtn.hidden = true;
  if (!part) part = 1;
  play();
});
video.addEventListener('ended', () => {
  if (part !== 1 || firstEnded) return;
  firstEnded = true;
  video.style.visibility = 'hidden'; waitingNote.hidden = false; // the pause: her note in the video's place
  typing = !!input.value.trim();
  if (!typing) wait = setTimeout(() => { if (!typing) secondVideo(); }, TYPING_WAIT_MS);
});
function secondVideo() {
  if (part === 2) return;
  part = 2; clearTimeout(wait);
  waitingNote.hidden = true; video.style.visibility = '';
  video.poster = VIDEO_2.poster; video.src = VIDEO_2.src;
  play();
  openWhatsapp();
  // from video 2: no writing to her. Hidden in place, so nothing on the page moves.
  input.blur(); byId('conversation').style.visibility = 'hidden';
  waDivider.style.visibility = 'hidden';
}

// ---- WhatsApp: no link until video 2 ----
const wa = byId('whatsapp'), waSection = document.querySelector('.whatsapp'), waDivider = waSection.querySelector('.divider');
function openWhatsapp() {
  wa.href = whatsappURL(LYBI_WHATSAPP);
  waSection.removeAttribute('data-closed');
}

// ---- Ido writes to her: shown under the box, and emailed to Hila and Noa ----
const form = byId('reply'), input = byId('message'), send = byId('send');
const sent = byId('sent'), content = byId('sent-content');
let visitor = '';
try { visitor = localStorage.getItem('lybi-ido-visitor') || ''; } catch { /* private mode */ }
if (!/^[A-Za-z0-9_-]{8,64}$/.test(visitor)) {
  visitor = 'v' + Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem('lybi-ido-visitor', visitor); } catch { /* private mode */ }
}
function refreshSend() { send.disabled = !input.value.trim(); }
input.addEventListener('input', () => {
  refreshSend();
  if (part === 1 && firstEnded && input.value.trim()) { typing = true; clearTimeout(wait); }
});
form.addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  const last = part === 1 && firstEnded; // this send starts video 2, and the box goes with it
  if (!last) { content.textContent = text; sent.hidden = false; }
  input.value = ''; refreshSend();
  fetch(API + '/api/voice/note', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ page: PAGE, visitorId: visitor, text }), keepalive: true,
  }).catch(() => {});
  if (last) secondVideo();
});
byId('clear').addEventListener('click', () => { sent.hidden = true; content.replaceChildren(); input.focus(); });
refreshSend();
