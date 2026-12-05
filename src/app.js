import { ROUTINES, byId } from './exercises.js';
import { SKELETON, toPoints, MIN_VIS } from './geometry.js';
import { RepTracker } from './tracker.js';
import { createCameraSource, createSimSource } from './sources.js';
import { simPose, simProgress, simBounds } from './sim.js';
import { exerciseFeedback } from './feedback.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SIM = params.has('sim');
const SPEED = Number(params.get('speed')) || 1;
const clock = () => (performance.now() / 1000) * SPEED;

const REST_SECS = 20;
const SETUP_SECS = 1.5;
const HISTORY_KEY = 'myphysio.sessions';
const PRAISE = ['Good.', 'Nice and controlled.', 'That\'s it.', 'Well done.'];

const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: history is optional */ } },
};

// ───────────── Voice ─────────────
const voice = {
  lastSaid: {},
  /** iOS only lets a page speak after a speech call made directly inside a tap. */
  unlock() {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    speechSynthesis.speak(u);
  },
  say(text, { priority = false, throttle = 0 } = {}) {
    if (!$('voiceToggle').checked || !('speechSynthesis' in window)) return;
    const now = performance.now();
    if (throttle && now - (this.lastSaid[text] ?? -1e9) < throttle * 1000) return;
    if (priority) speechSynthesis.cancel();
    else if (speechSynthesis.speaking) return;
    this.lastSaid[text] = now;
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    speechSynthesis.speak(u);
  },
};
$('voiceToggle').checked = store.get('myphysio.voice', true);
$('voiceToggle').addEventListener('change', (e) => {
  store.set('myphysio.voice', e.target.checked);
  if (!e.target.checked && 'speechSynthesis' in window) speechSynthesis.cancel();
});

// Live corrections off = stay quiet about form during the set and save it for the debrief.
$('liveToggle').checked = store.get('myphysio.live', true);
$('liveToggle').addEventListener('change', (e) => store.set('myphysio.live', e.target.checked));
const live = () => $('liveToggle').checked;

// ───────────── Views ─────────────
function show(view) {
  for (const id of ['home', 'session', 'summary']) $(id).hidden = id !== view;
}
function showBox(name) {
  for (const id of ['setupBox', 'activeBox', 'restBox', 'painBox']) $(id).hidden = id !== name;
}

function renderHome() {
  $('simBadge').hidden = !SIM;
  $('routines').innerHTML = '';
  for (const r of ROUTINES) {
    const card = document.createElement('button');
    card.className = 'card';
    card.dataset.routine = r.id;
    card.innerHTML = `<h3>${r.name}</h3><p>${r.blurb}</p><ul>${r.exercises.map((id) => `<li>${byId[id].name}</li>`).join('')}</ul>`;
    card.addEventListener('click', () => startSession(r));
    $('routines').append(card);
  }
  const history = store.get(HISTORY_KEY, []);
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  $('installTip').hidden = !isIOS || installed;
  $('historyBox').hidden = !history.length;
  $('history').innerHTML = history.slice(0, 6).map((h) =>
    `<li><b>${new Date(h.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</b>` +
    `<span>${h.routine}</span><span>${h.reps} of ${h.target} reps</span>${h.stopped ? '<span>stopped early</span>' : ''}</li>`).join('');
  show('home');
}

// ───────────── Session ─────────────
let S = null; // live session state

// Keep the screen on while exercising: nobody is touching the device.
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on) wakeLock = await navigator.wakeLock?.request('screen');
    else { await wakeLock?.release(); wakeLock = null; }
  } catch { /* unsupported or denied: the session still works */ }
}
document.addEventListener('visibilitychange', () => { if (S && document.visibilityState === 'visible') keepAwake(true); });

