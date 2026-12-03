// Canvas drawing: the track, the cars, the particles, the HUD, the menus.
// This module only draws; it never changes the game state (except for the
// menu button rectangles it reports back for click handling).

import { LAPS, CARS, CIRCUITS } from './config.js';
import { clamp } from './cars.js';

/** A rounded-rectangle path (roundRect is not in every canvas). */
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Text with a dark outline so it reads over the track. Pass outline=false
 * for dark text on a light button, where the outline would muddy it. */
function label(ctx, str, x, y, size, color = '#ffffff', align = 'left', outline = true) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8,10,14,0.8)';
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,12,18,0.55)';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
}

/** One car, top-down: shadow, body, windshield, headlights, number. */
function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 25, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  ctx.fillStyle = car.color;
  rr(ctx, -23, -12, 46, 24, 7);
  ctx.fill();
  ctx.strokeStyle = isPlayer ? '#ffffff' : 'rgba(0,0,0,0.45)';
  ctx.lineWidth = isPlayer ? 2.5 : 1.5;
  rr(ctx, -23, -12, 46, 24, 7);
  ctx.stroke();
  ctx.fillStyle = 'rgba(18,22,30,0.85)';
  rr(ctx, 2, -8, 12, 16, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  rr(ctx, -12, -8, 10, 16, 3);
  ctx.fill();
  ctx.fillStyle = '#fff8c0';
  ctx.fillRect(20, -9, 3, 4);
  ctx.fillRect(20, 5, 3, 4);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.num ?? ''), -2, 0);
  ctx.restore();
}

/** The checkered start line across the track at distance 0. */
function drawStartLine(ctx, track) {
  const p = track.pointAt(0);
  const n = track.normalAt(0);
  const half = track.width / 2;
  const cols = 8;
  const rows = 2;
  const cellW = track.width / cols;
  const cellH = 13;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f2f2f2' : '#161616';
      ctx.fillRect(-half + c * cellW, -cellH + r * cellH, cellW, cellH);
    }
  }
  ctx.restore();
  void n;
}

/** Red/white curbs along both edges of the track. */
function drawCurbs(ctx, track) {
  const half = track.width / 2;
  const step = 110;
  let flip = false;
  for (let d = 0; d < track.length; d += step) {
    const p = track.pointAt(d);
    const n = track.normalAt(d);
    const color = flip ? '#d33a2c' : '#eeeeee';
    flip = !flip;
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.lineCap = 'butt';
    for (const side of [1, -1]) {
      const ex = p.x + n.x * half * side;
      const ey = p.y + n.y * half * side;
      const tx = Math.cos(p.angle);
      const ty = Math.sin(p.angle);
      ctx.beginPath();
      ctx.moveTo(ex - tx * 15, ey - ty * 15);
      ctx.lineTo(ex + tx * 15, ey + ty * 15);
      ctx.stroke();
    }
  }
}

function drawTrack(ctx, track) {
  const pts = track.points;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // White edge, then asphalt, then a lighter inner band.
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = track.width + 5;
  trace();
  ctx.stroke();
  ctx.strokeStyle = '#3b404b';
  ctx.lineWidth = track.width;
  trace();
  ctx.stroke();
  ctx.strokeStyle = '#454b58';
  ctx.lineWidth = track.width - 18;
  trace();
  ctx.stroke();
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  trace();
  ctx.stroke();
  ctx.setLineDash([]);
  drawCurbs(ctx, track);
  drawStartLine(ctx, track);
}

