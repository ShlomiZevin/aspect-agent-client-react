'use strict';
/* Lybi for Ido — a birthday gift. This is Hila & Noa's sketch script (Lybi-Ido-Handoff.html), kept as
 * they wrote it. The one change is what their spec asks for in the live version: a message (typed, or
 * recorded) goes to Ido's conversation with Libi and her answer is shown under it. To a recorded
 * message she also answers aloud: the server transcribes it, and her answer arrives as pieces of
 * audio while she is still writing (libiVoice below plays them in order and lights her up).
 * On entry a big play sits over her portrait (#1089): pressed, Libi opens the conversation — the welcome
 * agent speaks first (POST /api/voice/opening), written and aloud; later visits replay that saved opening.
 * Any answer (typed or spoken) can be played again with the small play button: the server speaks
 * the SAVED answer by its id (POST /api/voice/speak), never text from the page.
 * With ?face=heygen (heygen.js) her face is live: HeyGen LiveAvatar lip-syncs the same answers, and her voice
 * comes through the face (the server sends 'face' events with each piece's length instead of the audio).
 * Server side: POST /api/voice/chat (SSE) — aspect-agent-server/voiceChannel/README.md. */

// Lybi's WhatsApp number, digits only, with the country code.
const LYBI_WHATSAPP = '972559880607';
const OPENING_MESSAGE = 'היי ליבי, אני לא יכול לחכות להמשיך איתך את השיחה';

// Lybi Staging's server; a local preview relays /api itself (same origin).
const API = new URLSearchParams(location.search).get('api') ||
  (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin : 'https://lybi-server-700084613835.me-west1.run.app');
const PAGE = 'ido';
// Which face: none (the photo), 'talk' (face.js: the photo talks) or 'heygen' (heygen.js: a live avatar).
const FACE = new URLSearchParams(location.search).get('face');
// The live face (heygen.js sets it; absent otherwise): wake / ready / unlock / interrupt / lost.
const face = () => (typeof window.libiFace === 'object' && window.libiFace) || null;

function whatsappURL(number) {
  const recipient = /^[1-9]\d{6,14}$/.test(number) ? number : '';
  return 'https://wa.me/' + recipient + '?text=' + encodeURIComponent(OPENING_MESSAGE);
}
const byId = id => document.getElementById(id);
const wa = byId('whatsapp');
wa.href = whatsappURL(LYBI_WHATSAPP);
if (new URL(wa.href).pathname !== '/') {
  byId('hint').textContent = 'הודעת הפתיחה כבר מוכנה. רק לחץ על ״שליחה״.';
}

// The portrait stays intact. Only the light filaments move.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = byId('filaments');
const pen = canvas.getContext('2d');
let W = 0, H = 0, frameId = 0, lastFrame = -100, time = 0, energy = 0;
let mode = 'text', speaking = 0;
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
    const target=mode==='recording' ? .65+speaking*.5 : libiVoice.level();
    energy+=(target-energy)*.13;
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

