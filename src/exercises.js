import { LM, SIDES, angle, lean, mid, seen, tilt } from './geometry.js';

// Every exercise reduces the pose to ONE number in degrees (`measure`).
// A rep is: start near `rest`, reach `peak`, hold for `hold` seconds, come back.
// `checks` are form faults that can be seen from the stated camera view.

/** Values of fn(side joints) for each body side whose joints are visible. */
function perSide(p, keys, fn) {
  const out = [];
  for (const side of ['left', 'right']) {
    const j = SIDES[side];
    if (seen(p, keys.map((k) => j[k]))) out.push({ side, value: fn(pts(p, j)) });
  }
  return out;
}
const pts = (p, j) => Object.fromEntries(Object.entries(j).map(([k, i]) => [k, p[i]]));
const best = (list, sign = 1) => list.reduce((a, b) => (sign * b.value > sign * a.value ? b : a));

/** The side of the body facing the camera in a side-on view. */
function nearSide(p, keys) {
  const score = (side) => keys.reduce((s, k) => s + (p[SIDES[side][k]]?.v ?? 0), 0);
  return score('left') >= score('right') ? 'left' : 'right';
}
function near(p, keys) {
  const side = nearSide(p, keys);
  return { side, ...pts(p, SIDES[side]) };
}
const nearSeen = (p, keys) => seen(p, keys.map((k) => SIDES[nearSide(p, keys)][k]));

const FRONT_UPPER = [LM.L_SHOULDER, LM.R_SHOULDER, LM.L_ELBOW, LM.R_ELBOW, LM.L_HIP, LM.R_HIP];
const trunkLean = (p) => lean(mid(p[LM.L_HIP], p[LM.R_HIP]), mid(p[LM.L_SHOULDER], p[LM.R_SHOULDER]));
const wristsSeen = (p) => seen(p, [LM.L_WRIST, LM.R_WRIST]);

