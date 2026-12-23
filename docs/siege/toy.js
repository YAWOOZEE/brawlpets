// Living Toys: the yo-yo and the building bricks, as you see them. Same deal as jaeger.js: siege.js hands over its tools
// (initToy), then calls event() for each game event and sync() once a frame. Looks only.
// - One yo-yo per toy: a glossy 3D one in the toy's own colours. In its hand it bobs up and down on its string; thrown, it
//   grows, spins flat out along its line (the sim says how far), stops dead for a moment at the end and snaps back.
// - Bricks: a 2x4 brick with eight studs, one for each hit it has left. All bricks, studs and loose bits are three instanced meshes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pt, burst, glow } from './jaeger.js?v=2';

let C = null;
const rr = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, HALF = Math.PI / 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const cols = new Map(), col = hex => { let c = cols.get(hex); if (!c) cols.set(hex, c = new THREE.Color(hex)); return c; };
const CREAM = 0xfff3dc, BRICKS = [0xe8352e, 0x2468e0, 0xffc91f, 0x35b04a, 0xff8420];
// [yo-yo body, star on its face], from each toy's art
const LOOK = {
  'toy-parachute-trooper': [0xe8493a, 0x2f5a5c], 'toy-rubber-stamp': [0xb3233f, 0x6a2f9c], 'toy-bubble-wand': [0xf0596a, 0x5ccf9a], 'toy-water-blaster': [0xf47a28, 0x35b5b8],
  'toy-fingertrap': [0xe4574e, 0xe9ae4c], 'toy-beadmaze': [0x4c9ff0, 0xe23f3f], 'toy-windup-penguin': [0x2c3e86, 0xffc02e], 'toy-nestingdoll': [0xb02430, 0x2c6a5e],
  'toy-pogohopper': [0xa56be0, 0xffb92e], 'toy-barrelmonkey': [0x3fa276, 0xe0533a], 'toy-dominos': [0x3a3436, 0xd83a3a], 'toy-marbles': [0x2a62e0, 0xf0a020],
  'toy-ufo': [0xf26a4a, 0x46c8b0], 'toy-nutcracker': [0xc92c34, 0x2b3a80], 'toy-chestmimic': [0x7a3f9c, 0xf0b428], 'toy-snowglobe': [0x7fb2ee, 0x4a6fc0], 'toy-clawmachine': [0x8a52c8, 0xf6a62c],
  'toy-drawingboard': [0xee6a62, 0x5cb6b0], 'toy-submarine': [0xffc024, 0x2c4a94], 'toy-jackinthebox': [0x7c36a8, 0x2fae94], 'toy-pinwheel': [0x7fd6a4, 0xef6a6a], 'toy-legos': [0x2468e0, 0xe8352e],
  'toy-teddybear': [0xa9683c, 0xb0303a], 'toy-rockinghorse': [0xd03a34, 0xe89a4a], 'toy-sockpuppet': [0x8fce3a, 0xe8482e], 'toy-yoyo': [0xd92f34, 0x2b3a78], 'toy-toysoldier': [0x6f8040, 0xb98a50], 'toy-rubberduck': [0xffc928, 0x3f9fe8],
};
const look = o => LOOK[o?.userData.t?.spec.pet] || [0x3d6bff, 0xffc91f];