function drawMinimap(ctx, G, x, y, w, h) {
  const track = G.track;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of track.points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  panel(ctx, x - 6, y - 6, w + 12, h + 12);
  const sx = w / Math.max(1, maxX - minX);
  const sy = h / Math.max(1, maxY - minY);
  const s = Math.min(sx, sy);
  const ox = x + (w - (maxX - minX) * s) / 2;
  const oy = y + (h - (maxY - minY) * s) / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  track.points.forEach((p, i) => {
    const px = ox + (p.x - minX) * s;
    const py = oy + (p.y - minY) * s;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of G.cars) {
    ctx.fillStyle = car === G.player ? '#ffffff' : car.color;
    ctx.beginPath();
    ctx.arc(ox + (car.x - minX) * s, oy + (car.y - minY) * s, car === G.player ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function formatTime(t) {
  if (!isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function standings(G) {
  // Finished cars first, by finish time; the rest by distance covered.
  // (A finished car keeps the totalDist it had at the line, so distance
  // alone would not order two finishers correctly.)
  return [...G.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
}

function drawHud(ctx, G, W, H) {
  const player = G.player;
  const order = standings(G);
  const pos = order.indexOf(player) + 1;
  // Top-left: lap and position.
  panel(ctx, 14, 14, 190, 64);
  label(ctx, `LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 28, 36, 22);
  label(ctx, `POS ${pos}/${G.cars.length}`, 28, 62, 16, '#ffd94a');
  // Top-right: speed.
  const kmh = Math.round(Math.abs(player.vx * Math.cos(player.angle) + player.vy * Math.sin(player.angle)) * 0.5);
  panel(ctx, W - 164, 14, 150, 64);
  label(ctx, `${kmh}`, W - 34, 40, 30, '#ffffff', 'right');
  label(ctx, 'km/h', W - 34, 64, 13, '#b9c2cc', 'right');
  // Top-centre: standings with gaps.
  const sw = 250;
  panel(ctx, W / 2 - sw / 2, 14, sw, 30 + order.length * 22);
  label(ctx, 'STANDINGS', W / 2, 30, 13, '#b9c2cc', 'center');
  order.forEach((car, i) => {
    const y = 52 + i * 22;
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(W / 2 - sw / 2 + 22, y, 6, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, `${i + 1}. ${car.name}`, W / 2 - sw / 2 + 36, y, 14);
    let gap = '—';
    if (i > 0) {
      const ahead = order[i - 1];
      if (ahead.finished && car.finished) gap = `+${(car.finishTime - ahead.finishTime).toFixed(1)}s`;
      else if (ahead.lapsDone !== car.lapsDone) gap = '1 LAP';
      else gap = `+${((ahead.totalDist - car.totalDist) / 280).toFixed(1)}s`;
    }
    label(ctx, gap, W / 2 + sw / 2 - 16, y, 14, '#b9c2cc', 'right');
  });
  // Minimap, bottom-left.
  drawMinimap(ctx, G, 20, H - 130, 170, 110);
  // Hints, bottom-right.
  label(ctx, 'Arrows/WASD drive · Space brake · R restart · P pause · M mute', W - 16, H - 18, 12, '#c8d0da', 'right');
  // Countdown lights and number.
  if (G.phase === 'countdown') {
    const step = G.countdownStep;
    for (let i = 0; i < 3; i++) {
      const lit = step >= 3 - i;
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(W / 2 + (i - 1) * 54, 120, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (step > 0) label(ctx, String(step), W / 2, H / 2 - 40, 92, '#ffffff', 'center');
    else label(ctx, 'GO!', W / 2, H / 2 - 40, 92, '#7dff6a', 'center');
  }
  if (G.message) {
    label(ctx, G.message, W / 2, H / 2 - 110, 34, '#ffd94a', 'center');
  }
  if (G.paused) {
    ctx.fillStyle = 'rgba(8,10,14,0.55)';
    ctx.fillRect(0, 0, W, H);
    label(ctx, 'PAUSED', W / 2, H / 2 - 10, 44, '#ffffff', 'center');
    label(ctx, 'P to resume · R to restart', W / 2, H / 2 + 34, 16, '#c8d0da', 'center');
  }
}

function drawMenu(ctx, G, W, H) {
  G.buttons = [];
  const addButton = (x, y, w, h, action) => {
    G.buttons.push({ x, y, w, h, action });
    return { x, y, w, h };
  };
  ctx.fillStyle = '#10131a';
  ctx.fillRect(0, 0, W, H);
  // A faint track silhouette behind the menu, from the selected circuit.
  const track = G.menuTrack;
  if (track) {
    ctx.save();
    ctx.translate(W / 2, H / 2 + 40);
    const s = Math.min((W - 120) / 2400, (H - 320) / 1600);
    ctx.scale(s, s);
    ctx.translate(-1200, -800);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 150;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  label(ctx, 'CINDER COAST CIRCUIT', W / 2, 74, 44, '#ffffff', 'center');
  label(ctx, 'Top-down arcade racing · 3 laps · 4 cars', W / 2, 112, 16, '#b9c2cc', 'center');
  const circuit = CIRCUITS[G.circuitIdx];
  const cx = W / 2 - 330;
  const cy = 160;
  panel(ctx, cx, cy, 660, 92);
  const prev = addButton(cx + 12, cy + 26, 40, 40, 'prevCircuit');
  const next = addButton(cx + 608, cy + 26, 40, 40, 'nextCircuit');
  label(ctx, '‹', prev.x + 20, prev.y + 22, 26, '#ffffff', 'center');
  label(ctx, '›', next.x + 20, next.y + 22, 26, '#ffffff', 'center');
  label(ctx, circuit.name, W / 2, cy + 32, 26, '#ffffff', 'center');
  label(ctx, circuit.blurb, W / 2, cy + 66, 15, '#b9c2cc', 'center');
  // Car cards.
  const cardW = 200;
  const cardH = 150;
  const gap = 30;
  const totalW = cardW * 3 + gap * 2;
  const x0 = W / 2 - totalW / 2;
  const y0 = cy + 122;
  CARS.forEach((car, i) => {
    const x = x0 + i * (cardW + gap);
    const selected = i === G.carIdx;
    ctx.fillStyle = selected ? 'rgba(255,217,74,0.16)' : 'rgba(8,12,18,0.55)';
    rr(ctx, x, y0, cardW, cardH, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd94a' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 3 : 1.5;
    rr(ctx, x, y0, cardW, cardH, 12);
    ctx.stroke();
    addButton(x, y0, cardW, cardH, `car:${i}`);
    ctx.fillStyle = car.color;
    rr(ctx, x + cardW / 2 - 42, y0 + 20, 84, 34, 8);
    ctx.fill();
    label(ctx, car.name, x + cardW / 2, y0 + 78, 20, '#ffffff', 'center');
    label(ctx, car.blurb, x + cardW / 2, y0 + 104, 12, '#b9c2cc', 'center');
  });
  // Stat bars, drawn in a second pass so they sit under the blurb text.
  CARS.forEach((car, i) => {
    const x = x0 + i * (cardW + gap);
    const stats = [
      car.topSpeed / 625,
      car.accel / 490,
      car.grip / 1.16,
    ];
    stats.forEach((v, j) => {
      const by = y0 + 118 + j * 10;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 18, by, cardW - 36, 5);
      ctx.fillStyle = car.color;
      ctx.fillRect(x + 18, by, (cardW - 36) * clamp(v, 0, 1), 5);
    });
  });
  // Start button.
  const bw = 260;
  const bh = 56;
  const bx = W / 2 - bw / 2;
  const by = y0 + cardH + 36;
  ctx.fillStyle = '#ffd94a';
  rr(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  addButton(bx, by, bw, bh, 'start');
  label(ctx, 'START RACE', W / 2, by + 30, 22, '#161616', 'center', false);
  label(
    ctx,
    'Arrows/WASD drive · Space brake · R restart · P pause · M mute · Enter to start',
    W / 2,
    by + 84,
    13,
    '#b9c2cc',
    'center'
  );
}

function drawResults(ctx, G, W, H) {
  G.buttons = [];
  ctx.fillStyle = 'rgba(8,10,14,0.72)';
  ctx.fillRect(0, 0, W, H);
  const order = standings(G);
  const pw = 520;
  const ph = 120 + order.length * 34 + 84;
  const px = W / 2 - pw / 2;
  const py = H / 2 - ph / 2;
  panel(ctx, px, py, pw, ph);
  label(ctx, `RESULTS — ${G.track.name}`, W / 2, py + 34, 24, '#ffffff', 'center');
  const player = G.player;
  const pos = order.indexOf(player) + 1;
  label(
    ctx,
    pos === 1 ? 'You win the race!' : `You finished ${pos}${pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'}`,
    W / 2,
    py + 66,
    17,
    '#ffd94a',
    'center'
  );
  order.forEach((car, i) => {
    const y = py + 100 + i * 34;
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(px + 36, y, 7, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, `${i + 1}. ${car.name}`, px + 54, y, 16);
    const total = car.finished ? formatTime(car.finishTime) : 'DNF';
    label(ctx, total, px + pw - 150, y, 16, '#ffffff', 'right');
    const best = car.bestLap === Infinity ? '—' : formatTime(car.bestLap);
    label(ctx, `best ${best}`, px + pw - 24, y, 13, '#b9c2cc', 'right');
  });
  const bw = 200;
  const bh = 48;
  const by = py + ph - 66;
  ctx.fillStyle = '#ffd94a';
  rr(ctx, W / 2 - bw - 12, by, bw, bh, 10);
  ctx.fill();
  G.buttons.push({ x: W / 2 - bw - 12, y: by, w: bw, h: bh, action: 'again' });
  label(ctx, 'RACE AGAIN (R)', W / 2 - 12 - bw / 2, by + 25, 16, '#161616', 'center', false);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, W / 2 + 12, by, bw, bh, 10);
  ctx.fill();
  G.buttons.push({ x: W / 2 + 12, y: by, w: bw, h: bh, action: 'menu' });
  label(ctx, 'MENU (Esc)', W / 2 + 12 + bw / 2, by + 25, 16, '#ffffff', 'center');
}

/** Draw the whole game for one frame. Returns nothing; menu buttons land on G.buttons. */
export function drawGame(ctx, G, W, H) {
  if (G.phase === 'menu') {
    drawMenu(ctx, G, W, H);
    return;
  }
  const player = G.player;
  const track = G.track;
  // Camera: follow the player, zooming out a little as speed rises.
  const vf = Math.abs(
    player.vx * Math.cos(player.angle) + player.vy * Math.sin(player.angle)
  );
  const speed01 = clamp(vf / player.topSpeed, 0, 1);
  const zoom = Math.max(0.22, Math.min(W / 1050, H / 780) * (1.06 - speed01 * 0.2));
  ctx.fillStyle = '#2f6b35';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-player.x, -player.y);
  // Grass speckles, then trees, then the track.
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  for (const s of G.decor.speckles) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of G.decor.trees) {
    ctx.fillStyle = '#256b2e';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f7d38';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  drawTrack(ctx, track);
  // Tyre marks.
  ctx.lineCap = 'round';
  for (const m of G.marks) {
    ctx.strokeStyle = `rgba(12,12,12,${0.35 * m.life})`;
    ctx.lineWidth = 5;
    const dx = Math.cos(m.angle) * 8;
    const dy = Math.sin(m.angle) * 8;
    ctx.beginPath();
    ctx.moveTo(m.x - dx, m.y - dy);
    ctx.lineTo(m.x + dx, m.y + dy);
    ctx.stroke();
  }
  // Dust.
  for (const d of G.dust) {
    ctx.fillStyle = `rgba(198,178,138,${0.45 * (d.life / d.maxLife)})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sparks.
  for (const s of G.sparks) {
    ctx.fillStyle = `rgba(255,200,60,${s.life / s.maxLife})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cars: rivals first, the player on top.
  for (const car of G.cars) {
    if (car !== player) drawCar(ctx, car, false);
  }
  drawCar(ctx, player, true);
  ctx.restore();
  drawHud(ctx, G, W, H);
  if (G.phase === 'finished') drawResults(ctx, G, W, H);
}
