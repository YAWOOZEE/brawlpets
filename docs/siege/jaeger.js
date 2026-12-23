// Disaster Jaegers: everything you see them do. siege.js hands over its tools (see initJaeger) and calls event() for each game
// event, sync() once a frame and pose() for each pest. Looks only: nothing here changes the game.
// - Particles: two point clouds (solid cartoon puffs, and glowing ones), so a storm of hundreds is only two draw calls.
// - Chunks: one instanced mesh of tumbling rocks, snowballs and ice.
// - Missiles: instanced too, with a flame and a smoke trail made of particles.
// - Disasters: one view per storm in G.storms (VIEWS[key]), growing in, following the sim, fading out when it's over.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let C = null;   // siege.js's tools
const rr = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, HALF = Math.PI / 2;
const ez = { out: f => 1 - (1 - f) * (1 - f), out3: f => 1 - (1 - f) ** 3, in: f => f * f, io: f => f < .5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f) };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// each Jaeger's own colours, from its art: a = its glow (missile flame, blade edge), b = its armor (missile nose and fins)
const LOOK = {
  'jaeger-avalanche': [0x4dffc4, 0x6f6aa8], 'jaeger-blizzard': [0x5cc8ff, 0x3f8fd8], 'jaeger-cyclone': [0x3ff0dc, 0x1fa79c],
  'jaeger-drought': [0x4fe6e6, 0xd8602a], 'jaeger-earthquake': [0xffc13d, 0xa5835a], 'jaeger-flood': [0x43d8ff, 0x2565c8],
  'jaeger-hailstorm': [0xaec0ff, 0x5146a8], 'jaeger-heatwave': [0xffa51f, 0xd8432a], 'jaeger-landslide': [0xffd021, 0x7d8a3a],
  'jaeger-sandstorm': [0xffb52e, 0xe0a032], 'jaeger-thunderstorm': [0xffe02e, 0x6a35a8], 'jaeger-tornado': [0x5cf0b0, 0x5aa6dc],
  'jaeger-tsunami': [0x4ff0e8, 0x1f8fa8], 'jaeger-volcanic-eruption': [0xff6a1e, 0x4a4040], 'jaeger-wildfire': [0xff8a1e, 0xb0202a],
};
const look = o => LOOK[o?.userData.t?.spec.pet] || [0xff8a3d, 0x8a8a9a];
const cols = new Map(), col = hex => { let c = cols.get(hex); if (!c) cols.set(hex, c = new THREE.Color(hex)); return c; };

// ---------- particles ----------
const PMAX = 2200;
let layers = null, parts = [[], []];
function makeLayer(add) {
  const g = new THREE.BufferGeometry(), at = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(PMAX * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); };
  at('position', 3); at('pc', 4); at('ps', 2);
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uH: { value: 800 } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute vec4 pc; attribute vec2 ps; varying vec4 vC; varying float vH; uniform float uH; void main(){ vC=pc; vH=ps.y; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(500., ps.x*uH/-mv.z); }',
    // hard ones are lit from above, like little cartoon puffs; soft ones just glow
    fragmentShader: 'varying vec4 vC; varying float vH; void main(){ vec2 p=gl_PointCoord-.5; float d=length(p)*2.; float a=1.-smoothstep(mix(0.,.8,vH),1.,d); if(a<=.004) discard; gl_FragColor=vec4(vC.rgb*(1.-vH*.42*smoothstep(-.15,.5,p.y)), vC.a*a);\n#include <colorspace_fragment>\n}',
  }));
  m.frustumCulled = false; m.renderOrder = add ? 5 : 4; m.raycast = () => {}; return m;
}
// one particle. o: g gravity, dr drag, hard 0..1, fin fade-in share, orb: [cx, cz, turns/s in radians, outward speed]
function pt(add, x, y, z, vx, vy, vz, life, s0, s1, color, a = 1, o = null) {
  const L = parts[add]; if (L.length >= PMAX) return;
  const c = col(color), p = { x, y, z, vx, vy, vz, t: 0, life, s0, s1, r: c.r, gg: c.g, b: c.b, a, g: o?.g || 0, dr: o?.dr || 0, hard: o?.hard ?? (add ? 0 : 0.85), fin: o?.fin || 0 };
  if (o?.orb) { const [cx, cz, w, vr] = o.orb; p.orb = 1; p.cx = cx; p.cz = cz; p.w = w; p.vr = vr; p.an = Math.atan2(x - cx, z - cz); p.rad = Math.hypot(x - cx, z - cz); }
  L.push(p);
}
function runParticles(gdt) {
  const k = C.renderer().domElement.height * C.camera().projectionMatrix.elements[5] / 2;
  layers.forEach((m, li) => {
    const g = m.geometry, P = g.attributes.position.array, K = g.attributes.pc.array, Z = g.attributes.ps.array; let n = 0;
    for (const p of parts[li]) {
      p.t += gdt; if (p.t >= p.life) { p.dead = 1; continue; }
      const f = p.t / p.life;
      if (p.orb) { p.an += p.w * gdt; p.rad = Math.max(0.02, p.rad + p.vr * gdt); p.x = p.cx + Math.sin(p.an) * p.rad; p.z = p.cz + Math.cos(p.an) * p.rad; p.y += p.vy * gdt; }
      else {
        const q = p.dr ? Math.exp(-p.dr * gdt) : 1; p.vx *= q; p.vz *= q; p.vy = p.vy * q - p.g * gdt;
        p.x += p.vx * gdt; p.y += p.vy * gdt; p.z += p.vz * gdt; if (p.y < 0.06 && p.g > 0) { p.y = 0.06; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; }
      }
      P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z;
      K[n * 4] = p.r; K[n * 4 + 1] = p.gg; K[n * 4 + 2] = p.b; K[n * 4 + 3] = p.a * (p.fin && f < p.fin ? f / p.fin : 1) * Math.min(1, (1 - f) * 2.2);
      Z[n * 2] = p.s0 + (p.s1 - p.s0) * ez.out(f); Z[n * 2 + 1] = p.hard; n++;
    }
    parts[li] = parts[li].filter(p => !p.dead); g.setDrawRange(0, n); m.material.uniforms.uH.value = k;
    for (const a of ['position', 'pc', 'ps']) g.attributes[a].needsUpdate = true;
  });
}
const glow = (x, y, z, s, color, life = 0.25, a = 1) => pt(1, x, y, z, 0, 0, 0, life, s * 0.6, s, color, a);
function burst(add, n, x, y, z, v, up, life, s, color, o) { for (let i = 0; i < n; i++) { const a = rr(0, TAU), q = v * rr(0.35, 1); pt(add, x, y, z, Math.sin(a) * q, up * rr(0.3, 1), Math.cos(a) * q, life * rr(0.6, 1.2), s * rr(0.7, 1.3), s * (add ? 0.2 : 1.7), Array.isArray(color) ? color[i % color.length] : color, 1, o); } }

// ---------- chunks ----------
const CMAX = 320; let chunkMesh = null, chunks = [];
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(0, 0, 0, 'YXZ'), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), v1 = new THREE.Vector3(), UPY = new THREE.Vector3(0, 0, 1);
function chunk(x, y, z, vx, vy, vz, s, color, life = 1, squash = 1) { if (chunks.length < CMAX) chunks.push({ x, y, z, vx, vy, vz, s, c: col(color), life, t: 0, a: rr(0, 6), b: rr(0, 6), w: rr(4, 12), q: squash }); }
function throwChunks(n, x, y, z, v, up, s, color, life) { for (let i = 0; i < n; i++) { const a = rr(0, TAU), q = v * rr(0.3, 1); chunk(x, y, z, Math.sin(a) * q, up * rr(0.5, 1), Math.cos(a) * q, s * rr(0.6, 1.4), Array.isArray(color) ? color[i % color.length] : color, life * rr(0.8, 1.2), rr(0.7, 1)); } }
function runChunks(gdt) {
  let n = 0;
  for (const c of chunks) {
    c.t += gdt; if (c.t > c.life) { c.dead = 1; continue; }
    c.vy -= 12 * gdt; c.x += c.vx * gdt; c.y += c.vy * gdt; c.z += c.vz * gdt; c.a += c.w * gdt; c.b += c.w * 0.6 * gdt;
    if (c.y < c.s * 0.7) { c.y = c.s * 0.7; c.vy = c.vy < -1 ? -c.vy * 0.35 : 0; c.vx *= 0.7; c.vz *= 0.7; c.w *= 0.75; }
    const k = c.s * Math.min(1, (c.life - c.t) * 4);
    m4.compose(p4.set(c.x, c.y, c.z), q4.setFromEuler(e4.set(c.a, c.b, 0)), s4.set(k, k * c.q, k)); chunkMesh.setMatrixAt(n, m4); chunkMesh.setColorAt(n++, c.c);
  }
  chunks = chunks.filter(c => !c.dead); chunkMesh.count = n; chunkMesh.instanceMatrix.needsUpdate = true; if (chunkMesh.instanceColor) chunkMesh.instanceColor.needsUpdate = true;
}