// ---------- the yo-yo ----------
let half = null; const faces = new Map(), yos = new Map();
function faceTex(star) {
  if (faces.has(star)) return faces.get(star);
  const c = document.createElement('canvas'); c.width = c.height = 128; const k = c.getContext('2d'), hex = '#' + star.toString(16).padStart(6, '0');
  k.fillStyle = '#fff3dc'; k.beginPath(); k.arc(64, 64, 63, 0, TAU); k.fill(); k.lineWidth = 7; k.strokeStyle = hex; k.beginPath(); k.arc(64, 64, 54, 0, TAU); k.stroke();
  k.fillStyle = hex; k.lineJoin = 'round'; k.lineWidth = 8; k.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 17 : 38, a = i / 10 * TAU - HALF; k[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } k.closePath(); k.fill(); k.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; faces.set(star, t); return t;
}
function makeYo(o) {
  half ||= new THREE.LatheGeometry([[.12, .05], [.86, .05], [.98, .1], [1, .2], [.94, .31], [.8, .37], [.64, .37], [.62, .34], [0, .34]].map(([x, y]) => new THREE.Vector2(x, y)), 36);
  const [a, b] = look(o), g = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group(), shell = new THREE.MeshStandardMaterial({ color: a, roughness: .22, metalness: .05, emissive: a, emissiveIntensity: .14, side: THREE.DoubleSide });
  for (const s of [1, -1]) {
    const h = new THREE.Mesh(half, shell), f = new THREE.Mesh(new THREE.CircleGeometry(.63, 32), new THREE.MeshStandardMaterial({ map: faceTex(b), roughness: .35, emissive: 0xffffff, emissiveMap: faceTex(b), emissiveIntensity: .18, side: THREE.DoubleSide }));
    h.scale.y = s; h.castShadow = true; f.rotation.x = -HALF; f.position.y = .35 * s; spin.add(h, f);
  }
  const ax = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .12, 12), new THREE.MeshStandardMaterial({ color: 0xcfd4de, metalness: .6, roughness: .3 })); spin.add(ax);
  // spin blur: a soft ring round the rim when it's going fast
  const blur = new THREE.Mesh(new THREE.RingGeometry(.96, 1.32, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); blur.rotation.x = -HALF;
  tilt.rotation.order = 'YXZ'; tilt.add(spin, blur); g.add(tilt); g.position.y = -9;
  const string = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: CREAM, toneMapped: false })); string.frustumCulled = false; string.raycast = () => {};
  C.board().add(g, string);
  return { g, tilt, spin, blur, string, a, b, y: null, sp: 0, last: null };
}
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
function stringTo(v, hand, end, sag) {
  v0.copy(hand); v2.copy(end); v1.copy(hand).lerp(end, .5); v1.y -= sag;
  v.string.geometry.dispose(); v.string.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(v0.clone(), v1.clone(), v2.clone()), 10, .016, 5);
}
function dropYo(v) { v.g.traverse(m => { if (m.isMesh && m.geometry !== half) m.geometry.dispose(); m.material?.dispose(); }); v.g.removeFromParent(); v.string.geometry.dispose(); v.string.material.dispose(); v.string.removeFromParent(); }
const hand = new THREE.Vector3(), pos = new THREE.Vector3();
function yoyos(alpha, gdt, time) {
  const G = C.G(), fly = new Map(); for (const y of G.yoyos || []) fly.set(y.t, y);
  for (const o of C.towerObjs.values()) {
    const u = o.userData, t = u.t; if (t?.spec.role !== 'Toy') continue;
    let v = yos.get(t.id); if (v && v.g.parent !== C.board()) { dropYo(v); yos.delete(t.id); v = null; } if (!v) yos.set(t.id, v = makeYo(o));
    const H = C.height(o), y = fly.get(t.id), b = u.body, f = b.rotation.y, big = .4;
    // the body: winds into the throw, leans after the yo-yo, rocks back when it's caught
    u.yt = Math.max(0, (u.yt || 0) - gdt * 4.5); u.yc = Math.max(0, (u.yc || 0) - gdt * 5); const lean = .26 * u.yt + (y ? .07 : 0) - .2 * Math.sin(u.yc * Math.PI);
    b.rotation.order = 'YXZ'; b.rotation.x = lean; b.position.x = Math.sin(f) * lean * .45; b.position.z = Math.cos(f) * lean * .45;
    if (y) {
      const u01 = clamp((y.k - 1 + alpha) / y.T), d = C.S.yoyoOut(y, u01), out = clamp(d / y.reach), k = clamp(d / .8), X = y.x + y.ux * d, Z = y.z + y.uz * d;
      hand.set(y.x + y.ux * .22, .14 + H * .42, y.z + y.uz * .22); pos.set(X, hand.y + (.64 - hand.y) * k, Z);
      if (d < .22) pos.lerp(hand, 1 - d / .22);
      v.sp += gdt * (26 + 16 * (1 - out)); const s = big * (.55 + .45 * k) * (1 + .1 * Math.max(0, out - .93) / .07);
      v.g.position.copy(pos); v.g.scale.setScalar(s); v.tilt.rotation.set(.62, 0, y.ux * -.28); v.spin.rotation.y = v.sp; v.blur.material.opacity = .36 * k; stringTo(v, hand, pos, .05 + .16 * Math.sin(out * Math.PI) * (u01 > .5 ? .3 : 1));
      if (gdt && v.last) {   // colour streaming off it
        const L = Math.hypot(pos.x - v.last.x, pos.z - v.last.z), n = Math.min(8, Math.round(L / .1));
        for (let i = 0; i < n; i++) { const q = i / n; pt(0, v.last.x + (pos.x - v.last.x) * q, pos.y - .06, v.last.z + (pos.z - v.last.z) * q, 0, 0, 0, .24, .74 * s / big, .12, i % 2 ? v.a : v.b, .42, { hard: .3 }); }
        if (Math.random() < gdt * 40) { const a = rr(0, TAU); pt(1, pos.x + Math.sin(a) * .36, pos.y, pos.z + Math.cos(a) * .36, Math.cos(a) * 2.2, rr(.2, 1), -Math.sin(a) * 2.2, .28, .13, .02, i2(v), 1); }
      }
      if (v.half !== y.id && u01 >= .5) { v.half = y.id; C.ringFx(X, Z, .62, 0xffffff, .22); C.twinkle(X, pos.y + .12, Z, .55, 0xffffff, .2); }   // the snap at the end of the string
      (v.last ||= new THREE.Vector3()).copy(pos); v.idle = 0;
    } else {   // in hand: up and down on its string
      v.last = null; v.idle = (v.idle || 0) + gdt; const w = Math.min(1, v.idle * 3), ph = (time * (C.paused() ? 0 : 1) * .75 + t.id * .37) % 1, dn = 1 - (2 * ph - 1) ** 2, side = .34;
      hand.set(o.position.x + Math.cos(f) * side + Math.sin(f) * .16, .14 + H * .5, o.position.z - Math.sin(f) * side + Math.cos(f) * .16);
      v.sp += gdt * 13 * (ph < .5 ? 1 : -1); pos.set(hand.x, Math.max(.24, hand.y - .08 - dn * .46 * w), hand.z);
      v.g.position.copy(pos); v.g.scale.setScalar(big * .5); v.tilt.rotation.set(HALF * .92, 0, 0); v.spin.rotation.y = v.sp; v.blur.material.opacity = 0; stringTo(v, hand, pos, 0);
    }
  }
  for (const [id, v] of yos) if (C.towerObjs.get(id)?.userData.t.spec.role !== 'Toy') { dropYo(v); yos.delete(id); }
}
const i2 = v => Math.random() < .5 ? 0xffffff : v.a;
let powT = null;
function pow(x, y, z, s, color) {   // a comic-book hit star
  if (!powT) { const c = document.createElement('canvas'); c.width = c.height = 128; const k = c.getContext('2d'); k.lineJoin = 'round'; for (const [R, st] of [[60, '#ffffff'], [40, '#ffe36b'], [22, '#ffffff']]) { k.fillStyle = st; k.beginPath(); for (let i = 0; i < 18; i++) { const r = i % 2 ? R * .56 : R * (i % 4 ? .86 : 1), a = i / 18 * TAU; k[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } k.closePath(); k.fill(); } powT = new THREE.CanvasTexture(c); powT.colorSpace = THREE.SRGBColorSpace; }
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: powT, transparent: true, depthWrite: false, toneMapped: false, rotation: rr(0, 6) })); m.renderOrder = 7; m.position.set(x, y, z);
  C.gfx(m, .2, f => { m.scale.setScalar(s * (.45 + .75 * (1 - (1 - f) ** 3))); m.material.opacity = 1 - f ** 3; if (f >= 1) m.material.dispose(); });
  burst(0, 5, x, y, z, 2.6, 2.4, .35, .11, [color, 0xffffff, 0xffe36b], { g: 8 });
}