// ---- Libi's voice: her spoken answer arrives in pieces (mp3, in order) and plays back to back.
// While she speaks, her light reacts to her voice: the filaments (energy, above) and the glow
// behind her portrait (--voice in ido.css).
const stageEl=document.querySelector('.stage');
const libiVoice=(()=>{
  let ctx=null, analyser=null, samples=null, out=null, ends=0, chain=Promise.resolve(), sources=new Set(), gen=0, raf=0, lvl=0;
  let t0=-1; // when this playback's first piece started (audio clock)
  let open=false, pending=0; // open: more pieces of this answer may still come
  // The live face speaks it (heygen.js): only each piece's length arrives; her timeline in page seconds.
  let rt0=-1, rends=0, remoteAn=null, remoteSamples=null;
  const LAG=.45; // from our server to her lips
  const now=()=>performance.now()/1000;
  const remote=()=>rt0>=0&&(open||rends>now());
  function unlock(){
    try{
      // iPhone: play even with the ringer switch on silent (Safari 16.4+).
      if(navigator.audioSession)navigator.audioSession.type='playback';
      if(!ctx){
        ctx=new (window.AudioContext||window.webkitAudioContext)();
        analyser=ctx.createAnalyser();analyser.fftSize=512;
        samples=new Uint8Array(analyser.fftSize);
        out=ctx.createGain();out.connect(analyser);analyser.connect(ctx.destination);
      }
      if(ctx.state==='suspended')ctx.resume();
      // a silent tick, so the context counts as started by this click
      const s=ctx.createBufferSource();s.buffer=ctx.createBuffer(1,1,22050);s.connect(ctx.destination);s.start(0);
    }catch{ctx=null}
  }
  function bytes(b64){const bin=atob(b64), a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return a.buffer}
  function watch(){
    cancelAnimationFrame(raf);
    const step=()=>{
      if(!busy()){lvl=0;stageEl.style.setProperty('--voice','0');stageEl.classList.remove('speaking');refreshSend();return}
      const an=remote()?remoteAn:analyser, buf=remote()?remoteSamples:samples;
      let peak=0;
      if(an){an.getByteTimeDomainData(buf);for(let i=0;i<buf.length;i+=4)peak=Math.max(peak,Math.abs(buf[i]-128))}
      lvl+=(Math.min(1,peak/70)-lvl)*.35;
      stageEl.style.setProperty('--voice',lvl.toFixed(3));
      raf=requestAnimationFrame(step);
    };
    raf=requestAnimationFrame(step);
  }
  /** One piece of her answer (base64 mp3). Decoded one after another, played back to back. */
  function play(b64){
    if(!ctx)return;
    const g=gen;
    open=true;pending++;
    chain=chain.then(()=>new Promise(resolve=>{
      const done=()=>{if(g===gen)pending--;resolve()};
      if(g!==gen)return resolve();
      ctx.decodeAudioData(bytes(b64),buffer=>{
        if(g===gen){
          const src=ctx.createBufferSource();src.buffer=buffer;src.connect(out);
          const at=Math.max(ctx.currentTime+.05,ends);
          src.start(at);if(t0<0)t0=at;ends=at+buffer.duration;
          sources.add(src);src.onended=()=>{sources.delete(src)};
          if(!stageEl.classList.contains('speaking')){stageEl.classList.add('speaking');refreshSend();watch()}
        }
        done();
      },()=>done());
    }));
  }
  /** One piece the live face is saying (its length): her timeline grows, she lights up. */
  function queue(ms){
    const t=now();
    if(rends<t+.05)rends=t+(rt0<0?LAG:.05);
    if(rt0<0)rt0=rends;
    rends+=ms/1000;open=true;
    if(!stageEl.classList.contains('speaking')){stageEl.classList.add('speaking');refreshSend();watch()}
  }
  /** The live face's sound, for her light (heygen.js hands its analyser here). */
  function listen(node){remoteAn=node;remoteSamples=node?new Uint8Array(node.fftSize):null}
  /** The answer's stream ended: no more pieces will come. */
  function close(){open=false}
  function stop(){
    gen++;chain=Promise.resolve();ends=0;open=false;pending=0;t0=-1;rt0=-1;rends=0;
    sources.forEach(s=>{try{s.stop()}catch{}});sources.clear();
  }
  function busy(){return (!!ctx&&(sources.size>0||pending>0||(open&&ends>0)))||remote()}
  function level(){return busy()?.35+lvl*.9:0}
  /** Her audio graph once it exists (after the first click): the talking face (face.js) listens to it too. */
  function graph(){return ctx?{ctx,out}:null}
  /** This playback so far: seconds played, seconds received, and whether all of it has arrived. */
  function progress(){
    if(rt0>=0){const total=Math.max(0,rends-rt0);return {elapsed:Math.min(total,Math.max(0,now()-rt0)),total,complete:!open}}
    if(!ctx||t0<0)return null;
    const total=Math.max(0,ends-t0);
    return {elapsed:Math.min(total,Math.max(0,ctx.currentTime-t0)),total,complete:!open&&pending===0};
  }
  return {unlock,play,queue,listen,close,stop,busy,level,graph,progress};
})();