// ---------- textures ----------
const TX = {};
function tex(name, w, h, draw, repeat) {
  if (TX[name]) return TX[name];
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return TX[name] = t;
}
function blobPath(k, x, y, r, wob, n = 40) { const ph = [rr(0, 6), rr(0, 6), rr(0, 6)]; k.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * TAU, q = r * (1 - wob + wob * (Math.sin(a * 3 + ph[0]) * .4 + Math.sin(a * 5 + ph[1]) * .35 + Math.sin(a * 9 + ph[2]) * .25)); k[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } k.closePath(); }
// cracks spreading out of the middle; pass 1 draws the wide dark gap, pass 2 what shows inside it
function cracks(k, R, dark, core, arms = 9) {
  const segs = [], walk = (x, y, a, w, len) => { for (let i = 0; i < len && w > 0.8; i++) { const L = rr(14, 30), nx = x + Math.cos(a) * L, ny = y + Math.sin(a) * L; if (Math.hypot(nx - R, ny - R) > R * 0.93) return; segs.push([x, y, nx, ny, w]); x = nx; y = ny; a += rr(-.55, .55); w *= 0.88; if (Math.random() < .24) walk(x, y, a + (Math.random() < .5 ? -1 : 1) * rr(.5, 1.1), w * .7, len - i - 1); } };
  for (let i = 0; i < arms; i++) walk(R, R, i / arms * TAU + rr(-.25, .25), 40, 13);
  k.lineCap = 'round';
  for (const [s, c] of [[1, dark], [.5, core]]) { if (!c) continue; k.strokeStyle = c; for (const [a, b, x, y, w] of segs) { k.lineWidth = w * s; k.beginPath(); k.moveTo(a, b); k.lineTo(x, y); k.stroke(); } }
}
const T = {
  quake: () => tex('quake', 512, 512, k => cracks(k, 256, '#3a1d0c', '#ffa21e', 6)),
  dry: () => tex('dry', 1024, 1024, k => {
    const g = k.createRadialGradient(512, 512, 60, 512, 512, 500); g.addColorStop(0, 'rgba(226,150,82,.95)'); g.addColorStop(.75, 'rgba(214,132,66,.85)'); g.addColorStop(1, 'rgba(206,120,58,0)'); k.fillStyle = g; blobPath(k, 512, 512, 505, .06, 80); k.fill();
    // dried mud: plates with dark gaps between them
    const pts = []; for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) pts.push([(x + .5 + rr(-.36, .36)) * 80 - 8, (y + .5 + rr(-.36, .36)) * 80 - 8]);
    k.lineCap = 'round';
    for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      if (x + dx > 12 || y + dy > 12) continue; const a = pts[y * 13 + x], b = pts[(y + dy) * 13 + x + dx], d = Math.hypot((a[0] + b[0]) / 2 - 512, (a[1] + b[1]) / 2 - 512); if (d > 440) continue;
      const mx = (a[0] + b[0]) / 2 + rr(-9, 9), my = (a[1] + b[1]) / 2 + rr(-9, 9), al = 1 - Math.max(0, (d - 280) / 170);
      for (const [w, c, o] of [[11, `rgba(255,205,140,${.55 * al})`, 5], [9, `rgba(88,38,14,${.95 * al})`, 0]]) { k.lineWidth = w; k.strokeStyle = c; k.beginPath(); k.moveTo(a[0], a[1] + o); k.lineTo(mx, my + o); k.lineTo(b[0], b[1] + o); k.stroke(); }
    }
  }),
  frost: () => tex('frost', 512, 512, k => {
    const g = k.createRadialGradient(256, 256, 40, 256, 256, 250); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.8, 'rgba(226,244,255,.85)'); g.addColorStop(1, 'rgba(180,226,255,.15)'); k.fillStyle = g; blobPath(k, 256, 256, 252, .07, 90); k.fill();
    for (let i = 0; i < 70; i++) { const a = rr(0, TAU), d = Math.sqrt(Math.random()) * 220; k.fillStyle = `rgba(${Math.random() < .5 ? '168,214,244' : '255,255,255'},.35)`; blobPath(k, 256 + Math.cos(a) * d, 256 + Math.sin(a) * d, rr(8, 30), .2); k.fill(); }
  }),
  swirl: () => tex('swirl', 512, 512, k => {
    k.lineCap = 'round';
    for (let i = 0; i < 26; i++) { const a0 = i / 26 * TAU + rr(-.1, .1), r0 = rr(30, 120), n = 26, w = rr(5, 22); for (let j = 0; j < n; j++) { const f = j / n, a = a0 + f * 2.3, r = r0 + f * (246 - r0), a2 = a0 + (j + 1) / n * 2.3, r2 = r0 + (j + 1) / n * (246 - r0); k.strokeStyle = `rgba(255,255,255,${.75 * Math.sin(f * Math.PI)})`; k.lineWidth = w * (.3 + f * .7); k.beginPath(); k.moveTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); k.lineTo(256 + Math.cos(a2) * r2, 256 + Math.sin(a2) * r2); k.stroke(); } }
  }),
  wind: () => tex('wind', 512, 256, (k, w, h) => {   // streaks climbing round a funnel; wraps sideways
    k.fillStyle = 'rgba(235,246,255,.62)'; k.fillRect(0, 0, w, h); k.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const y = rr(-20, h), L = rr(90, 300), x = rr(0, w), lw = rr(3, 15), dark = i % 3 === 0; k.strokeStyle = dark ? `rgba(96,132,158,${rr(.5, .8)})` : `rgba(255,255,255,${rr(.75, 1)})`; k.lineWidth = lw; for (const o of [-w, 0, w]) { k.beginPath(); k.moveTo(x + o, y); k.quadraticCurveTo(x + L / 2 + o, y + 8, x + L + o, y + 26); k.stroke(); } }
  }, true),
  water: () => tex('water', 512, 512, (k, w) => {
    k.fillStyle = '#2f9df0'; k.fillRect(0, 0, w, w); k.lineCap = k.lineJoin = 'round';
    for (let i = 0; i < 70; i++) { const x = rr(0, w), y = rr(0, w), L = rr(22, 52), h = rr(5, 11), hi = i % 3; for (const ox of [-w, 0, w]) for (const oy of [-w, 0, w]) { k.strokeStyle = hi ? 'rgba(196,240,255,.8)' : 'rgba(22,112,206,.55)'; k.lineWidth = hi ? 5 : 8; k.beginPath(); k.moveTo(x + ox - L, y + oy); k.quadraticCurveTo(x + ox - L / 2, y + oy - h, x + ox, y + oy); k.quadraticCurveTo(x + ox + L / 2, y + oy - h, x + ox + L, y + oy); k.stroke(); } }
  }, true),
  lava: () => tex('lava', 256, 256, k => {
    const g = k.createRadialGradient(128, 128, 10, 128, 128, 122); g.addColorStop(0, '#fff29a'); g.addColorStop(.45, '#ffa51e'); g.addColorStop(.85, '#f2430c'); g.addColorStop(1, '#8a1c06'); k.fillStyle = g; blobPath(k, 128, 128, 124, .12, 60); k.fill();
    for (let i = 0; i < 16; i++) { const a = rr(0, TAU), d = rr(35, 98); k.fillStyle = 'rgba(70,18,8,.8)'; blobPath(k, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, rr(7, 19), .35, 14); k.fill(); }
  }),
};
const flat = (map, color = 0xffffff, op = 1, geo = null) => { const m = new THREE.Mesh(geo || new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.rotation.x = -HALF; m.renderOrder = 1; return m; };
// a mark on the ground that pops in, stays and fades
function decal(map, x, z, r, dur, y = 0.085, op = 1, color = 0xffffff, delay = 0) { const m = flat(map, color, op); m.rotation.z = rr(0, TAU); m.position.set(x, y + Math.random() * 0.012, z); C.gfx(m, dur, f => { m.scale.setScalar(Math.max(0.01, r * ez.out3(Math.min(1, f * dur / 0.25)))); m.material.opacity = op * Math.min(1, (1 - f) * 3); }, delay); return m; }
const ring = (x, z, r, c, dur = 0.5, th = 1, delay = 0) => C.shockRing(x, z, r, c, dur, delay, 0.13, th);
const shake = (v, delay = 0) => delay ? setTimeout(() => C.shake(v), delay * 1000 / Math.max(1, C.speed())) : C.shake(v);

// ---------- missiles ----------
const MMAX = 90; let bodyMesh = null, trimMesh = null; const seen = new Map();
function buildMeshes() {
  layers = [makeLayer(false), makeLayer(true)];
  chunkMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .85, flatShading: true }), CMAX);
  const cyl = (a, b, h, y) => { const g = new THREE.CylinderGeometry(a, b, h, 12).toNonIndexed(); g.translate(0, y, 0); return g; }, fin = i => { const g = new THREE.BoxGeometry(0.17, 0.12, 0.025).toNonIndexed(); g.translate(0.09, -0.15, 0); g.rotateY(i * HALF + HALF / 2); return g; };
  const body = mergeGeometries([cyl(.06, .06, .28, 0), cyl(.045, .062, .05, -.165)]), trim = mergeGeometries([cyl(.001, .062, .13, .205), cyl(.064, .064, .04, .06), fin(0), fin(1), fin(2), fin(3)]);
  for (const g of [body, trim]) g.rotateX(HALF);   // nose along +z
  bodyMesh = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ color: 0xf4f6ff, metalness: .25, roughness: .4 }), MMAX);
  trimMesh = new THREE.InstancedMesh(trim, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .45, emissive: 0x222222 }), MMAX);
  for (const m of [chunkMesh, bodyMesh, trimMesh]) { m.frustumCulled = false; m.raycast = () => {}; m.count = 0; }
}
function missiles(alpha, gdt) {
  const G = C.G(), live = new Set(); let n = 0;
  for (const m of G.missiles || []) {
    if (G.tick < m.at || n >= MMAX) continue;
    live.add(m.id); const o = C.towerObjs.get(m.t), x = m.px + (m.x - m.px) * alpha, z = m.pz + (m.z - m.pz) * alpha, e = C.enemyObjs.get(m.to), ty = (e?.position.y || 0) + 0.32;
    let v = seen.get(m.id);
    if (!v) {   // out of the shoulder pod: a flash, a puff behind, and the Jaeger rocks back
      const f = o?.userData.t.face ?? 0, side = m.id % 2 ? 1 : -1, H = o ? C.height(o) : 1.4;
      v = { side, sx: Math.cos(f) * 0.36 * side, sz: -Math.sin(f) * 0.36 * side, y0: H * 0.8, amp: rr(0.25, 0.6) * side, h: rr(0.35, 0.75), smoke: 0, c: look(o), x: null }; seen.set(m.id, v);
      const X = x + v.sx, Z = z + v.sz; glow(X, v.y0, Z, 0.95, v.c[0], 0.16); glow(X, v.y0, Z, 0.45, 0xffffff, 0.12);
      for (let i = 0; i < 5; i++) pt(0, X, v.y0, Z, -Math.sin(f) * rr(.4, 1.4) + rr(-.3, .3), rr(0, .5), -Math.cos(f) * rr(.4, 1.4) + rr(-.3, .3), .5, .14, .36, 0xdfe3ee, .75, { dr: 3 });
      if (o) { o.userData.jk = 1; } C.sfx('missile', x / G.w * 2 - 1);
    }
    const [ex, ez2] = e ? [e.position.x, e.position.z] : [m.x, m.z], left = Math.hypot(ex - x, ez2 - z), p = clamp(1 - left / Math.max(0.5, m.d0)), arc = Math.sin(p * Math.PI), dx = left > .01 ? (ex - x) / left : 0, dz = left > .01 ? (ez2 - z) / left : 1, w = arc * v.amp * Math.cos(p * 5);
    const X = x + v.sx * (1 - p) * (1 - p) + dz * w, Z = z + v.sz * (1 - p) * (1 - p) - dx * w; let Y = v.y0 + (ty - v.y0) * ez.io(p) + arc * (v.h + m.d0 * 0.1);
    if (v.y != null) Y = v.y + (Y - v.y) * Math.min(1, gdt * 18 + (gdt ? 0 : 0));
    if (v.x == null) v.dir = new THREE.Vector3(dx, 0.5, dz).normalize(); else if (gdt) { v1.set(X - v.x, Y - v.y, Z - v.z); if (v1.lengthSq() > 1e-5) v.dir.lerp(v1.normalize(), .6).normalize(); }
    if (gdt && v.x != null) {   // flame and a smoke trail along the way it just flew
      const L = Math.hypot(X - v.x, Y - v.y, Z - v.z), k = Math.min(7, Math.max(1, Math.round(L / .11)));
      for (let i = 0; i < k; i++) { const f = (i + Math.random()) / k, a = v.x + (X - v.x) * f - v.dir.x * .2, b = v.y + (Y - v.y) * f - v.dir.y * .2, c = v.z + (Z - v.z) * f - v.dir.z * .2; pt(0, a, b, c, rr(-.12, .12), rr(.05, .25), rr(-.12, .12), rr(.35, .6), .07, .23, i % 2 ? 0xffffff : 0xd5d9e6, .7); if (f > .45) pt(1, a, b, c, 0, 0, 0, .12, .2, .05, v.c[0], .9); }
    }
    v.x = X; v.y = Y; v.z = Z;
    glow(X - v.dir.x * .2, Y - v.dir.y * .2, Z - v.dir.z * .2, .34, v.c[0], .05); glow(X - v.dir.x * .2, Y - v.dir.y * .2, Z - v.dir.z * .2, .17, 0xffffff, .05);
    m4.compose(p4.set(X, Y, Z), q4.setFromUnitVectors(UPY, v.dir), s4.setScalar(1.05)); bodyMesh.setMatrixAt(n, m4); trimMesh.setMatrixAt(n, m4); trimMesh.setColorAt(n++, col(v.c[1]));
  }
  for (const id of seen.keys()) if (!live.has(id) && !(G.missiles || []).some(m => m.id === id)) seen.delete(id);
  bodyMesh.count = trimMesh.count = n; bodyMesh.instanceMatrix.needsUpdate = trimMesh.instanceMatrix.needsUpdate = true; if (trimMesh.instanceColor) trimMesh.instanceColor.needsUpdate = true;
}
function missileHit(ev) {
  const v = seen.get(ev.m), e = C.enemyObjs.get(ev.to), x = e?.position.x ?? v?.x ?? ev.x, z = e?.position.z ?? v?.z ?? ev.z, y = (e?.position.y ?? 0) + .32, c = v?.c || look(C.towerObjs.get(ev.id));
  glow(x, y, z, 1.15, c[0], .2, .9); glow(x, y, z, .6, 0xffffff, .14);
  burst(1, 7, x, y, z, 2.6, 2.6, .35, .1, [c[0], 0xfff0b0], { g: 7 }); burst(0, 5, x, y, z, .9, .8, .5, .2, [0xffffff, 0xc9cede, 0x8f93a6], { dr: 3 });
  C.ringFx(x, z, .5, c[0], .22);
}