// ---------- bricks ----------
const BL = .84, BW = .44, BH = .25, SR = .078, SH = .07, BMAX = 48, LMAX = 260;
let bodies = null, studs = null, bits = null, loose = []; const bricks = new Map(), ORDER = [0, 5, 2, 7, 4, 1, 6, 3];
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(0, 0, 0, 'YXZ'), s4 = new THREE.Vector3(), p4 = new THREE.Vector3(), base = new THREE.Matrix4();
function meshes() {
  if (!bodies) {
    const mat = () => new THREE.MeshStandardMaterial({ roughness: .28, metalness: .02 }), stud = new THREE.CylinderGeometry(SR, SR * 1.06, SH, 16);
    const body = new RoundedBoxGeometry(BL, BH, BW, 3, .03); body.translate(0, BH / 2, 0);
    const bit = [new THREE.BoxGeometry(.17, .11, .17).toNonIndexed(), new THREE.CylinderGeometry(.055, .055, .05, 10).toNonIndexed()]; bit[1].translate(0, .08, 0);
    bodies = new THREE.InstancedMesh(body, mat(), BMAX); studs = new THREE.InstancedMesh(stud, mat(), BMAX * 8 + LMAX); bits = new THREE.InstancedMesh(mergeGeometries(bit), mat(), LMAX);
    for (const m of [bodies, studs, bits]) { m.frustumCulled = false; m.castShadow = true; m.raycast = () => {}; m.count = 0; for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, col(0xffffff)); }
  }
  if (bodies.parent !== C.board()) { C.board().add(bodies, studs, bits); loose = []; bricks.clear(); }
}
function throwBit(x, y, z, v, up, color, stud, s = 1) { if (loose.length < LMAX) { const a = rr(0, TAU), q = v * rr(.3, 1); loose.push({ x, y, z, vx: Math.sin(a) * q, vy: up * rr(.6, 1), vz: Math.cos(a) * q, a: rr(0, 6), b: rr(0, 6), w: rr(6, 15), t: 0, life: rr(.8, 1.3), c: color, stud, s }); } }
function brickViews(alpha, gdt) {
  const G = C.G(), live = new Set(), fly = C.S.ROLES.Toy.brick.fly; let n = 0, k = 0, j = 0;
  for (const b of G.bricks || []) {
    live.add(b.id); let v = bricks.get(b.id);
    if (!v) { const o = C.towerObjs.get(b.t); v = { c: BRICKS[b.id % BRICKS.length], yaw: (b.id * 2.399) % TAU, fx: o?.position.x ?? b.x, fz: o?.position.z ?? b.z, h: o ? .14 + C.height(o) * .6 : 1, sq: 0, sh: 0, tx: rr(5, 9), tz: rr(-5, 5) }; bricks.set(b.id, v); }
    if (n >= BMAX) continue;
    const f = clamp(1 - (b.at - G.tick - alpha) / fly); v.sq = Math.max(0, v.sq - gdt * 3); v.sh = Math.max(0, v.sh - gdt * 5);
    // in the air it tumbles, and comes out of its last turn flat; on the ground it squashes, then wobbles when stepped on
    const air = 1 - f, x = v.fx + (b.x - v.fx) * f, z = v.fz + (b.z - v.fz) * f, y = f < 1 ? v.h * air + .06 + 4 * 1.35 * f * air : .065, bob = Math.sin(v.sq * 14) * v.sq * .28, wob = Math.sin(v.sh * 24) * v.sh * .16, s = f < 1 ? .55 + .45 * f : 1;
    if (f < 1 && gdt) pt(0, x, y + .1, z, 0, 0, 0, .28, .32, .06, v.c, .4, { hard: .3 });
    base.compose(p4.set(x, y + Math.abs(wob) * .25, z), q4.setFromEuler(e4.set(air * v.tx + wob, v.yaw + air * 5, air * v.tz + wob * .7)), s4.set(s * (1 - bob * .5), s * (1 + bob), s * (1 - bob * .5)));
    bodies.setMatrixAt(n, base); bodies.setColorAt(n++, col(v.c));
    for (let i = 8 - Math.min(8, b.left); i < 8; i++) { const q = ORDER[i]; m4.makeTranslation(((q % 4) - 1.5) * BL / 4.15, BH + SH / 2 - .005, (q < 4 ? -.25 : .25) * BW).premultiply(base); studs.setMatrixAt(k, m4); studs.setColorAt(k++, col(v.c)); }
  }
  for (const id of bricks.keys()) if (!live.has(id)) bricks.delete(id);
  for (const c of loose) {
    c.t += gdt; if (c.t > c.life) { c.dead = 1; continue; }
    c.vy -= 13 * gdt; c.x += c.vx * gdt; c.y += c.vy * gdt; c.z += c.vz * gdt; c.a += c.w * gdt; c.b += c.w * .7 * gdt; if (c.y < .1) { c.y = .1; c.vy = c.vy < -1 ? -c.vy * .42 : 0; c.vx *= .65; c.vz *= .65; c.w *= .6; }
    m4.compose(p4.set(c.x, c.y, c.z), q4.setFromEuler(e4.set(c.a, c.b, 0)), s4.setScalar(c.s * Math.min(1, (c.life - c.t) * 5)));
    if (c.stud) { studs.setMatrixAt(k, m4); studs.setColorAt(k++, col(c.c)); } else { bits.setMatrixAt(j, m4); bits.setColorAt(j++, col(c.c)); }
  }
  loose = loose.filter(c => !c.dead); bodies.count = n; studs.count = k; bits.count = j;
  for (const m of [bodies, studs, bits]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
}

// ---------- game events ----------
const EVENTS = {
  yoyo(ev) { const o = C.towerObjs.get(ev.id); if (o) { o.userData.face = o.userData.t.face; o.userData.yt = 1; } },
  yoBack(ev) { const o = C.towerObjs.get(ev.id); if (!o) return; o.userData.yc = 1; const f = o.userData.t.face ?? 0; C.twinkle(o.position.x + Math.sin(f) * .3, .7, o.position.z + Math.cos(f) * .3, .4, 0xffffff, .18); },
  yoHit(ev) { const p = C.enemyObjs.get(ev.to)?.position, c = look(C.towerObjs.get(ev.id)); pow(p?.x ?? ev.x, (p?.y ?? 0) + .55, (p?.z ?? ev.z) + .22, ev.back ? .5 : .62, c[ev.back]); },
  brick(ev) { const o = C.towerObjs.get(ev.id); if (o) o.userData.hop = 1; },
  brickLand(ev) { const v = bricks.get(ev.b); if (v) v.sq = 1; burst(0, 9, ev.x, .1, ev.z, 1.9, .7, .45, .2, [0xf4ead2, 0xd9c49c], { dr: 3 }); C.ringFx(ev.x, ev.z, .75, v?.c ?? 0xffffff, .28); C.shake(.05); },
  brickHit(ev) {
    const v = bricks.get(ev.b), o = C.enemyObjs.get(ev.to), c = v?.c ?? BRICKS[0]; if (v) v.sh = 1; if (o) o.userData.toss = 1;   // ouch!
    for (let i = 0; i < ev.n; i++) throwBit(ev.x, .36, ev.z, 1.8, 4.6, c, 1); pow(o?.position.x ?? ev.x, .3, (o?.position.z ?? ev.z) + .12, .46, c); burst(1, 4, ev.x, .3, ev.z, 1.8, 2.6, .3, .09, [0xffffff, c], { g: 7 });
  },
  brickBreak(ev) {
    const c = bricks.get(ev.b)?.c ?? BRICKS[0]; for (let i = 0; i < 13; i++) throwBit(ev.x + rr(-.25, .25), .22, ev.z + rr(-.15, .15), 2.6, 5.4, c, 0, rr(.8, 1.15)); for (let i = 0; i < 4; i++) throwBit(ev.x, .3, ev.z, 2.2, 5, c, 1);
    burst(0, 8, ev.x, .2, ev.z, 1.6, 1.4, .5, .24, [0xffffff, 0xeadfc8], { dr: 3 }); glow(ev.x, .3, ev.z, 1.1, 0xffffff, .14); C.ringFx(ev.x, ev.z, .7, c, .25);
  },
};
export function initToy(tools) {
  C = tools;
  return {
    has: k => k in EVENTS,
    event(ev) { meshes(); EVENTS[ev.e](ev); },
    reset() { loose = []; bricks.clear(); for (const v of yos.values()) dropYo(v); yos.clear(); },
    sync(alpha, dt, time) {
      const G = C.G(); if (!G.bricks?.length && !loose.length && !yos.size && !G.towers.some(t => t.spec.role === 'Toy')) { if (bodies) bodies.count = studs.count = bits.count = 0; return; }
      meshes(); const gdt = C.paused() ? 0 : dt * C.speed(); yoyos(alpha, gdt, time); brickViews(alpha, gdt);
    },
  };
}
