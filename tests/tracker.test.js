import test from 'node:test';
import assert from 'node:assert/strict';
import { angle, lean, tilt, toPoints } from '../src/geometry.js';
import { EXERCISES, ROUTINES, byId } from '../src/exercises.js';
import { RepTracker } from '../src/tracker.js';
import { exerciseFeedback } from '../src/feedback.js';
import { simBounds, simFrames, simProgress } from '../src/sim.js';

function run(exId, opts) {
  const tracker = new RepTracker(byId[exId]);
  const events = [];
  for (const { t, pts } of simFrames(exId, opts)) events.push(...tracker.update(pts, t).events);
  return { tracker, events, of: (type) => events.filter((e) => e.type === type) };
}

test('geometry: angle, lean, tilt', () => {
  const o = { x: 0, y: 0 };
  assert.equal(Math.round(angle({ x: 1, y: 0 }, o, { x: 0, y: 1 })), 90);
  assert.equal(Math.round(angle({ x: 1, y: 0 }, o, { x: -1, y: 0 })), 180);
  assert.equal(Math.round(angle({ x: 1, y: 0 }, o, { x: 1, y: 1 })), 45);
  assert.equal(Math.round(lean({ x: 0, y: 1 }, { x: 0, y: 0 })), 0);
  assert.equal(Math.round(lean({ x: 0, y: 1 }, { x: 1, y: 0 })), 45);
  assert.equal(Math.round(tilt({ x: 0, y: 0 }, { x: 1, y: 1 })), 45);
  assert.equal(Math.round(tilt({ x: 1, y: 0 }, { x: 0, y: 0 })), 0, 'direction of the line does not matter');
});

test('geometry: toPoints corrects for aspect ratio', () => {
  // A right angle in a 16:9 frame is only a right angle once x is rescaled.
  const a = 16 / 9;
  const [p, q, r] = toPoints([{ x: 0.5 + 0.1 / a, y: 0.5, v: 1 }, { x: 0.5, y: 0.5, v: 1 }, { x: 0.5, y: 0.6, v: 1 }], a);
  assert.equal(Math.round(angle(p, q, r)), 90);
});

test('every routine refers to real exercises', () => {
  for (const r of ROUTINES) for (const id of r.exercises) assert.ok(byId[id], `${r.id} -> ${id}`);
});

for (const ex of EXERCISES) {
  test(`${ex.id}: counts 4 clean reps with no faults`, () => {
    const { tracker, of } = run(ex.id, { reps: 4 });
    assert.equal(tracker.reps, 4);
    assert.deepEqual(of('fault'), []);
    assert.deepEqual(of('short'), []);
    assert.deepEqual(of('lost'), []);
    assert.ok(tracker.log.every((r) => !r.fast), 'normal tempo is not flagged as fast');
    if (ex.alternating) assert.deepEqual(tracker.sides, { left: 2, right: 2 });
  });

  test(`${ex.id}: a half-range rep is not counted and is coached`, () => {
    const { tracker, of } = run(ex.id, { reps: 2, depth: 0.6 });
    assert.equal(tracker.reps, 0);
    assert.equal(of('short').length, 2);
    assert.ok(of('short').every((e) => e.reason === 'range'));
  });

  if (ex.hold > 0) {
    test(`${ex.id}: letting go before the ${ex.hold}s hold is not counted`, () => {
      const { tracker, of } = run(ex.id, { reps: 2, holdFactor: 0 });
      assert.equal(tracker.reps, 0);
      assert.deepEqual(of('short').map((e) => e.reason), ['hold', 'hold']);
    });
  }

  for (const check of ex.checks) {
    if (check.id === 'high') continue; // covered separately below
    test(`${ex.id}: detects "${check.id}" fault`, () => {
      const { tracker, of } = run(ex.id, { reps: 2, fault: check.id });
      const faults = of('fault');
      assert.ok(faults.length >= 1, 'fault raised');
      assert.ok(faults.every((f) => f.id === check.id), `only ${check.id}: got ${faults.map((f) => f.id)}`);
      assert.equal(faults[0].cue, check.cue);
      assert.ok(tracker.log.every((r) => r.faults.includes(check.id)), 'fault recorded against each rep');
    });
  }
}

test('demo figure: phases run rest -> out -> hold -> back and the movement can be framed', () => {
  for (const ex of EXERCISES) {
    const { cycle } = simProgress(ex, 0);
    const phases = [];
    for (let t = 0; t < cycle; t += 0.05) {
      const s = simProgress(ex, t);
      if (phases.at(-1) !== s.phase) phases.push(s.phase);
      if (s.phase === 'hold') assert.ok(s.holdLeft <= ex.hold && s.holdLeft >= 0);
    }
    assert.deepEqual(phases, ['rest', 'out', 'hold', 'back'], ex.id);
    const b = simBounds(ex.id);
    assert.ok(Object.values(b).every(Number.isFinite) && b.maxX - b.minX > 0.2 && b.maxY - b.minY > 0.2, `${ex.id} has a frameable bounding box`);
    assert.equal(ex.how.length, 3, `${ex.id} has start / move / return captions`);
  }
});

