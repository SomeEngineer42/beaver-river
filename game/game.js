// Beaver River: a river runs in a ring around the table. Pieces are beavers with logs, and water bounces off logs.
{
const { W, H, TAU, calm, rnd, clamp, dist, any, shuffle, near, turn, loc, note, tune, rush, ell, ring, rr, poly, line, star, at } = Kit;
// ---------- tuning: change these after watching the kids play ----------
const DAY = { grow1: 55, flood: 24, grow2: 55, parade: 15 }, NEXT = { grow1: 'flood', flood: 'grow2', grow2: 'parade' };
// each level: length of the log, drops a garden needs, how big a garden is to hit
const LOG = [250, 230, 205], THIRST = [120, 160, 175], SIZE = [118, 98, 88];
const RAIN = 18;                                                  // seconds before a cloud helps a garden that stays dry
const DROPS = 430, SPEED = 250, HOLD = 3;
// the river: everything within WIDE of a ring this far (R) from the line in the middle
const LINE = 350, R = 262, WIDE = 78, MID = { x: 960, y: 540 };

// where a point is compared with the river: how far from the middle line, and which way is out
function where(x, y) { const nx = clamp(x, MID.x - LINE, MID.x + LINE), dx = x - nx, dy = y - MID.y, d = Math.hypot(dx, dy) || 1; return { d, ox: dx / d, oy: dy / d }; }
// a point on the river, u from 0 to 1 once around, off = how far outside the middle of the river
const LONG = LINE * 4 + TAU * R;
function onRing(u, off = 0) { let s = ((u % 1) + 1) % 1 * LONG; const r = R + off; if (s < LINE * 2) return { x: MID.x - LINE + s, y: MID.y - r }; s -= LINE * 2; if (s < Math.PI * R) { const a = -Math.PI / 2 + s / R; return { x: MID.x + LINE + Math.cos(a) * r, y: MID.y + Math.sin(a) * r }; } s -= Math.PI * R; if (s < LINE * 2) return { x: MID.x + LINE - s, y: MID.y + r }; s -= LINE * 2; const a = Math.PI / 2 + s / R; return { x: MID.x - LINE + Math.cos(a) * r, y: MID.y + Math.sin(a) * r }; }
const flow = (w) => ({ x: -w.oy, y: w.ox });   // clockwise
// how far around the ring a point is, the other way round from onRing
function uOf(x, y) { const w = where(x, y), a = Math.atan2(w.oy, w.ox); if (x > MID.x - LINE && x < MID.x + LINE) return (y < MID.y ? x - MID.x + LINE : LINE * 2 + Math.PI * R + MID.x + LINE - x) / LONG; return (x > MID.x ? LINE * 2 + (a + Math.PI / 2) * R : LINE * 4 + Math.PI * R + ((a - Math.PI / 2 + TAU) % TAU) * R) / LONG; }
// Water comes back either anywhere or a little upstream of someone's log, so nobody can take all of it from the player after them.
let feeds = [];
function drop(q = {}) { const p = onRing(feeds.length && Math.random() < .6 ? any(feeds) - rnd(130, 380) / LONG : Math.random(), rnd(-WIDE * .8, WIDE * .8)), f = flow(where(p.x, p.y)); return Object.assign(q, { x: p.x, y: p.y, vx: f.x * SPEED, vy: f.y * SPEED, off: rnd(-WIDE * .78, WIDE * .78), free: 0, age: 0, out: 0, big: rnd(.75, 1.25) }); }

// ---------- gardens ----------
const HUE = [['#ff6f91', '#ffd23f'], ['#ffb84d', '#fff6df'], ['#b78bff', '#ffe36b'], ['#7fc8ff', '#fff'], ['#ff8a5c', '#ffe9a8']];
function places(p) { const L = p.level, out = L === 1 ? [-95, 95] : [-215, -110, 110, 215], l = out.map((u) => ({ ...loc(p.k, u, p.k === 'top' || p.k.startsWith('bottom') ? 4 : -12), side: 'out' })); if (L === 3) for (const u of [-150, 150]) { const q = loc(p.k, u, -330), w = where(q.x, q.y), f = Math.min(1, 128 / w.d); l.push({ x: clamp(q.x, 960 - LINE, 960 + LINE) + (q.x - clamp(q.x, 960 - LINE, 960 + LINE)) * f, y: 540 + (q.y - 540) * f, side: 'in' }); } return l.filter((q) => !(q.x > W - 170 && q.y < 150)); }
function plant(S, p) { const taken = S.gardens.filter((q) => q.st !== 'gone'), l = places(p).filter((q) => dist(q, p.last || { x: -999, y: 0 }) > 60 && taken.every((o) => dist(o, q) > SIZE[0] * 1.5) && dist(q, MID) > 175), others = taken.map((o) => aimAt(o)), free = l.filter((q) => others.every((o) => dist(o, aimAt(q)) > 250)), q = any(free.length ? free : l.length ? l : places(p)); p.last = q; const c = any(HUE); S.gardens.push({ x: q.x, y: q.y, side: q.side, k: p.k, r: SIZE[p.level - 1], need: THIRST[p.level - 1], got: 0, st: 'dry', c, t: 0, wet: 0, seed: rnd(0, 9), n: any([3, 4, 5]) }); }
function bloom(S, q) { q.st = 'bloom'; q.t = 0; S.bloomed++; tune([523, 659, 784, 1047], .08, .4); Kit.puff(q.x, q.y, [q.c[0], q.c[1], '#fff'], 20); const o = Kit.players[q.k]; for (const p of Kit.active()) if (p === o || dist(p, q) < 330) { Kit.did(p, 'garden'); if (p !== o) break; } S.flowers.push({ x: q.x, y: q.y, c: q.c, n: q.n, seed: q.seed, t: 0 }); if (S.flowers.length > 26) S.flowers.shift(); }

// ---------- logs ----------
// the best place and angle for a log to send water to a garden: used by level 1's self-turning log, the hints and the simulated players
function aimAt(q) { const w = where(q.x, q.y), out = q.side !== 'in', base = { x: q.x - w.ox * (w.d - R), y: q.y - w.oy * (w.d - R) }, f = flow(where(base.x, base.y)), back = out ? 128 : 118, c = { x: base.x - f.x * back, y: base.y - f.y * back }, wc = where(c.x, c.y), x = c.x + wc.ox * (R - wc.d), y = c.y + wc.oy * (R - wc.d); return { x, y, a: Math.atan2(q.y - y, q.x - x) + Math.PI / 2 }; }
function logOf(p) { const h = LOG[p.level - 1] / 2, a = p.log - Math.PI / 2; return { p, x: p.x, y: p.y, ux: Math.cos(a), uy: Math.sin(a), h }; }
function water(S, dt, logs) { for (const q of S.drops) { q.age += dt; const w = where(q.x, q.y), e = w.d - R; if (q.free > 0) q.free -= dt; else if (Math.abs(e) < WIDE + 14) { const f = flow(w), k = Math.min(1, dt * 3.2), pull = (q.off - e) * 1.6; q.vx += (f.x * SPEED * S.rush + w.ox * pull - q.vx) * k; q.vy += (f.y * SPEED * S.rush + w.oy * pull - q.vy) * k; q.out = 0; }
   if (Math.abs(e) > WIDE + 14) { q.out += dt; if (q.out > .85) { drop(q); continue; } }
   q.x += q.vx * dt; q.y += q.vy * dt;
   for (const l of logs) { const dx = q.x - l.x, dy = q.y - l.y, t = clamp(dx * l.ux + dy * l.uy, -l.h, l.h), nx = dx - l.ux * t, ny = dy - l.uy * t, d = Math.hypot(nx, ny); if (d > 27 || !d) continue; const push = 27 - d; q.x += nx / d * push; q.y += ny / d * push; const along = q.vx * l.ux + q.vy * l.uy, into = q.vx * nx / d + q.vy * ny / d; if (into < 0) { const v = Math.max(Math.hypot(q.vx, q.vy), 220) * 1.12, s = Math.abs(along) < 12 ? (Math.random() < .5 ? -1 : 1) : Math.sign(along); q.vx = l.ux * s * v + nx / d * 14; q.vy = l.uy * s * v + ny / d * 14; q.free = .55; q.hit = l.p.k; l.p.wet = .2; } }
   for (const o of S.gardens) if (o.st === 'dry' && (o.x - q.x) ** 2 + (o.y - q.y) ** 2 < o.r * o.r) { o.got++; o.wet = .3; if (Math.random() < .3) Kit.puff(q.x, q.y, '#bfe9ff', 2, { k: 'dot', r: 7, v: 120, d: .35 }); if (o.got % 14 === 0) note(500 + o.got / o.need * 420, 0, .1, .06, 'triangle'); drop(q); if (o.got >= o.need) bloom(S, o); break; } } }
function act(S, a) { S.act = a; S.at = 0; Kit.event(a); if (a !== 'grow1') Kit.say(a === 'grow2' ? 'more' : a, true);
 if (a === 'flood') { S.gardens = S.gardens.filter((q) => q.st !== 'dry'); S.safe = 0; S.on = {}; rush(260, 1.6, .3); note(90, 0, 1.4, .16, 'sine', 60); }
 if (a === 'parade') { S.gardens = []; S.babies = Array.from({ length: 7 }, (_, i) => ({ u: i / 7, hop: 0, s: rnd(.9, 1.15), leaf: any(['#5fbf5a', '#8fd05a', '#49a86a']) })); tune([392, 523, 659, 784, 659, 784, 1047], .13, .4); } }
// everyone's place in the ring around the lodge
const post = (k) => { const P = Kit.list(), i = P.findIndex((p) => p.k === k), order = [...P].sort((a, b) => Math.atan2(Kit.SEATS[a.k].y - 540, Kit.SEATS[a.k].x - 960) - Math.atan2(Kit.SEATS[b.k].y - 540, Kit.SEATS[b.k].x - 960)), n = order.length, s = Kit.SEATS[k], a = n > 3 ? -Math.PI / 2 + order.findIndex((p) => p.k === k) / n * TAU : Math.atan2(s.y - 540, s.x - 960), a0 = n > 3 ? Math.atan2(Kit.SEATS[order[0].k].y - 540, Kit.SEATS[order[0].k].x - 960) + Math.PI / 2 : 0; return { x: MID.x + Math.cos(a + a0) * 262, y: MID.y + Math.sin(a + a0) * 168, a: a + a0 }; };

const game = {
 id: 'beaver-river', name: 'Beaver River', turns: true,
 blurb: 'The flowers are thirsty. Steer the river to them with your log!',
 fresh() { const S = { act: 'grow1', at: 0, drops: Array.from({ length: DROPS }, () => drop()), gardens: [], flowers: [], bloomed: 0, shake: 0, rush: 1, safe: 0, on: {}, babies: [], fly: [] }; for (const p of Kit.list()) { p.log = p.a + Math.PI / 4; p.last = null; plant(S, p); } if (!Kit.list().length) for (const [x, y] of [[300, 120], [1620, 960], [300, 960], [1100, 100]]) S.flowers.push({ x, y, c: any(HUE), n: 4, seed: rnd(0, 9), t: 9 }); return S; },
 step(S, dt) { const P = Kit.active(), grow = S.act.startsWith('grow'); S.at += dt; S.shake = Math.max(0, S.shake - dt); S.rush += ((S.act === 'flood' ? 1.7 : 1) - S.rush) * dt;
  for (const p of P) { p.wet = Math.max(0, (p.wet || 0) - dt); p.doing = S.act.replace(/\d/, '');
   // a level 1 log turns itself toward the player's thirsty garden; the others turn with the piece
   if (p.level === 1) { const o = grow && S.gardens.find((q) => q.k === p.k && q.st === 'dry'), a = o ? Math.atan2(o.y - p.y, o.x - p.x) + Math.PI / 2 : p.a; p.log += turn(a, p.log) * Math.min(1, dt * 7); } else p.log = p.a; }
  feeds = P.filter((p) => Math.abs(where(p.x, p.y).d - R) < WIDE + 40).map((p) => uOf(p.x, p.y));
  water(S, dt, P.map(logOf)); if (P.some((p) => p.wet > 0) && S.t - (S.noise || 0) > .16) { S.noise = S.t; rush(rnd(1100, 1900), .14, .035); }
  for (const q of S.gardens) { q.t += dt; q.wet = Math.max(0, q.wet - dt); if (q.st === 'bloom' && q.t > 1.1) q.st = 'gone'; } S.gardens = S.gardens.filter((q) => q.st !== 'gone'); for (const f of S.flowers) f.t += dt;
  // a garden nobody manages to water gets a little rain, so no one is stuck
  if (grow) for (const q of S.gardens) if (q.st === 'dry' && q.t > (Kit.players[q.k]?.rest > 8 ? 1e9 : RAIN)) { q.rain = true; q.got += dt * q.need / 10; q.wet = .3; if (q.got >= q.need) bloom(S, q); }
  if (grow) { for (const p of P) if (!S.gardens.some((q) => q.k === p.k)) plant(S, p); if (S.at > DAY[S.act]) act(S, NEXT[S.act]); }
  if (S.act === 'flood') { let n = 0; for (const p of P) { const on = dist(p, post(p.k)) < 92; if (on && !S.on[p.k]) { note(392 + n * 80, 0, .3); if (!p.dam) { p.dam = 1; Kit.did(p, 'dam'); } } S.on[p.k] = on; n += on; } const need = Math.max(1, P.length - Math.max(0, Math.floor((S.at - 13) / 3)));   // after a while fewer beavers will do
   if (!S.saved) { S.safe = clamp(S.safe + (n >= need ? dt : -dt * .3), 0, HOLD); if (S.safe >= HOLD || S.at > DAY.flood) { S.saved = .01; S.shake = .6; rush(300, 1, .3); Kit.puff(MID.x, MID.y, ['#bfe9ff', '#fff', '#7fd0f5'], 60, { k: 'dot', v: 900, r: 18, d: 1.2 }); Kit.say('saved', true); tune([523, 659, 784, 1047], .1, .5); } } else { S.saved += dt; if (S.saved > 2.6) { S.saved = 0; act(S, 'grow2'); } } }
  if (S.act === 'parade') { for (const b of S.babies) { b.u += dt * .05; b.hop = Math.max(0, b.hop - dt * 1.6); const q = onRing(b.u); for (const p of P) if (!b.hop && dist(p, q) < 105) this.squeak(q, b, p); } if (S.at > DAY.parade) Kit.finish('Everything is in bloom!', `You grew ${S.bloomed} gardens and kept the baby beavers dry.`); } },
 squeak(q, b, p) { b.hop = 1; note(880, 0, .1, .1, 'triangle', 1320); note(1175, .12, .12, .08, 'triangle', 1568); Kit.puff(q.x, q.y - 30, ['#ff8fb0', '#ffd23f'], 5, { k: 'heart', r: 13 }); if (p && !p.squeaked) { p.squeaked = 1; Kit.did(p, 'baby beaver'); } },
 tap(S, f) { if (S.act === 'parade') for (const b of S.babies) { const q = onRing(b.u); if (dist(q, f) < 90) return this.squeak(q, b, near(Kit.active(), f)); } const o = S.flowers.find((o) => dist(o, f) < 80); if (o) { Kit.puff(o.x, o.y, o.c, 8); note(any([659, 784, 880]), 0, .2); } this.splash(S, f, 200); },
 rub(S, f, d) { this.splash(S, f, Math.min(200, d * 9)); },
 // fingers can push water about too
 splash(S, f, v) { for (const q of S.drops) { const d = dist(q, f); if (d < 80 && d > 1) { q.vx += (q.x - f.x) / d * v; q.vy += (q.y - f.y) / d * v; q.free = .3; } } if (Math.random() < .2) rush(1500, .08, .04); },
 need(S, p) { if (S.act === 'flood') { if (S.saved || S.on[p.k]) return null; return { ...post(p.k), r: 92, a: undefined }; } if (S.act === 'parade') { const l = S.babies.map((b) => ({ ...onRing(b.u + .012), hop: b.hop })).filter((q) => !q.hop), q = near(l, p); return q && !p.squeaked ? { x: q.x, y: q.y, r: 80 } : null; } const o = S.gardens.find((q) => q.k === p.k && q.st === 'dry'); if (!o) return null; const t = aimAt(o); if (dist(p, t) < 40 && (p.level === 1 || Math.abs(turn(t.a, p.log)) < .2)) return p.stuck > 9 ? { x: t.x, y: t.y, r: 84, a: t.a + Math.sin(S.t) * .3 } : null; return { x: t.x, y: t.y, r: 84, a: p.level > 1 ? t.a : undefined, log: t.a }; },
 result: (S) => ({ gardens: S.bloomed }),
 init() { this.bg = Kit.paint(W, H, land); },
 draw(S) { const g = Kit.g, C = Kit.clock, on = Kit.phase === 'play', F = S.act === 'flood'; g.drawImage(this.bg, 0, 0, W, H);
  for (const f of S.flowers) flowers(f.x, f.y, f.c, f.n, f.seed, Math.min(1, f.t * 2), C);
  for (const q of S.gardens) if (q.st === 'dry') garden(q, C, S);
  if (F && !S.saved) { ring(MID.x, MID.y, 118, '#ffffff55', 14); ring(MID.x, MID.y, 118, '#8be36b', 14, -Math.PI / 2, -Math.PI / 2 + TAU * S.safe / HOLD); }
  // the water
  g.lineCap = 'round'; for (const pass of [0, 1]) { g.fillStyle = pass ? '#e4f7ff' : '#8fd6f7'; g.beginPath(); for (const q of S.drops) { const r = (pass ? 5 : 13) * q.big * (q.free > 0 || q.out > 0 ? 1.05 : .9) * Math.min(1, q.age * 3) * (q.out > .5 ? (.85 - q.out) / .35 : 1); if (r <= 0) continue; g.moveTo(q.x + r - (pass ? 4 : 0), q.y - (pass ? 4 : 0)); g.arc(q.x - (pass ? 4 : 0), q.y - (pass ? 4 : 0), r, 0, TAU); } g.fill(); }
  if (F) { g.fillStyle = 'rgba(20,50,80,.34)'; g.fillRect(0, 0, W, H); if (!calm) for (let i = 0; i < 40; i++) { const x = (i * 193 + C * 700) % 2100 - 90, y = (i * 311 + C * 1400) % 1200 - 60; line([[x, y], [x + 12, y + 30]], '#d8f3ff55', 5); } wave(S, C); }
  lodge(S, C);
  for (const q of S.gardens) if (q.rain && q.st === 'dry') { for (let i = 0; i < 9; i++) { const u = calm ? .5 : (C * 1.6 + i * .37) % 1; line([[q.x - 60 + i * 15, q.y - 60 + u * 90], [q.x - 62 + i * 15, q.y - 42 + u * 90]], '#5fb9ea', 6); } for (const [x, y, r] of [[-44, 0, 34], [0, -14, 46], [46, 0, 34]]) ell(q.x + x, q.y - 74 + y, r, r * .8, '#f4f8fb'); }
  if (S.act === 'parade') for (const b of S.babies) { const q = onRing(b.u); baby(q.x, q.y - Math.sin(Math.min(1, b.hop) * Math.PI) * 50, b, C); }
  if (F && !S.saved) for (const p of Kit.active()) { const q = post(p.k), ok = S.on[p.k]; ell(q.x, q.y, 92, 92, ok ? p.look.col + 'bb' : '#fff6df33'); ring(q.x, q.y, 92 + (calm || ok ? 0 : Math.sin(C * 6) * 6), p.look.col, ok ? 14 : 10); if (!ok) at(q.x, q.y, 0, 1, () => Kit.token(p.look, 0, 0, Kit.SEATS[p.k].r * Math.PI / 180, .7)); }
  if (on) for (const p of Kit.active()) { trunk(p); if (Kit.real.on) Kit.glow(p, 84); if (S.act.startsWith('grow') && Kit.hinting(p)) { const t = this.need(S, p); if (t?.log != null) { g.globalAlpha = .4 + (calm ? 0 : Math.sin(C * 5) * .15); const h = LOG[p.level - 1]; at(t.x, t.y, t.log - Math.PI / 2, 1, () => { rr(-h / 2, -24, h, 48, 22, p.look.col); }); g.globalAlpha = 1; } } } },
};
// ---------- pictures ----------
function trunk(p) { const h = LOG[p.level - 1]; at(p.x, p.y, p.log - Math.PI / 2, 1, () => { rr(-h / 2 + 4, -20, h, 52, 22, '#0003'); rr(-h / 2, -26, h, 52, 22, '#7a4a28'); rr(-h / 2 + 4, -22, h - 8, 24, 14, '#9a6237'); for (const x of [-.36, -.2, .22, .37]) line([[h * x, -14], [h * x + 22, -14]], '#6b3f20', 4); ell(h / 2 - 8, 0, 13, 23, '#e3bd86'); ell(h / 2 - 8, 0, 7, 13, '#c99a5f'); }); }
function flowers(x, y, c, n, seed, u, C) { for (let i = 0; i < n; i++) { const a = seed + i * 2.4, r = i ? 40 + (i % 2) * 14 : 0, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r * .8, w = calm ? 0 : Math.sin(C * 1.6 + i + seed) * .08; at(X, Y, w, u * (i ? .82 : 1.05), () => { ell(12, 16, 17, 8, '#4f9d4a', .6); ell(-12, 16, 17, 8, '#5fb156', -.6); for (let k = 0; k < 6; k++) ell(Math.cos(k * 1.047) * 19, Math.sin(k * 1.047) * 19, 14, 14, c[0]); ell(0, 0, 12, 12, c[1]); }); } }
function garden(q, C) { const u = clamp(q.got / q.need, 0, 1), L = Kit.players[q.k]?.look || { col: '#fff' }, z = Math.min(1, q.t * 3); at(q.x, q.y, 0, z, () => { ell(0, 6, q.r, q.r * .92, '#0002'); ell(0, 0, q.r - 6, q.r * .9 - 6, u > .5 ? '#7a5030' : '#b58a5c'); ell(0, 0, q.r - 20, q.r * .9 - 20, u > .5 ? '#6a4226' : '#a67a4c'); });
 ring(q.x, q.y, q.r + 4, '#ffffff66', 12); ring(q.x, q.y, q.r + 4, L.col, 12, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(.001, u));
 for (let i = 0; i < q.n; i++) { const a = q.seed + i * 2.4, r = i ? 40 + (i % 2) * 14 : 0, X = q.x + Math.cos(a) * r, Y = q.y + Math.sin(a) * r * .8, up = clamp(u * q.n - i + .2, .12, 1), lean = (1 - up) * 1.25 * (i % 2 ? 1 : -1), tx = X + Math.sin(lean) * 34, ty = Y + 14 - Math.cos(lean) * 34; line([[X, Y + 14], [(X + tx) / 2 - Math.sin(lean) * 4, (Y + 14 + ty) / 2 - 5], [tx, ty]], up > .6 ? '#5fb156' : '#a39a4a', 7); ell(tx, ty, 11 + up * 4, 11 + up * 4, up > .6 ? q.c[0] : '#c9a07c'); }
 // thirsty: a drop to drink
 if (u < .12) { const b = calm ? 0 : Math.sin(C * 5) * 6, s = Kit.SEATS[q.k]?.r * Math.PI / 180 || 0; at(q.x, q.y, s, 1, () => { ell(0, -18 + b, 37, 37, '#fff6df'); poly([[0, -46 + b], [15, -18 + b], [-15, -18 + b]], '#3d9be0'); ell(0, -12 + b, 17, 16, '#3d9be0'); ell(-6, -12 + b, 4, 6, '#ffffffaa'); }); } }
function beaver(z, sleepy) { at(0, 0, 0, z, () => { ell(0, 40, 40, 14, '#0002'); ell(34, 34, 28, 13, '#5b3a24', .5); ell(0, 18, 34, 34, '#8c5a34'); ell(0, 26, 20, 22, '#c08a58'); ell(-26, -34, 11, 11, '#8c5a34'); ell(26, -34, 11, 11, '#8c5a34'); ell(0, -14, 35, 31, '#9c6539'); ell(0, -2, 20, 15, '#d3a273'); ell(0, -10, 8, 6, '#2f1d12'); rr(-7, 4, 14, 13, 3, '#fff'); if (sleepy) for (const e of [-15, 15]) line([[e - 6, -20], [e, -17], [e + 6, -20]], '#2f1d12', 4); else for (const e of [-15, 15]) { ell(e, -21, 6, 7, '#2f1d12'); ell(e - 2, -23, 2, 2, '#fff'); } }); }
function baby(x, y, b, C) { at(x, y, calm ? 0 : Math.sin(C * 3 + b.u * 40) * .1, b.s, () => { ell(0, 34, 66, 32, b.leaf); line([[-54, 34], [54, 34]], '#ffffff44', 4); beaver(.95); }); }
function lodge(S, C) { const { x, y } = MID; at(x, y, 0, 1, () => { ell(0, 46, 128, 42, '#0002'); poly([[-112, 48], [-62, -52], [0, -84], [62, -52], [112, 48]], '#7a4a28', '#7a4a28', 16); for (const [a, b, c, d] of [[-100, 34, 20, -66], [-70, 46, 74, -30], [-20, 48, 98, 26], [100, 40, -10, -70], [60, 48, -76, -18], [10, 50, -98, 18]]) line([[a, b], [c, d]], '#a06a3c', 13); ell(0, 34, 46, 40, '#2f1d12'); at(-19, 32, 0, 1, () => beaver(.5, S.act !== 'flood' && !S.saved)); at(20, 36, 0, 1, () => beaver(.46, S.act !== 'flood')); }); }
function wave(S, C) { const u = S.saved ? 1 - S.saved / 2 : Math.min(1, S.at / 6), n = Math.max(0, u); for (let i = 0; i < 34; i++) { const a = i / 34 * TAU + C * .5, rx = 470 - n * 62 + Math.sin(C * 3 + i) * 12, ry = 330 - n * 52 + Math.cos(C * 3 + i) * 10; at(MID.x + Math.cos(a) * rx, MID.y + Math.sin(a) * ry, a + Math.PI / 2, 1, () => { ell(0, 0, 52, 30, '#5fb9ea'); ell(-6, 9, 34, 11, '#e4f7ff'); }); } }
function land(g) { g.fillStyle = '#7cc261'; g.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) ell(rnd(0, W), rnd(0, H), rnd(20, 110), rnd(10, 40), any(['#86cb69', '#72b858', '#80c665']) + '77', rnd(-.3, .3)); for (let i = 0; i < 240; i++) { const x = rnd(0, W), y = rnd(0, H); line([[x - 6, y - 10], [x, y], [x + 6, y - 11]], '#5da34a', 4); }
 const path = (r, c) => { g.strokeStyle = c; g.lineWidth = r * 2; g.beginPath(); g.arc(MID.x - LINE, MID.y, R, Math.PI / 2, -Math.PI / 2); g.lineTo(MID.x + LINE, MID.y - R); g.arc(MID.x + LINE, MID.y, R, -Math.PI / 2, Math.PI / 2); g.closePath(); g.stroke(); }; path(WIDE + 26, '#5da34a'); path(WIDE + 18, '#e6cf98'); path(WIDE + 4, '#2f86bf'); path(WIDE - 22, '#3d9bd3');
 for (let i = 0; i < 60; i++) { const q = onRing(i / 60 + rnd(0, .01), any([-1, 1]) * (WIDE + 14)); ell(q.x, q.y, rnd(8, 18), rnd(7, 13), any(['#b9b3a6', '#a19b8f', '#cfc9bb'])); }
 for (const [x, y] of [[70, 80], [190, 60], [1740, 1010], [1860, 950], [70, 1000], [180, 1030], [1690, 70]]) { ell(x + 6, y + 14, 58, 50, '#0002'); ell(x, y, 56, 50, '#3f8f45'); ell(x - 14, y - 12, 36, 30, '#54a855'); } }
Kit.start(game);
}
