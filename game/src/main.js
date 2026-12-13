// Lentera Labirin — the lantern maze.
//
// You are the keeper of a small brass lantern in a garden labyrinth that
// rearranges itself every night. Find the three moon-seeds, then reach the
// glowing gate before the wisps dim your flame. The hedge-maze is dark:
// your lantern reveals only what is near, but the parchment map at the
// right fills in cell by cell as you walk, so a careful keeper charts the
// whole garden. Three nights (levels), each larger and darker, a timed
// and counted run, and a final dawn screen with your score.
//
// Controls: WASD / arrow keys move, mouse click sets a waypoint the keeper
// walks to, Shift dashes (burns oil), Space flares the lantern to reveal
// a wide ring (costs oil), P pauses, R restarts the night, Enter starts.
// Everything is drawn and synthesised here: no assets, no network.

const W = 1280, H = 800;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 7);

// ---------- deterministic random ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- maze generation (recursive backtracker + loops) ----------
function makeMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    cells.push({ x, y, walls: [1, 1, 1, 1], seen: false }); // N E S W
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  const stack = [at(0, 0)]; at(0, 0).seen = true;
  const DIRS = [[0, -1, 0, 2], [1, 0, 1, 3], [0, 1, 2, 0], [-1, 0, 3, 1]];
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const opts = DIRS.filter(([dx, dy]) => { const n = at(cur.x + dx, cur.y + dy); return n && !n.seen; });
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy, w, ow] = opts[Math.floor(rng() * opts.length)];
    const nxt = at(cur.x + dx, cur.y + dy);
    cur.walls[w] = 0; nxt.walls[ow] = 0; nxt.seen = true; stack.push(nxt);
  }
  // Knock out a few extra walls so the garden has loops, not one answer.
  for (let i = 0; i < cols * rows * 0.06; i++) {
    const c = cells[Math.floor(rng() * cells.length)];
    const [dx, dy, w, ow] = DIRS[Math.floor(rng() * 4)];
    const n = at(c.x + dx, c.y + dy);
    if (n) { c.walls[w] = 0; n.walls[ow] = 0; }
  }
  for (const c of cells) c.seen = false;
  return { cols, rows, cells, at };
}

function neighbours(maze, c) {
  const out = [];
  const D = [[0, -1, 0], [1, 0, 1], [0, 1, 2], [-1, 0, 3]];
  for (const [dx, dy, w] of D) {
    if (c.walls[w]) continue;
    const n = maze.at(c.x + dx, c.y + dy);
    if (n) out.push(n);
  }
  return out;
}

function bfsPath(maze, from, to) {
  const key = c => c.y * maze.cols + c.x;
  const prev = new Map([[key(from), null]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (cur === to) break;
    for (const n of neighbours(maze, cur)) {
      if (!prev.has(key(n))) { prev.set(key(n), cur); queue.push(n); }
    }
  }
  if (!prev.has(key(to))) return [];
  const path = [];
  let cur = to;
  while (cur) { path.unshift(cur); cur = prev.get(key(cur)); }
  return path;
}

function farCells(maze, from, rng, count, minDist) {
  const dist = new Map([[from, 0]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    for (const n of neighbours(maze, cur))
      if (!dist.has(n)) { dist.set(n, dist.get(cur) + 1); queue.push(n); }
  }
  const far = [...dist.entries()].filter(([, d]) => d >= minDist).map(([c]) => c);
  const picked = [];
  while (picked.length < count && far.length) {
    const i = Math.floor(rng() * far.length);
    const c = far.splice(i, 1)[0];
    if (picked.every(p => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) > 4)) picked.push(c);
  }
  return { picked, dist };
}

// ---------- audio (WebAudio synth, no files) ----------
let audio = null;
function ensureAudio() {
  if (audio || SHOT) return;
  try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; }
}
function tone(freq, dur, type = 'sine', gain = 0.05, slide = 0) {
  if (!audio) return;
  const t = audio.currentTime;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(audio.destination);
  o.start(t); o.stop(t + dur);
}
const sfx = {
  step: () => tone(180 + Math.random() * 40, 0.05, 'triangle', 0.012),
  seed: () => { tone(880, 0.16, 'sine', 0.05); setTimeout(() => tone(1318, 0.22, 'sine', 0.045), 90); },
  gate: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.05), i * 110)),
  hurt: () => tone(220, 0.25, 'sawtooth', 0.04, -140),
  flare: () => tone(1400, 0.35, 'sine', 0.03, -900),
  dawn: () => [392, 523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.45, 'triangle', 0.05), i * 140)),
};

