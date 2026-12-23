// Alchemist Creations: Equivalent Exchange and Mutagen, as you see them. Same deal as toy.js: siege.js hands over its tools
// (initAlchemy), then calls event() for each game event and sync() once a frame. Looks only.
// - Equivalent Exchange: a gold transmutation circle turns under the pet; one snaps open in front of it, a gold orb with two
//   sparks winding round it flies through, and the health it takes comes out of the pest as gold and flies back to the pet.
// - Mutagen: a glass syringe full of the pet's own chemical sticks in a pest and empties. Injected pests bubble and wobble
//   with a DNA strand turning over them, then burst into goo when they die.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pt, burst, glow } from './jaeger.js?v=2';

let C = null;
const rr = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, HALF = Math.PI / 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), out3 = f => 1 - (1 - f) ** 3;
const cols = new Map(), col = hex => { let c = cols.get(hex); if (!c) cols.set(hex, c = new THREE.Color(hex)); return c; };
const GOLD = 0xffc021, PALE = 0xfff2b0, AMBER = 0xff9512;
// [chemical, second colour], from each pet's art
const LOOK = {
  'alchemy-solvent': [0x3fe0b8, 0xf2ead6], 'alchemy-salt': [0xffb79a, 0xffffff], 'alchemy-grimroire': [0x28d6a0, 0xb0304a], 'alchemy-sublimation': [0x8f8cff, 0xd6d4ff], 'alchemy-catalystmoth': [0xc04fe0, 0xffb040],
  'alchemy-calcination': [0xff7a2a, 0xffe0a8], 'alchemy-athanor': [0xff6a1f, 0xffd050], 'alchemy-elixerangel': [0x5ff0d8, 0xffffff], 'alchemy-aetherwisp': [0x8a6bff, 0xffe07a], 'alchemy-alchemicalchimera': [0xb04ff0, 0x4fd08a],
  'alchemy-sulfursalamander': [0xffe22e, 0xff8a1f], 'alchemy-vaporphantom': [0x55f0dc, 0x8a9cff], 'alchemy-crystalexperiment': [0xff6f9c, 0x46dccb], 'alchemy-mortarbrute': [0xb45cf5, 0xe4c8ff], 'alchemy-runeguardian': [0xffa826, 0x6f8cd8],
  'alchemy-flaskmimic': [0xff5a72, 0xffb8c4], 'alchemy-powerbomber': [0xff7f2a, 0x9a5cd0], 'alchemy-automaton': [0x35e6b0, 0xe08a4a], 'alchemy-elixrserpent': [0x9a4cff, 0x5fe6ff], 'alchemy-mushroombrewer': [0x3fe0a0, 0xc060e0],
  'alchemy-cauldronbeast': [0xc25cff, 0xf0a0ff], 'alchemy-golem': [0xff3a4a, 0xffc040], 'alchemy-potionimp': [0x7dff3a, 0xb060f0],
};
const look = id => LOOK[C.towerObjs.get(id)?.userData.t?.spec.pet] || LOOK['alchemy-potionimp'];

