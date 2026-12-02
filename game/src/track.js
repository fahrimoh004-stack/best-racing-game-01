// Track geometry: a closed Catmull-Rom loop through the circuit's control
// points, sampled into a dense centreline with a distance table, a curvature
// table, and a windowed nearest-sample lookup the cars use every frame.
// The windowed lookup is what stops a car teleporting its lap progress by
// cutting a corner: the nearest sample must sit near the previous one.

const SAMPLES = 900;

function catmullRom(p0, p1, p2, p3, t) {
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
  return [x, y];
}

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const raw = [];
  const perSegment = Math.max(4, Math.round(SAMPLES / n));
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < perSegment; k++) {
      raw.push(catmullRom(p0, p1, p2, p3, k / perSegment));
    }
  }
  // Resample to even spacing so "one sample ahead" means the same distance
  // everywhere on the loop.
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const count = SAMPLES;
  const step = total / count;
  const samples = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const d = i * step;
    while (seg < raw.length - 1 && cum[seg + 1] < d) seg++;
    const a = raw[seg];
    const b = raw[(seg + 1) % raw.length];
    const segLen = Math.max(1e-6, cum[seg + 1] - cum[seg]);
    const f = (d - cum[seg]) / segLen;
    samples.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  // Heading and curvature per sample. Curvature is the turn rate ahead,
  // which the AI reads to decide when to brake. Headings are all computed
  // first: the curvature of sample i reads heading[i + 1], which must
  // already exist.
  const heading = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  const curve = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    let dh = heading[(i + 1) % count] - heading[i];
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    curve[i] = Math.abs(dh) / step;
  }
  // Smooth the curvature so one noisy sample cannot slam the brakes.
  const smooth = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    let s = 0;
    for (let k = -4; k <= 4; k++) s += curve[(i + k + count) % count];
    smooth[i] = s / 9;
  }
  return {
    def,
    samples,
    heading,
    curve: smooth,
    count,
    length: total,
    step,
    width: def.width,
  };
}

// Nearest centreline sample to (x, y), searched only in a window around
// `hint` so progress can only move as fast as the car itself does.
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  const window = 48;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (hint + k + count) % count;
    const s = samples[i];
    const d = (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the window found nothing close (a fresh spawn, a reset), fall back
  // to a full scan once.
  if (bestD > track.width * track.width) {
    for (let i = 0; i < count; i++) {
      const s = samples[i];
      const d = (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Signed step of the sample index from `from` to `to` along the loop.
export function indexDelta(track, from, to) {
  let d = to - from;
  const half = track.count / 2;
  if (d > half) d -= track.count;
  if (d < -half) d += track.count;
  return d;
}

// How sharp the road ahead is, as the worst curvature over the next
// `aheadPx` pixels of centreline. 0 is a straight, higher is a hairpin.
export function curvatureAhead(track, index, aheadPx) {
  const steps = Math.max(1, Math.round(aheadPx / track.step));
  let worst = 0;
  for (let k = 0; k < steps; k++) {
    const c = track.curve[(index + k) % track.count];
    if (c > worst) worst = c;
  }
  return worst;
}

// Point on the centreline `aheadPx` beyond sample `index`, plus its heading.
export function pointAhead(track, index, aheadPx) {
  const steps = Math.round(aheadPx / track.step);
  const i = (index + steps) % track.count;
  return { x: track.samples[i][0], y: track.samples[i][1], heading: track.heading[i] };
}
