// A stick-figure "patient" that performs each exercise. Used by the unit tests
// and by the app's ?sim=1 demo mode, so the whole pipeline can be exercised
// without a camera. Output is in the same space as toPoints() (x scaled by aspect).

import { SIDES, LM } from './geometry.js';
import { byId } from './exercises.js';

export const SIM_ASPECT = 4 / 3;
const CX = SIM_ASPECT / 2;

const u = (deg) => ({ x: Math.cos((deg * Math.PI) / 180), y: -Math.sin((deg * Math.PI) / 180) }); // 90 = up
const add = (p, d, l) => ({ x: p.x + d.x * l, y: p.y + d.y * l });
const mod = (d) => ((d % 360) + 360) % 360;
const blank = () => Array.from({ length: 33 }, () => ({ x: 0, y: 0, v: 0 }));
const TRUNK = 0.26, UPPER = 0.15, FORE = 0.14, THIGH = 0.22, SHIN = 0.22;

/**
 * Side-on figure. `trunk` is the direction hip->shoulder (90 = upright, 180 = lying
 * head-left, 0 = on all fours facing right). Per-side joint angles:
 * A shoulder (hip-shoulder-elbow), E elbow, H hip (shoulder-hip-knee), K knee.
 */
function sagittal({ trunk = 90, limbs = {}, nearSide = 'left', anchor = 'an', at }) {
  const hip = { x: 0, y: 0 };
  const sh = add(hip, u(trunk), TRUNK);
  const fig = {};
  for (const side of ['left', 'right']) {
    const { A = 5, E = 180, H = 180, K = 180 } = limbs[side] ?? limbs.both ?? {};
    const armDir = trunk + 180 + A;
    const el = add(sh, u(armDir), UPPER);
    const thighDir = trunk - H;
    const kn = add(hip, u(thighDir), THIGH);
    fig[side] = {
      sh, hip, el, kn,
      wr: add(el, u(armDir + (180 - E)), FORE),
      an: add(kn, u(thighDir + 180 + K), SHIN),
      ear: add(sh, u(trunk), 0.11),
    };
  }
  const nose = add(add(sh, u(trunk), 0.1), u(trunk - 90), 0.05);
  const ref = fig[nearSide][anchor];
  const dx = at.x - ref.x, dy = at.y - ref.y;
  const P = blank();
  for (const side of ['left', 'right']) {
    const far = side !== nearSide;
    for (const [k, i] of Object.entries(SIDES[side])) {
      const j = fig[side][k];
      P[i] = { x: j.x + dx + (far ? 0.012 : 0), y: j.y + dy - (far ? 0.008 : 0), v: far ? 0.7 : 0.95 };
    }
  }
  P[LM.NOSE] = { x: nose.x + dx, y: nose.y + dy, v: 0.95 };
  return P;
}

/** Front-on standing figure. Positive tilts go towards the person's left (+x in an unmirrored image). */
function frontal({ trunkTilt = 0, headTilt = 0, shoulderTilt = 0, L = {}, R = {} }) {
  const P = blank();
  const set = (i, p) => { P[i] = { x: p.x, y: p.y, v: 0.95 }; };
  const midHip = { x: CX, y: 0.5 };
  const up = u(90 - trunkTilt);
  const midSh = add(midHip, up, TRUNK);
  const shAxis = u(-(trunkTilt + shoulderTilt));
  const arm = (shoulder, sign, { abd = 5, E = 180 }) => {
    const dir = 270 - trunkTilt + sign * abd;
    const el = add(shoulder, u(dir), UPPER);
    return [el, add(el, u(dir + sign * (180 - E)), FORE)];
  };
  const lSh = add(midSh, shAxis, 0.11), rSh = add(midSh, shAxis, -0.11);
  const [lEl, lWr] = arm(lSh, 1, L), [rEl, rWr] = arm(rSh, -1, R);
  set(LM.L_SHOULDER, lSh); set(LM.R_SHOULDER, rSh);
  set(LM.L_ELBOW, lEl); set(LM.R_ELBOW, rEl); set(LM.L_WRIST, lWr); set(LM.R_WRIST, rWr);
  for (const [sign, hipI, knI, anI] of [[1, LM.L_HIP, LM.L_KNEE, LM.L_ANKLE], [-1, LM.R_HIP, LM.R_KNEE, LM.R_ANKLE]]) {
    const hip = { x: CX + sign * 0.07, y: 0.5 };
    set(hipI, hip); set(knI, add(hip, u(270), 0.21)); set(anI, add(hip, u(270), 0.42));
  }
  const headAngle = trunkTilt + shoulderTilt + headTilt;
  const head = add(midSh, u(90 - headAngle), 0.11);
  set(LM.NOSE, head);
  set(LM.L_EAR, add(head, u(-headAngle), 0.045));
  set(LM.R_EAR, add(head, u(-headAngle), -0.045));
  return P;
}

const FLOOR_SHOULDER = { x: 0.35, y: 0.85 };
const FEET = { x: CX, y: 0.92 };

