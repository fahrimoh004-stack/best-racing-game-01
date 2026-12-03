// Centreline geometry for a circuit: a closed Catmull-Rom loop smoothed
// into sample points, with cumulative distance, tangents and the queries the
// cars need (nearest point, point at a distance, curvature ahead).
// Pure geometry: no DOM, no canvas, so a race can be simulated headlessly.

/** One Catmull-Rom step between p1 and p2, with p0 before and p3 after. */
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return { x, y };
}

/** Smooth a closed control-point loop into evenly spaced samples. */
function sampleLoop(points, perSegment = 24) {
  const n = points.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) {
      out.push(catmull(p0, p1, p2, p3, j / perSegment));
    }
  }
  return out;
}

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

export class Track {
  constructor(circuit) {
    this.id = circuit.id;
    this.name = circuit.name;
    this.width = circuit.width;
    this.points = sampleLoop(circuit.points, 24);
    this.count = this.points.length;
    // Cumulative distance along the loop; cum[i] is the distance at point i.
    this.cum = new Array(this.count + 1);
    this.cum[0] = 0;
    for (let i = 0; i < this.count; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.count];
      this.cum[i + 1] = this.cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
    }
    this.length = this.cum[this.count];
  }

  /** Distance along the loop at sample `index`. */
  distAt(index) {
    return this.cum[((index % this.count) + this.count) % this.count];
  }

  /** The centreline point and tangent angle at distance `d` along the loop. */
  pointAt(d) {
    let dist = ((d % this.length) + this.length) % this.length;
    // Binary search the segment holding `dist`.
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= dist) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(0, lo - 1);
    const j = (i + 1) % this.count;
    const segLen = this.cum[i + 1] - this.cum[i];
    const t = segLen > 0 ? (dist - this.cum[i]) / segLen : 0;
    const a = this.points[i];
    const b = this.points[j];
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    return { x, y, angle: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  /** The tangent angle at distance `d`. */
  angleAt(d) {
    return this.pointAt(d).angle;
  }

  /** The left-hand normal at distance `d` (unit vector). */
  normalAt(d) {
    const a = this.angleAt(d);
    return { x: -Math.sin(a), y: Math.cos(a) };
  }

  /**
   * How much the track turns over the next `span` units from distance `d`,
   * as an absolute angle in radians. The AI uses it to pick a corner speed.
   */
  curvatureAhead(d, span = 190) {
    const a0 = this.angleAt(d);
    const a1 = this.angleAt(d + span);
    return Math.abs(wrapAngle(a1 - a0));
  }

  /**
   * The nearest centreline sample to (x, y). `hint` is the sample index from
   * the last call: cars move a little per step, so a window around the hint
   * is almost always enough, and the full scan only runs after a jump.
   */
  nearest(x, y, hint = -1) {
    const n = this.count;
    let best = -1;
    let bestD = Infinity;
    const test = (i) => {
      const p = this.points[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    };
    if (hint >= 0) {
      for (let k = -48; k <= 48; k++) test((hint + k + n) % n);
      if (bestD < 300 * 300) return { index: best, dist: Math.sqrt(bestD) };
    }
    for (let i = 0; i < n; i++) test(i);
    return { index: best, dist: Math.sqrt(bestD) };
  }
}