async function startSession(routine) {
  voice.unlock();
  keepAwake(true);
  S = {
    routine, idx: -1, set: 0, stage: 'loading', source: null, tracker: null, timer: null,
    records: routine.exercises.map((id) => ({ ex: byId[id], reps: [], missed: { range: 0, hold: 0 }, pain: null, skipped: false })),
    landmarks: [], pts: [], seenSince: null, restUntil: 0, faults: [],
  };
  show('session');
  showBox('setupBox');
  $('exName').textContent = routine.name;
  $('exMeta').textContent = '';
  $('routineProgress').textContent = '';
  $('exCamera').textContent = '';
  $('exHow').innerHTML = '';
  $('setupStatus').textContent = '';
  $('holdRing').hidden = true;
  stageMsg(SIM ? 'Starting simulation…' : 'Starting camera and loading the pose model…');
  const mine = S;
  try {
    const source = SIM ? createSimSource({ fault: params.get('fault') }) : await createCameraSource($('video'));
    if (S !== mine) { source.stop(); return; } // session was ended while loading
    S.source = source;
  } catch (err) {
    if (S === mine) stageMsg(cameraError(err), true);
    return;
  }
  $('stage').classList.toggle('mirror', S.source.kind === 'camera');
  stageMsg(null);
  beginExercise(0);
  S.timer = setInterval(tick, 33);
}

function cameraError(err) {
  const why = err?.name === 'NotAllowedError'
    ? 'Camera access was blocked. Allow the camera for this site in your browser\'s site settings, then reload.'
    : err?.name === 'NotFoundError'
      ? 'No camera was found on this device.'
      : `Could not start: ${err?.message ?? err}`;
  return `${why}<br><br><a href="?sim=1">Try the demo with a simulated patient instead</a>`;
}

function stageMsg(html, isError = false) {
  const el = $('stageMsg');
  el.hidden = !html;
  el.classList.toggle('error', isError);
  el.innerHTML = html ?? '';
}

function beginExercise(idx) {
  if (idx >= S.records.length) return finish();
  S.idx = idx;
  S.set = 0;
  S.stage = 'setup';
  S.seenSince = null;
  S.tracker = null;
  const { ex } = S.records[idx];
  $('routineProgress').textContent = `${S.routine.name} · exercise ${idx + 1} of ${S.records.length}`;
  $('exName').textContent = ex.name;
  $('exMeta').textContent = `${ex.sets} × ${ex.reps} reps${ex.hold ? ` · hold ${ex.hold} s` : ''}${ex.alternating ? ' · alternate sides' : ''}`;
  $('exCamera').textContent = ex.camera;
  $('exHow').innerHTML = ex.how.map((s) => `<li>${s}</li>`).join('');
  $('setupStatus').textContent = 'Get into position. I\'ll start when I can see you.';
  $('holdRing').hidden = true;
  showBox('setupBox');
  voice.say(`${ex.name}. ${ex.camera}`, { priority: true });
}

function beginSet() {
  const { ex } = S.records[S.idx];
  S.tracker = new RepTracker(ex);
  S.stage = 'active';
  S.faults = [];
  $('repCount').textContent = '0';
  $('repTarget').textContent = ex.reps;
  setCue(`Set ${S.set + 1} of ${ex.sets}. Begin when you're ready.`);
  showBox('activeBox');
  voice.say(S.set === 0 ? 'I can see you. Begin.' : 'Begin.', { priority: true });
}

function endSet() {
  const { ex } = S.records[S.idx];
  S.set += 1;
  $('holdRing').hidden = true;
  if (S.set < ex.sets) {
    S.stage = 'rest';
    S.restUntil = clock() + REST_SECS;
    $('restTitle').textContent = `Set ${S.set} of ${ex.sets} done. Rest.`;
    showBox('restBox');
    voice.say('Set done. Rest.', { priority: true });
  } else {
    S.stage = 'pain';
    $('feedback').hidden = true;
    $('feedbackBtn').setAttribute('aria-expanded', 'false');
    showBox('painBox');
    voice.say('Done. How did that feel?', { priority: true });
  }
}