// The composer (as in the sketch).
const form=byId('reply'), input=byId('message'), mic=byId('mic');
const send=byId('send'), cancel=byId('cancel'), live=byId('live'), recorded=byId('recorded');
const player=recorded.querySelector('audio'), statusLine=byId('status');
const sent=byId('sent'), content=byId('sent-content');
const answer=byId('answer'), answerText=byId('answer-text'), playBtn=byId('play');
const voiceRow=byId('voice'), wave=byId('wave'), vtime=byId('vtime');
const meter=live.querySelector('.meter');
for(let i=0;i<42;i++)meter.append(document.createElement('i'));
let recorder=null, audioStream=null, audioCtx=null, tick=0, request=0;
let pendingUrl='', pendingBlob=null, sentUrl='';
let answering=false, turn=0, aborter=null;
// "Play this answer": the shown answer's saved id (the server speaks only a saved answer, by id).
let answerId=null, hushed=false, playing=null, speechOn=false;
function refreshSend(){
  send.disabled=answering || (mode!=='review' && (mode!=='text' || !input.value.trim()));
  // While Libi speaks, she is not interrupted: no new recording until she is done.
  mic.disabled=mode==='waiting'||mode==='finishing'||(mode==='text'&&libiVoice.busy());
  refreshPlay();
}
// "Listen to her answer" (like a voice message): shown once the answer is complete (its id is known).
// Before the first listen its length is an estimate from the text; once heard, the real length.
const BARS=34, lengths={};
let bars=[], waveFor=null, progressRaf=0;
function clock(sec){sec=Math.max(0,Math.round(sec));return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')}
function estimate(){return (forChat(answerText.textContent).replace(/https?:\/\/\S+/g,'').match(/\p{L}/gu)||[]).length/8.6}
function drawWave(){
  if(!wave||waveFor===answerId)return;
  waveFor=answerId;
  bars.forEach(b=>b.remove());bars=[];
  let seed=(answerId||1)*9301%233280;
  for(let i=0;i<BARS;i++){
    seed=(seed*9301+49297)%233280;
    const edge=Math.min(1,(i+1)/4,(BARS-i)/4);           // softer at both ends, like a voice note
    const b=document.createElement('i');b.style.height=Math.round((22+78*(seed/233280))*(.45+.55*edge))+'%';
    wave.insertBefore(b,wave.lastElementChild);bars.push(b);
  }
}
function showProgress(){
  const p=libiVoice.progress(), on=libiVoice.busy()||!!playing;
  if(p&&p.complete&&answerId)lengths[answerId]=p.total;
  const total=(answerId&&lengths[answerId])||(p&&p.complete?p.total:Math.max(estimate(),p?p.total:0));
  const done=on&&p?Math.min(1,p.elapsed/Math.max(total,.1)):0;
  const lit=Math.round(done*BARS);
  bars.forEach((b,i)=>b.classList.toggle('done',i<lit));
  if(wave)wave.style.setProperty('--at',(done*100).toFixed(2)+'%');
  if(vtime)vtime.textContent=on&&p?clock(p.elapsed):(answerId?clock(total):'');
  cancelAnimationFrame(progressRaf);
  if(on)progressRaf=requestAnimationFrame(showProgress);
}
function refreshPlay(){
  if(!playBtn)return;
  const on=libiVoice.busy()||!!playing;
  voiceRow.toggleAttribute('data-off',!speechOn||!answerId);
  voiceRow.classList.toggle('on',on);
  playBtn.title=on?'עצירת ההשמעה':'השמעת התשובה';
  playBtn.setAttribute('aria-label',playBtn.title);
  if(answerId)drawWave();
  showProgress();
}
function toMode(next) {
  mode=next;
  const busy = next==='waiting'||next==='finishing', listening = next==='recording';
  live.hidden = !listening;
  recorded.hidden = next!=='review';
  input.hidden = listening || next==='review';
  input.disabled=busy;
  mic.hidden=next==='review';
  mic.classList.toggle('active',listening);
  mic.title=listening?'עצירה והאזנה להקלטה':'הקלטת הודעה קולית';
  mic.setAttribute('aria-label',mic.title);
  cancel.hidden=!(listening || next==='review');
  send.hidden=listening;
  refreshSend();
  if(next==='text')statusLine.textContent='';
}
function discardAudio(){
  player.pause();
  player.removeAttribute('src');player.load();
  if(pendingUrl) URL.revokeObjectURL(pendingUrl);
  pendingUrl='';pendingBlob=null;
}
function releaseMic(){
  clearInterval(tick);
  if(audioStream) audioStream.getTracks().forEach(track=>track.stop());
  if(audioCtx)audioCtx.close().catch(()=>{});
  audioCtx=null;audioStream=null;recorder=null;speaking=0;
}
function resetRecording(){
  request++;
  if(recorder && recorder.state!=='inactive')recorder.stop();
  releaseMic();discardAudio();toMode('text');
}
function clearPreview(){
  const oldAudio=content.querySelector('audio');
  if(oldAudio)oldAudio.pause();
  if(sentUrl)URL.revokeObjectURL(sentUrl);
  sentUrl='';sent.hidden=true;content.replaceChildren();
  // and Libi's answer to it
  turn++;
  if(aborter)aborter.abort();
  stopPlaying();
  answerId=null;
  aborter=null;answering=false;
  answer.hidden=true;answerText.replaceChildren();
  refreshSend();
}
function showFailure(message){
  resetRecording();statusLine.textContent=message;
}
function finishRecording(){
  if(!recorder||recorder.state==='inactive')return;
  toMode('finishing');
  recorder.stop();
  releaseMic();
}
async function startRecording(){
  if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    statusLine.textContent='הקלטה אינה זמינה כאן. אפשר לכתוב הודעה או לפתוח את העמוד בדפדפן שתומך בהקלטה.';
    return;
  }
  const n=++request;
  toMode('waiting');
  statusLine.textContent='כדי לדבר עם ליבי, אפשר גישה למיקרופון.';
  try {
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    if(n!==request){stream.getTracks().forEach(track=>track.stop());return}
    audioStream=stream;
    const r=new MediaRecorder(stream), chunks=[];
    recorder=r;
    r.ondataavailable=e=>{if(e.data.size && n===request)chunks.push(e.data)};
    r.onerror=()=>{if(n===request)showFailure('ההקלטה נקטעה. אפשר לנסות שוב או לכתוב הודעה.')};
    r.onstop=()=>{
      if(n!==request)return;
      releaseMic();
      if(!chunks.length){showFailure('לא התקבלה הקלטה. נסה שוב.');return}
      pendingBlob=new Blob(chunks,{type:r.mimeType||chunks[0].type});
      pendingUrl=URL.createObjectURL(pendingBlob);
      player.src=pendingUrl;
      toMode('review');
      statusLine.textContent='אפשר להאזין להקלטה לפני השליחה.';
    };
    const oldAudio=content.querySelector('audio');
    if(oldAudio)oldAudio.pause();
    let analyser, samples;
    try{
      audioCtx=new AudioContext();
      const analyserNode=audioCtx.createAnalyser();
      analyserNode.fftSize=512;
      audioCtx.createMediaStreamSource(stream).connect(analyserNode);
      samples=new Uint8Array(analyserNode.fftSize);
      analyser=analyserNode;
    }catch{/* MediaRecorder does not depend on the level meter. */}
    r.start();toMode('recording');
    statusLine.textContent='לחץ על עצירה לסיום ההקלטה.';
    const start=performance.now();
    byId('duration').textContent='0:00';
    tick=setInterval(()=>{
      const seconds=Math.floor((performance.now()-start)/1000);
      byId('duration').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
      if(seconds>=60){finishRecording();return}
      if(!analyser || reducedMotion.matches)return;
      analyser.getByteTimeDomainData(samples);
      let level=0;
      Array.from(meter.children).forEach((bar,i)=>{
        let peak=0;
        for(let z=i*12;z<i*12+12;z++)peak=Math.max(peak,Math.abs(samples[z]-128));
        level+=peak;
        bar.style.height=(3+Math.min(30,peak*.78))+'px';
      });
      speaking=Math.min(1,level/900);
    },75);
  } catch(e) {
    if(n!==request)return;
    showFailure(e.name==='NotAllowedError' ?
      'אין גישה למיקרופון. אפשר לאשר גישה בהגדרות הדפדפן או לכתוב הודעה.' :
      'לא ניתן להפעיל את המיקרופון כרגע. אפשר לכתוב הודעה במקום.');
  }
}
input.addEventListener('input',()=>toMode('text'));
// About to write to her: have her face ready for the answer (it may have gone back to the photo while he read).
input.addEventListener('focus',()=>{if(face())face().wake()});
// Once he writes or records himself, the big play's moment has passed: it goes (it would replace his exchange).
const skipOpening=()=>{const s=byId('start');if(s&&!s.hidden)s.hidden=true};
mic.addEventListener('click',()=>{
  skipOpening();
  if(mode==='recording')finishRecording();
  else if(mode==='text'){if(face())face().wake();startRecording()}
});
cancel.addEventListener('click',()=>{resetRecording();mic.focus()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mode!=='text')resetRecording()});
byId('clear').addEventListener('click',()=>{clearPreview();input.focus()});
wa.addEventListener('click',()=>{if(['waiting','recording'].includes(mode))resetRecording()});
form.addEventListener('submit',event=>{
  event.preventDefault();
  if(send.disabled)return;
  skipOpening();
  clearPreview();
  let message;
  if(mode==='review' && pendingUrl){
    const blob=pendingBlob;
    const audio=document.createElement('audio');
    audio.controls=true;audio.setAttribute('aria-label','ההודעה הקולית שלך');
    audio.src=sentUrl=pendingUrl;pendingUrl='';
    content.append(audio);discardAudio();
    libiVoice.unlock(); // inside the click: browsers let sound start only from a gesture
    if(face())face().unlock();
    message={audio:blob};
  }else{
    const text=input.value.trim();
    content.textContent=text;input.value='';
    message={text};
  }
  sent.hidden=false;
  toMode('text');
  answerTo(message);
  byId('clear').focus({preventScroll:true});
});
addEventListener('pagehide',()=>{resetRecording();clearPreview()});
toMode('text');