// ---------- the Chain Sabre ----------
// A telescoping sword of armor plates on a chain: the plates shoot out one after another, the blade whips round (the tip
// trailing behind the hilt), leaving a glowing arc in the air, then it all slides back in.
let plateGeo = null, edgeGeo = null;
function sabreFx(ev) {
  const o = C.towerObjs.get(ev.id); if (!o) return;
  const B = C.S.ROLES.Jaeger.sabre, tps = C.S.TPS, t0 = B.delay / tps, t1 = B.steps / tps, t2 = 0.34, all = t0 + t1 + t2, arc = B.arc * Math.PI / 180, [a, b] = look(o), N = 7, len = (ev.reach - .3) / N;
  if (!plateGeo) {
    const sh = new THREE.Shape(); [[-.5, 0], [.5, 0], [.4, .8], [0, 1.12], [-.4, .8]].forEach(([x, y], i) => sh[i ? 'lineTo' : 'moveTo'](x, y)); plateGeo = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }); plateGeo.translate(0, 0, -.5); plateGeo.rotateX(HALF);   // flat, pointing along +z
    edgeGeo = plateGeo.clone();
  }
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0xdfe6f4, metalness: .55, roughness: .28, emissive: b, emissiveIntensity: .18 }), edge = new THREE.MeshBasicMaterial({ color: a, toneMapped: false }), hub = new THREE.MeshStandardMaterial({ color: b, roughness: .5 }), segs = [];
  for (let i = 0; i < N; i++) { const s = new THREE.Group(), w = .34 - i * .022, p = new THREE.Mesh(plateGeo, steel), q = new THREE.Mesh(edgeGeo, edge), j = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), hub); p.scale.set(w, .06, len); q.scale.set(w * 1.28, .03, len * 1.05); j.position.y = .02; p.castShadow = true; s.add(p, q, j); g.add(s); segs.push(s); }
  // the arc of light: strips from hilt to tip, brightest at the blade
  const M = 26, tg = new THREE.BufferGeometry(), P = new Float32Array((M + 1) * 6), K = new Float32Array((M + 1) * 8), ix = []; for (let i = 0; i < M; i++) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  tg.setAttribute('position', new THREE.BufferAttribute(P, 3)); tg.setAttribute('color', new THREE.BufferAttribute(K, 4)); tg.setIndex(ix);
  const trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); trail.frustumCulled = false; trail.renderOrder = 3; g.add(trail);
  const hx = o.position.x, hz = o.position.z, y = .52, ca = col(a), aAt = f => ev.face + ev.side * (f - .5) * arc; let out = 0; const lag = ev.side * .075; g.position.set(hx, 0, hz);
  o.userData.jk = .6; C.sfx('sabreOut', hx / C.G().w * 2 - 1); let whooshed = false;
  C.gfx(g, all, f => {
    const t = f * all, sw = clamp((t - t0) / t1), s = ez.io(sw), an = aAt(s), ext = t < t0 ? ez.out3(t / t0) : t < t0 + t1 ? 1 : 1 - ez.io((t - t0 - t1) / t2), whip = Math.sin(sw * Math.PI);
    if (sw > 0 && !whooshed) { whooshed = true; C.sfx('sabre', hx / C.G().w * 2 - 1); }
    let X = Math.sin(an) * .25, Z = Math.cos(an) * .25, ang = an;
    segs.forEach((q, i) => { const k = clamp(ext * N - i); q.visible = k > .02; q.position.set(X, y + .05 * Math.sin(i * .9 + t * 20) * whip, Z); ang = an - lag * i * whip * 1.6 + (t < t0 ? Math.sin(t * 50 + i) * .02 : 0); q.rotation.set(0, ang, -.35 * ev.side * whip); q.scale.set(1, 1, Math.max(.02, k)); X += Math.sin(ang) * len * k * .97; Z += Math.cos(ang) * len * k * .97; });
    if (ext > out && t < t0) { out = ext; pt(1, hx + X, y, hz + Z, 0, .3, 0, .16, .3, .05, a); }
    if (sw > 0 && sw < 1) for (let i = 0; i < 3; i++) pt(1, hx + X * rr(.75, 1), y, hz + Z * rr(.75, 1), Math.cos(an) * ev.side * rr(.5, 2), rr(.3, 1.8), -Math.sin(an) * ev.side * rr(.5, 2), .3, .11, .02, i ? a : 0xffffff, 1, { g: 5 });
    trail.visible = sw > 0; const fade = t > t0 + t1 ? 1 - (t - t0 - t1) / t2 : 1, tail = Math.max(0, s - .62 - (1 - fade) * .5);
    for (let i = 0; i <= M; i++) { const u = i / M, q = aAt(Math.min(s, tail + (s - tail) * u)) - lag * 2 * whip * u, r0 = ev.reach * (.2 + .3 * (1 - u)), r1 = ev.reach * .99, al = Math.pow(u, 1.4) * fade * .95, hot = Math.max(0, u - .72) / .28; P.set([Math.sin(q) * r0, y - .06, Math.cos(q) * r0, Math.sin(q) * r1, y - .02, Math.cos(q) * r1], i * 6); K.set([ca.r, ca.g, ca.b, al * .22, ca.r + (1 - ca.r) * hot, ca.g + (1 - ca.g) * hot, ca.b + (1 - ca.b) * hot, al], i * 8); }
    tg.attributes.position.needsUpdate = tg.attributes.color.needsUpdate = true;
    if (f >= 1) { tg.dispose(); steel.dispose(); edge.dispose(); hub.dispose(); }
  });
}
function sabreHit(ev) {
  const [a] = look(C.towerObjs.get(ev.id));
  for (const id of ev.ids.slice(0, 8)) { const e = C.enemyObjs.get(id); if (!e) continue; const { x, z } = e.position, y = e.position.y + .35; C.twinkle(x, y + .05, z, .8, 0xffffff, .2); glow(x, y, z, .7, a, .16); burst(1, 6, x, y, z, 3, 2.4, .3, .09, [0xffffff, a, 0xffe08a], { g: 9 }); }
}