// p: 0 (rest) .. 1 (end of range). i: rep index (drives left/right alternation). f: injected fault id.
const POSES = {
  'lateral-raise': (p, i, f) => {
    const a = { abd: 5 + 82 * p, E: f === 'elbow' ? 180 - 65 * p : 180 };
    return frontal({ trunkTilt: f === 'lean' ? 13 * p : 0, L: a, R: a });
  },
  'forward-raise': (p, i, f) => sagittal({
    trunk: f === 'lean' ? 90 + 16 * p : 90,
    limbs: { left: { A: 5 + 160 * p, E: f === 'elbow' ? 180 - 60 * p : 180 } },
    at: FEET,
  }),
  'neck-tilt': (p, i, f) => {
    const s = i % 2 ? -1 : 1;
    return frontal({ headTilt: s * 26 * p, shoulderTilt: f === 'shoulders' ? s * 10 * p : 0 });
  },
  bridge: (p, i, f) => sagittal({
    trunk: 180 + 22 * p,
    limbs: { both: { H: 128 + 47 * p, K: f === 'feet' ? 140 : 85 } },
    anchor: 'sh', at: FLOOR_SHOULDER,
  }),
  'knee-to-chest': (p, i) => {
    const lift = i % 2 ? 'right' : 'left', other = i % 2 ? 'left' : 'right';
    return sagittal({
      trunk: 180,
      limbs: { [lift]: { H: 125 - 65 * p, K: 85 - 30 * p }, [other]: { H: 125, K: 85 } },
      anchor: 'sh', at: FLOOR_SHOULDER,
    });
  },
  'bird-dog': (p, i, f) => {
    const armSide = i % 2 ? 'right' : 'left', legSide = i % 2 ? 'left' : 'right';
    return sagittal({
      trunk: f === 'flat' ? -20 * p : 0,
      limbs: { [armSide]: { A: 90 + 85 * p, H: 90, K: 90 }, [legSide]: { A: 90, H: 90 + 85 * p, K: 90 + 85 * p } },
      anchor: 'hip', at: { x: 0.5, y: 0.6 },
    });
  },
  'chair-squat': (p, i, f) => {
    const trunk = 90 - (f === 'chest' ? 60 : 28) * p;
    const thighDir = 270 + 80 * p, shinDir = 270 - 15 * p;
    return sagittal({
      trunk,
      limbs: { both: { A: 5 + 80 * p, H: mod(trunk - thighDir), K: mod(shinDir - thighDir - 180) } },
      at: { x: CX - 0.1, y: 0.92 },
    });
  },
  march: (p, i, f) => {
    const lift = i % 2 ? 'right' : 'left', stand = i % 2 ? 'left' : 'right';
    const P = sagittal({
      trunk: f === 'tall' ? 90 + 16 * p : 90,
      limbs: { [lift]: { H: 180 - 75 * p, K: 180 - 80 * p } },
      nearSide: stand, at: FEET,
    });
    // The camera-facing side stays "left" regardless of which leg is standing.
    for (const [side, far] of [['left', false], ['right', true]]) for (const idx of Object.values(SIDES[side])) P[idx].v = far ? 0.7 : 0.95;
    return P;
  },
  'side-bend': (p, i) => frontal({ trunkTilt: (i % 2 ? -1 : 1) * 22 * p }),
};

const ease = (x) => x * x * (3 - 2 * x);
const IDLE = 0.5, MOVE = 1.0;

/** Where the simulated patient is at time t: progress p (0..1) and rep index i. */
export function simProgress(ex, t, { holdFactor = 1 } = {}) {
  const hold = ex.hold * holdFactor + 0.6;
  const cycle = IDLE + MOVE + hold + MOVE;
  const i = Math.floor(t / cycle);
  const x = t - i * cycle;
  let p, phase;
  if (x < IDLE) { p = 0; phase = 'rest'; }
  else if (x < IDLE + MOVE) { p = ease((x - IDLE) / MOVE); phase = 'out'; }
  else if (x < IDLE + MOVE + hold) { p = 1; phase = 'hold'; }
  else { p = ease(1 - (x - IDLE - MOVE - hold) / MOVE); phase = 'back'; }
  const holdLeft = phase === 'hold' ? Math.max(0, ex.hold - (x - IDLE - MOVE)) : 0;
  return { p, i, cycle, phase, holdLeft };
}

export function simPose(exId, t, opts = {}) {
  const { p, i } = simProgress(byId[exId], t, opts);
  return POSES[exId](p * (opts.depth ?? 1), i, opts.fault);
}

const boundsCache = {};
/** Bounding box of the figure over one full left+right cycle, so a demo view can frame it. */
export function simBounds(exId) {
  if (boundsCache[exId]) return boundsCache[exId];
  const { cycle } = simProgress(byId[exId], 0);
  const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (let t = 0; t < cycle * 2; t += 0.05) {
    for (const p of simPose(exId, t)) {
      if (!p.v) continue;
      b.minX = Math.min(b.minX, p.x); b.maxX = Math.max(b.maxX, p.x);
      b.minY = Math.min(b.minY, p.y); b.maxY = Math.max(b.maxY, p.y);
    }
  }
  return (boundsCache[exId] = b);
}

/** A whole recorded "performance": [{ t, pts }] for `reps` repetitions. */
export function simFrames(exId, { reps = 3, fps = 30, ...opts } = {}) {
  const { cycle } = simProgress(byId[exId], 0, opts);
  const frames = [];
  for (let t = 0; t <= reps * cycle + IDLE; t += 1 / fps) frames.push({ t, pts: simPose(exId, t, opts) });
  return frames;
}
