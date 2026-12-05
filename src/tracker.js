// Turns a stream of poses into counted reps, hold timing and form faults
// for one exercise. Pure logic: no DOM, no camera. Time is passed in (seconds).

const START = 0.2;      // progress at which a rep attempt begins
const DONE = 0.15;      // progress below which you are back at rest
const HOLD_SLACK = 0.85; // may sag this far during a hold without breaking it
const FAULT_SECS = 0.3; // a fault must persist this long before it is called
const LOST_SECS = 1;
const FAST_SECS = 1;    // a whole rep (not counting the hold) quicker than this is "too fast"

export class RepTracker {
  constructor(exercise) {
    this.ex = exercise;
    this.reps = 0;
    this.sides = { left: 0, right: 0 };
    this.log = [];
    this.phase = 'ready';
    this.lost = false;
    this._lostSince = null;
    this._badSince = {};
    this._snap = { phase: 'ready', reps: 0, value: null, progress: 0, holdLeft: 0, lost: false, faults: [], events: [] };
  }

  /** @param p points from toPoints() (may be empty) @param t seconds */
  update(p, t) {
    const ex = this.ex;
    const events = [];

    if (!p.length || !ex.visible(p)) {
      this._lostSince ??= t;
      if (!this.lost && t - this._lostSince >= LOST_SECS) {
        this.lost = true;
        events.push({ type: 'lost' });
      }
      return (this._snap = { ...this._snap, lost: this.lost, events });
    }
    this._lostSince = null;
    if (this.lost) { this.lost = false; events.push({ type: 'found' }); }

    const m = ex.measure(p);
    const prog = (m.value - ex.rest) / (ex.peak - ex.rest);
    let holdLeft = 0;

    if (this.phase === 'ready' && prog >= START) {
      this.phase = 'moving';
      this._rep = { start: t, side: m.side, peakProg: prog, peak: m.value, faults: new Set(), holdBroken: false, reachedAt: null };
      this._badSince = {};
    }

    const rep = this._rep;
    if (this.phase !== 'ready') {
      if (prog > rep.peakProg) { rep.peakProg = prog; rep.peak = m.value; }

      for (const c of ex.checks) {
        if (c.bad(p, m)) {
          this._badSince[c.id] ??= t;
          if (t - this._badSince[c.id] >= FAULT_SECS && !rep.faults.has(c.id)) {
            rep.faults.add(c.id);
            events.push({ type: 'fault', id: c.id, cue: c.cue });
          }
        } else {
          delete this._badSince[c.id];
        }
      }
    }

    if (this.phase === 'moving') {
      if (prog >= 1) {
        this.phase = 'hold';
        rep.holdStart = t;
        rep.reachedAt ??= t;
        events.push({ type: 'peak', hold: ex.hold });
      } else if (prog < DONE) {
        this.phase = 'ready';
        if (rep.peakProg >= 0.5) events.push({ type: 'short', reason: rep.holdBroken ? 'hold' : 'range' });
      }
    }
    if (this.phase === 'hold') {
      const held = t - rep.holdStart;
      if (held >= ex.hold) {
        this.phase = 'return';
        if (ex.hold > 0) events.push({ type: 'held' });
      } else if (prog < HOLD_SLACK) {
        this.phase = 'moving';
        rep.holdBroken = true;
      } else {
        holdLeft = ex.hold - held;
      }
    }
    if (this.phase === 'return' && prog < DONE) {
      this.phase = 'ready';
      this.reps += 1;
      if (rep.side) this.sides[rep.side] += 1;
      const fast = t - rep.start - ex.hold < FAST_SECS;
      this.log.push({ side: rep.side ?? null, peak: Math.round(rep.peak), duration: +(t - rep.start).toFixed(2), faults: [...rep.faults], fast });
      events.push({
        type: 'rep', count: this.reps, side: rep.side ?? null, fast,
        unbalanced: !!ex.alternating && Math.abs(this.sides.left - this.sides.right) >= 2,
      });
    }

    return (this._snap = {
      phase: this.phase,
      reps: this.reps,
      value: m.value,
      side: m.side ?? null,
      progress: Math.max(0, Math.min(1, prog)),
      holdLeft,
      lost: false,
      faults: this.phase === 'ready' ? [] : [...rep.faults],
      events,
    });
  }
}