// ---------- the transmutation circle ----------
let circleT = null, splatT = null;
function circleTex() {
  if (circleT) return circleT;
  const c = document.createElement('canvas'); c.width = c.height = 512; const k = c.getContext('2d'); k.translate(256, 256); k.lineJoin = k.lineCap = 'round';
  const ring = (r, w) => { k.lineWidth = w; k.beginPath(); k.arc(0, 0, r, 0, TAU); k.stroke(); };
  const poly = (n, r, a0, w) => { k.lineWidth = w; k.beginPath(); for (let i = 0; i < n; i++) k[i ? 'lineTo' : 'moveTo'](Math.cos(a0 + i / n * TAU) * r, Math.sin(a0 + i / n * TAU) * r); k.closePath(); k.stroke(); };
  const draw = () => {
    ring(240, 11); ring(186, 7); poly(3, 186, -HALF, 9); poly(3, 186, HALF, 9); ring(92, 8); poly(4, 92, 0, 6); ring(30, 8); k.beginPath(); k.arc(0, 0, 10, 0, TAU); k.fill();
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; if (i % 4 === 0) continue; k.lineWidth = 5; k.beginPath(); k.moveTo(Math.cos(a) * 204, Math.sin(a) * 204); k.lineTo(Math.cos(a) * 224, Math.sin(a) * 224); k.stroke(); }
    // the metals, round the rim: gold, silver, mercury, copper, iron, and salt
    for (let i = 0; i < 6; i++) {
      k.save(); k.rotate(i / 6 * TAU); k.translate(0, -213); k.lineWidth = 5; const L = (...p) => { k.beginPath(); p.forEach(([x, y], q) => k[q ? 'lineTo' : 'moveTo'](x, y)); k.stroke(); }, O = (x, y, r, a = 0, b = TAU) => { k.beginPath(); k.arc(x, y, r, a, b); k.stroke(); };
      if (i === 0) { O(0, 0, 14); O(0, 0, 2); } else if (i === 1) { O(0, 0, 14, .9, TAU - .9); O(8, 0, 11, 1.3, TAU - 1.3); } else if (i === 2) { O(0, -1, 7); O(0, -14, 7, .2, Math.PI - .2); L([0, 6], [0, 17]); L([-6, 12], [6, 12]); }
      else if (i === 3) { O(0, -6, 8); L([0, 2], [0, 16]); L([-7, 9], [7, 9]); } else if (i === 4) { O(-3, 4, 9); L([3, -2], [13, -12]); L([4, -13], [13, -12], [12, -3]); } else { O(0, 0, 14); L([-14, 0], [14, 0]); }
      k.restore();
    }
  };
  k.strokeStyle = k.fillStyle = 'rgba(255,190,60,1)'; k.shadowColor = 'rgba(255,170,30,1)'; k.shadowBlur = 16; draw(); k.shadowBlur = 0; k.strokeStyle = k.fillStyle = '#fff8dc'; draw();
  circleT = new THREE.CanvasTexture(c); circleT.colorSpace = THREE.SRGBColorSpace; circleT.anisotropy = 4; return circleT;
}
function splatTex() {
  if (splatT) return splatT;
  const c = document.createElement('canvas'); c.width = c.height = 256; const k = c.getContext('2d'); k.fillStyle = '#fff'; k.beginPath(); k.arc(128, 128, 58, 0, TAU); k.fill(); k.strokeStyle = '#fff'; k.lineCap = 'round';
  for (let i = 0; i < 15; i++) { const a = i / 15 * TAU + (i * 7 % 5) * .05, r = 70 + (i * 37 % 46); k.lineWidth = 13 + i * 5 % 9; k.beginPath(); k.moveTo(128, 128); k.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); k.stroke(); k.beginPath(); k.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 6 + i * 11 % 9, 0, TAU); k.fill(); }
  return splatT = new THREE.CanvasTexture(c);
}
const plane = new THREE.PlaneGeometry(2, 2);
const decal = (map, color, op = 1) => new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
const flat = (m, x, y, z) => { m.rotation.x = -HALF; m.position.set(x, y, z); return m; };

// ---------- the pets ----------
const seats = new Map();
function pets(gdt, time) {
  for (const o of C.towerObjs.values()) {
    const u = o.userData, t = u.t; if (t?.spec.role !== 'Alchemist') continue;
    let v = seats.get(t.id); if (v && v.m.parent !== C.board()) { v.m.material.dispose(); seats.delete(t.id); v = null; }
    if (!v) { v = { m: flat(decal(circleTex(), 0xffffff, 0), 0, .1, 0), k: 0, a: 0 }; v.m.renderOrder = 1; C.board().add(v.m); seats.set(t.id, v); }
    v.k = Math.max(0, v.k - gdt * 2.4); v.a += gdt * (.35 + v.k * 7); v.m.position.set(o.position.x, .155, o.position.z); v.m.rotation.z = v.a; v.m.scale.setScalar(.74 * (1 + .16 * v.k)); v.m.material.opacity = .5 + .1 * Math.sin(time * 2 + t.id) + .45 * v.k;
    if (Math.random() < gdt * (2 + v.k * 16)) { const a = rr(0, TAU), r = rr(.4, .72); pt(1, o.position.x + Math.sin(a) * r, .15, o.position.z + Math.cos(a) * r, 0, rr(.4, .9), 0, rr(.5, .9), .1, .03, GOLD, .9); }
    // it draws itself up as the circle opens, then rocks back as the orb leaves; a flick of the arm for the syringes
    u.ax = Math.max(0, (u.ax || 0) - gdt * 3.4); u.am = Math.max(0, (u.am || 0) - gdt * 3.6); const b = u.body, f = b.rotation.y, q = u.ax, lean = -.2 * Math.sin(q * Math.PI) + .3 * Math.sin(u.am * Math.PI) * (u.am > .5 ? -1 : 1);
    b.rotation.order = 'YXZ'; b.rotation.x = lean; b.position.x = Math.sin(f) * lean * .55; b.position.z = Math.cos(f) * lean * .55;
  }
  for (const [id, v] of seats) if (C.towerObjs.get(id)?.userData.t.spec.role !== 'Alchemist') { v.m.material.dispose(); v.m.removeFromParent(); seats.delete(id); }
}