// ---------- game state ----------
const LEVELS = [
  { cols: 15, rows: 11, wisps: 2, dark: 3.4, name: 'Night I — The Outer Hedge' },
  { cols: 19, rows: 13, wisps: 3, dark: 3.0, name: 'Night II — The Sunken Court' },
  { cols: 23, rows: 15, wisps: 4, dark: 2.6, name: 'Night III — The Heart of Thorns' },
];
let state = 'title'; // title | play | pause | clear | dawn | out
let level = 0, score = 0, totalTime = 0, totalSteps = 0;
let maze, player, wisps, seeds, gate, oil, timeLeft, steps, elapsed, flareT, msg, msgT, trail;

function startNight(n, seedBase) {
  const L = LEVELS[n];
  const rng = mulberry(seedBase + n * 1013);
  maze = makeMaze(L.cols, L.rows, rng);
  const start = maze.at(0, L.rows - 1);
  const { picked, dist } = farCells(maze, start, rng, 8, Math.floor((L.cols + L.rows) * 0.55));
  gate = [...dist.entries()].sort((a, b) => b[1] - a[1])[0][0];
  seeds = picked.filter(c => c !== gate).slice(0, 3).map(c => ({ cell: c, taken: false, bob: rng() * 6 }));
  player = { cell: start, px: start.x, py: start.y, tx: start.x, ty: start.y, moving: 0, face: 1, path: [] };
  wisps = [];
  const wispSpots = picked.filter(c => c !== gate && !seeds.some(s => s.cell === c));
  for (let i = 0; i < L.wisps; i++) {
    const c = wispSpots[i % Math.max(1, wispSpots.length)] || maze.at(L.cols - 1, 0);
    wisps.push({ cell: c, px: c.x, py: c.y, tx: c.x, ty: c.y, moving: 0, wait: rng() * 2, phase: rng() * 6 });
  }
  oil = 100; steps = 0; elapsed = 0; flareT = 0; trail = [];
  timeLeft = 150 + n * 45;
  msg = 'Find the 3 moon-seeds, then reach the gate.'; msgT = 5;
  reveal();
}
function reveal() {
  const r = flareT > 0 ? 6 : LEVELS[level].dark;
  for (const c of maze.cells) {
    const d = Math.hypot(c.x - player.px, c.y - player.py);
    if (d <= r) c.seen = true;
  }
}
function resetRun() { level = 0; score = 0; totalTime = 0; totalSteps = 0; startNight(0, SEED); state = 'play'; }

// ---------- input ----------
const keys = new Set();
addEventListener('keydown', e => {
  ensureAudio();
  const k = e.key.toLowerCase();
  keys.add(k);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (state === 'title' && (k === 'enter' || k === ' ')) resetRun();
  else if ((state === 'dawn' || state === 'out') && (k === 'enter' || k === 'r')) resetRun();
  else if (state === 'play' && k === 'p') state = 'pause';
  else if (state === 'pause' && (k === 'p' || k === 'enter')) state = 'play';
  else if (state === 'play' && k === 'r') startNight(level, SEED + Math.floor(elapsed));
  else if (state === 'play' && k === ' ' && oil >= 12 && flareT <= 0) {
    oil -= 12; flareT = 2.2; sfx.flare(); reveal();
    msg = 'The lantern flares — the garden shows itself.'; msgT = 2.5;
  }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', e => {
  ensureAudio();
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * W / rect.width;
  const my = (e.clientY - rect.top) * H / rect.height;
  if (state === 'title' || state === 'dawn' || state === 'out') { resetRun(); return; }
  if (state !== 'play') return;
  const cell = cellAtPixel(mx, my);
  if (cell && cell.seen) {
    player.path = bfsPath(maze, player.cell, cell).slice(1);
    if (player.path.length) { msg = 'The keeper follows your mark.'; msgT = 1.6; }
  }
});

