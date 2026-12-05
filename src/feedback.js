// End-of-exercise debrief: turns what the tracker recorded into a short verdict,
// what went well, and at most three things to work on. Pure logic, no DOM.
//
// rec = { reps: [{ peak, faults, fast, side }], missed: { range, hold } }

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function exerciseFeedback(ex, rec) {
  const target = ex.reps * ex.sets;
  const n = rec.reps.length;
  const missed = { range: 0, hold: 0, ...rec.missed };
  const good = [];
  const issues = []; // { weight, text }

  if (missed.range) {
    issues.push({
      weight: missed.range,
      text: `${plural(missed.range, 'attempt')} stopped short of the full range and ${missed.range === 1 ? 'was' : 'were'} not counted. ${ex.cueShort}`,
    });
  }
  if (missed.hold) {
    issues.push({
      weight: missed.hold,
      text: `You let go early on ${plural(missed.hold, 'hold')}. Stay there for the full ${ex.hold} seconds.`,
    });
  }

  if (!n) {
    if (!issues.length) issues.push({ weight: 1, text: `I may not have been able to see you clearly. ${ex.camera}` });
    return pack('No full reps were counted this time.', good, issues, n, target);
  }

  const peaks = rec.reps.map((r) => r.peak).sort((a, b) => a - b);
  const typical = peaks[Math.floor(n / 2)];
  if (!missed.range) good.push(`Full range on every rep: you typically reached ${typical}° against a target of ${ex.peak}°.`);
  if (ex.hold && !missed.hold) good.push(`You held every rep for the full ${ex.hold} seconds.`);

  let formSlips = 0;
  for (const check of ex.checks) {
    const count = rec.reps.filter((r) => r.faults.includes(check.id)).length;
    if (!count) continue;
    formSlips += 1;
    issues.push({ weight: count, text: `${check.cue} That slipped on ${count} of ${plural(n, 'rep')}.` });
  }
  if (ex.checks.length && !formSlips) good.push('Your form stayed steady on everything I could see.');

  const rushed = rec.reps.filter((r) => r.fast).length;
  if (rushed) issues.push({ weight: rushed, text: `You rushed ${rushed} of ${plural(n, 'rep')}. Take about two seconds each way.` });
  else good.push('Your pace was controlled.');

  if (ex.alternating) {
    const left = rec.reps.filter((r) => r.side === 'left').length;
    const right = rec.reps.filter((r) => r.side === 'right').length;
    if (Math.abs(left - right) >= 2) issues.push({ weight: Math.abs(left - right), text: `You did ${left} on the left and ${right} on the right. Keep the two sides even.` });
  }

  const spread = peaks[n - 1] - peaks[0];
  if (n >= 4 && spread > 0.4 * Math.abs(ex.peak - ex.rest)) {
    issues.push({ weight: 1, text: `Your range varied from ${peaks[0]}° to ${peaks[n - 1]}°. Aim for the same range on every rep.` });
  }

  const verdict = !issues.length ? 'Well done. That was a clean exercise.'
    : issues.length === 1 ? 'Good work. One thing to improve next time.'
      : `Decent effort. ${Math.min(issues.length, 3)} things to work on next time.`;
  return pack(verdict, good, issues, n, target);
}

function pack(verdict, good, issues, done, target) {
  const improve = issues.sort((a, b) => b.weight - a.weight).slice(0, 3).map((i) => i.text);
  const count = `You completed ${done} of ${plural(target, 'rep')}.`;
  return {
    done, target, verdict, count, good, improve,
    speech: [verdict, done < target ? count : '', ...(improve.length ? improve : good.slice(0, 1))].filter(Boolean).join(' '),
  };
}