// ---------- in flight ----------
let coreG = null, haloM = null, coreM = null, syr = null; const shots = new Map();
function makeOrb() {
  coreG ||= new THREE.SphereGeometry(1, 20, 14); coreM ||= new THREE.MeshBasicMaterial({ color: 0xfffbe0, toneMapped: false }); haloM ||= new THREE.SpriteMaterial({ map: C.softTex(), color: GOLD, transparent: true, opacity: .95, depthWrite: false, toneMapped: false });
  const g = new THREE.Group(), c = new THREE.Mesh(coreG, coreM), h = new THREE.Sprite(haloM); c.scale.setScalar(.115); h.scale.setScalar(.72); g.add(h, c); return g;
}
function makeSyringe(color) {   // points along +z
  if (!syr) {
    const cyl = (r0, r1, l, z, n = 14) => { const g = new THREE.CylinderGeometry(r0, r1, l, n); g.rotateX(HALF); g.translate(0, 0, z); return g; };
    syr = { glass: cyl(.085, .085, .4, 0), liquid: cyl(.066, .066, .36, 0), metal: mergeGeometries([cyl(.009, .013, .24, .36, 8), cyl(.03, .05, .06, .23), cyl(.1, .1, .025, .2), cyl(.13, .13, .028, -.2)]), rod: mergeGeometries([cyl(.02, .02, .26, -.31, 8), cyl(.075, .075, .03, -.45), cyl(.07, .07, .035, -.18)]),
      gm: new THREE.MeshStandardMaterial({ color: 0xeaf8ff, transparent: true, opacity: .34, roughness: .06, depthWrite: false }), mm: new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: .55, roughness: .28, emissive: 0x6a4210, emissiveIntensity: .5 }), lm: new Map() };
  }
  if (!syr.lm.has(color)) syr.lm.set(color, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const g = new THREE.Group(), l = new THREE.Mesh(syr.liquid, syr.lm.get(color)), r = new THREE.Mesh(syr.rod, syr.mm); g.add(l, r, new THREE.Mesh(syr.metal, syr.mm), new THREE.Mesh(syr.glass, syr.gm));
  g.userData = { l, r }; g.rotation.order = 'YXZ'; g.scale.setScalar(1.1); return g;
}
function empty(g, f) { const { l, r } = g.userData; l.scale.z = Math.max(.02, 1 - f); l.position.z = f * .18; r.position.z = f * .3; }   // the plunger goes down, the chemical goes in
function flying(alpha, gdt, time) {
  const G = C.G(), live = new Set();
  for (const s of G.shots || []) {
    live.add(s.id); let v = shots.get(s.id); const o = C.towerObjs.get(s.t), H = o ? C.height(o) : 1.3;
    if (!v) { v = { g: s.syr ? makeSyringe(look(s.t)[0]) : makeOrb(), h: .14 + H * .5, c: look(s.t), a: rr(0, TAU), last: null }; C.board().add(v.g); shots.set(s.id, v); }
    const x = s.px + (s.x - s.px) * alpha, z = s.pz + (s.z - s.pz) * alpha, e = C.enemyObjs.get(s.to), dl = e ? Math.hypot(e.position.x - x, e.position.z - z) : 0, q = clamp(1 - dl / Math.max(.6, s.d0)), y = v.h + ((e?.position.y || 0) + .42 - v.h) * q + Math.sin(q * Math.PI) * (s.syr ? .55 : .14);
    v.g.position.set(x, y, z); v.a += gdt * 17;
    if (v.last && gdt) {
      const dx = x - v.last.x, dy = y - v.last.y, dz = z - v.last.z, L = Math.hypot(dx, dz);
      if (L > .002) { v.g.rotation.y = Math.atan2(dx, dz); v.g.rotation.x = -Math.atan2(dy, L); }
      const n = Math.min(7, Math.max(1, Math.round(L / .07))), cx = L ? dz / L : 1, cz = L ? -dx / L : 0;
      for (let i = 0; i < n; i++) {
        const k = i / n, X = v.last.x + dx * k, Y = v.last.y + dy * k, Z = v.last.z + dz * k;
        if (s.syr) { if (i % 2 === 0) pt(0, X, Y, Z, rr(-.2, .2), rr(-.1, .3), rr(-.2, .2), .32, .1, .03, v.c[0], .8); continue; }
        pt(0, X, Y, Z, 0, 0, 0, .26, .3, .06, i % 2 ? GOLD : AMBER, .6, { hard: .2 });
        for (const sd of [0, Math.PI]) { const w = v.a - (1 - k) * gdt * 17 + sd, r = .2; pt(0, X + cx * Math.cos(w) * r, Y + Math.sin(w) * r, Z + cz * Math.cos(w) * r, 0, 0, 0, .34, .1, .02, sd ? PALE : GOLD, 1); }
      }
    }
    (v.last ||= new THREE.Vector3()).copy(v.g.position); if (!s.syr) v.g.children[0].scale.setScalar(.72 + .1 * Math.sin(time * 40));
  }
  for (const [id, v] of shots) if (!live.has(id)) { v.g.removeFromParent(); shots.delete(id); }
}

