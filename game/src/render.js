// Rendering: everything the player sees is drawn on one canvas — the
// grass and water around the circuit, the asphalt with its kerbs and
// start line, the four cars with distinct silhouettes, tyre marks, sparks
// and dust, and the HUD (lap, speed, position, time, minimap) kept off the
// road. Menus and results are drawn here too, so a screenshot always shows
// the game itself.

import { COLOURS, RACE } from './config.js';
import { CAR_LENGTH, CAR_WIDTH } from './cars.js';

function fmtTime(t) {
  if (!Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let grassPattern = null;
  let view = { w: 1280, h: 720, scale: 1 };

  function resize() {
    const w = canvas.clientWidth || 1280;
    const h = canvas.clientHeight || 720;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    view = { w, h, scale: dpr };
    buildGrass();
  }

  function buildGrass() {
    const tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    const t = tile.getContext('2d');
    t.fillStyle = COLOURS.grassLight;
    t.fillRect(0, 0, 128, 128);
    // Deterministic speckle: a fixed pseudo-random scatter, not Math.random.
    let s = 12345;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    for (let i = 0; i < 260; i++) {
      t.fillStyle = rnd() > 0.5 ? COLOURS.grassDark : '#679654';
      t.fillRect(rnd() * 128, rnd() * 128, 2 + rnd() * 3, 2 + rnd() * 3);
    }
    grassPattern = ctx.createPattern(tile, 'repeat');
  }

  function drawTrack(ctx, track, cam) {
    const pts = track.samples;
    const n = track.count;
    const half = track.width / 2;
    // Water: a lake in the infield of every circuit, drawn first so the
    // asphalt crosses over it.
    ctx.save();
    ctx.fillStyle = COLOURS.water;
    ctx.beginPath();
    ctx.ellipse(1300, 850, 210, 130, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Asphalt ribbon.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.closePath();
    ctx.strokeStyle = COLOURS.asphaltEdge;
    ctx.lineWidth = track.width + 14;
    ctx.stroke();
    ctx.strokeStyle = COLOURS.asphalt;
    ctx.lineWidth = track.width;
    ctx.stroke();
    // Centre dashes.
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = 'rgba(232, 230, 223, 0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);
    // Edge lines.
    ctx.strokeStyle = COLOURS.lineWhite;
    ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.closePath();
    ctx.stroke();
    // Kerbs: red/white blocks hugging the edge where the road bends hardest.
    for (let i = 0; i < n; i += 2) {
      if (track.curve[i] < 0.0016) continue;
      const p = pts[i];
      const h = track.heading[i];
      const nx = -Math.sin(h);
      const ny = Math.cos(h);
      const red = Math.floor(i / 2) % 2 === 0;
      ctx.fillStyle = red ? COLOURS.kerbRed : COLOURS.kerbWhite;
      ctx.beginPath();
      ctx.arc(p[0] + nx * (half + 2), p[1] + ny * (half + 2), 7, 0, Math.PI * 2);
      ctx.arc(p[0] - nx * (half + 2), p[1] - ny * (half + 2), 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Start / finish line: a checkered band across the asphalt at sample 0.
    const p0 = pts[0];
    const h0 = track.heading[0];
    const nx = -Math.sin(h0);
    const ny = Math.cos(h0);
    const dx = Math.cos(h0);
    const dy = Math.sin(h0);
    const rows = 2;
    const cols = Math.floor(track.width / 12);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const along = (r - 0.5) * 12;
        const across = (c - cols / 2 + 0.5) * 12;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#141414' : '#f5f2e8';
        ctx.fillRect(p0[0] + dx * along + nx * across - 6, p0[1] + dy * along + ny * across - 6, 12, 12);
      }
    }
    void cam;
  }

  function drawCarShape(ctx, car, paint, trim, shape) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 4, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: each shape reads differently from above.
    ctx.fillStyle = paint;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (shape === 'wedge') {
      ctx.moveTo(CAR_LENGTH / 2, 0);
      ctx.lineTo(CAR_LENGTH / 4, -CAR_WIDTH / 2);
      ctx.lineTo(-CAR_LENGTH / 2 + 6, -CAR_WIDTH / 2 + 2);
      ctx.lineTo(-CAR_LENGTH / 2, 0);
      ctx.lineTo(-CAR_LENGTH / 2 + 6, CAR_WIDTH / 2 - 2);
      ctx.lineTo(CAR_LENGTH / 4, CAR_WIDTH / 2);
      ctx.closePath();
    } else if (shape === 'hatch') {
      roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 9);
    } else {
      ctx.moveTo(CAR_LENGTH / 2 - 4, -CAR_WIDTH / 2 + 4);
      ctx.quadraticCurveTo(CAR_LENGTH / 2, 0, CAR_LENGTH / 2 - 4, CAR_WIDTH / 2 - 4);
      ctx.lineTo(-CAR_LENGTH / 2 + 8, CAR_WIDTH / 2);
      ctx.lineTo(-CAR_LENGTH / 2, 0);
      ctx.lineTo(-CAR_LENGTH / 2 + 8, -CAR_WIDTH / 2);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    // Cabin + windshield.
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 12, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 220, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(9, 0, 6, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#16181c';
    const wy = CAR_WIDTH / 2 - 1;
    for (const [wx, wyy] of [[13, -wy], [13, wy], [-13, -wy], [-13, wy]]) {
      ctx.fillRect(wx - 6, wyy - 4, 12, 7);
    }
    // Nose stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(CAR_LENGTH / 2 - 10, -3, 8, 6);
    ctx.restore();
    // Scrape sparks.
    if (car.scrape > 0.15) {
      ctx.save();
      ctx.globalAlpha = car.scrape;
      ctx.fillStyle = '#ffd76a';
      for (let i = 0; i < 6; i++) {
        const a = car.heading + Math.PI + (i - 2.5) * 0.35;
        ctx.beginPath();
        ctx.arc(car.x + Math.cos(a) * 26, car.y + Math.sin(a) * 26, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawMinimap(ctx, track, cars, playerIndex, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = COLOURS.hudPanel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    const pts = track.samples;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
    const pad = 10;
    const sx = (w - pad * 2) / (maxX - minX);
    const sy = (h - pad * 2) / (maxY - minY);
    const s = Math.min(sx, sy);
    const ox = x + pad + ((w - pad * 2) - (maxX - minX) * s) / 2;
    const oy = y + pad + ((h - pad * 2) - (maxY - minY) * s) / 2;
    const map = (px, py) => [ox + (px - minX) * s, oy + (py - minY) * s];
    ctx.strokeStyle = '#c8c4b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [mx, my] = map(p[0], p[1]);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.stroke();
    // Finish marker.
    const [fx, fy] = map(pts[0][0], pts[0][1]);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx - 3, fy - 3, 6, 6);
    cars.forEach((car, i) => {
      const [mx, my] = map(car.x, car.y);
      ctx.fillStyle = i === playerIndex ? COLOURS.hudAccent : car.spec.paint;
      ctx.beginPath();
      ctx.arc(mx, my, i === playerIndex ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawHud(ctx, state) {
    const { w, h } = view;
    const player = state.cars[0];
    const speedKmh = Math.round(Math.hypot(player.vx, player.vy) * RACE.kmhPerPps);
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap + position.
    ctx.fillStyle = COLOURS.hudPanel;
    roundRect(ctx, 16, 14, 208, 86, 12);
    ctx.fill();
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 30, 48);
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = COLOURS.hudAccent;
    ctx.fillText(`P${state.position}/4`, 30, 78);
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillText(fmtTime(state.raceTime), 120, 78);
    // Top-right: speed, big enough to read at a glance.
    ctx.fillStyle = COLOURS.hudPanel;
    roundRect(ctx, w - 196, 14, 180, 86, 12);
    ctx.fill();
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${speedKmh}`, w - 62, 62);
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillStyle = '#c9c4b4';
    ctx.fillText('km/h', w - 30, 62);
    ctx.textAlign = 'left';
    if (player.offTrack) {
      ctx.fillStyle = '#ffb03a';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText('OFF TRACK', w - 180, 90);
    }
    // Bottom-left: minimap.
    drawMinimap(ctx, state.track, state.cars, 0, 16, h - 176, 190, 160);
    // Bottom-right: rivals, in race order.
    ctx.fillStyle = COLOURS.hudPanel;
    roundRect(ctx, w - 216, h - 176, 200, 160, 12);
    ctx.fill();
    ctx.fillStyle = COLOURS.hudText;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('STANDINGS', w - 200, h - 150);
    ctx.font = '400 15px system-ui, sans-serif';
    state.standings.forEach((entry, i) => {
      const yy = h - 126 + i * 26;
      ctx.fillStyle = entry.isPlayer ? COLOURS.hudAccent : COLOURS.hudText;
      ctx.fillText(`P${i + 1}`, w - 200, yy);
      ctx.fillText(entry.name, w - 168, yy);
      ctx.textAlign = 'right';
      ctx.fillText(entry.gap, w - 30, yy);
      ctx.textAlign = 'left';
    });
    // Countdown lights.
    if (state.phase === 'countdown') {
      const cx = w / 2;
      const cy = h / 2 - 60;
      ctx.fillStyle = 'rgba(10, 12, 16, 0.55)';
      ctx.beginPath();
      ctx.arc(cx, cy, 86, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '800 84px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = state.countdownText === 'GO!' ? '#5dd66a' : COLOURS.hudAccent;
      ctx.fillText(state.countdownText, cx, cy + 30);
      ctx.textAlign = 'left';
    }
    if (state.phase === 'racing' && state.message) {
      ctx.font = '700 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = COLOURS.hudAccent;
      ctx.fillText(state.message, w / 2, 140);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  function drawMenu(ctx, menu) {
    const { w, h } = view;
    ctx.save();
    // Dusk gradient sky over the whole screen.
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1d2b4a');
    g.addColorStop(0.55, '#7a4a5e');
    g.addColorStop(1, '#e08a4c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Sun.
    ctx.fillStyle = '#ffcf7d';
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.30, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 207, 125, 0.25)';
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.30, 84, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5f2e8';
    ctx.textAlign = 'center';
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillText('CINDER COAST', w / 2, 118);
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillStyle = COLOURS.hudAccent;
    ctx.fillText('CIRCUIT', w / 2, 186);
    ctx.fillStyle = '#e9e4d6';
    ctx.font = '400 20px system-ui, sans-serif';
    ctx.fillText('Three circuits. Three cars. One finish line. Three laps, four cars.', w / 2, 226);
    // Track cards.
    menu.trackButtons = [];
    menu.tracks.forEach((t, i) => {
      const bw = 300;
      const bx = w / 2 - (menu.tracks.length * (bw + 20)) / 2 + i * (bw + 20) + 10;
      const by = 268;
      const selected = i === menu.trackIndex;
      ctx.fillStyle = selected ? 'rgba(255, 207, 61, 0.92)' : 'rgba(12, 16, 22, 0.72)';
      roundRect(ctx, bx, by, bw, 108, 14);
      ctx.fill();
      ctx.fillStyle = selected ? '#17130a' : '#f5f2e8';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText(t.name, bx + bw / 2, by + 38);
      ctx.font = '400 15px system-ui, sans-serif';
      ctx.fillStyle = selected ? '#4a3d12' : '#c9c4b4';
      ctx.fillText(t.tagline, bx + bw / 2, by + 66);
      ctx.fillText(`${t.laps} laps`, bx + bw / 2, by + 90);
      menu.trackButtons.push({ x: bx, y: by, w: bw, h: 108, index: i });
    });
    // Car cards.
    menu.carButtons = [];
    menu.cars.forEach((c, i) => {
      const bw = 300;
      const bx = w / 2 - (menu.cars.length * (bw + 20)) / 2 + i * (bw + 20) + 10;
      const by = 396;
      const selected = i === menu.carIndex;
      ctx.fillStyle = selected ? 'rgba(255, 207, 61, 0.92)' : 'rgba(12, 16, 22, 0.72)';
      roundRect(ctx, bx, by, bw, 96, 14);
      ctx.fill();
      // Little top-down car swatch.
      ctx.save();
      ctx.translate(bx + 44, by + 48);
      ctx.rotate(0);
      ctx.fillStyle = c.paint;
      roundRect(ctx, -22, -11, 44, 22, 7);
      ctx.fill();
      ctx.fillStyle = c.trim;
      ctx.beginPath();
      ctx.ellipse(-2, 0, 10, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = selected ? '#17130a' : '#f5f2e8';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(c.name, bx + 76, by + 40);
      ctx.font = '400 14px system-ui, sans-serif';
      ctx.fillStyle = selected ? '#4a3d12' : '#c9c4b4';
      ctx.fillText(c.blurb, bx + 76, by + 64);
      ctx.textAlign = 'center';
      menu.carButtons.push({ x: bx, y: by, w: bw, h: 96, index: i });
    });
    // Start button.
    const sw = 320;
    const sh = 64;
    const sx = w / 2 - sw / 2;
    const sy = 528;
    ctx.fillStyle = '#e5484d';
    roundRect(ctx, sx, sy, sw, sh, 14);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText('START RACE', w / 2, sy + 42);
    menu.startButton = { x: sx, y: sy, w: sw, h: sh };
    ctx.fillStyle = 'rgba(245, 242, 232, 0.85)';
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD to drive  ·  Space to brake  ·  M to mute  ·  R to restart', w / 2, 632);
    ctx.restore();
  }

  function drawResults(ctx, results) {
    const { w, h } = view;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 13, 18, 0.78)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.hudAccent;
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText(results.title, w / 2, 110);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = '400 20px system-ui, sans-serif';
    ctx.fillText(results.subtitle, w / 2, 146);
    const bw = 620;
    const bx = w / 2 - bw / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    roundRect(ctx, bx, 180, bw, 300, 16);
    ctx.fill();
    ctx.font = '400 20px system-ui, sans-serif';
    results.rows.forEach((row, i) => {
      const yy = 224 + i * 52;
      ctx.fillStyle = row.isPlayer ? COLOURS.hudAccent : '#f5f2e8';
      ctx.textAlign = 'left';
      ctx.fillText(`P${i + 1}`, bx + 28, yy);
      ctx.fillText(row.name, bx + 96, yy);
      ctx.fillText(row.car, bx + 300, yy);
      ctx.textAlign = 'right';
      ctx.fillText(row.time, bx + bw - 28, yy);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = '#f5f2e8';
    ctx.font = '400 18px system-ui, sans-serif';
    ctx.fillText('Press R or click to race again  ·  Esc for the menu', w / 2, 540);
    ctx.restore();
  }

  function drawPaused(ctx) {
    const { w, h } = view;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 13, 18, 0.6)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = '800 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', w / 2, h / 2);
    ctx.font = '400 18px system-ui, sans-serif';
    ctx.fillText('P or Esc to resume', w / 2, h / 2 + 40);
    ctx.restore();
  }

  return {
    resize,
    get view() {
      return view;
    },
    // One frame: world in camera space, then the HUD in screen space.
    render(state) {
      const { w, h, scale } = view;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (state.phase === 'menu') {
        drawMenu(ctx, state.menu);
        return;
      }
      const player = state.cars[0];
      // Camera: follow the player, clamped to the world.
      const zoom = state.zoom || 0.62;
      const camX = Math.max(w / (2 * zoom), Math.min(2600 - w / (2 * zoom), player.x));
      const camY = Math.max(h / (2 * zoom), Math.min(1700 - h / (2 * zoom), player.y));
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-camX, -camY);
      if (grassPattern) {
        ctx.fillStyle = grassPattern;
        ctx.fillRect(camX - w / (2 * zoom) - 40, camY - h / (2 * zoom) - 40, w / zoom + 80, h / zoom + 80);
      } else {
        ctx.fillStyle = COLOURS.grassLight;
        ctx.fillRect(camX - w / (2 * zoom) - 40, camY - h / (2 * zoom) - 40, w / zoom + 80, h / zoom + 80);
      }
      drawTrack(ctx, state.track, null);
      // Tyre marks.
      for (const car of state.cars) {
        ctx.save();
        for (const t of car.trail) {
          ctx.globalAlpha = Math.max(0, t.a * 0.55);
          ctx.fillStyle = '#1d1f22';
          ctx.fillRect(t.x - 3, t.y - 2, 6, 4);
        }
        ctx.restore();
      }
      // Dust puffs when off track.
      for (const puff of state.particles) {
        ctx.save();
        ctx.globalAlpha = puff.a;
        ctx.fillStyle = puff.colour;
        ctx.beginPath();
        ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Cars, rivals first so the player draws on top.
      for (let i = state.cars.length - 1; i >= 0; i--) {
        const car = state.cars[i];
        drawCarShape(ctx, car, car.spec.paint, car.spec.trim, car.spec.shape);
      }
      ctx.restore();
      drawHud(ctx, state);
      if (state.phase === 'finished') drawResults(ctx, state.results);
      if (state.phase === 'paused') drawPaused(ctx);
    },
  };
}
