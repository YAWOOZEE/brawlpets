// Pet Valley: the 3D look of the city buildings (kind job buildings, fun buildings, decorations).
// Each maker gets helpers H and returns a group facing +z (the door side), size n x n world units, at level L.
// A group can set userData.tick(t, dt) to animate, userData.glow (night bulbs), userData.seats (ride seats) and more.
// COLLIDERS: the parts that block walking, as fractions of half the footprint: [x, z, half width, half depth].

export const COLLIDERS = {
  candy: [[0, -0.1, 0.8, 0.62]], farm: [[-0.15, -0.1, 0.66, 0.66], [0.72, -0.45, 0.2, 0.2]], toys: [[0, -0.1, 0.84, 0.66]],
  gym: [[0, -0.12, 0.82, 0.62]], temple: [[0, -0.05, 0.78, 0.74]], festival: [[0, 0, 0.72, 0.72]], quarry: [[-0.2, -0.3, 0.62, 0.5], [0.62, -0.62, 0.2, 0.2]],
  museum: [[0, -0.12, 0.8, 0.66]], garden: [[-0.48, -0.42, 0.26, 0.22], [0.48, -0.42, 0.26, 0.22], [0, 0.05, 0.16, 0.16]],
  cafe: [[0, -0.22, 0.8, 0.56]], carousel: [[0, 0, 0.68, 0.68]], arcade: [[0, -0.12, 0.8, 0.62]], library: [[0, -0.12, 0.8, 0.64]],
  casino: [[0, -0.14, 0.88, 0.6]],
  wheel: [[0, -0.15, 0.5, 0.16], [0.72, 0.72, 0.15, 0.14]], theater: [[0, -0.62, 0.86, 0.3]], pool: [[0, -0.05, 0.62, 0.5]],
  tree: [[0, 0, 0.18, 0.18]], flowers: [], lamp: [[0, 0, 0.06, 0.06]], bench: [[0, -0.05, 0.42, 0.14]], hedge: [[0, 0, 0.45, 0.18]],
  balloons: [[0, 0, 0.32, 0.22]], statue: [[0, 0, 0.32, 0.32]], fountain: [[0, 0, 0.46, 0.46]],
};
// buildings you can walk into (the others are outdoor fun)
export const ROOMS = new Set(['hall', 'bank', 'workshop', 'house', 'candy', 'farm', 'toys', 'gym', 'temple', 'festival', 'quarry', 'museum', 'cafe', 'arcade', 'library', 'casino']);

export function makeCity(type, L, n, H) {
  const f = MAKERS[type]; if (!f) return null;
  const g = new H.THREE.Group(); g.userData.glow = []; g.userData.ticks = [];
  f(g, L, n, H);
  if (g.userData.ticks.length) g.userData.tick = (t, dt) => { for (const k of g.userData.ticks) k(t, dt); };
  return g;
}

const STRIPES = (H, n, w, d, y, c1, c2, z) => {   // a striped awning
  const g = new H.THREE.Group(), k = Math.max(4, Math.round(w / 0.45));
  for (let i = 0; i < k; i++) { const s = H.box(w / k, 0.08, d, H.M(i % 2 ? c2 : c1), -w / 2 + (i + 0.5) * w / k, y, z); s.rotation.x = 0.35; g.add(s); }
  return g;
};
const sign = (H, g, text, w, h, y, z, bg, fg) => { const t = H.textPlane(text, w, h, bg, fg); t.position.set(0, y, z); g.add(t); return t; };
const windowPane = (H, g, x, y, z, w = 0.5, h = 0.5, ry = 0) => { const m = H.box(w, h, 0.05, H.M(0xaee4ff, { emissive: 0x000000, roughness: .2 }), x, y, z); m.rotation.y = ry; g.add(m); g.userData.wins ||= []; g.userData.wins.push(m); return m; };
const bulb = (H, g, x, y, z, c = 0xfff1b0, r = 0.08) => { const b = new H.THREE.Mesh(new H.THREE.SphereGeometry(r, 8, 6), H.M(c, { emissive: c, emissiveIntensity: 0.15 })); b.position.set(x, y, z); g.add(b); (g.userData.glow ||= []).push(b); return b; };