// ---------- layout ----------
const BOARD = { x: 36, y: 96, w: 884, h: 668 };
function cellSize() { return Math.min(BOARD.w / maze.cols, BOARD.h / maze.rows); }
function boardOrigin() {
  const s = cellSize();
  return { x: BOARD.x + (BOARD.w - s * maze.cols) / 2, y: BOARD.y + (BOARD.h - s * maze.rows) / 2, s };
}
function cellAtPixel(mx, my) {
  const { x, y, s } = boardOrigin();
  const cx = Math.floor((mx - x) / s), cy = Math.floor((my - y) / s);
  return maze.at(cx, cy);
}

// ---------- update ----------
function tryMove(dx, dy) {
  if (player.moving > 0) return;
  const dir = dy < 0 ? 0 : dx > 0 ? 1 : dy > 0 ? 2 : 3;
  if (player.cell.walls[dir]) return;
  const nxt = maze.at(player.cell.x + dx, player.cell.y + dy);
  if (!nxt) return;
  player.cell = nxt; player.tx = nxt.x; player.ty = nxt.y;
  player.moving = 1; player.face = dx !== 0 ? dx : player.face;
  steps++; totalSteps++; sfx.step();
  trail.push({ x: nxt.x, y: nxt.y, a: 0.5 });
  if (trail.length > 60) trail.shift();
}
function update(dt) {
  if (state !== 'play') return;
  elapsed += dt; totalTime += dt; timeLeft -= dt;
  msgT -= dt; flareT = Math.max(0, flareT - dt);
  oil = Math.max(0, oil - dt * 0.55);
  if (timeLeft <= 0 || oil <= 0) { state = 'out'; sfx.hurt(); return; }
  // player glide
  const speed = (keys.has('shift') && oil > 1) ? 7.5 : 4.6;
  if (keys.has('shift') && player.moving > 0) oil = Math.max(0, oil - dt * 3);
  if (player.moving > 0) {
    player.moving = Math.max(0, player.moving - dt * speed);
    const t = 1 - player.moving;
    const fromX = player.tx - Math.sign(player.tx - player.px || 0);
    player.px += (player.tx - player.px) * Math.min(1, dt * speed * 1.6);
    player.py += (player.ty - player.py) * Math.min(1, dt * speed * 1.6);
    if (player.moving === 0) { player.px = player.tx; player.py = player.ty; onArrive(); }
  } else {
    let dx = 0, dy = 0;
    if (keys.has('arrowleft') || keys.has('a')) dx = -1;
    else if (keys.has('arrowright') || keys.has('d')) dx = 1;
    else if (keys.has('arrowup') || keys.has('w')) dy = -1;
    else if (keys.has('arrowdown') || keys.has('s')) dy = 1;
    if (dx || dy) { player.path = []; tryMove(dx, dy); }
    else if (player.path.length) {
      const nxt = player.path[0];
      const ddx = nxt.x - player.cell.x, ddy = nxt.y - player.cell.y;
      if (Math.abs(ddx) + Math.abs(ddy) === 1) { player.path.shift(); tryMove(ddx, ddy); }
      else player.path = [];
    }
  }
  reveal();
  // wisps wander, drifting toward the keeper when close
  for (const w of wisps) {
    w.phase += dt * 3;
    if (w.moving > 0) {
      w.moving = Math.max(0, w.moving - dt * 2.1);
      w.px += (w.tx - w.px) * Math.min(1, dt * 3.4);
      w.py += (w.ty - w.py) * Math.min(1, dt * 3.4);
      if (w.moving === 0) { w.px = w.tx; w.py = w.ty; }
    } else {
      w.wait -= dt;
      if (w.wait <= 0) {
        w.wait = 0.4 + Math.random() * 0.9;
        const opts = neighbours(maze, w.cell);
        if (opts.length) {
          let pick = opts[Math.floor(Math.random() * opts.length)];
          const near = Math.hypot(w.cell.x - player.cell.x, w.cell.y - player.cell.y) < 5;
          if (near && Math.random() < 0.65) {
            const path = bfsPath(maze, w.cell, player.cell);
            if (path.length > 1) pick = path[1];
          }
          w.cell = pick; w.tx = pick.x; w.ty = pick.y; w.moving = 1;
        }
      }
    }
    if (Math.hypot(w.px - player.px, w.py - player.py) < 0.45) {
      oil = Math.max(0, oil - 16); sfx.hurt();
      msg = 'A wisp brushes the flame — oil spills!'; msgT = 2.5;
      w.cell = maze.at(maze.cols - 1, 0); w.px = w.tx = w.cell.x; w.py = w.ty = w.cell.y; w.moving = 0; w.wait = 2;
    }
  }
  for (const t of trail) t.a -= dt * 0.08;
}
function onArrive() {
  for (const s of seeds) {
    if (!s.taken && s.cell === player.cell) {
      s.taken = true; score += 150; oil = Math.min(100, oil + 18); sfx.seed();
      const left = seeds.filter(x => !x.taken).length;
      msg = left ? `Moon-seed gathered. ${left} still sleeping in the dark.` : 'All moon-seeds gathered — the gate is open!';
      msgT = 3;
    }
  }
  if (player.cell === gate) {
    if (seeds.every(s => s.taken)) {
      const bonus = Math.round(timeLeft) * 2 + Math.round(oil) * 3;
      score += 300 + bonus;
      if (level >= LEVELS.length - 1) { state = 'dawn'; sfx.dawn(); }
      else { level++; sfx.gate(); startNight(level, SEED); msg = LEVELS[level].name; msgT = 3.5; }
    } else {
      msg = 'The gate is sealed. Moon-seeds first, keeper.'; msgT = 2.5;
    }
  }
}