function setCue(text, bad = false) {
  $('cue').textContent = text;
  $('cue').classList.toggle('bad', bad);
}

function handle(snap) {
  const rec = S.records[S.idx];
  const { ex } = rec;
  for (const e of snap.events) {
    if (e.type === 'lost') {
      setCue('I can\'t see you. Step back so your whole body is in frame.', true);
      voice.say('I can\'t see you. Check the camera can see your whole body.', { throttle: 8 });
    } else if (e.type === 'found') {
      setCue('Got you. Carry on.');
    } else if (e.type === 'peak' && e.hold > 0) {
      setCue('Hold…');
      voice.say('Hold', { priority: true });
    } else if (e.type === 'held') {
      setCue('And relax.');
      voice.say('Relax', { priority: true });
    } else if (e.type === 'fault') {
      if (!live()) continue; // still recorded on the rep for the debrief
      setCue(e.cue, true);
      voice.say(e.cue, { throttle: 5 });
    } else if (e.type === 'short') {
      rec.missed[e.reason] += 1;
      if (!live()) continue;
      const text = e.reason === 'hold' ? `Hold it for the full ${ex.hold} seconds.` : ex.cueShort;
      setCue(text, true);
      voice.say(text, { throttle: 4 });
    } else if (e.type === 'rep') {
      rec.reps.push(S.tracker.log.at(-1));
      $('repCount').textContent = e.count;
      const extra = e.fast && live() ? 'Slower. Control the way back.' : e.unbalanced ? 'Now the other side.' : '';
      setCue(extra || PRAISE[e.count % PRAISE.length], !!extra);
      voice.say(`${e.count}${extra ? `. ${extra}` : ''}`, { priority: true });
      if (e.count >= ex.reps) return endSet();
    }
  }
  S.faults = snap.faults;
  $('barFill').style.width = `${Math.round(snap.progress * 100)}%`;
  $('barFill').classList.toggle('bad', snap.faults.length > 0);
  $('rangeText').textContent = snap.value == null ? '' : `Now ${Math.round(snap.value)}° · target ${ex.peak}°`;
  const holding = snap.phase === 'hold' && ex.hold > 0;
  $('holdRing').hidden = !holding;
  if (holding) $('holdRing').textContent = Math.ceil(snap.holdLeft);
}

function smooth(next, prev) {
  if (!next.length) return [];
  if (prev.length !== next.length) return next;
  const a = 0.6;
  return next.map((n, i) => ({ x: prev[i].x + a * (n.x - prev[i].x), y: prev[i].y + a * (n.y - prev[i].y), v: n.v }));
}

function tick() {
  if (!S?.source) return;
  const t = clock();
  const { ex } = S.records[S.idx];
  const lm = S.source.read(ex.id, t);
  const aspect = S.source.aspect();
  if (lm) {
    S.landmarks = smooth(lm, S.landmarks);
    S.pts = toPoints(S.landmarks, aspect);
  }
  $('stage').style.setProperty('--ratio', aspect);
  draw();
  drawDemo(ex);

  if (S.stage === 'setup') {
    const ok = S.pts.length > 0 && ex.visible(S.pts);
    if (!ok) {
      S.seenSince = null;
      $('setupStatus').textContent = S.pts.length ? 'I can see you, but not all the joints I need. Adjust the camera or your position.' : 'Get into position. I\'ll start when I can see you.';
    } else {
      S.seenSince ??= t;
      $('setupStatus').textContent = 'I can see you. Starting…';
      if (t - S.seenSince >= SETUP_SECS) beginSet();
    }
  } else if (S.stage === 'active') {
    handle(S.tracker.update(S.pts, t));
  } else if (S.stage === 'rest') {
    const left = S.restUntil - t;
    $('restSecs').textContent = Math.max(0, Math.ceil(left));
    if (left <= 0) beginSet();
  }
}