// ---- Live version: send to Ido's conversation with Libi and show her answer ----
let visitor='';
try{visitor=localStorage.getItem('lybi-ido-visitor')||''}catch{/* private mode */}
if(!/^[A-Za-z0-9_-]{8,64}$/.test(visitor)){
  visitor='v'+Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('');
  try{localStorage.setItem('lybi-ido-visitor',visitor)}catch{/* private mode */}
}
// The agent writes stage directions for its voice ("[בחיוך, טון חם]") at the start of a line.
// They belong to speech, not to text: drop them from what is shown here (display only).
function forChat(t){
  return String(t||'')
    .replace(/^[ \t]*(?:\[[^\]\n]*\][ \t]*)+/gm,'')   // [..] at the start of a line (or a line of only [..])
    .replace(/(^|\n)[ \t]*\[[^\]\n]*$/,'$1')         // still streaming: an unclosed [.. at a line start
    .replace(/\n{3,}/g,'\n\n')
    .trim();
}
function typing(){
  const t=document.createElement('span');t.className='typing';t.setAttribute('aria-label','ליבי כותבת');
  for(let i=0;i<3;i++)t.append(document.createElement('i'));
  return t;
}
// A typed message goes as JSON; a recorded one as the recording itself: the server transcribes it,
// answers in writing as for typed text, and also SPEAKS the answer (audio events, in order).
async function chatRequest(message,signal){
  // The big play: the agent opens the conversation (the first time it speaks first; later, its saved opening again).
  // The face was started with the page; a cold server can take ~10 s to start one, so the opening waits for it
  // (an opening sent without it is spoken by the page while the face stands still).
  if(message.opening){
    const ticket=face()?await face().ready(20000):null;
    return fetch(API+'/api/voice/opening',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({page:PAGE,visitorId:visitor,...(ticket?{face:ticket}:{})}),signal
    });
  }
  if(message.audio){
    const blob=message.audio;
    const ext=/mp4|m4a/.test(blob.type)?'m4a':/ogg/.test(blob.type)?'ogg':'webm';
    const fd=new FormData();
    fd.append('page',PAGE);fd.append('visitorId',visitor);fd.append('audio',blob,'ido-voice.'+ext);
    // With a live face, her spoken answer goes to the face (its ticket); no face → the audio comes here.
    const ticket=face()?await face().ready(12000):null;
    if(ticket)fd.append('face',ticket);
    return fetch(API+'/api/voice/chat',{method:'POST',body:fd,signal});
  }
  return fetch(API+'/api/voice/chat',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({page:PAGE,visitorId:visitor,text:message.text}),signal
  });
}
const LIMIT_NOTE='להיום נגמרו התשובות הקוליות. ליבי ממשיכה לענות בכתב.';
// Reads an SSE response, one event at a time.
async function readEvents(res,onEvent){
  const reader=res.body.getReader(), dec=new TextDecoder();
  let buf='';
  for(;;){
    const step=await reader.read();if(step.done)break;
    buf+=dec.decode(step.value,{stream:true});
    let cut;
    while((cut=buf.indexOf('\n\n'))!==-1){
      const line=buf.slice(0,cut).trim();buf=buf.slice(cut+2);
      if(!line.startsWith('data:'))continue;
      let ev;try{ev=JSON.parse(line.slice(5))}catch{continue}
      onEvent(ev);
    }
  }
}
// Silences her: the answer being spoken (its pieces still to come too, until the next message) and any replay.
function stopPlaying(){
  hushed=true;
  if(face()&&libiVoice.busy())face().interrupt();
  if(playing){playing.abort();playing=null}
  libiVoice.stop();
  refreshSend();
}
// "Play this answer": the server speaks the saved answer by its id, in her voice.
async function playAnswer(){
  if(!answerId)return;
  const ctrl=new AbortController(), id=answerId;
  stopPlaying(); // also keeps the rest of a spoken answer still streaming silent
  playing=ctrl;
  libiVoice.unlock(); // inside the click: browsers let sound start only from a gesture
  if(face()){face().wake();face().unlock()}
  refreshSend();
  let got=0;
  try{
    const ticket=face()?await face().ready(12000):null;
    if(playing!==ctrl)return;
    const res=await fetch(API+'/api/voice/speak',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({page:PAGE,visitorId:visitor,messageId:id,...(ticket?{face:ticket}:{})}),signal:ctrl.signal
    });
    if(res.status===429){statusLine.textContent=LIMIT_NOTE;return}
    if(!res.ok||!res.body)throw new Error('status '+res.status);
    await readEvents(res,ev=>{
      if(playing!==ctrl)return;
      if(ev.type==='audio'){got++;libiVoice.play(ev.data)}
      else if(ev.type==='face'){if(ev.lost){if(face())face().lost()}else{got++;libiVoice.queue(ev.ms)}}
      else if(ev.type==='speech'){if(ev.face===false&&face())face().lost()}
      else if(ev.type==='error')throw new Error(ev.message||'error');
    });
    if(!got)throw new Error('silent');
  }catch(e){
    if(e.name!=='AbortError'&&playing===ctrl)statusLine.textContent='לא הצלחתי להשמיע את התשובה כרגע. אפשר לנסות שוב.';
  }finally{
    if(playing===ctrl){playing=null;libiVoice.close();refreshSend()}
  }
}
if(playBtn)playBtn.addEventListener('click',()=>{
  if(libiVoice.busy()||playing)stopPlaying();
  else playAnswer();
});
// The big play on entry (#1089): pressed, Libi opens the conversation, written and aloud (through her live
// face on ?face=heygen). Shown once the page's chat answers; it goes away when pressed, and comes back only
// if the opening could not be had (so he can try again).
const startBtn=byId('start');
async function startOpening(){
  if(!startBtn||startBtn.hidden)return;
  startBtn.hidden=true;
  libiVoice.unlock(); // inside the click: browsers let sound start only from a gesture
  if(face()){face().wake();face().unlock()}
  clearPreview();
  statusLine.textContent='';
  await answerTo({opening:true});
  if(!answerId&&!answering)startBtn.hidden=false;
}
if(startBtn)startBtn.addEventListener('click',startOpening);
// Is there a chat and a voice on this page? (no voice → no small play button; no chat → no big play)
fetch(API+'/api/voice/pages/'+PAGE).then(r=>r.ok?r.json():{}).then(j=>{
  speechOn=!!(j&&j.speech);refreshPlay();
  if(startBtn&&j&&j.chat){startBtn.setAttribute('aria-label',startBtn.textContent.trim());startBtn.hidden=false}
}).catch(()=>{});

