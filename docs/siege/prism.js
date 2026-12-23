// Prismatic Beasts: Light Refraction and the Prismatic Orb, as you see them. Same deal as toy.js: siege.js hands over its
// tools (initPrism), then calls event() for each game event and sync() once a frame. Looks only.
// - Light Refraction: crystals circle the pet; they flash and a bolt of light leaves, jumping from pest to pest. Every leg
//   stays hanging in the air for a moment in the next colour of the rainbow.
// - Prismatic Orb: a mirror ball that floats up the path, sweeping coloured spots over the ground and firing thin lasers.
import * as THREE from 'three';
import { pt, burst, glow } from './jaeger.js?v=2';

let C = null;
const rr = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, HALF = Math.PI / 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), out3 = f => 1 - (1 - f) ** 3;
const HUES = [0xff3b4e, 0xff9320, 0xffe23a, 0x43ea5e, 0x2fdcff, 0x4a7dff, 0xc65bff, 0xff6fd0], hue = i => HUES[((i % 8) + 8) % 8];
const cols = new Map(), col = hex => { let c = cols.get(hex); if (!c) cols.set(hex, c = new THREE.Color(hex)); return c; };
const LMAX = 420, GMAX = 560, SMAX = 160;
let core = null, skin = null, gems = null, spots = null, beams = [], shards = []; const seats = new Map(), rays = new Map(), orbs = new Map();
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), dv = new THREE.Vector3();
let nl = 0, ng = 0, ns = 0;
function meshes() {
  if (!core) {
    const bar = new THREE.CylinderGeometry(1, 1, 1, 8, 1); bar.rotateX(HALF), bar.translate(0, 0, .5);   // from 0 to 1 along +z
    const inst = (g, m, n) => { const x = new THREE.InstancedMesh(g, m, n); x.frustumCulled = false; x.raycast = () => {}; x.count = 0; for (let i = 0; i < n; i++) x.setColorAt(i, col(0xffffff)); return x; };
    skin = inst(bar, new THREE.MeshBasicMaterial({ transparent: true, opacity: .72, depthWrite: false, toneMapped: false }), LMAX); skin.renderOrder = 5;
    core = inst(bar, new THREE.MeshBasicMaterial({ toneMapped: false }), LMAX); core.renderOrder = 6;
    gems = inst(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .25, metalness: 0, flatShading: true }), GMAX);
    spots = inst(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: C.softTex(), transparent: true, opacity: .85, depthWrite: false, toneMapped: false }), SMAX); spots.renderOrder = 1;
  }
  if (core.parent !== C.board()) { C.board().add(skin, core, gems, spots); beams = []; shards = []; }
}
// a straight beam of light: white inside, colour round it
function beam(ax, ay, az, bx, by, bz, w, color) {
  if (nl >= LMAX || w < .001) return; dv.set(bx - ax, by - ay, bz - az); const L = dv.length(); if (L < .01) return;
  q4.setFromUnitVectors(Z, dv.divideScalar(L)); m4.compose(p4.set(ax, ay, az), q4, s4.set(w * .34, w * .34, L)); core.setMatrixAt(nl, m4); core.setColorAt(nl, col(0xffffff));
  m4.compose(p4, q4, s4.set(w * 1.25, w * 1.25, L)); skin.setMatrixAt(nl, m4); skin.setColorAt(nl++, col(color));
}
const linger = (a, b, w, color, life) => { if (beams.length < LMAX - 40) beams.push({ a, b, w, color, life, t: 0 }); };
function gem(x, y, z, sx, sy, a, b, color) { if (ng < GMAX) { m4.compose(p4.set(x, y, z), q4.setFromEuler(e4.set(b, a, b * .6)), s4.set(sx, sy, sx)); gems.setMatrixAt(ng, m4); gems.setColorAt(ng++, col(color)); } }
function shatter(x, y, z, n, v, up, s, k = null) { for (let i = 0; i < n && shards.length < 330; i++) { const a = rr(0, TAU), q = v * rr(.35, 1); shards.push({ x, y, z, vx: Math.sin(a) * q, vy: up * rr(.3, 1), vz: Math.cos(a) * q, a: rr(0, 6), b: rr(0, 6), w: rr(6, 16), t: 0, life: rr(.5, 1), s: s * rr(.6, 1.2), c: k == null ? hue(i) : hue(k + (i % 3 ? 0 : 1)) }); } }
const pestAt = (id, x, z) => { const p = C.enemyObjs.get(id)?.position; return [p?.x ?? x, (p?.y || 0) + .42, p?.z ?? z]; };