// ---------- injected pests ----------
const NP = 60, NB = 14; let balls = null, rungs = null;
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3();
function meshes() {
  if (!balls) {
    const mat = () => new THREE.MeshBasicMaterial({ toneMapped: false }), bar = new THREE.CylinderGeometry(1, 1, 1, 6); bar.rotateZ(HALF);
    balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), mat(), NP * NB); rungs = new THREE.InstancedMesh(bar, mat(), NP * NB / 2);
    for (const m of [balls, rungs]) { m.frustumCulled = false; m.raycast = () => {}; m.count = 0; for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, col(0xffffff)); }
  }
  if (balls.parent !== C.board()) C.board().add(balls, rungs);
}
function mutants(gdt, time) {
  let n = 0, j = 0, np = 0;
  for (const e of C.G().enemies) {
    const o = C.enemyObjs.get(e.id); if (!o) continue; const u = o.userData;
    if (!e.mut || e.hp <= 0) continue;
    const [a, b] = look(e.mut.t), big = C.S.PESTS[e.type].boss ? 1.7 : 1, w = Math.sin(time * 9 + e.id * 1.7), p = o.position;
    u.mk = Math.min(1, (u.mk || 0) + gdt * 3.5); if (e.hole) continue;
    const sw = 1 + .07 * u.mk; o.scale.x *= sw + w * .055; o.scale.z *= sw + w * .055; o.scale.y *= sw - w * .075;   // swollen and wobbling
    if (Math.random() < gdt * 9) { const an = rr(0, TAU), r = rr(.12, .32) * big; pt(0, p.x + Math.sin(an) * r, p.y + rr(.15, .5) * big, p.z + Math.cos(an) * r + .1, rr(-.1, .1), rr(.5, 1), rr(-.1, .1), rr(.4, .75), .05, rr(.1, .17), Math.random() < .7 ? a : b, .85, { hard: .9 }); }
    if (Math.random() < gdt * 3) pt(0, p.x + rr(-.2, .2), .08, p.z + rr(-.15, .15), 0, 0, 0, 1.1, .26, .4, a, .45, { hard: .8 });   // drips on the path behind it
    if (np++ >= NP) continue;
    const y0 = p.y + ((u.hb?.position.y ?? .9) + .12) * 1, k = out3(u.mk), P = NB / 2;
    for (let i = 0; i < P; i++) {   // the DNA strand
      const an = time * 3.2 + e.id + i * .72, r = .13 * k * big, y = y0 + i * .078 * k * big, X = Math.cos(an) * r, Z = Math.sin(an) * r;
      for (const sd of [1, -1]) { m4.compose(p4.set(p.x + X * sd, y, p.z + Z * sd), q4.identity(), s4.setScalar(.044 * big * k)); balls.setMatrixAt(n, m4); balls.setColorAt(n++, col(sd > 0 ? a : b)); }
      m4.compose(p4.set(p.x, y, p.z), q4.setFromEuler(e4.set(0, -an, 0)), s4.set(r * 2, .014 * big, .014 * big)); rungs.setMatrixAt(j, m4); rungs.setColorAt(j++, col(0xffffff));
    }
  }
  balls.count = n; rungs.count = j; for (const m of [balls, rungs]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
}

// ---------- game events ----------
let busy = 0;   // how many blasts are going off right now: big chains get simpler ones
const blobG = new THREE.SphereGeometry(1, 22, 16);
function blob(x, y, z, r, color, dur, op = .85) {
  const m = new THREE.Mesh(blobG, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .55, roughness: .15, transparent: true, opacity: op, depthWrite: false })); m.position.set(x, y, z); return [m, dur, r, op];
}
const EVENTS = {
  exch(ev) {
    const o = C.towerObjs.get(ev.id); if (!o) return; const u = o.userData, f = u.face = u.t.face ?? 0, v = seats.get(ev.id); u.ax = 1; if (v) v.k = 1;
    const m = decal(circleTex(), 0xffffff), h = .2 + C.height(o) * .55, X = o.position.x + Math.sin(f) * .4, Z = o.position.z + Math.cos(f) * .4; m.rotation.order = 'YXZ'; m.rotation.set(-.5, f, 0); m.position.set(X, h, Z); m.renderOrder = 6;
    C.gfx(m, .42, q => { m.scale.setScalar(.72 * (q < .3 ? out3(q / .3) * 1.1 : 1.1 + .25 * (q - .3))); m.rotation.z = q * 3.4; m.material.opacity = q < .45 ? 1 : 1 - (q - .45) / .55; if (q >= 1) m.material.dispose(); });
    glow(X, h, Z, 1, GOLD, .2, .8); burst(1, 6, X, h, Z, 1.8, 1.2, .35, .09, [GOLD, PALE], { dr: 2 });
  },
  exHit(ev) {
    const p = C.enemyObjs.get(ev.to)?.position, x = p?.x ?? ev.x, z = p?.z ?? ev.z, y = (p?.y || 0) + .4, o = C.towerObjs.get(ev.id), s = .55 + Math.min(.3, ev.k || 0);
    const m = flat(decal(circleTex(), 0xffffff), x, .115, z); m.renderOrder = 2;
    C.gfx(m, .6, q => { const l = C.enemyObjs.get(ev.to)?.position; if (l) { m.position.x = l.x; m.position.z = l.z; } m.scale.setScalar(s * (q < .25 ? .4 + .75 * out3(q / .25) : 1.15 - .5 * ((q - .25) / .75) ** 2)); m.rotation.z = -q * 5; m.material.opacity = q < .5 ? 1 : 2 - 2 * q; if (q >= 1) m.material.dispose(); });
    glow(x, y, z + .1, 1, GOLD, .16, .9); C.twinkle(x, y + .1, z + .15, .6, PALE, .22); burst(0, 8, x, y, z, 1.9, 2.6, .5, .1, [GOLD, PALE, AMBER], { g: 7 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; pt(0, x + Math.sin(a) * .34, .12, z + Math.cos(a) * .34, 0, rr(1.1, 2), 0, rr(.35, .55), .12, .03, i % 3 ? GOLD : PALE, 1, { orb: [x, z, 7, -.35] }); }
    if (o) for (let i = 0; i < 4; i++) {   // the other half of the exchange: what it took, turned to gold, goes home
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.starTex(), color: i % 2 ? GOLD : PALE, transparent: true, depthWrite: false, toneMapped: false })), tx = o.position.x, tz = o.position.z, ty = .14 + C.height(o) * .45, sx = rr(-.7, .7), up = rr(.5, 1.1);
      g.renderOrder = 6; C.gfx(g, rr(.42, .55), q => { const e = q * q * (3 - 2 * q), a = Math.sin(e * Math.PI); g.position.set(x + (tx - x) * e + a * sx, y + (ty - y) * e + a * up, z + (tz - z) * e + a * sx * .5); g.scale.setScalar(.27 * (1 - .4 * q)); g.material.rotation = q * 7; g.material.opacity = q > .85 ? (1 - q) / .15 : 1; if (q >= 1) { g.material.dispose(); if (!i) glow(tx, ty, tz, .8, GOLD, .16, .55); } }, .06 + i * .035);
    }
  },
  mutThrow(ev) { const o = C.towerObjs.get(ev.id); if (!o) return; o.userData.am = 1; const f = o.userData.t.face ?? 0; burst(0, 6, o.position.x + Math.sin(f) * .3, .14 + C.height(o) * .5, o.position.z + Math.cos(f) * .3, 1.2, .8, .35, .13, look(ev.id), { dr: 3 }); },
  mutStick(ev) {
    const o = C.enemyObjs.get(ev.to), [a, b] = look(ev.id), x = o?.position.x ?? ev.x, z = o?.position.z ?? ev.z, y = (o?.position.y || 0) + .42; if (o) { o.userData.mk = 0; o.userData.toss = Math.max(o.userData.toss || 0, .55); }
    burst(0, 7, x, y, z, 1.6, 1.8, .4, .12, [a, b], { g: 6 });
    for (let i = 0; i < 16; i++) { const sd = i % 2, w = (i >> 1) * .8 + sd * Math.PI; pt(0, x + Math.sin(w) * .36, .1 + (i >> 1) * .035, z + Math.cos(w) * .36, 0, 1.15, 0, .62, .12, .05, sd ? b : a, 1, { orb: [x, z, 6, -.12], hard: .9 }); }   // two strands winding up round it
    if (!o) return; const s = makeSyringe(a), yaw = rr(-.5, .5);
    C.gfx(s, .75, q => { const p = C.enemyObjs.get(ev.to)?.position; if (!p) { s.visible = false; return; } const d = q > .72 ? (q - .72) / .28 : 0; s.position.set(p.x + Math.sin(yaw) * .3, p.y + .74 - d * d * .7, p.z + .26 + d * .3); s.rotation.set(1.05 + Math.sin(q * 40) * .07 * (1 - q) + d * 2, Math.PI + yaw, 0); empty(s, clamp(q / .6)); s.scale.setScalar(1.1 * (1 - .5 * d)); });
  },
  mutPrime(ev) {   // dead, and swelling up
    const [a] = look(ev.id), [m, , r, op] = blob(ev.x, .38, ev.z, .46, a, .16); C.gfx(m, .17, q => { m.scale.set(r * (.5 + .6 * q) * (1 + .1 * Math.sin(q * 30)), r * (.5 + .6 * q), r * (.5 + .6 * q)); m.material.opacity = op; if (q >= 1) m.material.dispose(); });
  },
  mutBoom(ev) {
    const [a, b] = look(ev.id), { x, z, r } = ev, many = busy > 3; busy++;
    const [m, , , op] = blob(x, .34, z, r, a, .3, .75); C.gfx(m, .28, q => { const s = r * (.35 + .6 * out3(q)); m.scale.set(s, s * (.85 - .35 * q), s); m.material.opacity = op * (1 - q) ** 1.3; if (q >= 1) m.material.dispose(); });
    const d = flat(decal(splatTex(), a, .8), x, .075 + Math.random() * .02, z); d.rotation.z = rr(0, TAU); C.gfx(d, 1.7, q => { d.scale.setScalar(r * 1.02 * (q < .06 ? out3(q / .06) : 1)); d.material.opacity = .72 * (1 - q * q); if (q >= 1) d.material.dispose(); });
    C.shockRing(x, z, r * 1.08, b, .34); glow(x, .5, z, 1.9 * r, b, .16, .8);
    burst(0, many ? 6 : 17, x, .35, z, 3.4 * r, 5.2, many ? .55 : .75, many ? .13 : .2, [a, a, b], { g: 12, hard: .95 });   // goo
    burst(0, many ? 3 : 7, x, .3, z, 1.5 * r, .9, .8, .5, [a, b], { dr: 3, hard: .1 });   // fumes
    if (!many) for (let i = 0; i < 8; i++) pt(0, x + rr(-.5, .5) * r, .15, z + rr(-.4, .4) * r, 0, rr(.5, 1.2), 0, rr(.7, 1.2), .06, rr(.12, .22), i % 3 ? a : b, .8, { hard: .9, fin: .2 });   // bubbles
    if (!many) C.shake(.07);
  },
};
export function initAlchemy(tools) {
  C = tools;
  return {
    has: k => k in EVENTS,
    event(ev) { EVENTS[ev.e](ev); },
    reset() { for (const v of shots.values()) v.g.removeFromParent(); shots.clear(); for (const v of seats.values()) { v.m.material.dispose(); v.m.removeFromParent(); } seats.clear(); busy = 0; if (balls) balls.count = rungs.count = 0; },
    sync(alpha, dt, time) {
      const G = C.G(); if (!seats.size && !shots.size && !G.shots?.length && !G.enemies.some(e => e.mut) && !G.towers.some(t => t.spec.role === 'Alchemist')) { if (balls) balls.count = rungs.count = 0; return; }
      const gdt = C.paused() ? 0 : dt * C.speed(); busy = Math.max(0, busy - gdt * 24); meshes(); pets(gdt, time); flying(alpha, gdt, time); mutants(gdt, time);
    },
  };
}