function draw() {
  const canvas = $('overlay');
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const lm = S.landmarks;
  if (!lm.length) return;
  const css = getComputedStyle(document.documentElement);
  const colour = css.getPropertyValue(S.stage === 'active' && S.faults.length ? '--warn' : '--accent').trim();
  ctx.lineWidth = Math.max(3, w / 220);
  ctx.lineCap = 'round';
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  for (const [a, b] of SKELETON) {
    if (lm[a].v < MIN_VIS || lm[b].v < MIN_VIS) continue;
    ctx.beginPath();
    ctx.moveTo(lm[a].x * w, lm[a].y * h);
    ctx.lineTo(lm[b].x * w, lm[b].y * h);
    ctx.stroke();
  }
  for (const i of new Set(SKELETON.flat())) {
    if (lm[i].v < MIN_VIS) continue;
    ctx.beginPath();
    ctx.arc(lm[i].x * w, lm[i].y * h, ctx.lineWidth * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ───────────── Demonstration figure ─────────────
// The same scripted stick figure the tests use, looping at real tempo in a corner of the stage.
let demoOn = store.get('myphysio.demo', true);
const DEMO_BONES = SKELETON.filter(([a, b]) => !(a === 7 && b === 8));

function syncDemoBtn() { $('demoBtn').textContent = demoOn ? 'Hide demo' : 'Show demo'; }
syncDemoBtn();
$('demoBtn').addEventListener('click', () => { demoOn = !demoOn; store.set('myphysio.demo', demoOn); syncDemoBtn(); });

function drawDemo(ex) {
  const visible = demoOn && (S.stage === 'setup' || S.stage === 'active');
  $('demo').hidden = !visible;
  if (!visible) return;
  const t = performance.now() / 1000;
  const { phase, holdLeft } = simProgress(ex, t);
  const P = simPose(ex.id, t);

  $('demoCap').textContent = phase === 'rest' ? ex.how[0]
    : phase === 'out' || !ex.hold ? (phase === 'back' ? ex.how[2] : ex.how[1])
      : phase === 'hold' && holdLeft > 0 ? `Hold… ${Math.ceil(holdLeft)}` : ex.how[2];

  const canvas = $('demoCanvas');
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = 'round';

  // Frame the whole movement: scale to fit, centre it, and stand it on a floor line.
  const b = simBounds(ex.id);
  const pad = 0.07; // room for the head circle and line caps, in sim units
  const k = Math.min(w / (b.maxX - b.minX + 2 * pad), (h - 6) / (b.maxY - b.minY + 2 * pad));
  const floorY = h - 5;
  ctx.strokeStyle = '#3a4a44';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(w, floorY); ctx.stroke();
  ctx.translate(w / 2 - ((b.minX + b.maxX) / 2) * k, floorY - (b.maxY + 0.025) * k);

  ctx.strokeStyle = ctx.fillStyle = '#eaf2ee';
  ctx.lineWidth = Math.max(3, w / 55);
  // Far-side limbs first and dimmer, so the limb nearest the camera reads clearly.
  for (const far of [true, false]) {
    ctx.globalAlpha = far ? 0.4 : 1;
    for (const [a, b] of DEMO_BONES) {
      if (!P[a].v || !P[b].v || (Math.min(P[a].v, P[b].v) < 0.9) !== far) continue;
      ctx.beginPath(); ctx.moveTo(P[a].x * k, P[a].y * k); ctx.lineTo(P[b].x * k, P[b].y * k); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  const head = { x: (P[7].x + P[8].x) / 2, y: (P[7].y + P[8].y) / 2 };
  ctx.beginPath(); ctx.arc(head.x * k, head.y * k, 0.05 * k, 0, Math.PI * 2); ctx.fill();
}

function stopSession() {
  if (!S) return;
  clearInterval(S.timer);
  S.source?.stop();
  keepAwake(false);
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

function finish(reason = null) {
  stopSession();
  $('demo').hidden = true;
  const records = S.records;
  const reps = records.reduce((n, r) => n + r.reps.length, 0);
  const target = records.reduce((n, r) => n + r.ex.reps * r.ex.sets, 0);
  const routine = S.routine.name;
  S = null;
  if (reps > 0 && !SIM) { // simulated runs are demos, not your history
    store.set(HISTORY_KEY, [{ date: new Date().toISOString(), routine, reps, target, stopped: reason }, ...store.get(HISTORY_KEY, [])].slice(0, 30));
  }

  $('sumTitle').textContent = reason === 'pain' ? 'Session stopped' : `${routine}: ${reps} of ${target} good reps`;
  $('sumNotice').hidden = reason !== 'pain';
  $('sumNotice').textContent = 'You reported sharp or worsening pain, so I stopped the session. Rest, and have it checked by a physiotherapist or doctor before trying that exercise again.';
  $('sumRows').innerHTML = records.map((r) => {
    const { ex } = r;
    const peaks = r.reps.map((x) => x.peak).sort((a, b) => a - b);
    const typical = peaks.length ? `${peaks[Math.floor(peaks.length / 2)]}° <small>(target ${ex.peak}°)</small>` : '–';
    const attempted = r.reps.length + r.missed.range + r.missed.hold > 0;
    const fb = exerciseFeedback(ex, r);
    const noteText = !attempted ? (r.skipped ? 'Skipped' : 'Not reached')
      : fb.improve.length ? `<ul>${fb.improve.map((x) => `<li>${x}</li>`).join('')}</ul>` : 'Clean';
    const felt = { none: 'No pain', mild: 'Mild ache', sharp: 'Sharp / worsening' }[r.pain] ?? '–';
    return `<tr><td>${ex.name}</td><td>${r.reps.length} / ${ex.reps * ex.sets}</td><td>${typical}</td><td>${noteText}</td><td>${felt}</td></tr>`;
  }).join('');
  show('summary');
}

// ───────────── Controls ─────────────
$('restSkip').addEventListener('click', () => { if (S?.stage === 'rest') beginSet(); });
$('skipBtn').addEventListener('click', () => {
  if (!S?.source) return;
  S.records[S.idx].skipped = true;
  beginExercise(S.idx + 1);
});
$('endBtn').addEventListener('click', () => {
  if (!S) return;
  if (S.source) finish('ended');
  else { stopSession(); S = null; renderHome(); }
});
for (const btn of document.querySelectorAll('[data-pain]')) {
  btn.addEventListener('click', () => {
    if (S?.stage !== 'pain') return;
    S.records[S.idx].pain = btn.dataset.pain;
    if (btn.dataset.pain === 'sharp') finish('pain');
    else beginExercise(S.idx + 1);
  });
}
$('feedbackBtn').addEventListener('click', () => {
  if (S?.stage !== 'pain') return;
  const box = $('feedback');
  const opening = box.hidden;
  $('feedbackBtn').setAttribute('aria-expanded', String(opening));
  box.hidden = !opening;
  if (!opening) { if ('speechSynthesis' in window) speechSynthesis.cancel(); return; }
  const fb = exerciseFeedback(S.records[S.idx].ex, S.records[S.idx]);
  const list = (cls, title, items) => (items.length ? `<h4>${title}</h4><ul class="${cls}">${items.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
  box.innerHTML = `<div class="verdict">${fb.verdict}</div><div>${fb.count}</div>`
    + list('work', 'Work on', fb.improve) + list('well', 'Went well', fb.good)
    + '<p class="caveat">Based only on what the camera could see from this angle.</p>';
  voice.say(fb.speech, { priority: true });
});
$('homeBtn').addEventListener('click', renderHome);
window.addEventListener('pagehide', stopSession);

// Offline support once hosted. Skipped on localhost so development never serves stale files (?sw=1 forces it).
if ('serviceWorker' in navigator && (params.has('sw') || !['localhost', '127.0.0.1'].includes(location.hostname))) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

renderHome();