// ---------- the pets: five crystals circling, one colour after another ----------
const NC = 6;
function pets(gdt, time) {
  for (const o of C.towerObjs.values()) {
    const u = o.userData, t = u.t; if (t?.spec.role !== 'Prism') continue; let v = seats.get(t.id); if (!v || v.o !== o) seats.set(t.id, v = { o, a: rr(0, 6), k: 0, l: 0 });
    v.k = Math.max(0, v.k - gdt * 2.6); v.l = Math.max(0, v.l - gdt * 1.5); v.a += gdt * (1.1 + 9 * v.k + 5 * v.l);
    const { x, z } = o.position, H = C.height(o), r = .6 - .2 * Math.sin(v.k * Math.PI) + .1 * v.l;
    for (let i = 0; i < NC; i++) { const a = v.a + i / NC * TAU, y = .3 + H * .42 + Math.sin(time * 1.8 + i * 1.7) * .1 + v.l * .5, s = .085 * (1 + .6 * v.k), X = x + Math.sin(a) * r, Zz = z + Math.cos(a) * r; gem(X, y, Zz, s, s * 1.9, a, .25, hue(i + Math.floor(time * .6)));
      if (gdt && Math.random() < gdt * (.35 + 5 * v.k)) C.twinkle(X, y + .05, Zz, .22, 0xffffff, .3); }
    // rears up and snaps forward with the shot; stretches tall to lift the orb
    const b = u.body, f = b.rotation.y, lean = -.24 * Math.sin(clamp(v.k * 2 - 1) * Math.PI) + .2 * Math.sin(clamp(v.k * 2) * Math.PI) * (v.k < .5 ? 1 : 0); b.rotation.order = 'YXZ'; b.rotation.x = lean; b.position.x = Math.sin(f) * lean * .5; b.position.z = Math.cos(f) * lean * .5;
    if (v.l > 0) { const q = Math.sin(v.l * Math.PI) * .12; b.scale.set(1 - q * .5, 1 + q, 1 - q * .5); }
  }
  for (const [id, v] of seats) if (C.towerObjs.get(id)?.userData.t.spec.role !== 'Prism') seats.delete(id);
}

// ---------- the bolt ----------
function flight(alpha, gdt) {
  const G = C.G(), live = new Set();
  for (const r of G.rays || []) {
    live.add(r.id); const o = C.towerObjs.get(r.t), v = view(r, o), x = r.px + (r.x - r.px) * alpha, z = r.pz + (r.z - r.pz) * alpha, [, ty] = pestAt(r.to, x, z), L = Math.hypot(x - v.x, z - v.z), e = C.enemyObjs.get(r.to)?.position, T = e ? L + Math.hypot(e.x - x, e.z - z) : L || 1, y = v.y + (ty - v.y) * clamp(L / (T || 1)), c = hue(r.k);
    beam(v.x, v.y, v.z, x, y, z, .062, c); v.n = (v.n || 0) + gdt * 60; gem(x, y, z, .09, .19, Math.atan2(x - v.x, z - v.z), HALF, 0xffffff);
    if (gdt) { pt(1, x, y, z, 0, 0, 0, .1, .7, .3, c, .6); burst(1, 2, x, y, z, 1.2, .8, .25, .09, [c, 0xffffff], { dr: 3 }); }
  }
  for (const id of rays.keys()) if (!live.has(id)) rays.delete(id);
}
function view(r, o) { let v = rays.get(r.id ?? r); if (!v) { const f = o?.userData.t.face ?? 0; v = { x: (o?.position.x ?? r.x) + Math.sin(f) * .3, y: .16 + (o ? C.height(o) : 1.3) * .55, z: (o?.position.z ?? r.z) + Math.cos(f) * .3 }; rays.set(r.id ?? r, v); } return v; }