// ---------- disasters ----------
const views = new Map();
// every so often: how many times something with this rate (per second) should happen this frame (capped for slow frames)
const often = (v, k, rate, gdt) => { v[k] = (v[k] || 0) + rate * gdt; const n = Math.floor(v[k]); v[k] -= n; return Math.min(n, 40); };
const at = (path, d) => C.S.posAt(path, clamp(d, 0, path.total));
const funnel = (h, r) => { const p = []; for (let i = 0; i <= 16; i++) { const f = i / 16; p.push(new THREE.Vector2(r(f), f * h)); } return new THREE.LatheGeometry(p, 30); };
function wind(color, op, geo, rep = 2) { const t = T.wind().clone(); t.repeat.set(rep, 1); t.needsUpdate = true; const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.renderOrder = 3; m.userData.op = op; return m; }
// a storm cloud: hanging puffs, darker at the bottom
function cloudPuffs(v, x, z, r, y, cs, gdt) { for (let i = often(v, 'cl', 110, gdt); i--;) { const a = rr(0, TAU), d = Math.sqrt(Math.random()) * r; pt(0, x + Math.sin(a) * d, y + rr(-.18, .3), z + Math.cos(a) * d * .8, rr(-.12, .12), 0, rr(-.12, .12), 1.3, .8, rr(1.1, 1.7), cs[(Math.random() * cs.length) | 0], .92 * v.k, { fin: .25, hard: .72 }); } }
const VIEWS = {
  avalanche: { upd(v, s, gdt, time, al) {
    const p = C.G().paths[s.lane], [x, z, hd] = at(p, s.pd + (s.d - s.pd) * al), bx = -Math.sin(hd), bz = -Math.cos(hd); v.x = x; v.z = z;   // it runs back up the path
    if (!gdt || v.out) return;
    for (let i = often(v, 'a', 190, gdt); i--;) { const q = rr(-.95, .95), k = 1 - Math.abs(q) * .45; pt(0, x + bz * q + bx * rr(-.5, .4), rr(.05, 1.35) * k, z - bx * q + bz * rr(-.4, .35), bx * rr(1.5, 4) + rr(-.4, .4), rr(.4, 2.4) * k, bz * rr(1.5, 4) + rr(-.4, .4), rr(.4, .85), .42, rr(.7, 1.2), Math.random() < .7 ? 0xffffff : 0xcfe2f8, .97, { dr: 2.5, g: 3 }); }
    for (let i = often(v, 'c', 26, gdt); i--;) chunk(x + bz * rr(-.7, .7), rr(.3, .8), z - bx * rr(-.7, .7), bx * rr(4, 7), rr(1, 3.5), bz * rr(4, 7), rr(.06, .17), Math.random() < .75 ? 0xf6fbff : 0x9aa0c4, .9);
    for (let i = often(v, 'd', 7, gdt); i--;) decal(T.frost(), x + rr(-.2, .2), z + rr(-.2, .2), rr(.7, .95), 3.2, .085, .95);
    C.shake(.09);
  } },
  blizzard: {
    make(s) { const g = new THREE.Group(), f = flat(T.frost(), 0xffffff, .8); f.position.y = .088; const sw = flat(T.swirl(), 0xffffff, .5); sw.position.y = .7; const sw2 = flat(T.swirl(), 0xbfe6ff, .5); sw2.position.y = 1.35; g.add(f, sw, sw2); return Object.assign(g, { f, sw, sw2 }); },
    upd(v, s, gdt, time) {
      const o = v.o, r = s.r; o.f.scale.setScalar(r * ez.out3(v.k)); o.f.material.opacity = v.k; o.sw.scale.setScalar(r); o.sw2.scale.setScalar(r * .8); o.sw.material.opacity = .24 * v.k; o.sw2.material.opacity = .24 * v.k; o.sw.rotation.z -= gdt * 3.2; o.sw2.rotation.z -= gdt * 4.4; if (v.out) return;
      for (let i = often(v, 'a', 260, gdt); i--;) { const a = rr(0, TAU), d = Math.sqrt(Math.random()) * r; pt(0, s.x + Math.sin(a) * d, rr(.7, 2.3), s.z + Math.cos(a) * d, 0, rr(-1.5, -.5), 0, rr(.7, 1.3), rr(.07, .17), .06, 0xffffff, 1, { hard: .9, orb: [s.x, s.z, rr(1.6, 3), rr(-.2, .3)] }); }
      for (let i = often(v, 'b', 16, gdt); i--;) { const a = rr(0, TAU), d = rr(.4, 1) * r; pt(0, s.x + Math.sin(a) * d, rr(.2, .7), s.z + Math.cos(a) * d, 0, .1, 0, 1.2, .5, 1.5, 0xe6f5ff, .32, { hard: .1, fin: .3, orb: [s.x, s.z, 1.5, 0] }); }
    } },
  cyclone: {
    make(s) { const g = new THREE.Group(); g.sh = [wind(0xe2fffb, .62, funnel(2.6, f => .28 + 1.9 * f ** 1.5)), wind(0x5fe6d6, .85, funnel(2.3, f => .2 + 1.3 * f ** 1.4), 1)]; g.gr = flat(T.swirl(), 0xd8fffa, .8); g.gr.position.y = .1; g.top = flat(T.swirl(), 0xffffff, .7); g.top.position.y = 2.55; g.add(...g.sh, g.gr, g.top); return g; },
    upd(v, s, gdt, time) {
      const o = v.o, k = ez.out(v.k); o.sh.forEach((m, i) => { m.material.map.offset.x += gdt * (1.1 + i * .7); m.material.map.offset.y -= gdt * .25; m.material.opacity = m.userData.op * k; m.scale.set(k, k, k); }); o.gr.scale.setScalar(s.r * k); o.gr.material.opacity = .75 * k; o.gr.rotation.z += gdt * 6; o.top.scale.setScalar(2.3 * k); o.top.material.opacity = .7 * k; o.top.rotation.z += gdt * 7; o.rotation.z = Math.sin(time * 2.1) * .05; if (v.out) return;
      for (let i = often(v, 'a', 85, gdt); i--;) { const a = rr(0, TAU), d = rr(.7, 1.05) * s.r; pt(i % 4 ? 0 : 1, s.x + Math.sin(a) * d, rr(.1, .5), s.z + Math.cos(a) * d, 0, rr(.3, 1), 0, 1, rr(.08, .2), .05, i % 2 ? 0xffffff : 0x9ff5ea, .95, { orb: [s.x, s.z, -rr(3, 5), -s.r * .95] }); }
      if (often(v, 'c', 7, gdt)) chunk(s.x + rr(-.5, .5), .3, s.z + rr(-.5, .5), rr(-2, 2), rr(4, 7), rr(-2, 2), rr(.05, .1), 0x7a9a5a, 1);
    } },
  drought: {
    make() { const g = new THREE.Group(); g.f = flat(T.dry()); g.f.position.y = .087; g.add(g.f); return g; },
    upd(v, s, gdt, time) {
      v.o.f.scale.setScalar(s.r * 1.03 * ez.out3(v.k)); v.o.f.material.opacity = .95 * v.k; if (v.out) return;
      for (let i = often(v, 'a', 30, gdt); i--;) { const a = rr(0, TAU), d = Math.sqrt(Math.random()) * s.r; pt(0, s.x + Math.sin(a) * d, .1, s.z + Math.cos(a) * d, rr(-.3, .5), rr(.4, 1), rr(-.2, .2), 1.3, .16, .6, i % 2 ? 0xf2c48c : 0xe0a066, .4, { hard: .2, fin: .2 }); }
      for (let i = often(v, 'b', 14, gdt); i--;) { const a = rr(0, TAU), d = Math.sqrt(Math.random()) * s.r; pt(1, s.x + Math.sin(a) * d, .1, s.z + Math.cos(a) * d, 0, rr(.8, 1.6), 0, 1.1, .08, .02, 0xff9a3a, .8); }
      for (const e of C.G().enemies) if (e.dryT > 0 && Math.random() < gdt * 5) { const q = C.enemyObjs.get(e.id)?.position; if (q) for (let i = 0; i < 3; i++) pt(0, q.x + rr(-.15, .15), q.y + .4, q.z + rr(-.15, .15), rr(-.4, .4), rr(.2, 1), rr(-.4, .4), .7, .11, .05, 0xb06a34, 1, { g: 3 }); }   // they flake away
    } },
  earthquake: { upd(v, s, gdt) { if (v.out) return; if (gdt) C.shake(.07); const G = C.G(); for (let i = often(v, 'a', 22, gdt); i--;) { const p = G.paths[(Math.random() * G.paths.length) | 0], [x, z] = at(p, rr(0, p.total)); pt(0, x + rr(-.5, .5), .1, z + rr(-.5, .5), 0, rr(.3, 1.1), 0, .8, .2, .6, 0xcbb08c, .5, { hard: .3 }); } } },
  flood: {
    make() { const g = new THREE.Group(), t = T.water().clone(); t.needsUpdate = true; t.repeat.set(1.6, 1.6); g.w = flat(t, 0xffffff, .8, new THREE.CircleGeometry(1, 64)); g.e = new THREE.Mesh(new THREE.RingGeometry(.955, 1.01, 72), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false })); g.e.rotation.x = -HALF; g.w.renderOrder = 2; g.e.renderOrder = 3; g.add(g.w, g.e); return g; },
    upd(v, s, gdt, time) {
      const o = v.o, k = ez.out(v.k), r = s.r * k * (1 + .012 * Math.sin(time * 5)), y = .06 + .2 * k; o.w.position.y = y; o.e.position.y = y + .01; o.w.scale.setScalar(Math.max(.01, r)); o.e.scale.setScalar(Math.max(.01, r)); o.w.material.opacity = .74 * v.k; o.e.material.opacity = .9 * v.k; o.w.material.map.offset.set(time * .1, time * -.07); if (v.out) return;
      for (let i = often(v, 'a', 60, gdt); i--;) { const a = rr(0, TAU); pt(0, s.x + Math.sin(a) * r, y, s.z + Math.cos(a) * r, Math.sin(a) * rr(.2, 1), rr(.5, 2), Math.cos(a) * rr(.2, 1), .6, .12, .26, i % 3 ? 0xffffff : 0x9fdcff, .95, { g: 5 }); }
      for (const e of C.G().enemies) if (!e.flying && Math.random() < gdt * 9) { const q = C.enemyObjs.get(e.id)?.position; if (q && Math.hypot(q.x - s.x, q.z - s.z) < r) burst(0, 3, q.x, y, q.z, .9, 1.8, .45, .12, [0xffffff, 0xa9e2ff], { g: 6 }); }
      if (often(v, 'r', 3, gdt)) { const a = rr(0, TAU), d = rr(0, .8) * r; C.ringFx(s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, .6, 0xe2f6ff, .7); }
    } },
  hailstorm: { upd(v, s, gdt) { if (!v.out) cloudPuffs(v, s.x, s.z, 1.7, 3.1, [0x7a78b8, 0x9b9ad6, 0x5d5a9c, 0xc3c6f0], gdt); } },
  heatwave: {
    make(s) {
      const g = new THREE.Group(); g.d = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 20, 0, TAU, 0, HALF), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, t: { value: 0 } },
        vertexShader: 'varying vec3 n,e,p; void main(){ p=position; vec4 m=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-m.xyz); gl_Position=projectionMatrix*m; }',
        fragmentShader: 'varying vec3 n,e,p; uniform float k,t; void main(){ float f=pow(1.-abs(dot(normalize(n),normalize(e))),2.2); float w=.5+.5*sin(p.y*26.-t*7.+sin(atan(p.x,p.z)*8.+t*2.)*1.6); vec3 c=mix(vec3(1.,.16,.01),vec3(1.,.5,.05),clamp(f*.9+w*.3,0.,1.)); gl_FragColor=vec4(c,(.17+f*.65+w*.11)*k);\n#include <colorspace_fragment>\n}' })); g.d.renderOrder = 3;
      g.f = flat(C.softTex(), 0xff5a10, .8); g.f.position.y = .09; g.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.starTex(), color: 0xffe28a, transparent: true, depthWrite: false, toneMapped: false })); g.add(g.d, g.f, g.sun); return g; },
    upd(v, s, gdt, time) {
      const o = v.o, k = ez.out(v.k), r = s.r * k; o.d.scale.set(r, r * .62, r); o.d.material.uniforms.k.value = v.k; o.d.material.uniforms.t.value = time; o.f.scale.setScalar(r * 1.25); o.f.material.opacity = (.78 + .15 * Math.sin(time * 6)) * v.k; o.sun.position.y = r * .62 + .15; o.sun.scale.setScalar(1.7 * k * (1 + .1 * Math.sin(time * 8))); o.sun.material.rotation = time * .7; o.sun.material.opacity = v.k; if (v.out) return;
      if (gdt) glow(s.x, r * .62 + .15, s.z, 1.5, 0xffa52e, .08, .5);
      for (let i = often(v, 'a', 46, gdt); i--;) { const a = rr(0, TAU), d = Math.sqrt(Math.random()) * r * .95; pt(1, s.x + Math.sin(a) * d, .1, s.z + Math.cos(a) * d, rr(-.2, .2), rr(.6, 1.7), rr(-.2, .2), 1.1, rr(.07, .16), .02, i % 2 ? 0xffb02e : 0xff5a14, 1); }
      for (const e of C.G().enemies) if (e.heat > .4 && Math.random() < gdt * (4 + e.heat * 5)) flame(C.enemyObjs.get(e.id), .35 + e.heat * .12, 1);
    } },
  landslide: {
    make(s) {
      const g = new THREE.Group(); g.rk = []; const geo = new THREE.DodecahedronGeometry(1, 0), cs = [0x8a6a44, 0x6f553a, 0xa07c4e, 0x7f8448, 0x5e4a36];
      for (let i = 0; i < 11; i++) { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cs[i % 5], roughness: .95, flatShading: true })), a = i / 8 * TAU, low = i < 8, r = low ? rr(.36, .58) : rr(0, .2), q = low ? rr(.32, .46) : rr(.36, .48); m.scale.set(q, q * rr(.8, 1), q); m.rotation.set(rr(0, 6), rr(0, 6), 0); m.castShadow = true; m.userData = { x: Math.sin(a) * r, z: Math.cos(a) * r, y: low ? q * .7 : .74 + (i - 8) * .2, d: i * .025, hit: 0, q }; g.add(m); g.rk.push(m); }
      return g; },
    upd(v, s, gdt, time) {
      const G = C.G(), hold = G.enemies.some(e => !e.flying && s.ds[e.lane || 0] != null && Math.abs(e.d - s.ds[e.lane || 0]) < .12);
      for (const m of v.o.rk) { const u = m.userData, f = clamp((v.age - u.d) / .3); m.visible = f > 0 && !v.out; m.position.set(u.x + (hold ? Math.sin(time * 37 + u.d * 90) * .014 : 0), u.y + 5 * (1 - f * f), u.z); m.rotation.x += gdt * (f < 1 ? 7 : 0);
        if (f >= 1 && !u.hit && gdt) { u.hit = 1; burst(0, 4, s.x + u.x, .12, s.z + u.z, 1.8, 1, .6, .25, [0xcdb088, 0xa58a62], { dr: 3 }); throwChunks(2, s.x + u.x, .2, s.z + u.z, 2, 3.5, .06, [0x7a5f40, 0x5e4a36], .8); C.shake(.12); } }
      if (hold && !v.out && often(v, 'a', 14, gdt)) pt(0, s.x + rr(-.5, .5), rr(.2, .7), s.z + rr(-.5, .5), 0, .3, 0, .6, .1, .3, 0xc9ac84, .6);
    } },
  sandstorm: { upd(v, s, gdt) {
    const G = C.G(); if (v.out || !gdt) return;
    for (let i = often(v, 'a', 620, gdt) + often(v, 'a2', 620, gdt); i--;) { const h = rr(0, 1); pt(0, s.x - rr(0, 1.4) - h * .5, .1 + h * 2.3, rr(-.7, G.h - .3), rr(2.5, 5), rr(-.2, .8), rr(-.6, .6), rr(.45, .9), .5, rr(.9, 1.5), [0xf0c06a, 0xe2a94e, 0xffdc92, 0xc98f3c][(Math.random() * 4) | 0], .85, { hard: .7, fin: .12 }); }
    for (let i = often(v, 'b', 70, gdt); i--;) pt(1, s.x + rr(-1.4, .6), rr(.1, 1.8), rr(-.5, G.h - .5), rr(4, 8), rr(-.3, .5), 0, .5, .07, .03, 0xffe6a8, .9);
    C.shake(.05);
  } },
  thunderstorm: { upd(v, s, gdt) {
    if (v.out) return; cloudPuffs(v, s.x, s.z, 2.3, 3, [0x3d3560, 0x574c86, 0x2c2748, 0x6f62a4], gdt);
    for (let i = often(v, 'r', 60, gdt); i--;) { const a = rr(0, TAU), d = Math.sqrt(Math.random()) * 2.5; pt(0, s.x + Math.sin(a) * d, 2.7, s.z + Math.cos(a) * d, 0, -7, 0, .37, .07, .05, 0xa9c6ff, .7); }
    if (often(v, 'f', 5, gdt)) glow(s.x + rr(-1.6, 1.6), 2.9, s.z + rr(-1.2, 1.2), 1.7, Math.random() < .5 ? 0xffe24a : 0xb08aff, .14, .8);
  } },
  tornado: {
    make() { const g = new THREE.Group(); g.sh = [wind(0xeef8ff, .7, funnel(2.9, f => .13 + .95 * f ** 1.7)), wind(0x8fdcc4, .9, funnel(2.6, f => .08 + .62 * f ** 1.5), 1)]; g.gr = flat(T.swirl(), 0xe8dcc0, .8); g.gr.position.y = .1; g.add(...g.sh, g.gr); return g; },
    upd(v, s, gdt, time, al) {
      const [x, z] = at(C.G().paths[s.lane], s.pd + (s.d - s.pd) * al), o = v.o, k = ez.out(v.k); v.x = x; v.z = z; o.position.set(x, 0, z); o.rotation.set(Math.sin(time * 3.1) * .1, 0, Math.cos(time * 2.6) * .1);
      o.sh.forEach((m, i) => { m.material.map.offset.x += gdt * (2 + i); m.material.map.offset.y -= gdt * .5; m.material.opacity = m.userData.op * k; m.scale.set(k, Math.max(.01, k), k); }); o.gr.scale.setScalar(1.1 * k); o.gr.material.opacity = .8 * k; o.gr.rotation.z += gdt * 11; if (v.out) return;
      for (let i = often(v, 'a', 55, gdt); i--;) { const a = rr(0, TAU), d = rr(.3, .9); pt(0, x + Math.sin(a) * d, .1, z + Math.cos(a) * d, 0, rr(.6, 2.6), 0, .8, .16, .4, i % 2 ? 0xd9c6a0 : 0xf2ead8, .7, { hard: .4, orb: [x, z, -8, rr(-.2, .5)] }); }
      if (often(v, 'c', 12, gdt)) { const a = rr(0, TAU); chunk(x + Math.sin(a) * .5, .3, z + Math.cos(a) * .5, Math.cos(a) * 2.5, rr(4, 7), -Math.sin(a) * 2.5, rr(.04, .1), [0x7a9a4a, 0x8a6a44, 0x9aa0ac][(Math.random() * 3) | 0], 1); }
    } },
  tsunami: {
    make() {
      const g = new THREE.Group(), sh = new THREE.Shape(); sh.moveTo(-1.15, 0); sh.quadraticCurveTo(-.55, .25, -.35, .85); sh.quadraticCurveTo(-.2, 1.42, .3, 1.36); sh.quadraticCurveTo(.68, 1.25, .62, .86); sh.quadraticCurveTo(.5, 1.12, .24, 1.02); sh.quadraticCurveTo(-.02, .85, .1, .4); sh.quadraticCurveTo(.18, .12, .5, 0); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.7, bevelEnabled: true, bevelSize: .05, bevelThickness: .08, bevelSegments: 2, curveSegments: 10 }); geo.translate(0, 0, -.85); geo.rotateY(-HALF);   // curls toward +z
      const P = geo.attributes.position, K = new Float32Array(P.count * 3), a = col(0x1578c8), b = col(0x35d0e6), w = col(0xffffff), c = new THREE.Color(); for (let i = 0; i < P.count; i++) { const y = P.getY(i); c.copy(a).lerp(b, clamp(y / 1)); if (y > 1.02) c.lerp(w, clamp((y - 1.02) / .22)); K.set([c.r, c.g, c.b], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(K, 3));
      g.ws = C.G().paths.map(() => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .25, emissive: 0x0a4a78, emissiveIntensity: .35, transparent: true, opacity: .93, side: THREE.DoubleSide })); g.add(m); return m; }); return g; },
    upd(v, s, gdt, time, al) {
      const G = C.G(), k = ez.out(v.k);
      v.sd = v.sd == null ? s.d : v.sd + (s.d - v.sd) * Math.min(1, gdt * 25);
      v.o.ws.forEach((m, i) => {
        const p = G.paths[i], [x, z, hd] = at(p, p.total * v.sd), bx = -Math.sin(hd), bz = -Math.cos(hd); let d = hd + Math.PI - (m.userData.r ?? hd + Math.PI); d = Math.atan2(Math.sin(d), Math.cos(d)); m.userData.r = (m.userData.r ?? hd + Math.PI) + d * Math.min(1, gdt * 14);
        m.position.set(x, -.1 * (1 - k), z); m.rotation.y = m.userData.r; m.scale.set(1, Math.max(.01, 1.12 * k * (1 + .06 * Math.sin(time * 9))), 1); if (v.out || !gdt) return;
        for (let j = often(v, 'a' + i, 80, gdt); j--;) { const q = rr(-.9, .9); pt(0, x + bz * q + bx * rr(.1, .7), rr(.9, 1.6), z - bx * q + bz * rr(.1, .7), bx * rr(1, 4), rr(-.2, 2.4), bz * rr(1, 4), .6, .16, rr(.25, .5), j % 4 ? 0xffffff : 0x9fecff, .95, { g: 6 }); }
        for (let j = often(v, 'b' + i, 45, gdt); j--;) { const q = rr(-.9, .9); pt(0, x + bz * q + bx * .55, .1, z - bx * q + bz * .55, bx * rr(1, 3), rr(.2, 1), bz * rr(1, 3), .5, .25, .6, 0xe9fbff, .8, { dr: 2 }); }
        for (let j = often(v, 'c' + i, 26, gdt); j--;) { const [wx, wz] = at(p, p.total * v.sd + rr(-.1, .5)); wet(wx, wz); }
      });
      if (gdt && !v.out) C.shake(.08);
    } },
  wildfire: { upd(v, s, gdt) { for (const e of C.G().enemies) if (e.fireT > 0) for (let i = often(v, 'e' + (e.id % 24), 24, gdt); i--;) flame(C.enemyObjs.get(e.id), .85, 1); } },
};
const wet = (x, z) => { const m = decal(T.water(), x, z, .62, 1.6, .082, .55); m.geometry.dispose(); m.geometry = new THREE.CircleGeometry(1, 24); };
// a lick of fire on a pest
function flame(o, s, n) { if (!o) return; const p = o.position; for (let i = 0; i < n; i++) { const a = rr(0, TAU), x = p.x + Math.sin(a) * .26, z = p.z + .22 + Math.cos(a) * .2; pt(0, x, p.y + rr(.25, .75), z, rr(-.15, .15), rr(.9, 1.8), rr(-.15, .15), .5, .5 * s, .2 * s, Math.random() < .5 ? 0xff5a14 : 0xff9a1e, .9, { hard: .45 }); pt(0, x, p.y + rr(.2, .5), z + .05, 0, rr(.8, 1.5), 0, .36, .34 * s, .12 * s, 0xffdf6a, .95, { hard: .5 }); if (Math.random() < .18) pt(0, x, p.y + .7, z, rr(-.1, .1), .9, 0, .9, .14, .4, 0x4a4450, .35, { hard: .2 }); } }