async function answerTo(message){
  const n=++turn, ctrl=new AbortController();
  aborter=ctrl;answering=true;hushed=false;answerId=null;refreshSend();
  answer.hidden=false;answerText.replaceChildren(typing());
  stageEl.classList.add('waiting'); // her light breathes until she speaks (a first answer can take a while)
  let got='';
  try{
    const res=await chatRequest(message,ctrl.signal);
    if(!res.ok||!res.body)throw new Error('status '+res.status);
    const reader=res.body.getReader(), dec=new TextDecoder();
    let buf='';
    for(;;){
      const step=await reader.read();if(step.done)break;
      buf+=dec.decode(step.value,{stream:true});
      let cut;
      while((cut=buf.indexOf('\n\n'))!==-1){
        const line=buf.slice(0,cut).trim();buf=buf.slice(cut+2);
        if(!line.startsWith('data:'))continue;
        let ev;try{ev=JSON.parse(line.slice(5))}catch{continue}
        if(n!==turn)continue;
        if(ev.type==='error'){const e=new Error(ev.message||'error');e.voice=ev.code==='not_heard';throw e}
        if(ev.type==='audio'){if(!hushed)libiVoice.play(ev.data);continue}
        if(ev.type==='face'){if(ev.lost){if(face())face().lost()}else if(!hushed)libiVoice.queue(ev.ms);continue}
        if(ev.type==='saved'){answerId=ev.messageId||null;refreshPlay();continue}
        if(ev.type==='speech'){if(ev.reason==='limit')statusLine.textContent=LIMIT_NOTE;if(ev.face===false&&face())face().lost();continue}
        if(ev.type!=='text')continue;
        got+=ev.text;
        const shown=forChat(got);
        if(shown)answerText.textContent=shown; // until then: only a stage direction, keep the dots
      }
    }
    if(!forChat(got))throw new Error('empty');
  }catch(e){
    if(n!==turn||e.name==='AbortError')return;
    answer.hidden=true;answerText.replaceChildren();
    statusLine.textContent=e.voice?
      'לא הצלחתי להבין את ההקלטה. אפשר לנסות שוב או לכתוב הודעה.':
      'משהו השתבש. אפשר לנסות שוב או לעבור לוואטסאפ.';
  }finally{
    if(n===turn){libiVoice.close();answering=false;aborter=null;stageEl.classList.remove('waiting');refreshSend()}
  }
}

// The talking face (?face=talk): the same page, only the portrait talks. The live face (?face=heygen): HeyGen
// LiveAvatar says her answers. Neither is loaded otherwise.
if(FACE==='talk'||FACE==='heygen'){
  const f=document.createElement('script');f.src='/lybi-site/ido/'+(FACE==='talk'?'face.js':'heygen.js');document.body.append(f);
}