// ---------- the orb ----------
const ballG = new THREE.SphereGeometry(1, 40, 26);
const ballMat = () => new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 u; varying vec3 n; void main(){ u = uv; n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float t, k; varying vec2 u; varying vec3 n;
    vec3 hsv(float h, float s, float v){ vec3 p = abs(fract(h + vec3(0., .6667, .3333)) * 6. - 3.) - 1.; return v * mix(vec3(1.), clamp(p, 0., 1.), s); }
    void main(){ float row = floor(u.y * 11.), cnt = max(5., floor(24. * sin((row + .5) / 11. * 3.1416))); vec2 g = vec2(u.x * cnt, u.y * 11.), c = floor(g), f = fract(g);
      float r = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5), e = smoothstep(.0, .1, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)));
      float spark = pow(.5 + .5 * sin(t * (3. + 4. * r) + r * 40.), 22.), lit = .5 + .5 * n.y; vec3 a = hsv(c.x / cnt + c.y * .07 + t * .16, .92, .5 + .5 * lit);
      a = mix(a, vec3(1.), clamp(spark * .95 + k, 0., 1.)); a = mix(vec3(.16, .12, .3), a, .25 + .75 * e); a += pow(1. - abs(n.z), 3.) * vec3(.3, .32, .45);
      gl_FragColor = vec4(a, 1.); #include <colorspace_fragment>
    }`.replace('; #include', ';\n#include') });
function disco(alpha, gdt, time) {
  const G = C.G(), live = new Set(), D = C.S.ROLES.Prism.disco, R = .3;
  for (const b of G.discos || []) {
    live.add(b.id); let v = orbs.get(b.id);
    if (!v) { const o = C.towerObjs.get(b.t), g = new THREE.Group(), m = new THREE.Mesh(ballG, ballMat()), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.softTex(), color: 0xffffff, transparent: true, opacity: .6, depthWrite: false, toneMapped: false })); m.castShadow = true; h.scale.setScalar(3.2); g.add(h, m);
      C.board().add(g); orbs.set(b.id, v = { g, m, h, age: 0, y0: .16 + (o ? C.height(o) : 1.3) + .3, k: 1 }); }
    v.age += gdt; v.k = Math.max(0, v.k - gdt * 5); const x = b.px + (b.x - b.px) * alpha, z = b.pz + (b.z - b.pz) * alpha, q = clamp(v.age / .9), y = v.y0 + (1.02 - v.y0) * q * q * (3 - 2 * q) + Math.sin(time * 2.4 + b.id) * .06, end = clamp((b.until - G.tick - alpha) / 12), s = R * out3(clamp(v.age / .35)) * (1 + .12 * v.k) * (.75 + .25 * end);
    v.x = x; v.y = y; v.z = z; v.g.position.set(x, y, z); v.g.scale.setScalar(s); v.m.rotation.set(.25, v.age * 1.9, 0); v.m.material.uniforms.t.value = v.age; v.m.material.uniforms.k.value = Math.max(.1 * v.k, end < 1 ? .5 + .5 * Math.sin(time * 40) : 0); v.h.material.color.setHSL((v.age * .3) % 1, .9, .75);
    for (let i = 0; i < 12 && ns < SMAX; i++) {   // the lights of the dance floor
      const a = v.age * (i % 2 ? 1.1 : -.8) + i * 2.4, r = D.r * (.3 + .62 * (.5 + .5 * Math.sin(v.age * .9 + i * 1.9))) * clamp(v.age * 1.6), w = .2 + .06 * Math.sin(time * 3 + i); m4.compose(p4.set(x + Math.sin(a) * r, .1 + i * .001, z + Math.cos(a) * r), q4.setFromEuler(e4.set(-HALF, 0, -a)), s4.set(w, w * 1.7, 1)); spots.setMatrixAt(ns, m4); spots.setColorAt(ns++, col(hue(i)));
      if (i % 2 === 0) beam(x, y, z, x + Math.sin(a) * r, .1, z + Math.cos(a) * r, .008, hue(i));
    }
    if (gdt && Math.random() < gdt * 26) { const a = rr(0, TAU); pt(0, x + Math.sin(a) * R, y + rr(-.2, .2), z + Math.cos(a) * R, rr(-.3, .3), rr(-.5, .2), rr(-.3, .3), rr(.5, .9), .13, .02, hue(Math.floor(rr(0, 8))), .95, { hard: .7 }); } if (gdt && Math.random() < gdt * 5) C.twinkle(x + rr(-.25, .25), y + rr(-.2, .25), z + .25, .4, 0xffffff, .25);
  }
  for (const [id, v] of orbs) if (!live.has(id)) { v.m.material.dispose(); v.h.material.dispose(); v.g.removeFromParent(); orbs.delete(id); }
}

// ---------- game events ----------
const EVENTS = {
  ray(ev) {
    const o = C.towerObjs.get(ev.id); if (!o) return; const f = o.userData.face = o.userData.t.face ?? 0, v = seats.get(ev.id), x = o.position.x + Math.sin(f) * .3, z = o.position.z + Math.cos(f) * .3, y = .16 + C.height(o) * .55; if (v) v.k = 1;
    glow(x, y, z, 1.3, 0xffffff, .14, .9); C.twinkle(x, y, z + .1, .8, 0xffffff, .22); C.ringFx(o.position.x, o.position.z, .8, 0xffffff, .25);
    for (let i = 0; i < 8; i++) { const a = f + Math.PI + (i - 3.5) * .2; linger([x, y, z], [x + Math.sin(a) * .95, y + .28 + .05 * (i % 2), z + Math.cos(a) * .95], .022, hue(i), .28); }   // white light in, a rainbow fan out behind it
  },
  rayHit(ev) {
    const o = C.towerObjs.get(ev.id), v = view(ev.ray, o), [x, y, z] = pestAt(ev.to, ev.x, ev.z), c = hue(ev.k); linger([v.x, v.y, v.z], [x, y, z], .072, c, .5); v.x = x; v.y = y; v.z = z;
    glow(x, y, z, 1.25, c, .16, .9); C.twinkle(x, y + .05, z + .15, .62, 0xffffff, .22); C.ringFx(x, z, .55, c, .26); shatter(x, y, z, 5, 2.2, 3.2, .055, ev.k); burst(1, 7, x, y, z, 2.6, 2.2, .35, .1, [c, 0xffffff], { g: 6 });
    if (ev.more) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + ev.k; linger([x, y, z], [x + Math.sin(a) * .42, y + .12, z + Math.cos(a) * .42], .016, hue(ev.k + 1 + i), .2); }   // splits as it bounces
  },
  disco(ev) { const o = C.towerObjs.get(ev.id), v = seats.get(ev.id); if (!o) return; if (v) v.l = 1; const { x, z } = o.position, y = .46 + C.height(o); glow(x, y, z, 2, 0xffffff, .22, .8); for (let i = 0; i < 16; i++) pt(0, x + Math.sin(i / 16 * TAU) * .9, y, z + Math.cos(i / 16 * TAU) * .9, 0, rr(-.1, .1), 0, .42, .2, .05, hue(i), 1, { orb: [x, z, 6, -2], hard: .6 }); C.shockRing(x, z, 1.1, 0xffffff, .4); },
  discoZap(ev) {
    const v = orbs.get(ev.o); if (!v || v.y == null) return; const [x, y, z] = pestAt(ev.to, ev.x, ev.z), c = hue(ev.n); v.k = 1; linger([v.x, v.y, v.z], [x, y - .1, z], .036, c, .17); pt(1, x, y - .1, z, 0, 0, 0, .13, .5, .2, c, .9); burst(1, 3, x, y - .1, z, 1.7, 1.8, .25, .08, [c, 0xffffff], { g: 6 });
  },
  discoEnd(ev) {
    const v = orbs.get(ev.o), x = ev.x, z = ev.z, y = v?.y ?? 1; shatter(x, y, z, 30, 3.2, 4, .085); glow(x, y, z, 2.6, 0xffffff, .2, .9); for (let i = 0; i < 4; i++) C.shockRing(x, z, 1 + i * .3, hue(i * 2), .5, i * .05); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; linger([x, y, z], [x + Math.sin(a) * 1.5, y + rr(-.4, .5), z + Math.cos(a) * 1.5], .03, hue(i), .3); } for (let i = 0; i < 5; i++) C.twinkle(x + rr(-.7, .7), y + rr(-.4, .5), z + rr(-.4, .7), .5, 0xffffff, rr(.3, .55)); C.shake(.05);
  },
};
export function initPrism(tools) {
  C = tools;
  return {
    has: k => k in EVENTS, event(ev) { meshes(); EVENTS[ev.e](ev); },
    reset() { for (const v of orbs.values()) { v.m.material.dispose(); v.h.material.dispose(); v.g.removeFromParent(); } orbs.clear(); rays.clear(); seats.clear(); beams = []; shards = []; if (core) core.count = skin.count = gems.count = spots.count = 0; },
    sync(alpha, dt, time) {
      const G = C.G(); if (!seats.size && !orbs.size && !beams.length && !shards.length && !G.rays?.length && !G.discos?.length && !G.towers.some(t => t.spec.role === 'Prism')) { if (core) core.count = skin.count = gems.count = spots.count = 0; return; }
      meshes(); nl = ng = ns = 0; const gdt = C.paused() ? 0 : dt * C.speed(); pets(gdt, time); disco(alpha, gdt, time); flight(alpha, gdt);
      for (const b of beams) { b.t += gdt; const f = b.t / b.life; if (f < 1) beam(...b.a, ...b.b, b.w * (1 - f) ** .8, b.color); } beams = beams.filter(b => b.t < b.life);
      for (const s of shards) { s.t += gdt; s.vy -= 11 * gdt; s.x += s.vx * gdt; s.y += s.vy * gdt; s.z += s.vz * gdt; if (s.y < .1) { s.y = .1; s.vy *= -.35; s.vx *= .6; s.vz *= .6; } s.a += s.w * gdt; s.b += s.w * .7 * gdt; const k = s.s * Math.min(1, (s.life - s.t) * 4); if (k > 0) gem(s.x, s.y, s.z, k, k * 1.7, s.a, s.b, s.c); } shards = shards.filter(s => s.t < s.life);
      core.count = skin.count = nl; gems.count = ng; spots.count = ns; for (const m of [core, skin, gems, spots]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    },
  };
}