// ---------- game events ----------
const iceGeo = new THREE.OctahedronGeometry(1, 0);
const EVENTS = {
  missileHit, sabre: sabreFx, sabreHit,
  buried(ev) { for (const id of ev.ids.slice(0, 14)) { const o = C.enemyObjs.get(id); if (!o) continue; o.userData.back = 1; const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, TAU, 0, HALF), new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: .9, emissive: 0x8fb4d8, emissiveIntensity: .25 }));
    C.gfx(m, 1.9, f => { const k = f < .12 ? ez.out(f / .12) : f > .94 ? (1 - f) / .06 : 1, o2 = C.enemyObjs.get(id); if (!o2) { m.visible = false; return; } m.position.set(o2.position.x, .05, o2.position.z); m.scale.set(.42 * k, (.4 + (f > .7 ? Math.sin(f * 190) * .02 : 0)) * k, .42 * k); if (f >= 1) { throwChunks(5, m.position.x, .3, m.position.z, 1.6, 3, .08, 0xf6fbff, .7); m.geometry.dispose(); } }); } },
  iced(ev) { const o = C.enemyObjs.get(ev.to); if (!o) return; const m = new THREE.Mesh(iceGeo, new THREE.MeshStandardMaterial({ color: 0xbfeaff, transparent: true, opacity: .62, roughness: .08, metalness: .15, emissive: 0x2f86b8, emissiveIntensity: .5, flatShading: true }));
    C.gfx(m, .8, f => { const p = C.enemyObjs.get(ev.to)?.position; if (!p) { m.visible = false; return; } const k = Math.min(1, f * 9); m.position.set(p.x, p.y + .3, p.z); m.scale.set(.4 * k, .56 * k, .4 * k); m.rotation.y = .4; if (f >= 1) throwChunks(5, p.x, p.y + .3, p.z, 2, 2.5, .05, [0xdff5ff, 0x9fdcff], .5); }); },
  cycloneBoom(ev) { ring(ev.x, ev.z, ev.r * 1.25, 0x7ff5e6, .55, 1.6); ring(ev.x, ev.z, ev.r * .8, 0xffffff, .45, .8, .06); glow(ev.x, .7, ev.z, 5, 0x7ff5e6, .3); burst(0, 46, ev.x, .5, ev.z, 6.5, 2.4, .7, .32, [0xffffff, 0xbdf7ef, 0x7fe6da], { dr: 3 }); burst(1, 20, ev.x, .6, ev.z, 6, 4, .6, .14, [0xffffff, 0x3ff0dc], { g: 6 }); C.shake(.32); },
  tremor(ev) {
    const G = C.G(); C.shake(.42 + ev.n * .1); for (let i = 0; i < 3; i++) ring(ev.x, ev.z, Math.max(G.w, G.h) * .9, i ? 0xff9a3a : 0xffd9a0, .8, .1, i * .1);
    for (const p of G.paths) for (let i = 0; i < 7; i++) { const [x, z] = at(p, p.total * (i + Math.random()) / 7), dl = Math.min(.35, Math.hypot(x - ev.x, z - ev.z) * .035); decal(T.quake(), x, z, rr(1, 1.6), 1.7, .09, 1, 0xffffff, dl); throwChunks(5, x, .15, z, 2, 5.5, .1, [0x8a6a4a, 0x6b513a, 0xa98a62], 1); burst(0, 5, x, .1, z, 1.5, 1.8, .8, .35, [0xd9c09a, 0xb89a72], { dr: 2 }); glow(x, .15, z, 1.4, 0xffa52e, .3, .7); }
    for (const o of C.towerObjs.values()) o.userData.hop = 1; for (const e of G.enemies) if (!e.flying) { const o = C.enemyObjs.get(e.id); if (o) o.userData.toss = 1; }
  },
  hailFall(ev) {
    const m = new THREE.Mesh(iceGeo, new THREE.MeshStandardMaterial({ color: 0xdbe4ff, roughness: .15, metalness: .1, emissive: 0x6f86e0, emissiveIntensity: .4, flatShading: true })), sh = flat(C.softTex(), 0x1c1a4a, .5), ox = rr(-.8, .8), s = rr(.24, .34); sh.position.set(ev.x, .1, ev.z);
    C.gfx(m, ev.dur, f => { const y = 6.2 * (1 - f * (.45 + .55 * f)) + .2; m.position.set(ev.x + ox * (1 - f), y, ev.z); m.scale.setScalar(s); m.rotation.x += .25; m.rotation.z += .17; if (f > .15 && f < 1) pt(0, m.position.x, y + .3, ev.z, 0, .4, 0, .25, .2, .06, 0xe6ecff, .6); }); C.gfx(sh, ev.dur, f => { sh.scale.setScalar(.2 + .5 * f); sh.material.opacity = .5 * f; });
  },
  hailHit(ev) { ring(ev.x, ev.z, ev.r * 1.15, 0xc9d4ff, .3); glow(ev.x, .3, ev.z, 1.1, 0xaebfff, .16); throwChunks(7, ev.x, .25, ev.z, 2.8, 4, .075, [0xe9eeff, 0xb6c4ff, 0x93a5f0], .65); burst(0, 4, ev.x, .15, ev.z, 1.4, .8, .45, .2, 0xeef2ff, { dr: 3 }); C.shake(.06); },
  lavaHit(ev) {
    const D = C.S.ST.eruption.pool, m = decal(T.lava(), ev.x, ev.z, ev.r, D, .092); glow(ev.x, .4, ev.z, 2.6, 0xff7a1e, .28); glow(ev.x, .4, ev.z, 1.2, 0xfff0b0, .18); ring(ev.x, ev.z, ev.r * 1.4, 0xffb04a, .35, 1.4);
    burst(1, 14, ev.x, .25, ev.z, 3, 5, .7, .15, [0xffd04a, 0xff6a1e], { g: 9 }); throwChunks(5, ev.x, .3, ev.z, 2.6, 4.5, .08, [0x3a2a28, 0x5a2a18], .9); burst(0, 6, ev.x, .3, ev.z, 1.2, 1.6, .8, .35, [0x4a4048, 0x6a5a5e], { dr: 2, hard: .4 }); C.shake(.14);
    const u = m.material, t = { mesh: new THREE.Group() }; C.gfx(t.mesh, D, function (f) { u.color.setScalar(.85 + .15 * Math.sin(f * 60)); if (f < .9 && Math.random() < .22) { const a = rr(0, TAU), d = rr(0, ev.r * .7); pt(1, ev.x + Math.sin(a) * d, .12, ev.z + Math.cos(a) * d, 0, rr(.5, 1.3), 0, .7, .13, .02, 0xff9a2e, 1); if (Math.random() < .3) pt(0, ev.x + Math.sin(a) * d, .1, ev.z + Math.cos(a) * d, 0, .15, 0, .35, .06, .24, 0xffb52e, 1); } });
  },
  wallBreak(ev) { throwChunks(34, ev.x, .4, ev.z, 5, 6, .15, [0x8a6a44, 0x6f553a, 0xa07c4e, 0x5e4a36], 1.2); burst(0, 26, ev.x, .3, ev.z, 4, 2, .9, .45, [0xd6bc94, 0xb1946a], { dr: 3 }); ring(ev.x, ev.z, ev.r * 1.2, 0xffd9a0, .45, 1.6); glow(ev.x, .5, ev.z, 3, 0xffc070, .2); C.shake(.32); },
  blinded(ev) { const o = C.enemyObjs.get(ev.to); if (o) burst(0, 4, o.position.x, o.position.y + .4, o.position.z, 1.2, 1, .5, .2, [0xffdc92, 0xe2a94e], { dr: 2 }); },
  superBolt(ev) {
    const top = new THREE.Vector3(ev.sx + (ev.x - ev.sx) * .35 + rr(-.4, .4), 3, ev.sz + (ev.z - ev.sz) * .35), hit = new THREE.Vector3(ev.x, .3, ev.z);
    C.bolt(top, hit, 0xffe24a, .32, 0, .055); C.bolt(top, hit, 0xb08aff, .2, .05, .03); for (const [x, z] of ev.ch) { C.bolt(hit, new THREE.Vector3(x, .3, z), 0xffe24a, .26, .05, .03); glow(x, .3, z, .8, 0xffe24a, .2); }
    glow(ev.x, .4, ev.z, 2.4, 0xffe88a, .18); glow(top.x, top.y, top.z, 2, 0xffe24a, .16); ring(ev.x, ev.z, 1, 0xffe24a, .3); burst(1, 10, ev.x, .3, ev.z, 3.4, 3, .4, .1, [0xffffff, 0xffe24a, 0xb08aff], { g: 8 }); decal(T.quake(), ev.x, ev.z, .55, .9, .088, .8, 0x6a5a8a); C.shake(.1);
  },
  lifted(ev) { const o = C.enemyObjs.get(ev.to); if (o) burst(0, 5, o.position.x, .15, o.position.z, 1.2, 1.6, .5, .22, [0xe8dcc0, 0xffffff], { dr: 2 }); },
  twisterEnd(ev) { ring(ev.x, ev.z, 1.6, 0xcaf7e6, .45); burst(0, 24, ev.x, .7, ev.z, 3.4, 2, .7, .3, [0xffffff, 0xe8dcc0, 0xbfeedd], { dr: 3 }); },
  swept(ev) { const o = C.enemyObjs.get(ev.to), e = C.G().enemies.find(q => q.id === ev.to); if (!o) return; o.userData.back = e?.type === 'boss' ? .4 : 2; burst(0, 8, o.position.x, .3, o.position.z, 1.8, 3, .6, .2, [0xffffff, 0x9fecff], { g: 7 }); },
  ignite(ev) {
    const o = C.enemyObjs.get(ev.to), a = C.enemyObjs.get(ev.from)?.position; if (!o) return; const b = o.position; flame(o, 1.2, 4); glow(b.x, b.y + .35, b.z, 1.1, 0xff8a1e, .22);
    if (a) for (let i = 0; i < 9; i++) { const f = i / 8; pt(1, a.x + (b.x - a.x) * f, .4 + Math.sin(f * Math.PI) * .6, a.z + (b.z - a.z) * f, 0, .3, 0, .18 + f * .2, .28, .05, i % 2 ? 0xffd04a : 0xff6a1e, 1); }
  },
};
// the Jaeger's own part of an ability, the moment you press it
const CAST = {
  eruption(ev, o) {
    const H = o ? C.height(o) : 1.4, x = ev.x, z = ev.z; for (let i = 0; i < 34; i++) { pt(0, x + rr(-.1, .1), H, z + rr(-.1, .1), rr(-.6, .6), rr(2.5, 6), rr(-.6, .6), rr(.8, 1.5), .3, rr(.7, 1.2), [0x4a4048, 0x6a5a5e, 0x33292e][i % 3], .8, { dr: 1.8, hard: .5 }); if (i % 2) pt(1, x, H, z, rr(-1.6, 1.6), rr(4, 8), rr(-1.6, 1.6), rr(.6, 1.1), .16, .03, i % 4 ? 0xff7a1e : 0xffd04a, 1, { g: 8 }); }
    glow(x, H, z, 3, 0xff7a1e, .4); C.shake(.3); const geo = new THREE.DodecahedronGeometry(1, 0);
    ev.shots.forEach(([tx, tz, t], i) => { const go = .12 + i * .03, m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x4a2418, emissive: 0xff5a10, emissiveIntensity: 1.1, flatShading: true })), up = rr(3.4, 4.8), s = rr(.15, .22); C.gfx(m, Math.max(.2, t - go), f => { const X = x + (tx - x) * f, Z = z + (tz - z) * f, Y = H + (.15 - H) * f + 4 * up * f * (1 - f) * .85; m.position.set(X, Y, Z); m.scale.setScalar(s); m.rotation.x += .2; m.rotation.y += .13; if (f < 1) { pt(1, X, Y, Z, rr(-.2, .2), rr(-.2, .3), rr(-.2, .2), .35, .34, .05, i % 2 ? 0xff8a1e : 0xffc23a, .95); if (Math.random() < .6) pt(0, X, Y, Z, 0, .2, 0, .7, .16, .4, 0x5a4c52, .5, { hard: .3 }); } }, go); });
  },
  sandstorm() { C.screenFlash('#f0c06a', 900, .35); }, tsunami() { C.screenFlash('#7fe6ff', 600, .3); }, heatwave() { C.screenFlash('#ffb04a', 400, .28); }, thunderstorm() { C.screenFlash('#2a2050', 700, .4); }, blizzard() { C.screenFlash('#eaf8ff', 600, .4); },
};