// ---------- drawing ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function draw() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a1128'); g.addColorStop(0.6, '#0d1b2e'); g.addColorStop(1, '#071018');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // stars
  const rng = mulberry(99);
  ctx.fillStyle = 'rgba(255,244,200,0.7)';
  for (let i = 0; i < 130; i++) {
    const x = rng() * W, y = rng() * 300, r = rng() * 1.6;
    ctx.globalAlpha = 0.25 + rng() * 0.6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // moon
  const mg = ctx.createRadialGradient(1170, 74, 8, 1170, 74, 90);
  mg.addColorStop(0, 'rgba(255,240,190,0.95)'); mg.addColorStop(0.35, 'rgba(255,230,160,0.35)'); mg.addColorStop(1, 'rgba(255,230,160,0)');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(1170, 74, 90, 0, 7); ctx.fill();
  ctx.fillStyle = '#f7e8b0'; ctx.beginPath(); ctx.arc(1170, 74, 30, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(210,190,130,0.5)';
  ctx.beginPath(); ctx.arc(1158, 64, 6, 0, 7); ctx.arc(1182, 86, 4, 0, 7); ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3d98b';
  ctx.font = '700 40px Georgia, serif';
  ctx.fillText('Lentera Labirin', 36, 54);
  ctx.font = 'italic 17px Georgia, serif'; ctx.fillStyle = '#b8c7dd';
  ctx.fillText(LEVELS[level].name + '  ·  gather the moon-seeds, reach the gate', 38, 80);

  drawBoard();
  drawPanel();
  if (state === 'title') overlay('Lentera Labirin',
    ['The garden rearranges itself at night. Your lantern is small,',
     'but the parchment map remembers every path you walk.',
     '',
     'WASD / arrows — move      Click — set a waypoint',
     'Shift — dash (burns oil)   Space — flare the lantern',
     'P — pause    R — restart the night',
     '',
     'Gather 3 moon-seeds, then reach the glowing gate.',
     'Beware the wisps: they spill your oil.'],
    'Press Enter or click to light the lantern');
  if (state === 'pause') overlay('Paused', ['The flame waits, patient as ever.'], 'Press P to continue');
  if (state === 'out') overlay('The flame goes out',
    [`Night ${level + 1} swallows the garden path.`,
     `Score ${score} · steps ${totalSteps} · time ${fmt(totalTime)}`],
    'Press Enter to try the three nights again');
  if (state === 'dawn') overlay('Dawn breaks over the garden',
    ['Every moon-seed is planted, every gate behind you.',
     `Final score ${score}`,
     `Total steps ${totalSteps} · total time ${fmt(totalTime)}`,
     'The hedges sleep. The keeper rests.'],
    'Press Enter to walk the labyrinth again');
}
function fmt(s) { const m = Math.floor(s / 60), ss = Math.floor(s % 60); return `${m}:${String(ss).padStart(2, '0')}`; }
function overlay(title, lines, foot) {
  ctx.fillStyle = 'rgba(4,8,18,0.72)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7e8b0'; ctx.font = '700 58px Georgia, serif';
  ctx.fillText(title, W / 2, 250);
  ctx.font = '21px Georgia, serif'; ctx.fillStyle = '#dbe6f5';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 320 + i * 34));
  ctx.font = 'italic 20px Georgia, serif'; ctx.fillStyle = '#f3d98b';
  ctx.fillText(foot, W / 2, 320 + lines.length * 34 + 46);
  ctx.textAlign = 'left';
}
function drawBoard() {
  const { x: ox, y: oy, s } = boardOrigin();
  // parchment ground
  ctx.fillStyle = '#12263a';
  roundRect(ox - 14, oy - 14, s * maze.cols + 28, s * maze.rows + 28, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(243,217,139,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  const now = performance.now() / 1000;
  for (const c of maze.cells) {
    const cx = ox + c.x * s, cy = oy + c.y * s;
    const d = Math.hypot(c.x - player.px, c.y - player.py);
    const lit = Math.max(0, 1 - d / (flareT > 0 ? 7 : LEVELS[level].dark + 1.2));
    if (!c.seen && lit <= 0.02) {
      ctx.fillStyle = '#0a1626'; ctx.fillRect(cx, cy, s, s);
      continue;
    }
    // garden floor: chequered moss, brighter near the lantern
    const base = (c.x + c.y) % 2 ? [26, 54, 44] : [30, 62, 50];
    const warm = lit * 70;
    ctx.fillStyle = `rgb(${base[0] + warm},${base[1] + warm * 0.8},${base[2] + warm * 0.3})`;
    ctx.fillRect(cx, cy, s, s);
    if (lit < 0.25) { ctx.fillStyle = 'rgba(6,12,24,0.55)'; ctx.fillRect(cx, cy, s, s); }
  }
  // trail of footprints
  for (const t of trail) {
    if (t.a <= 0) continue;
    ctx.fillStyle = `rgba(255,220,150,${Math.max(0, t.a) * 0.35})`;
    ctx.beginPath(); ctx.arc(ox + (t.x + 0.5) * s, oy + (t.y + 0.5) * s, s * 0.09, 0, 7); ctx.fill();
  }
  // gate
  if (gate.seen) {
    const gx = ox + (gate.x + 0.5) * s, gy = oy + (gate.y + 0.5) * s;
    const open = seeds.every(x => x.taken);
    const pulse = 0.75 + Math.sin(now * 3) * 0.25;
    const gg = ctx.createRadialGradient(gx, gy, 2, gx, gy, s * 1.1);
    gg.addColorStop(0, open ? `rgba(255,230,150,${0.9 * pulse})` : 'rgba(150,170,220,0.5)');
    gg.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy, s * 1.1, 0, 7); ctx.fill();
    ctx.strokeStyle = open ? '#ffe9a8' : '#8fa8cc'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(gx, gy, s * 0.34, Math.PI, 0); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gx - s * 0.34, gy); ctx.lineTo(gx - s * 0.34, gy + s * 0.36);
    ctx.moveTo(gx + s * 0.34, gy); ctx.lineTo(gx + s * 0.34, gy + s * 0.36);
    ctx.stroke();
    ctx.fillStyle = open ? '#fff3c4' : '#aebfe0';
    ctx.font = `700 ${Math.max(11, s * 0.3)}px Georgia, serif`; ctx.textAlign = 'center';
    ctx.fillText(open ? 'EXIT' : '🔒', gx, gy + s * 0.18); ctx.textAlign = 'left';
  }
  // moon-seeds
  for (const sd of seeds) {
    if (sd.taken || !sd.cell.seen) continue;
    const sx = ox + (sd.cell.x + 0.5) * s, sy = oy + (sd.cell.y + 0.5) * s + Math.sin(now * 2.4 + sd.bob) * s * 0.07;
    const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, s * 0.55);
    sg.addColorStop(0, 'rgba(190,240,255,0.95)'); sg.addColorStop(1, 'rgba(190,240,255,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, s * 0.55, 0, 7); ctx.fill();
    ctx.fillStyle = '#dff6ff';
    ctx.beginPath(); ctx.arc(sx, sy, s * 0.16, 0, 7); ctx.fill();
    ctx.fillStyle = '#7fd4c1';
    ctx.beginPath(); ctx.ellipse(sx + s * 0.12, sy - s * 0.18, s * 0.13, s * 0.06, -0.7, 0, 7); ctx.fill();
  }
  // hedge walls
  ctx.lineCap = 'round';
  for (const c of maze.cells) {
    if (!c.seen) continue;
    const cx = ox + c.x * s, cy = oy + c.y * s;
    const d = Math.hypot(c.x - player.px, c.y - player.py);
    const lit = Math.max(0.25, 1 - d / (LEVELS[level].dark + 2));
    ctx.strokeStyle = `rgba(${40 + lit * 60},${110 + lit * 70},${70 + lit * 40},1)`;
    ctx.lineWidth = Math.max(3, s * 0.16);
    const seg = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    if (c.walls[0]) seg(cx, cy, cx + s, cy);
    if (c.walls[1]) seg(cx + s, cy, cx + s, cy + s);
    if (c.walls[2]) seg(cx, cy + s, cx + s, cy + s);
    if (c.walls[3]) seg(cx, cy, cx, cy + s);
    // hedge berries on lit walls
    if (lit > 0.6 && (c.x * 7 + c.y * 13) % 5 === 0) {
      ctx.fillStyle = 'rgba(255,120,140,0.8)';
      ctx.beginPath(); ctx.arc(cx + s * 0.5, cy + s * 0.08, 2.2, 0, 7); ctx.fill();
    }
  }
  // wisps
  for (const w of wisps) {
    const wx = ox + (w.px + 0.5) * s, wy = oy + (w.py + 0.5) * s + Math.sin(w.phase) * s * 0.1;
    const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, s * 0.7);
    wg.addColorStop(0, 'rgba(170,200,255,0.9)'); wg.addColorStop(1, 'rgba(120,150,255,0)');
    ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(wx, wy, s * 0.7, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8f1ff'; ctx.beginPath(); ctx.arc(wx, wy, s * 0.17, 0, 7); ctx.fill();
    ctx.fillStyle = '#24365e';
    ctx.beginPath(); ctx.arc(wx - s * 0.06, wy - s * 0.02, s * 0.035, 0, 7);
    ctx.arc(wx + s * 0.06, wy - s * 0.02, s * 0.035, 0, 7); ctx.fill();
  }
  // keeper + lantern glow
  const px = ox + (player.px + 0.5) * s, py = oy + (player.py + 0.5) * s;
  const flick = 1 + Math.sin(now * 11) * 0.04 + Math.sin(now * 23) * 0.03;
  const R = s * (flareT > 0 ? 6.4 : LEVELS[level].dark + 0.9) * flick;
  const lg = ctx.createRadialGradient(px, py, 4, px, py, R);
  lg.addColorStop(0, 'rgba(255,205,110,0.34)');
  lg.addColorStop(0.55, 'rgba(255,180,80,0.13)');
  lg.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(px, py, R, 0, 7); ctx.fill();
  // cloak
  ctx.fillStyle = '#7a3b2e';
  ctx.beginPath(); ctx.ellipse(px, py + s * 0.12, s * 0.24, s * 0.3, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#f2c99a'; ctx.beginPath(); ctx.arc(px, py - s * 0.16, s * 0.17, 0, 7); ctx.fill();
  ctx.fillStyle = '#4a2c20';
  ctx.beginPath(); ctx.arc(px, py - s * 0.22, s * 0.18, Math.PI, 0); ctx.fill();
  ctx.fillRect(px - s * 0.24, py - s * 0.24, s * 0.48, s * 0.07);
  // lantern in hand
  const lx = px + player.face * s * 0.34, ly = py + s * 0.08 + Math.sin(now * 5) * 2;
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2;
  ctx.strokeRect(lx - s * 0.11, ly - s * 0.14, s * 0.22, s * 0.28);
  ctx.fillStyle = '#ffd977'; ctx.beginPath(); ctx.arc(lx, ly, s * 0.085 * flick, 0, 7); ctx.fill();
  // waypoint marker
  if (player.path.length) {
    const t = player.path[player.path.length - 1];
    ctx.strokeStyle = 'rgba(255,230,150,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ox + (t.x + 0.5) * s, oy + (t.y + 0.5) * s, s * 0.3, 0, 7); ctx.stroke();
  }
}
function drawPanel() {
  const x = 948, y = 96, w = 296;
  ctx.fillStyle = 'rgba(16,30,52,0.92)';
  roundRect(x, y, w, 668, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(243,217,139,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#f3d98b'; ctx.font = '700 24px Georgia, serif';
  ctx.fillText('Parchment map', x + 22, y + 40);
  ctx.font = 'italic 14px Georgia, serif'; ctx.fillStyle = '#a9bed8';
  ctx.fillText('it fills as you walk', x + 22, y + 62);
  // minimap
  const ms = Math.min((w - 44) / maze.cols, 300 / maze.rows);
  const mx = x + (w - ms * maze.cols) / 2, my = y + 78;
  ctx.fillStyle = '#e8dcc0';
  roundRect(mx - 8, my - 8, ms * maze.cols + 16, ms * maze.rows + 16, 8); ctx.fill();
  for (const c of maze.cells) {
    if (!c.seen) continue;
    const cx = mx + c.x * ms, cy = my + c.y * ms;
    ctx.fillStyle = '#cbbd97'; ctx.fillRect(cx, cy, ms, ms);
    ctx.strokeStyle = '#5c6e4a'; ctx.lineWidth = Math.max(1.4, ms * 0.22);
    const seg = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    if (c.walls[0]) seg(cx, cy, cx + ms, cy);
    if (c.walls[1]) seg(cx + ms, cy, cx + ms, cy + ms);
    if (c.walls[2]) seg(cx, cy + ms, cx + ms, cy + ms);
    if (c.walls[3]) seg(cx, cy, cx, cy + ms);
  }
  for (const sd of seeds) if (!sd.taken && sd.cell.seen) {
    ctx.fillStyle = '#2e8fb8';
    ctx.beginPath(); ctx.arc(mx + (sd.cell.x + 0.5) * ms, my + (sd.cell.y + 0.5) * ms, Math.max(2.5, ms * 0.3), 0, 7); ctx.fill();
  }
  if (gate.seen) {
    ctx.fillStyle = '#c9862b';
    ctx.font = `700 ${Math.max(11, ms)}px Georgia, serif`; ctx.textAlign = 'center';
    ctx.fillText('★', mx + (gate.x + 0.5) * ms, my + (gate.y + 0.72) * ms); ctx.textAlign = 'left';
  }
  ctx.fillStyle = '#b03a2e';
  ctx.beginPath(); ctx.arc(mx + (player.px + 0.5) * ms, my + (player.py + 0.5) * ms, Math.max(3, ms * 0.34), 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 1.6; ctx.stroke();

  let yy = my + ms * maze.rows + 52;
  const row = (label, value) => {
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#a9bed8'; ctx.fillText(label, x + 22, yy);
    ctx.font = '700 20px Georgia, serif'; ctx.fillStyle = '#f7e8b0';
    ctx.textAlign = 'right'; ctx.fillText(value, x + w - 22, yy); ctx.textAlign = 'left';
    yy += 34;
  };
  row('Moon-seeds', `${seeds.filter(s => s.taken).length} / 3`);
  row('Time left', fmt(Math.max(0, timeLeft)));
  row('Steps', String(steps));
  row('Score', String(score));
  // oil bar
  ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#a9bed8';
  ctx.fillText('Lantern oil', x + 22, yy); yy += 12;
  ctx.fillStyle = '#24365e'; roundRect(x + 22, yy, w - 44, 16, 8); ctx.fill();
  const og = ctx.createLinearGradient(x + 22, 0, x + w - 22, 0);
  og.addColorStop(0, '#ff9d45'); og.addColorStop(1, '#ffd977');
  ctx.fillStyle = og;
  if (oil > 1) { roundRect(x + 22, yy, (w - 44) * oil / 100, 16, 8); ctx.fill(); }
  yy += 44;
  ctx.font = 'italic 15px Georgia, serif'; ctx.fillStyle = '#dbe6f5';
  if (msgT > 0 && msg) wrapText(msg, x + 22, yy, w - 44, 21);
  ctx.font = '13px Georgia, serif'; ctx.fillStyle = '#7e93b3';
  ctx.fillText('WASD move · click waypoint · Shift dash', x + 22, y + 668 - 40);
  ctx.fillText('Space flare · P pause · R restart', x + 22, y + 668 - 18);
}
function wrapText(text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, yy); yy += lh; line = word; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

// ---------- screenshot staging (?shot=start|play|gate|dawn) ----------
function stageShot() {
  resetRun();
  if (SHOT === 'start') { state = 'title'; return; }
  // walk the keeper part-way along the true solution so the map is honest
  const path = bfsPath(maze, player.cell, gate);
  const walkTo = (cell) => {
    const p = bfsPath(maze, player.cell, cell);
    for (const c of p.slice(1)) { player.cell = c; player.px = player.tx = c.x; player.py = player.ty = c.y; steps++; trail.push({ x: c.x, y: c.y, a: 0.4 }); reveal(); }
  };
  if (SHOT === 'play') {
    walkTo(path[Math.floor(path.length * 0.45)]);
    elapsed = 42; timeLeft -= 42; oil = 78;
  } else if (SHOT === 'gate') {
    for (const s of seeds) { walkTo(s.cell); s.taken = true; }
    score = 450;
    const near = bfsPath(maze, player.cell, gate);
    walkTo(near[Math.max(0, near.length - 3)]);
    elapsed = 96; timeLeft -= 96; oil = 64; msg = 'All moon-seeds gathered — the gate is open!'; msgT = 9;
  } else if (SHOT === 'dawn') {
    level = 2; startNight(2, SEED);
    for (const c of maze.cells) c.seen = true;
    for (const s of seeds) s.taken = true;
    player.cell = gate; player.px = player.tx = gate.x; player.py = player.ty = gate.y;
    score = 2840; totalSteps = 412; totalTime = 386; steps = 168; state = 'dawn';
  }
  reveal();
}

// ---------- boot ----------
startNight(0, SEED);
if (SHOT) stageShot();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
