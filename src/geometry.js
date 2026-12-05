// Pose landmark indices (MediaPipe Pose, 33 points). "Left" is the person's own left.
export const LM = {
  NOSE: 0, L_EAR: 7, R_EAR: 8,
  L_SHOULDER: 11, R_SHOULDER: 12, L_ELBOW: 13, R_ELBOW: 14, L_WRIST: 15, R_WRIST: 16,
  L_HIP: 23, R_HIP: 24, L_KNEE: 25, R_KNEE: 26, L_ANKLE: 27, R_ANKLE: 28,
};

export const SIDES = {
  left: { ear: 7, sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27 },
  right: { ear: 8, sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28 },
};

export const SKELETON = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
  [7, 8],
];

const DEG = 180 / Math.PI;

/** Interior angle at b (degrees, 0-180) between rays b->a and b->c. */
export function angle(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  return Math.abs(Math.atan2(v1x * v2y - v1y * v2x, v1x * v2x + v1y * v2y)) * DEG;
}

export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) });

/** Signed degrees the line lower->upper leans away from vertical (+ = toward +x). */
export function lean(lower, upper) {
  return Math.atan2(upper.x - lower.x, lower.y - upper.y) * DEG;
}

/** Signed degrees the line a->b is rotated from horizontal (+ = b lower than a), folded to [-90, 90]. */
export function tilt(a, b) {
  let d = Math.atan2(b.y - a.y, b.x - a.x) * DEG;
  if (d > 90) d -= 180;
  if (d < -90) d += 180;
  return d;
}

/**
 * Convert normalised landmarks (x,y in 0..1 of the frame) into a space where
 * both axes use the same scale, so angles are true regardless of aspect ratio.
 */
export function toPoints(landmarks, aspect) {
  return landmarks.map((l) => ({ x: l.x * aspect, y: l.y, v: l.v }));
}

export const MIN_VIS = 0.5;
export const seen = (p, ids, min = MIN_VIS) => ids.every((i) => p[i] && p[i].v >= min);