const MAKERS = {
  // ---------- job buildings (one per kind) ----------
  candy(g, L, n, H) {
    const w = n * 0.8, h = 1.7 + L * 0.15, d = w * 0.75;
    g.add(H.box(w, h, d, H.M(0xffb3d1), 0, h / 2, -n * 0.05));
    g.add(H.box(w + 0.1, 0.16, d + 0.1, H.M(0xffffff), 0, h, -n * 0.05));
    g.add(H.roof(w * 1.05, 0.9, d * 1.1, H.M(0xff7aa8), h + 0.08));
    g.add(STRIPES(H, n, w * 0.95, 0.7, 1.55, 0xff5d8f, 0xffffff, d / 2 - n * 0.05 + 0.3));
    g.add(H.box(0.7, 1.1, 0.06, H.M(0x8a3b5a), 0, 0.55, d / 2 - n * 0.05 + 0.02));
    for (const s of [-1, 1]) { windowPane(H, g, s * w * 0.3, 0.95, d / 2 - n * 0.05 + 0.03, 0.7, 0.55);
      for (let i = 0; i < 3; i++) { const jar = H.cyl(0.08, 0.08, 0.18, H.M([0xff5d6c, 0x5fe39a, 0x5cc8ff][i], { roughness: .3 }), 0.75, 10); jar.position.set(s * w * 0.3 - 0.2 + i * 0.2, 0.75, d / 2 - n * 0.05 + 0.08); g.add(jar); } }
    for (const s of [-1, 1]) { const cane = new H.THREE.Group(); for (let i = 0; i < 6; i++) cane.add(H.box(0.12, 0.25, 0.12, H.M(i % 2 ? 0xffffff : 0xe8304a), 0, 0.12 + i * 0.25, 0)); cane.position.set(s * 0.6, 0, d / 2 - n * 0.05 + 0.2); g.add(cane); }
    const pop = new H.THREE.Group(); pop.position.set(0, h + 0.9, 0);
    pop.add(H.cyl(0.05, 0.05, 1.2, H.M(0xffffff), 0.6, 6));
    const disc = new H.THREE.Mesh(new H.THREE.CylinderGeometry(0.55, 0.55, 0.14, 24), new H.THREE.MeshStandardMaterial({ map: H.canvasTex(128, 128, (x) => { const c = ['#ff5d8f', '#ffffff', '#5cc8ff', '#ffd75e']; for (let i = 0; i < 16; i++) { x.fillStyle = c[i % 4]; x.beginPath(); x.moveTo(64, 64); x.arc(64, 64, 64, i / 16 * 6.283, (i + 1) / 16 * 6.283); x.fill(); } }), roughness: .4 }));
    disc.rotation.x = Math.PI / 2; disc.position.y = 1.35; pop.add(disc); g.add(pop);
    g.userData.ticks.push(t => { disc.rotation.y = t * 1.2; });
    sign(H, g, '🍬 Candy Shop', 1.8, 0.4, h - 0.3, d / 2 - n * 0.05 + 0.04, '#ff5d8f', '#ffffff');
  },
  farm(g, L, n, H) {
    const w = n * 0.62, h = 1.5 + L * 0.12, bx = -n * 0.07, bz = -n * 0.05;
    g.add(H.box(w, h, w, H.M(0xc0392b), bx, h / 2, bz));
    for (const s of [-1, 1]) g.add(H.box(0.08, h, 0.08, H.M(0xffffff), bx + s * w / 2, h / 2, bz + w / 2 + 0.01));
    g.add(H.box(w, 0.08, 0.08, H.M(0xffffff), bx, h, bz + w / 2 + 0.01));
    const r1 = H.roof(w * 1.1, 1.1, w * 1.1, H.M(0x7a2a20), h); r1.position.x = bx; r1.position.z = bz; g.add(r1);
    const door = H.box(0.8, 1.0, 0.05, H.M(0x8a2a1c), bx, 0.5, bz + w / 2 + 0.02); g.add(door);
    for (const s of [-1, 1]) { const x = H.box(0.06, 1.1, 0.04, H.M(0xffffff), bx, 0.5, bz + w / 2 + 0.05); x.rotation.z = s * 0.7; g.add(x); }
    windowPane(H, g, bx, h - 0.35, bz + w / 2 + 0.03, 0.4, 0.35);
    const silo = new H.THREE.Group(); silo.position.set(n * 0.36, 0, -n * 0.22);
    silo.add(H.cyl(0.38, 0.38, 2.4 + L * 0.15, H.M(0xd8d2c4), (2.4 + L * 0.15) / 2, 16));
    const dome = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.4, 16, 8, 0, 6.3, 0, 1.6), H.M(0x9aa4b0, { metalness: .5 })); dome.position.y = 2.4 + L * 0.15; silo.add(dome);
    const blades = new H.THREE.Group(); blades.position.set(0, 2.1 + L * 0.15, 0.42);
    for (let i = 0; i < 4; i++) { const b = H.box(0.1, 0.9, 0.03, H.M(0xffffff), 0, 0.45, 0); const p = new H.THREE.Group(); p.add(b); p.rotation.z = i * Math.PI / 2; blades.add(p); }
    silo.add(blades); g.add(silo);
    g.userData.ticks.push(t => { blades.rotation.z = t * 1.5; });
    const fruit = [0xff3b3b, 0xffd75e, 0x5fe39a, 0xff9a2a];
    for (let i = 0; i < 3; i++) { const cx = n * 0.33 - i * 0.55, cz = n * 0.36; g.add(H.box(0.45, 0.3, 0.45, H.M(0xb07a4a), cx, 0.15, cz)); for (let k = 0; k < 4; k++) { const s = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.08, 8, 6), H.M(fruit[(i + k) % 4])); s.position.set(cx - 0.1 + (k % 2) * 0.2, 0.34, cz - 0.1 + (k >> 1) * 0.2); g.add(s); } }
    sign(H, g, '🍓 Fruit Farm', 1.5, 0.36, h + 0.15, bz + w / 2 + 0.06, '#7a2a20', '#ffe9c0');
  },
  toys(g, L, n, H) {
    const w = n * 0.84, h = 1.6 + L * 0.15, d = w * 0.78;
    g.add(H.box(w, h, d, H.M(0x5c8de0), 0, h / 2, -n * 0.05));
    for (let i = 0; i < 3; i++) { const r = H.roof(w / 3, 0.7, d, H.M([0xffd75e, 0xff7aa8, 0x5fe39a][i]), h); r.position.x = -w / 3 + i * w / 3; r.position.z = -n * 0.05; r.rotation.y = Math.PI / 2; r.scale.set(d * 0.72, 0.7, w / 3 * 0.72); g.add(r); }
    const ch = H.box(0.4, 1.4, 0.4, H.M(0x8a8a8a), w * 0.32, h + 0.7, -n * 0.2); g.add(ch);
    const puffs = []; for (let i = 0; i < 4; i++) { const p = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.22, 10, 8), H.M([0xff9ad1, 0xaee4ff, 0xfff1a0, 0xc9a0ff][i], { transparent: true, opacity: .9 })); g.add(p); puffs.push(p); }
    g.userData.ticks.push(t => puffs.forEach((p, i) => { const k = (t * 0.35 + i / 4) % 1; p.position.set(w * 0.32 + Math.sin(k * 6 + i) * 0.2, h + 1.5 + k * 2.2, -n * 0.2); p.scale.setScalar(0.6 + k * 1.2); p.material.opacity = 0.9 * (1 - k); }));
    const bear = new H.THREE.Group(); bear.position.set(-w * 0.18, h + 0.75, d / 2 - n * 0.05 - 0.2);
    const fur = H.M(0xc08a5a); bear.add(new H.THREE.Mesh(new H.THREE.SphereGeometry(0.5, 16, 12), fur));
    for (const s of [-1, 1]) { const e = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.2, 10, 8), fur); e.position.set(s * 0.38, 0.38, 0); bear.add(e); const ey = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.06, 8, 6), H.M(0x222222)); ey.position.set(s * 0.17, 0.08, 0.45); bear.add(ey); }
    const snout = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.18, 10, 8), H.M(0xf3d6b0)); snout.position.set(0, -0.1, 0.42); bear.add(snout); g.add(bear);
    g.userData.ticks.push(t => { bear.rotation.z = Math.sin(t * 1.5) * 0.12; });
    g.add(H.box(1.0, 1.1, 0.06, H.M(0x2a4a8a), w * 0.15, 0.55, d / 2 - n * 0.05 + 0.02));
    for (const s of [-0.36, 0.36]) windowPane(H, g, s * w + (s < 0 ? 0.1 : -0.1), 1.0, d / 2 - n * 0.05 + 0.03, 0.55, 0.5);
    sign(H, g, '🧸 Toy Factory', 1.7, 0.36, h - 0.25, d / 2 - n * 0.05 + 0.04, '#2a4a8a', '#ffffff');
  },
  gym(g, L, n, H) {
    const w = n * 0.82, h = 1.8 + L * 0.15, d = w * 0.74;
    g.add(H.box(w, h, d, H.M(0x5a6270), 0, h / 2, -n * 0.06));
    g.add(H.box(w + 0.12, 0.25, d + 0.12, H.M(0xff8a2a), 0, h, -n * 0.06));
    for (let i = 0; i < 3; i++) windowPane(H, g, -w * 0.32 + i * w * 0.32, h * 0.62, d / 2 - n * 0.06 + 0.03, 0.75, 0.6);
    g.add(H.box(0.9, 1.15, 0.06, H.M(0x2a2a33), 0, 0.57, d / 2 - n * 0.06 + 0.02));
    const db = new H.THREE.Group(); db.position.set(0, h + 0.7, 0);
    db.add(H.cyl(0.07, 0.07, 1.8, H.M(0x9aa4b0, { metalness: .7, roughness: .3 }), 0, 8)); db.children[0].rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) for (const k of [0.6, 0.78]) { const p = H.cyl(0.38 - (k - 0.6), 0.38 - (k - 0.6), 0.14, H.M(0x222228), 0, 18); p.rotation.z = Math.PI / 2; p.position.x = s * k; db.add(p); }
    g.add(db); g.userData.ticks.push(t => { db.position.y = h + 0.7 + Math.abs(Math.sin(t * 2)) * 0.35; });
    // a little sparring ring out front
    const rz = d / 2 - n * 0.06 + 0.75;
    for (const s of [-1, 1]) g.add(H.box(0.08, 0.7, 0.08, H.M(0xd9534f), s * 0.9, 0.35, rz + 0.35));
    for (const y of [0.35, 0.6]) g.add(H.box(1.8, 0.03, 0.03, H.M(0xffffff), 0, y, rz + 0.35));
    sign(H, g, '⚔️ Training Gym', 1.8, 0.38, h * 0.88, d / 2 - n * 0.06 + 0.04, '#ff8a2a', '#ffffff');
  },
  temple(g, L, n, H) {
    const w = n * 0.78, marble = H.M(0xf5f1e6, { roughness: .5 }), gold = H.M(0xffd75e, { metalness: .7, roughness: .3, emissive: 0x332200 });
    for (let i = 0; i < 3; i++) g.add(H.box(w + 0.6 - i * 0.3, 0.16, w * 0.92 + 0.6 - i * 0.3, marble, 0, 0.08 + i * 0.16, 0));
    const h = 1.8 + L * 0.18, y0 = 0.48;
    g.add(H.box(w * 0.72, h, w * 0.6, H.M(0xeae2d0), 0, y0 + h / 2, -0.15));
    for (let i = 0; i < 6; i++) for (const z of [w * 0.4]) { const c = H.cyl(0.13, 0.15, h, marble, y0 + h / 2, 12); c.position.set(-w * 0.45 + i * w * 0.18, c.position.y, z); g.add(c); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const c = H.cyl(0.13, 0.15, h, marble, y0 + h / 2, 12); c.position.set(s * w * 0.45, c.position.y, w * 0.2 - i * w * 0.3); g.add(c); }
    g.add(H.box(w + 0.1, 0.22, w * 0.95, marble, 0, y0 + h + 0.11, 0));
    g.add(H.box(w + 0.15, 0.08, w * 0.97, gold, 0, y0 + h + 0.26, 0));
    const ped = H.roof(w * 1.12, 0.8, w * 1.02, marble, y0 + h + 0.3); ped.rotation.y = Math.PI / 4 * 0; g.add(ped);
    const flames = [];
    for (const s of [-1, 1]) { const bowl = new H.THREE.Group(); bowl.position.set(s * (w / 2 + 0.15), 0, w * 0.55); bowl.add(H.cyl(0.06, 0.1, 0.9, gold, 0.45, 8), H.cyl(0.25, 0.1, 0.2, gold, 0.95, 12)); const fl = new H.THREE.Mesh(new H.THREE.ConeGeometry(0.17, 0.5, 8), new H.THREE.MeshStandardMaterial({ color: 0xff9a2a, emissive: 0xff6a00, emissiveIntensity: 1.3, transparent: true, opacity: .9 })); fl.position.y = 1.3; bowl.add(fl); flames.push(fl); g.add(bowl); }
    g.userData.ticks.push(t => flames.forEach((f, i) => { const s = 1 + Math.sin(t * 11 + i * 2) * 0.15; f.scale.set(s, s * 1.1, s); }));
    const orb = new H.THREE.Mesh(new H.THREE.IcosahedronGeometry(0.3, 1), H.M(0xffd75e, { metalness: .8, roughness: .2, emissive: 0x664400 })); orb.position.y = y0 + h + 1.4; g.add(orb);
    g.userData.ticks.push(t => { orb.rotation.y = t; orb.position.y = y0 + h + 1.4 + Math.sin(t * 2) * 0.1; });
  },
  festival(g, L, n, H) {
    const r = n * 0.42, h = 1.4 + L * 0.12;
    g.add(H.cyl(r, r, h, H.M(0xfff3e0), h / 2, 24));
    const roof = new H.THREE.Mesh(new H.THREE.ConeGeometry(r * 1.15, 1.6 + L * 0.1, 16), new H.THREE.MeshStandardMaterial({ map: H.canvasTex(256, 64, (x, w2) => { for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#ffffff' : ['#e8304a', '#2eaa6a', '#ffd75e', '#3f7fd9'][(i >> 1) % 4]; x.fillRect(i * w2 / 16, 0, w2 / 16 + 1, 64); } }), roughness: .7 }));
    roof.position.y = h + (1.6 + L * 0.1) / 2; roof.castShadow = true; g.add(roof);
    g.add(H.box(0.9, 1.1, 0.1, H.M(0x8a2a3a), 0, 0.55, r - 0.02));
    const lights = [];
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, b = bulb(H, g, Math.cos(a) * r * 1.1, h + 0.05, Math.sin(a) * r * 1.1, 0xffffff, 0.07); lights.push(b); }
    g.userData.ticks.push(t => lights.forEach((b, i) => { b.material.emissive.setHSL((t * 0.2 + i / 18) % 1, 1, 0.55); b.material.color.copy(b.material.emissive); }));
    const fl = new H.THREE.Group(); fl.position.y = h + 1.7 + L * 0.1; fl.add(H.box(0.04, 0.8, 0.04, H.M(0xdddddd), 0, 0.4, 0)); const flag = H.box(0.5, 0.3, 0.02, H.M(0xffd75e), 0.27, 0.62, 0); fl.add(flag); g.add(fl);
    g.userData.ticks.push(t => { fl.rotation.y = Math.sin(t * 2) * 0.4; });
    for (const s of [-1, 1]) { const tree = new H.THREE.Group(); tree.position.set(s * (r + 0.45), 0, r * 0.7); tree.add(H.cyl(0.05, 0.07, 0.3, H.M(0x7a5230), 0.15, 6)); const c = new H.THREE.Mesh(new H.THREE.ConeGeometry(0.35, 0.9, 8), H.M(0x2e8a4a)); c.position.y = 0.75; tree.add(c); const star = new H.THREE.Mesh(new H.THREE.OctahedronGeometry(0.1), H.M(0xffd75e, { emissive: 0xffaa00 })); star.position.y = 1.25; tree.add(star); g.add(tree); }
    sign(H, g, '🎄 Festival Hall', 1.6, 0.34, h - 0.15, r + 0.01, '#8a2a3a', '#ffe9c0');
  },
  quarry(g, L, n, H) {
    const rock = [H.M(0x8a7a6a), H.M(0x9a8a78), H.M(0x6f6458)];
    const cliff = [[-0.3, -0.4, 1.3], [0.2, -0.55, 1.1], [-0.75, -0.1, 0.9], [-0.1, -0.05, 0.8]];
    for (const [x, z, s] of cliff) { const m = new H.THREE.Mesh(new H.THREE.DodecahedronGeometry(s * (0.9 + L * 0.04)), rock[Math.abs(Math.round(x * 10)) % 3]); m.position.set(x * n / 2, s * 0.6, z * n / 2); m.castShadow = true; g.add(m); }
    const mine = H.box(0.9, 0.9, 0.3, H.M(0x2a2018), -0.25 * n / 2, 0.45, 0.25); g.add(mine);
    for (const s of [-1, 1]) g.add(H.box(0.1, 1.0, 0.1, H.M(0x7a5230), -0.25 * n / 2 + s * 0.5, 0.5, 0.4)); g.add(H.box(1.1, 0.1, 0.1, H.M(0x7a5230), -0.25 * n / 2, 1.0, 0.4));
    const crane = new H.THREE.Group(); crane.position.set(0.62 * n / 2, 0, -0.62 * n / 2);
    crane.add(H.box(0.18, 3.2, 0.18, H.M(0xffc93c), 0, 1.6, 0));
    const arm = new H.THREE.Group(); arm.position.y = 3.2; arm.add(H.box(2.6, 0.14, 0.14, H.M(0xffc93c), -0.9, 0, 0));
    const rope = H.box(0.02, 1.4, 0.02, H.M(0x333333), -2.0, -0.7, 0), bucket = H.box(0.4, 0.3, 0.4, H.M(0x666677), -2.0, -1.45, 0); arm.add(rope, bucket);
    crane.add(arm); g.add(crane);
    g.userData.ticks.push(t => { arm.rotation.y = Math.sin(t * 0.4) * 1.1; });
    for (let i = 0; i < 5; i++) { const m = new H.THREE.Mesh(new H.THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.05), rock[i % 3]); m.position.set(0.45 * n / 2 + (i % 3) * 0.3, 0.15, 0.55 * n / 2 - (i >> 1) * 0.3); g.add(m); }
    const cart = new H.THREE.Group(); cart.add(H.box(0.6, 0.35, 0.4, H.M(0x8a5a2b), 0, 0.3, 0)); for (const sx of [-0.2, 0.2]) for (const sz of [-0.2, 0.2]) { const wl = H.cyl(0.09, 0.09, 0.05, H.M(0x333333), 0.1, 10); wl.rotation.x = Math.PI / 2; wl.position.set(sx, 0.1, sz); cart.add(wl); }
    cart.position.set(0.05 * n / 2, 0, 0.62 * n / 2); g.add(cart);
    sign(H, g, '🦖 Kaiju Quarry', 1.6, 0.36, 1.35, 0.42, '#6f6458', '#ffe9c0');
  },

  // ---------- fun ----------
  museum(g, L, n, H) {
    const w = n * 0.8, d = w * 0.72, h = 2.0 + L * 0.25, marble = H.M(0xf5f1e6, { roughness: .45 }), wall = H.M(0xe8dcc0);
    for (let i = 0; i < 3; i++) g.add(H.box(w * 0.6 - i * 0.2, 0.14, 0.4, marble, 0, 0.07 + i * 0.14, d / 2 - n * 0.08 + 0.85 - i * 0.25));
    g.add(H.box(w, 0.45, d, marble, 0, 0.22, -n * 0.08));
    g.add(H.box(w * 0.94, h, d * 0.92, wall, 0, 0.45 + h / 2, -n * 0.08));
    for (let i = 0; i < 6; i++) { const c = H.cyl(0.14, 0.16, h, marble, 0.45 + h / 2, 12); c.position.set(-w * 0.4 + i * w * 0.16, c.position.y, d / 2 - n * 0.08 + 0.12); g.add(c); }
    g.add(H.box(w, 0.3, d + 0.3, marble, 0, 0.45 + h + 0.15, -n * 0.08 + 0.12));
    g.add(H.roof(w * 1.02, 0.8, d * 1.05, marble, 0.45 + h + 0.3));
    const dome = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.9 + L * 0.1, 20, 12, 0, 6.3, 0, 1.6), H.M(0x6fb8c8, { metalness: .4, roughness: .35 })); dome.position.set(0, 0.45 + h + 0.55, -n * 0.15); dome.castShadow = true; g.add(dome);
    const tip = new H.THREE.Mesh(new H.THREE.OctahedronGeometry(0.16), H.M(0xffd75e, { metalness: .7, emissive: 0x443300 })); tip.position.set(0, 0.45 + h + 1.55 + L * 0.1, -n * 0.15); g.add(tip);
    g.add(H.box(1.0, 1.4, 0.06, H.M(0x5a3a1c), 0, 0.45 + 0.7, d / 2 - n * 0.08 - 0.02));
    for (const s of [-1, 1]) { const ban = H.box(0.5, 1.3, 0.02, H.M(s < 0 ? 0x7a3cff : 0xe8304a), s * w * 0.28, 0.45 + h * 0.55, d / 2 - n * 0.08 - 0.01); g.add(ban); }
    sign(H, g, '🖼️ MUSEUM', 2.2, 0.42, 0.45 + h - 0.15, d / 2 - n * 0.08 + 0.3, '#5a3a1c', '#ffe9c0');
    g.userData.ticks.push(t => { tip.rotation.y = t * 1.2; });
  },
  garden(g, L, n, H) {
    const hedgeM = H.M(0x3f8f3a);
    for (const [x, z, w2, d2] of [[0, -0.92, 1.9, 0.12], [-0.92, 0, 0.12, 1.9], [0.92, 0, 0.12, 1.9], [-0.6, 0.92, 0.7, 0.12], [0.6, 0.92, 0.7, 0.12]]) g.add(H.box(w2 * n / 2, 0.42, d2 * n / 2, hedgeM, x * n / 2, 0.21, z * n / 2));
    g.add(H.box(n * 0.9, 0.02, n * 0.9, H.M(0x8fd06a), 0, 0.012, 0));
    const cols = [0xff7aa8, 0xffd75e, 0xb57bff, 0xff9a5a, 0x7ad9ff, 0xffffff];
    const beds = [[-0.48, -0.42], [0.48, -0.42], [-0.48, 0.42], [0.48, 0.42]].slice(0, 2 + L);
    g.userData.beds = [];
    beds.forEach(([bx, bz], i) => {
      const x = bx * n / 2, z = bz * n / 2; g.add(H.box(0.95, 0.16, 0.8, H.M(0x7a5230), x, 0.08, z)); g.add(H.box(0.85, 0.06, 0.7, H.M(0x5a3a1c), x, 0.18, z));
      for (let k = 0; k < 9; k++) { const fx = x - 0.3 + (k % 3) * 0.3, fz = z - 0.24 + Math.floor(k / 3) * 0.24; g.add(H.cyl(0.015, 0.015, 0.3, H.M(0x3f8f3a), 0.33, 4)); g.children[g.children.length - 1].position.set(fx, 0.33, fz); const fl = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.07, 8, 6), H.M(cols[(i * 2 + k) % cols.length])); fl.position.set(fx, 0.5, fz); g.add(fl); }
      g.userData.beds.push([x, z]);
    });
    const arch = new H.THREE.Group(); arch.position.set(0, 0, n * 0.46);
    for (const s of [-1, 1]) arch.add(H.box(0.08, 1.6, 0.08, H.M(0xffffff), s * 0.5, 0.8, 0));
    const top = new H.THREE.Mesh(new H.THREE.TorusGeometry(0.5, 0.05, 6, 16, Math.PI), H.M(0xffffff)); top.position.y = 1.6; arch.add(top);
    for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI, fl = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.07, 6, 4), H.M(cols[i % 3])); fl.position.set(Math.cos(a) * 0.5, 1.6 + Math.sin(a) * 0.5, 0.05); arch.add(fl); }
    g.add(arch);
    const bird = H.cyl(0.32, 0.22, 0.5, H.M(0xd8d2c4), 0.25, 14); g.add(bird); const bw = H.cyl(0.26, 0.26, 0.05, H.M(0x5cc8ff, { roughness: .1 }), 0.5, 14); g.add(bw);
    g.userData.ticks.push(t => { bw.material.emissive?.setHSL(0.55, 0.6, 0.05 + Math.sin(t * 2) * 0.03); });
  },
  cafe(g, L, n, H) {
    const w = n * 0.8, h = 1.6 + L * 0.15, d = w * 0.58, z0 = -n * 0.2;
    g.add(H.box(w, h, d, H.M(0xf3d9b1), 0, h / 2, z0));
    g.add(H.box(w + 0.1, 0.12, d + 0.1, H.M(0x6b4226), 0, h, z0));
    g.add(H.roof(w * 1.05, 0.8, d * 1.15, H.M(0x6b4226), h + 0.06));
    g.add(STRIPES(H, n, w * 0.96, 0.65, 1.5, 0x2eaa6a, 0xffffff, z0 + d / 2 + 0.3));
    g.add(H.box(0.65, 1.05, 0.06, H.M(0x5a3a1c), -w * 0.25, 0.52, z0 + d / 2 + 0.02));
    windowPane(H, g, w * 0.18, 0.9, z0 + d / 2 + 0.03, 1.0, 0.6);
    // the big cup on the roof, steaming
    const cup = new H.THREE.Group(); cup.position.set(0, h + 0.8, z0);
    cup.add(H.cyl(0.38, 0.28, 0.6, H.M(0xffffff), 0.3, 18)); cup.add(H.cyl(0.33, 0.33, 0.04, H.M(0x5a3a1c), 0.58, 18));
    const handle = new H.THREE.Mesh(new H.THREE.TorusGeometry(0.15, 0.05, 6, 12), H.M(0xffffff)); handle.position.set(0.42, 0.3, 0); cup.add(handle); g.add(cup);
    const steam = []; for (let i = 0; i < 3; i++) { const s = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.1, 8, 6), H.M(0xffffff, { transparent: true, opacity: .6 })); cup.add(s); steam.push(s); }
    g.userData.ticks.push(t => steam.forEach((s, i) => { const k = (t * 0.5 + i / 3) % 1; s.position.set(Math.sin(k * 7 + i) * 0.12, 0.7 + k * 0.9, 0); s.scale.setScalar(0.6 + k); s.material.opacity = 0.6 * (1 - k); }));
    // tables out front with umbrellas
    g.userData.tables = [];
    for (const s of [-1, 1]) {
      const tx = s * w * 0.3, tz = n * 0.3, tb = new H.THREE.Group(); tb.position.set(tx, 0, tz);
      tb.add(H.cyl(0.05, 0.05, 0.7, H.M(0x333333), 0.35, 6), H.cyl(0.35, 0.35, 0.05, H.M(0xffffff), 0.72, 16), H.cyl(0.03, 0.03, 1.3, H.M(0xdddddd), 1.2, 6));
      const um = new H.THREE.Mesh(new H.THREE.ConeGeometry(0.75, 0.35, 8), H.M(s < 0 ? 0xff7aa8 : 0xffd75e)); um.position.y = 1.85; tb.add(um);
      for (const c of [-1, 1]) tb.add(H.box(0.3, 0.06, 0.3, H.M(0x8a5a2b), c * 0.55, 0.42, 0));
      g.add(tb); g.userData.tables.push([tx, tz]);
    }
    sign(H, g, '☕ Paw Café', 1.4, 0.36, h - 0.25, z0 + d / 2 + 0.04, '#2eaa6a', '#ffffff');
  },
  carousel(g, L, n, H) {
    const r = n * 0.44, spin = new H.THREE.Group(); g.add(spin);
    g.add(H.cyl(r + 0.1, r + 0.15, 0.2, H.M(0xd8d2c4), 0.1, 32));
    spin.add(H.cyl(r, r, 0.08, H.M(0xffe9c0), 0.24, 32));
    spin.add(H.cyl(0.22, 0.22, 2.4, H.M(0xffd75e, { metalness: .5, roughness: .3 }), 1.4, 12));
    const cone = new H.THREE.Mesh(new H.THREE.ConeGeometry(r * 1.12, 1.1, 16), new H.THREE.MeshStandardMaterial({ map: H.canvasTex(256, 64, (x, w2) => { for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#e8304a'; x.fillRect(i * w2 / 16, 0, w2 / 16 + 1, 64); } }), roughness: .6 }));
    cone.position.y = 2.95; cone.castShadow = true; spin.add(cone);
    const top = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.16, 10, 8), H.M(0xffd75e, { metalness: .6 })); top.position.y = 3.6; spin.add(top);
    const cols = [0xffffff, 0xffb3d1, 0xaee4ff, 0xfff1a0, 0xc9a0ff, 0xb8f0c0];
    g.userData.seats = [];
    const horses = [];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, hx = Math.cos(a) * r * 0.72, hz = Math.sin(a) * r * 0.72;
      const pole = H.cyl(0.03, 0.03, 2.2, H.M(0xffd75e, { metalness: .6 }), 1.35, 6); pole.position.x = hx; pole.position.z = hz; spin.add(pole);
      const horse = new H.THREE.Group(); horse.position.set(hx, 0.8, hz); horse.rotation.y = -a;
      const c = H.M(cols[i]); horse.add(H.box(0.22, 0.26, 0.6, c, 0, 0, 0)); const nk = H.box(0.16, 0.38, 0.16, c, 0, 0.2, 0.26); nk.rotation.x = -0.4; horse.add(nk); horse.add(H.box(0.16, 0.16, 0.3, c, 0, 0.38, 0.36));
      for (const sx of [-0.08, 0.08]) for (const sz of [-0.22, 0.22]) horse.add(H.box(0.05, 0.3, 0.05, c, sx, -0.25, sz));
      const seat = new H.THREE.Object3D(); seat.position.y = 0.05; horse.add(seat);
      spin.add(horse); horses.push(horse); g.userData.seats.push({ obj: seat, user: null, face: () => horse.rotation.y + spin.rotation.y + Math.PI / 2 });
    }
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; bulb(H, spin, Math.cos(a) * r * 1.05, 2.45, Math.sin(a) * r * 1.05, 0xfff1b0, 0.06); }
    g.userData.ticks.push((t, dt) => { spin.rotation.y += dt * 0.6; horses.forEach((h2, i) => { h2.position.y = 0.8 + Math.sin(t * 2 + i) * 0.18; }); });
    g.userData.glow = g.userData.glow.concat(spin.userData.glow || []);
  },
  arcade(g, L, n, H) {
    const w = n * 0.8, h = 1.8 + L * 0.15, d = w * 0.74;
    g.add(H.box(w, h, d, H.M(0x3a1f5a), 0, h / 2, -n * 0.06));
    const neon = [];
    for (const [y, c] of [[h, 0xff3bd1], [0.05, 0x3bd9ff]]) { const b = H.box(w + 0.06, 0.08, d + 0.06, H.M(c, { emissive: c, emissiveIntensity: 1 }), 0, y, -n * 0.06); g.add(b); neon.push(b); }
    for (const s of [-1, 1]) { const b = H.box(0.08, h, 0.08, H.M(0xffd75e, { emissive: 0xffd75e, emissiveIntensity: 1 }), s * w / 2, h / 2, d / 2 - n * 0.06); g.add(b); neon.push(b); }
    g.add(H.box(0.9, 1.15, 0.06, H.M(0x111122), 0, 0.57, d / 2 - n * 0.06 + 0.02));
    const marquee = H.textPlane('ARCADE', 2.2, 0.55, '#1a0a2a', '#ff3bd1'); marquee.position.set(0, h - 0.4, d / 2 - n * 0.06 + 0.04); marquee.material.emissive = new H.THREE.Color(0xff3bd1); marquee.material.emissiveIntensity = 0.4; marquee.material.emissiveMap = marquee.material.map; g.add(marquee);
    const joy = new H.THREE.Group(); joy.position.set(0, h, -n * 0.06);
    joy.add(H.box(1.1, 0.3, 0.8, H.M(0x222233), 0, 0.15, 0)); const stick = new H.THREE.Group(); stick.position.y = 0.3; stick.add(H.cyl(0.06, 0.06, 0.8, H.M(0x333333), 0.4, 8)); const ball = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.22, 14, 10), H.M(0xff3b3b, { roughness: .3 })); ball.position.y = 0.85; stick.add(ball); joy.add(stick);
    for (let i = 0; i < 2; i++) { const bt = H.cyl(0.1, 0.1, 0.08, H.M(i ? 0x3bd9ff : 0xffd75e, { emissive: i ? 0x3bd9ff : 0xffd75e, emissiveIntensity: 0.5 }), 0.32, 12); bt.position.x = 0.3 + i * 0.22; bt.position.z = 0.15; joy.add(bt); }
    g.add(joy);
    g.userData.ticks.push(t => { stick.rotation.z = Math.sin(t * 2.5) * 0.35; stick.rotation.x = Math.cos(t * 1.7) * 0.25; neon.forEach((b, i) => { b.material.emissiveIntensity = 0.6 + 0.5 * Math.abs(Math.sin(t * 2 + i)); }); });
  },
  casino(g, L, n, H) {   // a round gold-domed hall between two neon wings, slot reels turning over the door
    const T = H.THREE, z0 = -n * 0.07, h = 2.5 + L * 0.3, r = n * 0.26, gold = H.M(0xffc84a, { metalness: .25, roughness: .35, emissive: 0x5a3600 }), wine = H.M(0x7a1238, { roughness: .55 }), night = H.M(0x2a1240), ticks = g.userData.ticks;
    const neon = (c, k = 1) => H.M(c, { emissive: c, emissiveIntensity: k }), lit = [], add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };
    g.add(H.box(n * 0.9, 0.2, n * 0.62, H.M(0xf5ead8), 0, 0.1, z0), H.box(n * 0.92, 0.06, n * 0.64, gold, 0, 0.2, z0));
    // the wings
    for (const s of [-1, 1]) {
      const x = s * n * 0.29, wh = h * 0.72; g.add(H.box(n * 0.3, wh, n * 0.46, night, x, 0.2 + wh / 2, z0), H.box(n * 0.32, 0.14, n * 0.48, gold, x, 0.24 + wh, z0));
      for (let i = 0; i < 3; i++) { const b = H.box(0.1, wh * 0.72, 0.05, neon([0xff3b8a, 0xffd75e, 0x3bd9ff][i]), x + (i - 1) * 0.5, 0.2 + wh * 0.5, z0 + n * 0.23 + 0.03); g.add(b); lit.push(b); }
      const e = H.box(n * 0.32 + 0.04, 0.07, n * 0.48 + 0.04, neon(s < 0 ? 0xff3b8a : 0x3bd9ff), x, 0.36 + wh, z0); g.add(e); lit.push(e);
      const suit = add(H.textPlane(s < 0 ? '♠ ♥' : '♦ ♣', 1.1, 0.5, '#2a1240', s < 0 ? '#ff7aa8' : '#7ad9ff'), x, 0.95 + wh, z0 + n * 0.2); suit.material.emissive = new T.Color(0xffffff); suit.material.emissiveMap = suit.material.map; suit.material.emissiveIntensity = 0.6;
    }
    // the round hall, its ribs and the dome
    g.add(H.cyl(r, r, h, wine, 0.2 + h / 2, 32)); g.children[g.children.length - 1].position.z = z0 + n * 0.05;
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, c = H.cyl(0.07, 0.07, h, gold, 0.2 + h / 2, 8); c.position.x = Math.cos(a) * r; c.position.z = z0 + n * 0.05 + Math.sin(a) * r; g.add(c); }
    for (const y of [0.3, h * 0.62, h + 0.2]) { const t = new T.Mesh(new T.TorusGeometry(r + 0.03, 0.09, 8, 36), gold); t.rotation.x = Math.PI / 2; add(t, 0, y, z0 + n * 0.05); }
    const dome = new T.Mesh(new T.SphereGeometry(r * 0.98, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), gold); dome.scale.y = 0.72; dome.castShadow = true; add(dome, 0, h + 0.2, z0 + n * 0.05);
    const top = h + 0.2 + r * 0.7; const chip = H.cyl(0.62, 0.62, 0.14, H.M(0xe8304a), 0, 28), chipT = H.canvasTex(128, 128, x => { x.fillStyle = '#e8304a'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#fff'; for (let i = 0; i < 8; i += 1) { x.beginPath(); x.moveTo(64, 64); x.arc(64, 64, 64, i * 0.785, i * 0.785 + 0.36); x.fill(); } x.fillStyle = '#ffd75e'; x.beginPath(); x.arc(64, 64, 44, 0, 7); x.fill(); x.font = '56px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🐾', 64, 68); });
    chip.rotation.x = Math.PI / 2; const spin = new T.Group(); spin.add(chip); for (const k of [0, 1]) { const f = new T.Mesh(new T.CircleGeometry(0.62, 28), new T.MeshStandardMaterial({ map: chipT, roughness: .4, emissive: 0x331108 })); f.position.z = k ? -0.075 : 0.075; f.rotation.y = k * Math.PI; spin.add(f); } add(spin, 0, top + 0.72, z0 + n * 0.05); g.add(H.cyl(0.06, 0.1, 0.4, gold, top, 8)); g.children[g.children.length - 1].position.z = z0 + n * 0.05; ticks.push(t => { spin.rotation.y = t * 1.3; });
    // the front: a marquee on two columns, three big reels, and bulbs running round it
    const fz = z0 + n * 0.05 + r + 0.28, my = h * 0.66 + 0.3; for (const s of [-1, 1]) { const c = H.cyl(0.13, 0.16, my - 0.3, H.M(0xfff6e4), my / 2 - 0.05, 12); c.position.x = s * 1.25; c.position.z = fz; g.add(c); g.add(H.box(0.42, 0.14, 0.42, gold, s * 1.25, 0.27, fz)); }
    g.add(H.box(3.1, 1.02, 0.5, H.M(0xc01838, { roughness: .4 }), 0, my + 0.3, fz - 0.1), H.box(3.24, 0.1, 0.62, gold, 0, my + 0.84, fz - 0.1), H.box(3.24, 0.1, 0.62, gold, 0, my - 0.22, fz - 0.1));
    const sg = add(H.textPlane('CASINO', 2.6, 0.72, '#7a0f28', '#ffe07a'), 0, my + 0.31, fz + 0.16); sg.material.emissive = new T.Color(0xffffff); sg.material.emissiveMap = sg.material.map; sg.material.emissiveIntensity = 0.55;
    const bulbs = []; for (let i = 0; i < 26; i++) { const p = i / 26 * 7.6, [bx, by] = p < 2.9 ? [-1.45 + p, 0.42] : p < 3.8 ? [1.45, 0.42 - (p - 2.9)] : p < 6.7 ? [1.45 - (p - 3.8), -0.45] : [-1.45, -0.45 + (p - 6.7)]; bulbs.push(bulb(H, g, bx, my + 0.32 + by, fz + 0.18, 0xffe9a0, 0.06)); }
    const reelT = H.canvasTex(64, 256, x => { x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 64, 256); ['7', '🐾', '🍒', '💎'].forEach((s, i) => { x.fillStyle = '#e8203a'; x.font = s === '7' ? '900 54px "Lilita One", system-ui' : '40px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.save(); x.translate(32, 32 + i * 64); x.fillText(s, 0, 3); x.restore(); }); }), reels = [];
    const ry = my + 1.42; g.add(H.box(2.3, 1.16, 0.7, gold, 0, ry, fz - 0.45)); for (let i = 0; i < 3; i++) { const tx = reelT.clone(); tx.wrapT = T.RepeatWrapping; tx.repeat.set(1, 0.25); tx.needsUpdate = true; const p = add(new T.Mesh(new T.PlaneGeometry(0.62, 0.86), new T.MeshStandardMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.4 })), (i - 1) * 0.7, ry, fz - 0.09); reels.push(tx); }
    ticks.push(t => { const c = t % 9; reels.forEach((x, i) => { const stop = 1.6 + i * 0.8, k = Math.floor(t / 9), land = (k * 3 + (k % 4 ? i : 0)) % 4; x.offset.y = c < stop ? (0.75 - land * 0.25 + (stop - c) * 2.2) % 1 : 0.75 - land * 0.25; }); });
    let last = -1; ticks.push(t => { const s = Math.floor(t * 7); if (s !== last) { last = s; bulbs.forEach((b, i) => { b.material.emissiveIntensity = (i + s) % 3 ? 0.15 : 1.6; }); } lit.forEach((b, i) => { b.material.emissiveIntensity = 0.55 + 0.6 * Math.abs(Math.sin(t * 2.2 + i * 0.7)); }); });
    // the doors, the red carpet and its ropes
    for (const s of [-1, 1]) { g.add(H.box(0.55, 1.3, 0.07, H.M(0xffe9a0, { emissive: 0xffb84a, emissiveIntensity: .5, roughness: .2 }), s * 0.3, 0.85, fz - 0.26)); g.add(H.box(0.05, 0.4, 0.05, gold, s * 0.08, 0.85, fz - 0.2)); } g.add(H.box(1.4, 0.1, 0.12, gold, 0, 1.55, fz - 0.24));
    const len = n / 2 - fz + 0.3; g.add(H.box(1.5, 0.05, len, gold, 0, 0.03, fz + len / 2 - 0.3), H.box(1.32, 0.07, len, H.M(0xd01838), 0, 0.03, fz + len / 2 - 0.3));
    for (const s of [-1, 1]) for (const k of [0.45, 1]) { const px = s * 0.95, pz = fz + 0.1 + k * (n / 2 - fz - 0.25); g.add(H.cyl(0.04, 0.06, 0.6, gold, 0.3, 8)); const p = g.children[g.children.length - 1]; p.position.x = px; p.position.z = pz; add(new T.Mesh(new T.SphereGeometry(0.075, 8, 6), gold), px, 0.63, pz); }
    // giant dice and chips by the doors; fountains from level 2, searchlights at level 3
    const die = new T.Mesh(new T.BoxGeometry(0.62, 0.62, 0.62), new T.MeshStandardMaterial({ map: H.canvasTex(64, 64, x => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#d01838'; for (const [a, b] of [[16, 16], [48, 16], [32, 32], [16, 48], [48, 48]]) { x.beginPath(); x.arc(a, b, 7, 0, 7); x.fill(); } }), roughness: .3 })); die.castShadow = true; die.rotation.set(0, 0.5, 0); add(die, -n * 0.38, 0.32, n * 0.34); const d2 = die.clone(); d2.scale.setScalar(0.75); d2.rotation.y = -0.3; add(d2, -n * 0.27, 0.24, n * 0.4);
    [0xe8304a, 0x2a6fd0, 0x2eaa6a, 0x222228, 0xf0b840].forEach((c, i) => { const p = H.cyl(0.34, 0.34, 0.13, H.M(c), 0.08 + i * 0.14, 20); p.position.x = n * 0.37 + Math.sin(i * 2) * 0.04; p.position.z = n * 0.35; g.add(p); });
    if (L >= 2) for (const s of [-1, 1]) { const x = s * n * 0.41, z = n * 0.2; const b = H.cyl(0.42, 0.46, 0.22, H.M(0xf5ead8), 0.11, 18); b.position.x = x; b.position.z = z; g.add(b); const w = H.cyl(0.35, 0.35, 0.03, H.M(0x5cc8ff, { roughness: .1, emissive: 0x114466 }), 0.23, 18); w.position.x = x; w.position.z = z; g.add(w); const js = [0, 1, 2, 3].map(() => add(new T.Mesh(new T.SphereGeometry(0.07, 6, 5), H.M(0xd8f4ff, { transparent: true, opacity: .8 })), x, 0.4, z)); ticks.push(t => js.forEach((j, i) => { const k = (t * 0.9 + i / 4) % 1; j.position.y = 0.25 + Math.sin(k * Math.PI) * 1.1; j.position.x = x + Math.cos(i * 1.57) * k * 0.28; j.position.z = z + Math.sin(i * 1.57) * k * 0.28; })); }
    if (L >= 3) for (const s of [-1, 1]) { const beam = new T.Mesh(new T.CylinderGeometry(0.75, 0.08, 7, 14, 1, true), new T.MeshBasicMaterial({ color: s < 0 ? 0xffd0ec : 0xcdeeff, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); beam.position.y = 3.5; const p = new T.Group(); p.add(beam); add(p, s * n * 0.33, h * 0.72 + 0.4, z0 - n * 0.12); ticks.push(t => { p.rotation.z = Math.sin(t * 0.7 + s) * 0.35 - s * 0.15; p.rotation.x = Math.cos(t * 0.5 + s) * 0.25; }); }
  },
  library(g, L, n, H) {
    const w = n * 0.8, h = 1.8 + L * 0.2, d = w * 0.76;
    const brick = H.canvasTex(128, 128, (x) => { x.fillStyle = '#a0523a'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#c86a4a'; for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) x.fillRect(c * 32 + (r % 2) * 16 + 1, r * 16 + 1, 30, 14); }, [2, 2]);
    g.add(H.box(w, h, d, new H.THREE.MeshStandardMaterial({ map: brick, roughness: .9 }), 0, h / 2, -n * 0.06));
    g.add(H.box(w + 0.1, 0.18, d + 0.1, H.M(0xf3e6c8), 0, h, -n * 0.06));
    g.add(H.roof(w * 1.05, 1.0, d * 1.05, H.M(0x2f5a8a), h + 0.09));
    const round = new H.THREE.Mesh(new H.THREE.CircleGeometry(0.45, 20), H.M(0xaee4ff, { emissive: 0x000000 })); round.position.set(0, h * 0.68, d / 2 - n * 0.06 + 0.02); g.add(round); g.userData.wins = [round];
    g.add(H.box(0.75, 1.1, 0.06, H.M(0x3a2a1c), 0, 0.55, d / 2 - n * 0.06 + 0.02));
    for (let i = 0; i < 2; i++) g.add(H.box(1.2 - i * 0.2, 0.12, 0.3, H.M(0xd8d2c4), 0, 0.06 + i * 0.12, d / 2 - n * 0.06 + 0.3 - i * 0.1));
    const books = new H.THREE.Group(); books.position.set(w * 0.3, h + 0.15, 0);
    for (let i = 0; i < 4; i++) { const b = H.box(0.55, 0.14, 0.4, H.M([0xd9534f, 0x3f7fd9, 0xffd75e, 0x2eaa6a][i]), 0, 0.07 + i * 0.14, 0); b.rotation.y = i * 0.25; books.add(b); }
    g.add(books);
    for (const s of [-1, 1]) { const lp = new H.THREE.Group(); lp.position.set(s * 0.75, 0, d / 2 - n * 0.06 + 0.45); lp.add(H.cyl(0.04, 0.05, 1.3, H.M(0x333344), 0.65, 6)); bulb(H, lp, 0, 1.38, 0, 0xfff1b0, 0.12); g.add(lp); g.userData.glow.push(...lp.userData.glow || []); }
    sign(H, g, '📚 Library', 1.4, 0.34, h - 0.25, d / 2 - n * 0.06 + 0.04, '#2f5a8a', '#ffffff');
  },
  wheel(g, L, n, H) {
    const R = 2.2 + L * 0.25, hub = R + 0.6, steel = H.M(0xf5f1e6, { metalness: .3, roughness: .4 });
    for (const s of [-1, 1]) for (const k of [-1, 1]) { const leg = H.box(0.14, hub * 1.08, 0.14, steel, k * 0.9, hub / 2, s * 0.35); leg.rotation.z = -k * 0.28; g.add(leg); }
    g.add(H.box(0.16, 0.16, 0.9, steel, 0, hub, 0));
    const wheel = new H.THREE.Group(); wheel.position.set(0, hub, 0); g.add(wheel);
    for (const s of [-0.22, 0.22]) { const ring = new H.THREE.Mesh(new H.THREE.TorusGeometry(R, 0.06, 6, 48), H.M(0xff5d8f)); ring.position.z = s; wheel.add(ring); }
    for (let i = 0; i < 12; i++) { const sp = H.box(0.05, R, 0.05, steel, 0, R / 2, 0); const p = new H.THREE.Group(); p.add(sp); p.rotation.z = i / 12 * Math.PI * 2; wheel.add(p); }
    const lights = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; lights.push(bulb(H, wheel, Math.cos(a) * R, Math.sin(a) * R, 0.25, 0xffffff, 0.06)); }
    const gcol = [0xff7aa8, 0xffd75e, 0x5cc8ff, 0x5fe39a, 0xb57bff, 0xff9a5a, 0x7ad9ff, 0xffffff];
    g.userData.seats = []; const gond = [];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, arm = new H.THREE.Object3D(); arm.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); wheel.add(arm);
      const cab = new H.THREE.Group(); arm.add(cab);
      cab.add(H.box(0.04, 0.4, 0.04, steel, 0, -0.2, 0)); cab.add(H.box(0.7, 0.08, 0.6, H.M(gcol[i]), 0, -0.45, 0)); cab.add(H.box(0.7, 0.3, 0.05, H.M(gcol[i]), 0, -0.3, 0.28), H.box(0.7, 0.3, 0.05, H.M(gcol[i]), 0, -0.3, -0.28));
      const roofc = new H.THREE.Mesh(new H.THREE.ConeGeometry(0.45, 0.2, 4), H.M(gcol[i])); roofc.position.y = -0.02; roofc.rotation.y = Math.PI / 4; cab.add(roofc);
      const seat = new H.THREE.Object3D(); seat.position.set(0, -0.42, 0); cab.add(seat);
      gond.push(cab); g.userData.seats.push({ obj: seat, user: null, face: () => 0, gondola: true });
    }
    g.userData.ticks.push((t, dt) => { wheel.rotation.z += dt * 0.12; for (const c of gond) c.rotation.z = -wheel.rotation.z; lights.forEach((b, i) => b.material.emissive.setHSL((t * 0.15 + i / 24) % 1, 1, 0.55)); });
    // ticket booth
    const booth = new H.THREE.Group(); booth.position.set(n * 0.36, 0, n * 0.36); booth.add(H.box(0.8, 1.1, 0.7, H.M(0xffe9c0), 0, 0.55, 0), H.box(0.95, 0.1, 0.85, H.M(0xff5d8f), 0, 1.15, 0)); g.add(booth);
    g.userData.colliders2 = [[n * 0.36, n * 0.36, 0.42, 0.38]];
  },
  theater(g, L, n, H) {
    const w = n * 0.86, sz = -n * 0.32, wood = H.M(0x8a5a2b), red = H.M(0xb0202a, { roughness: .7 });
    g.add(H.box(w, 0.5, n * 0.3, wood, 0, 0.25, sz));
    g.add(H.box(w, 0.06, n * 0.3, H.M(0xa8784a), 0, 0.52, sz));
    const fh = 2.6 + L * 0.2;
    for (const s of [-1, 1]) g.add(H.box(0.3, fh, 0.3, H.M(0xf3e6c8), s * w / 2, fh / 2, sz + n * 0.12));
    g.add(H.box(w + 0.3, 0.45, 0.3, H.M(0xf3e6c8), 0, fh, sz + n * 0.12));
    g.add(H.box(w, fh, 0.1, H.M(0x2a1a3a), 0, fh / 2, sz - n * 0.14));
    const curtains = [];
    for (const s of [-1, 1]) { const c = H.box(w * 0.2, fh - 0.55, 0.08, red, s * w * 0.38, 0.5 + (fh - 0.55) / 2, sz + n * 0.1); g.add(c); curtains.push(c); }
    g.add(H.box(w, 0.35, 0.1, red, 0, fh - 0.25, sz + n * 0.1));
    sign(H, g, '🎭 Valley Theater', 2.2, 0.4, fh + 0.4, sz + n * 0.12 + 0.16, '#b0202a', '#ffe9c0');
    const spots = [];
    for (const s of [-1, 1]) { const sp = new H.THREE.SpotLight(0xfff1c0, 0, 14, 0.35, 0.5); sp.position.set(s * w * 0.45, fh + 0.2, sz + n * 0.55); sp.target.position.set(0, 0.5, sz); g.add(sp, sp.target); spots.push(sp); const can = H.cyl(0.12, 0.18, 0.3, H.M(0x222228), fh + 0.15, 10); can.position.set(s * w * 0.45, fh + 0.15, sz + n * 0.55); g.add(can); }
    g.userData.spots = spots; g.userData.stage = { x: 0, z: sz, y: 0.55, w: w * 0.7 };
    // audience benches
    g.userData.seats2 = [];
    for (let r = 0; r < 2; r++) for (const s of [-1, 1]) {
      const bx = s * w * 0.22, bz = n * 0.08 + r * n * 0.2, b = new H.THREE.Group(); b.position.set(bx, 0, bz);
      b.add(H.box(w * 0.36, 0.08, 0.4, wood, 0, 0.42, 0)); for (const k of [-1, 1]) b.add(H.box(0.07, 0.42, 0.35, H.M(0x444455), k * w * 0.16, 0.21, 0)); g.add(b);
      for (let k = 0; k < 3; k++) g.userData.seats2.push({ x: bx - w * 0.12 + k * w * 0.12, z: bz, y: 0.3, face: Math.PI });
    }
    g.userData.ticks.push(t => { curtains.forEach((c, i) => { c.scale.x = 1 + Math.sin(t * 0.8 + i) * 0.03; }); });
  },
  pool(g, L, n, H) {
    const pw = n * 0.62, pd = n * 0.5, tile = H.canvasTex(64, 64, (x) => { x.fillStyle = '#eaf6ff'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#b8d8ea'; x.lineWidth = 2; for (let i = 0; i <= 64; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.moveTo(0, i); x.lineTo(64, i); x.stroke(); } }, [6, 6]);
    g.add(H.box(n * 0.94, 0.12, n * 0.94, new H.THREE.MeshStandardMaterial({ map: tile, roughness: .6 }), 0, 0.06, 0));
    const water = new H.THREE.Mesh(new H.THREE.PlaneGeometry(pw, pd), new H.THREE.MeshStandardMaterial({ color: 0x3fc0f0, roughness: .05, metalness: .2, transparent: true, opacity: .88 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, 0.13, -n * 0.025); g.add(water);
    for (const [x, z, w2, d2] of [[0, -pd / 2 - n * 0.025, pw + 0.2, 0.1], [0, pd / 2 - n * 0.025, pw + 0.2, 0.1], [-pw / 2, -n * 0.025, 0.1, pd], [pw / 2, -n * 0.025, 0.1, pd]]) g.add(H.box(w2, 0.18, d2, H.M(0xffffff), x, 0.14, z));
    for (let i = 0; i < 2; i++) { const lane = H.box(pw, 0.03, 0.04, H.M(i ? 0xff5d6c : 0xffd75e), 0, 0.15, -n * 0.025 - pd / 6 + i * pd / 3); g.add(lane); }
    const board = new H.THREE.Group(); board.position.set(-pw / 2 - 0.1, 0, -n * 0.025); board.add(H.box(0.3, 0.5, 0.4, H.M(0x5a6270), -0.15, 0.25, 0), H.box(1.2, 0.06, 0.35, H.M(0x5cc8ff), 0.45, 0.52, 0)); g.add(board);
    g.userData.board = [-pw / 2 + 0.4, -n * 0.025];
    for (const s of [-1, 1]) { const lo = new H.THREE.Group(); lo.position.set(s * n * 0.3, 0, n * 0.4); lo.add(H.box(0.5, 0.12, 1.1, H.M(s < 0 ? 0xff7aa8 : 0x5fe39a), 0, 0.35, 0)); const back = H.box(0.5, 0.1, 0.45, H.M(s < 0 ? 0xff7aa8 : 0x5fe39a), 0, 0.5, -0.45); back.rotation.x = -0.6; lo.add(back); for (const k of [-0.2, 0.2]) for (const m of [-0.45, 0.45]) lo.add(H.box(0.04, 0.3, 0.04, H.M(0xffffff), k, 0.15, m)); g.add(lo); }
    const um = new H.THREE.Group(); um.position.set(0, 0, n * 0.42); um.add(H.cyl(0.03, 0.03, 1.8, H.M(0xffffff), 0.9, 6)); const c = new H.THREE.Mesh(new H.THREE.ConeGeometry(0.9, 0.4, 10), H.M(0xffd75e)); c.position.y = 1.8; um.add(c); g.add(um);
    g.userData.ticks.push(t => { water.material.color.setHSL(0.54, 0.75, 0.55 + Math.sin(t * 1.3) * 0.03); });
    g.userData.water = { x: 0, z: -n * 0.025, w: pw, d: pd };
  },

  // ---------- decorations ----------
  tree(g, L, n, H) {
    const s = 0.9 + H.R() * 0.25; g.add(H.cyl(0.14, 0.2, 1.0 * s, H.M(0x7a5230), 0.5 * s, 7));
    const leaf = H.M([0x3f8f3a, 0x4fa548, 0x5fb84a][Math.floor(H.R() * 3)], { roughness: .9 });
    for (const [x, y, z, r] of [[0, 1.5, 0, 0.7], [0.35, 1.25, 0.15, 0.45], [-0.3, 1.3, -0.15, 0.5], [0.05, 1.95, 0, 0.45]]) { const m = new H.THREE.Mesh(new H.THREE.IcosahedronGeometry(r * s, 1), leaf); m.position.set(x * s, y * s, z * s); m.castShadow = true; g.add(m); }
  },
  flowers(g, L, n, H) {
    g.add(H.box(1.5, 0.18, 1.5, H.M(0x8a5a2b), 0, 0.09, 0)); g.add(H.box(1.38, 0.06, 1.38, H.M(0x5a3a1c), 0, 0.2, 0));
    const cols = [0xff7aa8, 0xffd75e, 0xb57bff, 0xff9a5a, 0xffffff, 0x7ad9ff], base = Math.floor(H.R() * 6);
    for (let k = 0; k < 16; k++) { const x = -0.5 + (k % 4) * 0.33, z = -0.5 + Math.floor(k / 4) * 0.33; const st = H.cyl(0.015, 0.015, 0.3, H.M(0x3f8f3a), 0.36, 4); st.position.x = x; st.position.z = z; g.add(st); const f = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.08, 8, 6), H.M(cols[(base + (k % 3)) % 6])); f.position.set(x, 0.52, z); g.add(f); }
  },
  lamp(g, L, n, H) {
    g.add(H.cyl(0.12, 0.16, 0.2, H.M(0x333344), 0.1, 8), H.cyl(0.05, 0.07, 2.6, H.M(0x333344), 1.3, 8));
    g.add(H.box(0.6, 0.05, 0.05, H.M(0x333344), 0, 2.55, 0));
    for (const s of [-1, 1]) { bulb(H, g, s * 0.3, 2.42, 0, 0xfff1b0, 0.14); }
    const glow = new H.THREE.Mesh(new H.THREE.CircleGeometry(1.6, 20), new H.THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; g.add(glow); g.userData.pool = glow;
  },
  bench(g, L, n, H) {
    const wood = H.M(0xb07a4a), iron = H.M(0x444455);
    g.add(H.box(1.5, 0.08, 0.45, wood, 0, 0.45, 0), H.box(1.5, 0.4, 0.07, wood, 0, 0.75, -0.22));
    for (const sx of [-0.65, 0.65]) g.add(H.box(0.07, 0.45, 0.4, iron, sx, 0.22, 0));
    g.userData.seat = { x: 0, z: 0.05, y: 0.32, face: 0 };
  },
  hedge(g, L, n, H) {
    const m = H.M(0x3f8f3a, { roughness: .95 });
    g.add(H.box(1.8, 0.75, 0.6, m, 0, 0.38, 0));
    for (let i = 0; i < 4; i++) { const b = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.3, 8, 6), m); b.position.set(-0.68 + i * 0.45, 0.72, 0); g.add(b); }
  },
  balloons(g, L, n, H) {
    const cart = new H.THREE.Group(); cart.add(H.box(0.9, 0.5, 0.6, H.M(0xffffff), 0, 0.5, 0), H.box(0.95, 0.08, 0.65, H.M(0xff5d8f), 0, 0.78, 0));
    for (const s of [-1, 1]) { const wl = H.cyl(0.2, 0.2, 0.06, H.M(0x333333), 0.2, 14); wl.rotation.x = Math.PI / 2; wl.position.set(s * 0.3, 0.2, 0.32); cart.add(wl); }
    g.add(cart);
    const cols = [0xff3b3b, 0xffd75e, 0x5cc8ff, 0x5fe39a, 0xb57bff, 0xff9a5a, 0xff7aa8], bs = [];
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, b = new H.THREE.Group(); b.position.set(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.2); const str = H.box(0.01, 1.3, 0.01, H.M(0xffffff), 0, 1.45, 0); const bal = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.2, 12, 10), H.M(cols[i], { roughness: .3 })); bal.scale.y = 1.2; bal.position.y = 2.2 + (i % 3) * 0.15; b.add(str, bal); g.add(b); bs.push(b); }
    g.userData.ticks.push(t => bs.forEach((b, i) => { b.rotation.z = Math.sin(t * 1.3 + i) * 0.08; b.rotation.x = Math.cos(t * 1.1 + i) * 0.06; }));
  },
  statue(g, L, n, H) {
    const st = H.M(0xd8d2c4, { roughness: .6 });
    g.add(H.box(1.2, 0.3, 1.2, st, 0, 0.15, 0), H.box(0.9, 0.7, 0.9, st, 0, 0.65, 0), H.box(1.05, 0.12, 1.05, st, 0, 1.05, 0));
    g.userData.statueAt = 1.11;   // valley.js puts a golden copy of your pet up here
  },
  fountain(g, L, n, H) {
    const stone = H.M(0xd8d2c4), water = H.M(0x5cc8ff, { roughness: .1, transparent: true, opacity: .85 });
    g.add(H.cyl(0.85, 0.9, 0.4, stone, 0.2, 24), H.cyl(0.75, 0.75, 0.05, water, 0.38, 24), H.cyl(0.12, 0.16, 1.0, stone, 0.7, 10), H.cyl(0.42, 0.2, 0.15, stone, 1.2, 16));
    const drops = []; for (let i = 0; i < 8; i++) { const d = new H.THREE.Mesh(new H.THREE.SphereGeometry(0.05, 6, 4), H.M(0xbfeaff, { transparent: true, opacity: .9 })); g.add(d); drops.push(d); }
    g.userData.ticks.push(t => drops.forEach((d, i) => { const k = (t * 0.9 + i / 8) % 1, a = i / 8 * Math.PI * 2; d.position.set(Math.cos(a) * k * 0.55, 1.35 + k * 0.5 - k * k * 1.1, Math.sin(a) * k * 0.55); }));
  },
};