function debrief(exId, opts) {
  const { tracker, of } = run(exId, opts);
  const missed = { range: 0, hold: 0 };
  for (const e of of('short')) missed[e.reason] += 1;
  return exerciseFeedback(byId[exId], { reps: tracker.log, missed });
}

test('debrief: a clean exercise gets praise and nothing to work on', () => {
  for (const ex of EXERCISES) {
    const fb = debrief(ex.id, { reps: ex.reps * ex.sets });
    assert.deepEqual(fb.improve, [], ex.id);
    assert.match(fb.verdict, /^Well done/);
    assert.ok(fb.good.length >= 2, `${ex.id} says what went well`);
    assert.equal(fb.done, fb.target);
  }
});

test('debrief: a repeated form fault is the thing to work on, with how often', () => {
  const fb = debrief('lateral-raise', { reps: 4, fault: 'elbow' });
  assert.equal(fb.improve.length, 1);
  assert.match(fb.improve[0], /^Keep your elbows straight\. That slipped on 4 of 4 reps\./);
  assert.match(fb.verdict, /One thing to improve/);
  assert.match(fb.speech, /You completed 4 of 20 reps\./);
});

test('debrief: short range and short holds are explained, even with no counted reps', () => {
  const range = debrief('chair-squat', { reps: 3, depth: 0.6 });
  assert.equal(range.done, 0);
  assert.match(range.verdict, /No full reps/);
  assert.match(range.improve[0], /^3 attempts stopped short of the full range and were not counted\. Sit back/);
  const hold = debrief('bridge', { reps: 2, holdFactor: 0 });
  assert.match(hold.improve[0], /let go early on 2 holds\. Stay there for the full 3 seconds/);
});

test('debrief: rushing, uneven sides and uneven range are reported; at most three items, worst first', () => {
  const ex = byId['side-bend'];
  const rep = (side, peak, extra = {}) => ({ side, peak, faults: [], fast: false, ...extra });
  const fb = exerciseFeedback(ex, {
    reps: [rep('left', 15, { fast: true }), rep('left', 22, { fast: true }), rep('left', 16, { fast: true }), rep('left', 15), rep('right', 15)],
    missed: { range: 1, hold: 4 },
  });
  assert.equal(fb.improve.length, 3);
  assert.match(fb.improve[0], /let go early on 4 holds/);
  assert.match(fb.improve[1], /rushed 3 of 5 reps|4 on the left and 1 on the right/);
  assert.ok(fb.improve.some((t) => /4 on the left and 1 on the right/.test(t)));
  assert.match(fb.verdict, /3 things to work on/);
});

test('debrief: nothing attempted points at the camera setup', () => {
  const fb = exerciseFeedback(byId.bridge, { reps: [], missed: { range: 0, hold: 0 } });
  assert.match(fb.improve[0], /may not have been able to see you/);
});

test('lateral-raise: raising well above shoulder height is flagged', () => {
  const { of } = run('lateral-raise', { reps: 1, depth: 1.4 });
  assert.deepEqual(of('fault').map((f) => f.id), ['high']);
});

test('alternating exercise reports imbalance when one side is repeated', () => {
  const tracker = new RepTracker(byId['side-bend']);
  const frames = simFrames('side-bend', { reps: 1 });
  let last;
  for (let n = 0; n < 2; n++) {
    for (const { t, pts } of frames) {
      for (const e of tracker.update(pts, t + n * 100).events) if (e.type === 'rep') last = e;
    }
  }
  assert.equal(last.count, 2);
  assert.equal(last.unbalanced, true);
});

test('reports lost after 1s out of frame, then found', () => {
  const tracker = new RepTracker(byId['lateral-raise']);
  const [{ pts }] = simFrames('lateral-raise', { reps: 1 });
  const hidden = pts.map((p) => ({ ...p, v: 0.1 }));
  assert.deepEqual(tracker.update(hidden, 0).events, []);
  assert.deepEqual(tracker.update(hidden, 0.5).events, []);
  assert.deepEqual(tracker.update([], 1.1).events, [{ type: 'lost' }]);
  assert.equal(tracker.update([], 2).lost, true);
  assert.deepEqual(tracker.update(pts, 2.1).events, [{ type: 'found' }]);
});

test('rushing a rep is counted but marked fast', () => {
  const ex = byId['lateral-raise'];
  const tracker = new RepTracker(ex);
  const slow = simFrames(ex.id, { reps: 1 });
  let rep;
  for (const { t, pts } of slow) for (const e of tracker.update(pts, t / 4).events) if (e.type === 'rep') rep = e;
  assert.equal(rep.fast, true);
});