// ---------- hooks for siege.js ----------
export { pt, burst, glow };   // toy.js uses the same particles
export function initJaeger(tools) {
  C = tools;
  return {
    has: k => k in EVENTS,
    event(ev) { attach(); EVENTS[ev.e]?.(ev); },
    cast(ev, o) { attach(); CAST[ev.key]?.(ev, o); },
    reset() { parts = [[], []]; chunks = []; seen.clear(); views.clear(); },
    pose, sync,
  };
}
function attach() { if (!layers) buildMeshes(); const b = C.board(); if (layers[0].parent !== b) { b.add(...layers, chunkMesh, bodyMesh, trimMesh); parts = [[], []]; chunks = []; seen.clear(); views.clear(); } }
// pests in a tornado whirl round inside it; ones thrown back by a wave or snow slide there instead of jumping; blinded ones turn round
function pose(o, e, gdt, time, d) {
  const u = o.userData;
  if (u.back > .02) { const [x, z] = C.S.posAt(C.G().paths[e.lane || 0], Math.min(C.G().paths[e.lane || 0].total, d + u.back)); o.position.x = x; o.position.z = z; o.position.y += Math.sin(Math.min(1, u.back / 1.2) * Math.PI) * .45; u.back *= Math.exp(-gdt * 5); } else u.back = 0;
  if (u.toss > 0) { u.toss = Math.max(0, u.toss - gdt * 2.6); o.position.y += Math.sin(u.toss * Math.PI) * .42; o.rotation.z = Math.sin(u.toss * 9) * .25 * u.toss; } else if (u.toss === 0) { o.rotation.z = 0; u.toss = undefined; }
  if (e.twist || u.lift > 0) {
    if (e.twist) { u.lift = Math.min(1, (u.lift || 0) + gdt * 4); const v = views.get(e.twist); if (v) { u.fx = v.x; u.fz = v.z; } } else u.lift = Math.max(0, u.lift - gdt * 2.6);
    const k = ez.io(u.lift), h = .55 + (e.id * .37 % 1) * 1.15, a = -time * 8.5 + e.id * 2.4, r = .3 + h * .32; if (u.fx != null) { o.position.x += (u.fx + Math.sin(a) * r - o.position.x) * k; o.position.z += (u.fz + Math.cos(a) * r - o.position.z) * k; } o.position.y += h * k; o.rotation.y += time * 9 * (k > .02 ? 1 : 0); o.rotation.z = .5 * k; if (!u.lift) o.rotation.z = 0;
  }
  if (e.confT > 0) { o.rotation.y += Math.PI + Math.sin(time * 6 + e.id) * .4; if (Math.random() < gdt * 14) { const p = o.position; pt(0, p.x + .28, p.y + .62, p.z, 0, .05, 0, .55, .1, .05, 0xffcf6a, 1, { orb: [p.x, p.z, 8, 0] }); } }
}
function sync(alpha, dt, time) {
  const G = C.G(), mine = G.missiles?.length || G.storms?.length || views.size || parts[0].length || parts[1].length || chunks.length || G.towers.some(t => t.spec.role === 'Jaeger');
  if (!mine) { if (layers) { bodyMesh.count = trimMesh.count = chunkMesh.count = 0; layers.forEach(m => m.geometry.setDrawRange(0, 0)); } return; }
  attach(); const gdt = C.paused() ? 0 : dt * C.speed(), live = new Set();
  missiles(alpha, gdt);
  for (const s of G.storms || []) {
    live.add(s.id); const K = VIEWS[s.key]; if (!K) continue; let v = views.get(s.id);
    if (!v) { v = { s, K, k: 0, age: 0, o: K.make?.(s) || null }; if (v.o) { v.o.position.set(s.x && s.key !== 'sandstorm' ? s.x : 0, 0, s.z || 0); C.board().add(v.o); } views.set(s.id, v); }
    v.s = s; v.al = alpha;
  }
  for (const [id, v] of views) {
    v.out = !live.has(id); v.age += gdt; v.k = clamp(v.k + gdt * (v.out ? -2 : 2.8)); if (v.out && v.k <= 0) { v.o?.traverse(m => { m.material?.dispose(); }); v.o?.removeFromParent(); views.delete(id); continue; }
    v.K.upd(v, v.s, gdt, time, v.out ? 1 : alpha);
  }
  for (const o of C.towerObjs.values()) {   // rocking back with every missile
    const u = o.userData; if (u.t?.spec.role !== 'Jaeger') continue; u.jk = Math.max(0, (u.jk || 0) - gdt * 6); const b = u.body, f = b.rotation.y; b.rotation.order = 'YXZ'; b.rotation.x = -.13 * u.jk; b.position.x = -Math.sin(f) * .09 * u.jk; b.position.z = -Math.cos(f) * .09 * u.jk;
  }
  runParticles(gdt); runChunks(gdt);
}