export const EXERCISES = [
  // ───────────── Shoulder & neck ─────────────
  {
    id: 'lateral-raise',
    name: 'Side arm raise',
    area: 'shoulder',
    view: 'front',
    camera: 'Face the camera, standing. Head to hips in frame, with room either side for your arms.',
    how: ['Arms by your sides, thumbs forward.', 'Raise both arms out to the side to shoulder height.', 'Lower slowly.'],
    reps: 10, sets: 2, hold: 0, rest: 30, peak: 80,
    cueShort: 'Lift a little higher, up to shoulder height.',
    visible: (p) => seen(p, FRONT_UPPER),
    measure: (p) => ({
      value: Math.min(
        angle(p[LM.L_HIP], p[LM.L_SHOULDER], p[LM.L_ELBOW]),
        angle(p[LM.R_HIP], p[LM.R_SHOULDER], p[LM.R_ELBOW]),
      ),
    }),
    checks: [
      {
        id: 'elbow', cue: 'Keep your elbows straight.',
        bad: (p) => wristsSeen(p) && Math.min(
          angle(p[LM.L_SHOULDER], p[LM.L_ELBOW], p[LM.L_WRIST]),
          angle(p[LM.R_SHOULDER], p[LM.R_ELBOW], p[LM.R_WRIST]),
        ) < 140,
      },
      { id: 'lean', cue: 'Stay tall. Don\'t lean to the side.', bad: (p) => Math.abs(trunkLean(p)) > 9 },
      { id: 'high', cue: 'Stop at shoulder height.', bad: (p, m) => m.value > 115 },
    ],
  },
  {
    id: 'forward-raise',
    name: 'Forward arm raise',
    area: 'shoulder',
    view: 'side',
    camera: 'Stand side-on to the camera. Head to hips in frame, with room above your head.',
    how: ['Arm by your side, thumb up.', 'Raise the arm forward and up towards the ceiling.', 'Lower slowly.'],
    reps: 10, sets: 2, hold: 0, rest: 30, peak: 145,
    cueShort: 'Reach a little higher if it is comfortable.',
    visible: (p) => nearSeen(p, ['sh', 'el', 'hip']),
    measure: (p) => best(perSide(p, ['sh', 'el', 'hip'], (j) => angle(j.hip, j.sh, j.el))),
    checks: [
      {
        id: 'lean', cue: 'Don\'t lean back. Keep your ribs down.',
        bad: (p) => { const j = near(p, ['sh', 'hip']); return Math.abs(lean(j.hip, j.sh)) > 12; },
      },
      {
        id: 'elbow', cue: 'Keep your arm long.',
        bad: (p) => {
          const arms = perSide(p, ['sh', 'el', 'wr', 'hip'], (j) => ({ up: angle(j.hip, j.sh, j.el), el: angle(j.sh, j.el, j.wr) }));
          if (!arms.length) return false;
          return arms.reduce((a, b) => (b.value.up > a.value.up ? b : a)).value.el < 140;
        },
      },
    ],
  },
  {
    id: 'neck-tilt',
    name: 'Neck side-bend',
    area: 'neck',
    view: 'front',
    camera: 'Face the camera, sitting or standing. Head and both shoulders in frame.',
    how: ['Look straight ahead.', 'Tip one ear towards the same shoulder and hold.', 'Return to centre, then the other side.'],
    reps: 6, sets: 1, hold: 3, rest: 5, peak: 18, alternating: true,
    cueShort: 'Tip your ear a little further, gently.',
    visible: (p) => seen(p, [LM.L_EAR, LM.R_EAR, LM.L_SHOULDER, LM.R_SHOULDER]),
    measure: (p) => {
      const t = tilt(p[LM.R_EAR], p[LM.L_EAR]) - tilt(p[LM.R_SHOULDER], p[LM.L_SHOULDER]);
      return { value: Math.abs(t), side: t >= 0 ? 'left' : 'right' };
    },
    checks: [
      {
        id: 'shoulders', cue: 'Keep your shoulders level. Move only your head.',
        bad: (p) => Math.abs(tilt(p[LM.R_SHOULDER], p[LM.L_SHOULDER])) > 7,
      },
    ],
  },

  // ───────────── Lower back ─────────────
  {
    id: 'bridge',
    name: 'Glute bridge',
    area: 'back',
    view: 'side',
    camera: 'Camera low and side-on. Lie on your back on a mat with your whole body in frame.',
    how: ['Knees bent, feet flat, arms by your sides.', 'Squeeze your glutes and lift your hips until shoulders, hips and knees line up.', 'Hold, then lower slowly.'],
    reps: 8, sets: 2, hold: 3, rest: 135, peak: 165,
    cueShort: 'Lift your hips a little higher.',
    visible: (p) => nearSeen(p, ['sh', 'hip', 'kn', 'an']),
    measure: (p) => { const j = near(p, ['sh', 'hip', 'kn', 'an']); return { value: angle(j.sh, j.hip, j.kn) }; },
    checks: [
      {
        id: 'feet', cue: 'Bring your heels closer to your hips.',
        bad: (p) => { const j = near(p, ['sh', 'hip', 'kn', 'an']); return angle(j.hip, j.kn, j.an) > 125; },
      },
    ],
  },
  {
    id: 'knee-to-chest',
    name: 'Knee to chest',
    area: 'back',
    view: 'side',
    camera: 'Camera low and side-on. Lie on your back on a mat with your whole body in frame.',
    how: ['Knees bent, feet flat.', 'Draw one knee towards your chest with your hands and hold.', 'Lower it and swap legs.'],
    reps: 6, sets: 1, hold: 5, rest: 115, peak: 75,
    cueShort: 'Draw the knee a little closer if it is comfortable.',
    visible: (p) => nearSeen(p, ['sh', 'hip', 'kn']),
    measure: (p) => best(perSide(p, ['sh', 'hip', 'kn'], (j) => angle(j.sh, j.hip, j.kn)), -1),
    checks: [],
  },
  {
    id: 'bird-dog',
    name: 'Bird-dog',
    area: 'back',
    view: 'side',
    camera: 'Camera low and side-on. On hands and knees on a mat with your whole body in frame.',
    how: ['Hands under shoulders, knees under hips.', 'Reach one arm forward and the opposite leg back until level with your body.', 'Hold, return, and swap.'],
    reps: 8, sets: 1, hold: 3, rest: 105, peak: 150,
    cueShort: 'Reach longer through your arm and your leg.',
    visible: (p) => nearSeen(p, ['sh', 'hip', 'kn', 'el']),
    measure: (p) => {
      const arm = best(perSide(p, ['sh', 'el', 'hip'], (j) => angle(j.hip, j.sh, j.el)));
      const leg = best(perSide(p, ['sh', 'hip', 'kn'], (j) => angle(j.sh, j.hip, j.kn)));
      return { value: Math.min(arm.value, leg.value) };
    },
    checks: [
      {
        id: 'flat', cue: 'Keep your back flat like a table.',
        bad: (p) => { const j = near(p, ['sh', 'hip']); return Math.abs(90 - Math.abs(lean(j.hip, j.sh))) > 15; },
      },
    ],
  },

  // ───────────── General mobility ─────────────
  {
    id: 'chair-squat',
    name: 'Chair squat',
    area: 'mobility',
    view: 'side',
    camera: 'Stand side-on to the camera in front of a sturdy chair. Whole body in frame.',
    how: ['Feet hip-width apart, arms forward for balance.', 'Sit back until you lightly touch the chair.', 'Stand up tall.'],
    reps: 8, sets: 2, hold: 0, rest: 160, peak: 105,
    cueShort: 'Sit back a little deeper, towards the chair.',
    visible: (p) => nearSeen(p, ['sh', 'hip', 'kn', 'an']),
    measure: (p) => { const j = near(p, ['sh', 'hip', 'kn', 'an']); return { value: angle(j.hip, j.kn, j.an) }; },
    checks: [
      {
        id: 'chest', cue: 'Lift your chest.',
        bad: (p) => { const j = near(p, ['sh', 'hip', 'kn', 'an']); return Math.abs(lean(j.hip, j.sh)) > 50; },
      },
    ],
  },
  {
    id: 'march',
    name: 'Standing march',
    area: 'mobility',
    view: 'side',
    camera: 'Stand side-on to the camera, next to a wall or chair for balance. Whole body in frame.',
    how: ['Stand tall.', 'Lift one knee towards hip height.', 'Lower with control and swap legs.'],
    reps: 12, sets: 1, hold: 0, rest: 15, peak: 55, alternating: true,
    cueShort: 'Lift your knee a little higher.',
    visible: (p) => nearSeen(p, ['sh', 'hip', 'kn']),
    measure: (p) => best(perSide(p, ['sh', 'hip', 'kn'], (j) => 180 - angle(j.sh, j.hip, j.kn))),
    checks: [
      {
        id: 'tall', cue: 'Stand tall. Don\'t lean.',
        bad: (p) => { const j = near(p, ['sh', 'hip']); return Math.abs(lean(j.hip, j.sh)) > 12; },
      },
    ],
  },
  {
    id: 'side-bend',
    name: 'Standing side-bend',
    area: 'mobility',
    view: 'front',
    camera: 'Face the camera, standing. Head to hips in frame.',
    how: ['Feet hip-width apart, arms relaxed.', 'Slide one hand down the side of your leg and hold.', 'Come back up, then the other side.'],
    reps: 6, sets: 1, hold: 2, rest: 4, peak: 14, alternating: true,
    cueShort: 'Bend a little further to the side.',
    visible: (p) => seen(p, [LM.L_SHOULDER, LM.R_SHOULDER, LM.L_HIP, LM.R_HIP]),
    measure: (p) => { const t = trunkLean(p); return { value: Math.abs(t), side: t >= 0 ? 'left' : 'right' }; },
    checks: [],
  },
];

export const byId = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

export const ROUTINES = [
  { id: 'shoulder-neck', name: 'Shoulder & neck', blurb: 'Standing or seated. About 6 minutes.', exercises: ['neck-tilt', 'lateral-raise', 'forward-raise'] },
  { id: 'lower-back', name: 'Lower back', blurb: 'On a mat, camera low and side-on. About 8 minutes.', exercises: ['knee-to-chest', 'bridge', 'bird-dog'] },
  { id: 'mobility', name: 'General mobility', blurb: 'Standing, with a chair nearby. About 6 minutes.', exercises: ['side-bend', 'march', 'chair-squat'] },
  { id: 'full', name: 'Full session', blurb: 'All nine exercises. About 20 minutes.', exercises: ['neck-tilt', 'side-bend', 'lateral-raise', 'forward-raise', 'march', 'chair-squat', 'knee-to-chest', 'bridge', 'bird-dog'] },
];
