// Map themes for Pet Siege: ground, path, scenery, the burrow pests come from, the den they
// attack, sky and light, and anything that moves on its own (snow, waves). Looks only.
import * as THREE from 'three';

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, ...o });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
function checker(w, h, a, b, extra) {
  const c = document.createElement('canvas'); c.width = w * 32; c.height = h * 32;
  const x = c.getContext('2d');
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(i * 32, j * 32, 32, 32); }
  if (extra) extra(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t;
}

// ---------- shared pieces ----------
function pine(rnd, snow) {
  const g = new THREE.Group(), s = 0.7 + rnd() * 0.9;
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.6), M(0x6b4a2f), 0, -0.1, 0));
  const leaf = M([0x2f7d46, 0x3b8f4f, 0x5aa35a, 0x2a6b3c][Math.floor(rnd() * 4)], { flatShading: true });
  g.add(mesh(new THREE.ConeGeometry(0.7, 1.6, 7), leaf, 0, 0.9, 0));
  if (snow) { g.add(mesh(new THREE.ConeGeometry(0.42, 0.7, 7), M(0xffffff, { flatShading: true }), 0, 1.4, 0)); g.add(mesh(new THREE.ConeGeometry(0.72, 0.35, 7, 1, true), M(0xf4f9ff, { flatShading: true, side: THREE.DoubleSide }), 0, 0.3, 0)); }
  g.scale.setScalar(s); return g;
}
function house(wallC, roofC, doorC = 0x4a2c1d) {
  const den = new THREE.Group();
  den.add(mesh(new THREE.BoxGeometry(1.4, 0.9, 1.2), M(wallC), 0, 0.45, 0));
  const roof = mesh(new THREE.ConeGeometry(1.15, 0.8, 4), M(roofC, { flatShading: true }), 0, 1.3, 0); roof.rotation.y = Math.PI / 4; den.add(roof);
  const door = mesh(new THREE.CircleGeometry(0.28, 16, 0, Math.PI), M(doorC), 0, 0.02, -0.61); door.rotation.y = Math.PI; den.add(door);
  const paw = mesh(new THREE.CircleGeometry(0.16, 16), M(0xffc93c, { emissive: 0xffa000, emissiveIntensity: .4 }), 0, 0.62, -0.61); paw.rotation.y = Math.PI; den.add(paw);
  return den;
}
function burrow(holeC, rimC) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 24), M(holeC), 0, 0.03, 0));
  const rim = mesh(new THREE.TorusGeometry(0.6, 0.16, 8, 24), M(rimC, { flatShading: true }), 0, 0.08, 0); rim.rotation.x = Math.PI / 2; g.add(rim);
  return g;
}

// A soft round glow (sprites: halos, wisps, mist, the sun).
let _glow = null;
function glowTex() {
  return _glow ||= canvasTex(64, (x, n) => { const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); });
}
// A top-to-bottom gradient sky behind everything (the board's scene background).
function skyGradient(board, [top, mid, bottom]) {
  const t = canvasTex(4, () => { }), c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, top); g.addColorStop(.55, mid); g.addColorStop(1, bottom);
  x.fillStyle = g; x.fillRect(0, 0, 4, 256); t.image = c; t.needsUpdate = true;
  if (board.parent) board.parent.background = t;
}

// ---------- themes ----------
export const THEMES = {
  meadow: {
    sky: 0x1a1438, fogNear: 30, fogFar: 60, hemi: [0xcfe8ff, 0x3a2a55, 1.4], sun: [0xffffff, 2.2],
    ground: (w, h) => checker(w, h, '#4f9b4a', '#58a852'), side: 0x6b4a2f, outer: 0x2d4a33,
    path: () => { const a = M(0xd9b97a), b = M(0xb8955c); return (cx, cz) => (cx + cz) % 2 ? a : b; },
    decor: rnd => pine(rnd, false), decorCount: 70,
    water: [0x2f8fcf, 0x9fdcf8],
    waterDecor: rnd => {   // lily pad, sometimes with a flower
      const g = new THREE.Group(), pad = new THREE.Mesh(new THREE.CircleGeometry(0.16 + rnd() * 0.08, 16, 0.4, Math.PI * 2 - 0.4), M(0x3fa34d, { side: THREE.DoubleSide }));
      pad.rotation.x = -Math.PI / 2; g.add(pad);
      if (rnd() < .5) g.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), M(0xff9ad0), 0, 0.03, 0));
      return g;
    },
    burrow: () => burrow(0x1b0f22, 0x5a3b2a),
    den: () => house(0xffe1b0, 0xff6b7a),
  },

  // Candy: pink frosting ground, candy-cane path, lollipops and gumdrops, a gingerbread house.
  candy: {
    sky: 0x2a1438, fogNear: 30, fogFar: 62, hemi: [0xffe0f2, 0x6a3a7a, 1.55], sun: [0xfff2f8, 2.1],
    ground: (w, h) => checker(w, h, '#ffc3de', '#ffd4e8', (x, W, H) => {
      // sprinkles
      const cols = ['#ff4d6d', '#4dc3ff', '#ffe14a', '#5fe39a', '#b57bff', '#ffffff'];
      let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < W * H * 2; i++) { x.save(); x.translate(r() * W * 32, r() * H * 32); x.rotate(r() * 3.14); x.fillStyle = cols[i % cols.length]; x.fillRect(-4, -1.2, 8, 2.4); x.restore(); }
    }),
    side: 0x6b3a22, outer: 0x9fe8cf,
    path: () => {
      const tex = canvasTex(64, (x, n) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, n, n); x.fillStyle = '#ff3d62'; for (let i = -n; i < n * 2; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 8, 0); x.lineTo(i + 8 - n, n); x.lineTo(i - n, n); x.fill(); } });
      const m = [M(0xffffff, { map: tex, roughness: .35 }), 0, M(0xffffff, { map: tex, roughness: .35 })];
      const cane = new THREE.MeshStandardMaterial({ map: tex, roughness: .35 });
      return () => cane;
    },
    decorCount: 60,
    decor: (rnd, i) => {
      const k = i % 4, g = new THREE.Group();
      if (k === 0) {        // lollipop
        const sw = canvasTex(128, (x, n) => { const cs = ['#ff4d6d', '#ffffff', '#ffb02e', '#4dc3ff', '#b57bff']; for (let r = n / 2; r > 0; r -= 9) { x.fillStyle = cs[(r / 9 | 0) % cs.length]; x.beginPath(); x.arc(n / 2, n / 2, r, 0, 7); x.fill(); } });
        g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8), M(0xffffff), 0, 0.9, 0));
        const pop = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 32), [M(0xff4d6d), M(0xffffff, { map: sw, roughness: .25 }), M(0xffffff, { map: sw, roughness: .25 })], 0, 2, 0);
        pop.rotation.x = Math.PI / 2; g.add(pop); g.rotation.y = rnd() * 6;
      } else if (k === 1) { // gumdrop
        const c = [0xff4d6d, 0x5fe39a, 0xffe14a, 0x4dc3ff, 0xb57bff][Math.floor(rnd() * 5)];
        const d = mesh(new THREE.SphereGeometry(0.5, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), M(c, { roughness: .2, transparent: true, opacity: .92 }), 0, 0, 0);
        d.scale.set(1, 1.3, 1); g.add(d);
      } else if (k === 2) { // candy cane
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.4, 0), new THREE.Vector3(0, 1.85, 0), new THREE.Vector3(0.3, 2.05, 0), new THREE.Vector3(0.55, 1.85, 0), new THREE.Vector3(0.58, 1.6, 0)]);
        const st = canvasTex(64, (x, n) => { x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.fillStyle = '#ff3d62'; for (let i = 0; i < n; i += 16) x.fillRect(0, i, n, 8); });
        st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(1, 10);
        g.add(mesh(new THREE.TubeGeometry(curve, 40, 0.09, 10), M(0xffffff, { map: st, roughness: .3 })));
        g.rotation.y = rnd() * 6;
      } else {              // cupcake
        g.add(mesh(new THREE.CylinderGeometry(0.5, 0.38, 0.55, 16), M(0xffb35c), 0, 0.27, 0));
        g.add(mesh(new THREE.SphereGeometry(0.55, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(0xffd1e8, { roughness: .6 }), 0, 0.52, 0));
        g.add(mesh(new THREE.SphereGeometry(0.13, 12, 10), M(0xff2a4a, { roughness: .2 }), 0, 1.12, 0));
      }
      g.scale.multiplyScalar(0.8 + rnd() * 0.7); return g;
    },
    burrow: () => burrow(0x2a120a, 0x6b3a22),
    den: () => {
      const den = house(0xb5713a, 0xff8fc7, 0x5a2c12);
      const trim = mesh(new THREE.TorusGeometry(0.82, 0.07, 8, 4), M(0xffffff), 0, 0.92, 0); trim.rotation.set(Math.PI / 2, 0, Math.PI / 4); den.add(trim);
      [[-0.45, 0.55], [0.45, 0.55]].forEach(([x, y]) => { const win = mesh(new THREE.PlaneGeometry(0.22, 0.22), M(0xfff1a8, { emissive: 0xffcc33, emissiveIntensity: .7 }), x, y, -0.61); win.rotation.y = Math.PI; den.add(win); });
      den.add(mesh(new THREE.SphereGeometry(0.16, 14, 10), M(0x5fe39a, { roughness: .2 }), 0, 1.75, 0));
      den.scale.setScalar(1.15); return den;
    },
    ambient: (board, w, h) => {
      // Slowly spinning lollipops are added as decor; here: floating sugar sparkles.
      const n = 90, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos[i * 3] = Math.random() * (w + 10) - 5; pos[i * 3 + 1] = Math.random() * 4; pos[i * 3 + 2] = Math.random() * (h + 10) - 5; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff0fa, size: 0.09, transparent: true, opacity: .8 }));
      board.add(pts);
      return (dt, t) => { for (let i = 0; i < n; i++) { pos[i * 3 + 1] += dt * 0.25; if (pos[i * 3 + 1] > 4) pos[i * 3 + 1] = 0; } geo.attributes.position.needsUpdate = true; pts.material.opacity = .6 + .3 * Math.sin(t * 2); };
    },
  },

  // Frost: snow ground, glassy ice path, snowy pines and ice crystals, an igloo, falling snow.
  frost: {
    sky: 0x0f1a33, fogNear: 26, fogFar: 56, hemi: [0xe2f3ff, 0x3a4a78, 1.55], sun: [0xeaf4ff, 2.0],
    ground: (w, h) => checker(w, h, '#eef5ff', '#e0ebfa'), side: 0x8fb0d6, outer: 0xd3e5f6,
    water: [0x1f5f92, 0x8fd0f5],
    waterDecor: rnd => { const f = mesh(new THREE.CylinderGeometry(0.12 + rnd() * 0.12, 0.14 + rnd() * 0.12, 0.05, 5 + (rnd() * 3 | 0)), M(0xf4faff, { flatShading: true })); f.rotation.y = rnd() * 6; return f; },
    path: () => { const a = M(0x4fa6dc, { roughness: .06, metalness: .2, emissive: 0x0f4a78, emissiveIntensity: .35 }), b = M(0x66b8e6, { roughness: .06, metalness: .2, emissive: 0x0f4a78, emissiveIntensity: .35 }); return (cx, cz) => (cx + cz) % 2 ? a : b; },
    decorCount: 70,
    decor: (rnd, i) => {
      if (i % 5 === 0) {     // ice crystal cluster
        const g = new THREE.Group(), mat = M(0x8fe6ff, { transparent: true, opacity: .75, roughness: .05, emissive: 0x2aa8d8, emissiveIntensity: .45, flatShading: true });
        for (let k = 0; k < 3; k++) { const c = mesh(new THREE.OctahedronGeometry(0.35), mat, (rnd() - .5) * .6, 0.5, (rnd() - .5) * .6); c.scale.set(0.6, 1.8 + rnd(), 0.6); c.rotation.z = (rnd() - .5) * .6; g.add(c); }
        g.userData.spin = 0.3; return g;
      }
      if (i % 9 === 1) {     // snowman
        const g = new THREE.Group(), sn = M(0xffffff, { roughness: .9 });
        g.add(mesh(new THREE.SphereGeometry(0.45, 16, 12), sn, 0, 0.4, 0), mesh(new THREE.SphereGeometry(0.32, 16, 12), sn, 0, 1, 0), mesh(new THREE.SphereGeometry(0.22, 16, 12), sn, 0, 1.45, 0));
        const nose = mesh(new THREE.ConeGeometry(0.05, 0.25, 8), M(0xff8a2a), 0, 1.45, 0.3); nose.rotation.x = Math.PI / 2; g.add(nose);
        g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 12), M(0x222233), 0, 1.7, 0));
        g.rotation.y = rnd() * 6; return g;
      }
      return pine(rnd, true);
    },
    burrow: () => burrow(0x0c2238, 0xcfe6f7),
    den: () => {
      const g = new THREE.Group(), ice = M(0xf2f8ff, { roughness: .6 });
      g.add(mesh(new THREE.SphereGeometry(0.9, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), ice));
      const tun = mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.7, 16, 1, false, 0, Math.PI), ice, 0, 0, -0.85); tun.rotation.set(Math.PI / 2, 0, Math.PI / 2); g.add(tun);
      const door = mesh(new THREE.CircleGeometry(0.3, 16, 0, Math.PI), M(0x1d2a44), 0, 0.01, -1.2); door.rotation.y = Math.PI; g.add(door);
      for (let r = 0; r < 3; r++) { const ring = mesh(new THREE.TorusGeometry(0.9 * Math.cos(r * 0.45), 0.015, 6, 40), M(0xbfd6ee), 0, 0.9 * Math.sin(r * 0.45), 0); ring.rotation.x = Math.PI / 2; g.add(ring); }
      g.scale.setScalar(1.1); return g;
    },
    ambient: (board, w, h) => {
      const n = 500, pos = new Float32Array(n * 3), spd = new Float32Array(n);
      for (let i = 0; i < n; i++) { pos[i * 3] = Math.random() * (w + 16) - 8; pos[i * 3 + 1] = Math.random() * 9; pos[i * 3 + 2] = Math.random() * (h + 16) - 8; spd[i] = 0.5 + Math.random() * 0.6; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      board.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.08, transparent: true, opacity: .9, depthWrite: false })));
      return (dt, t) => {
        for (let i = 0; i < n; i++) { pos[i * 3 + 1] -= spd[i] * dt; pos[i * 3] += Math.sin(t + i) * 0.15 * dt; if (pos[i * 3 + 1] < 0) pos[i * 3 + 1] = 9; }
        geo.attributes.position.needsUpdate = true;
      };
    },
  },

  // Volcano: basalt ground with glowing cracks, obsidian path with hot edges, lava you can't build
  // on, a smoking volcano behind, embers in the air, and a stone fortress to defend.
  volcano: {
    sky: 0x24100d, fogNear: 30, fogFar: 64, hemi: [0xffc4a0, 0x3a1410, 1.6], sun: [0xffd8b0, 2.2],
    ground: (w, h) => checker(w, h, '#4a4245', '#544a4d', (x, W, H) => {
      let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      x.lineCap = 'round';
      for (let i = 0; i < W * H / 3; i++) {
        let px = r() * W * 32, py = r() * H * 32;
        x.strokeStyle = `rgba(255,${90 + r() * 80 | 0},20,${0.35 + r() * 0.4})`; x.lineWidth = 1 + r() * 1.5;
        x.beginPath(); x.moveTo(px, py);
        for (let k = 0; k < 4; k++) { px += (r() - .5) * 22; py += (r() - .5) * 22; x.lineTo(px, py); }
        x.stroke();
      }
    }),
    side: 0x2a2224, outer: 0x1d1819,
    path: () => {
      const tex = canvasTex(64, (x, n) => { x.fillStyle = '#231c1f'; x.fillRect(0, 0, n, n); x.strokeStyle = '#ff7a1a'; x.lineWidth = 3; x.strokeRect(2, 2, n - 4, n - 4); x.strokeStyle = 'rgba(255,170,60,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(8, 40); x.lineTo(26, 30); x.lineTo(40, 44); x.stroke(); });
      const m = M(0xffffff, { map: tex, emissiveMap: tex, emissive: 0xff6a00, emissiveIntensity: .55, roughness: .3, metalness: .2 });
      return () => m;
    },
    lava: () => {
      const tex = canvasTex(128, (x, n) => {
        const g = x.createLinearGradient(0, 0, n, n); g.addColorStop(0, '#ff4a00'); g.addColorStop(.5, '#ffb01e'); g.addColorStop(1, '#ff3a00');
        x.fillStyle = g; x.fillRect(0, 0, n, n);
        let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(${r() < .5 ? '120,20,0' : '255,240,140'},${.25 + r() * .35})`; x.beginPath(); x.arc(r() * n, r() * n, 3 + r() * 10, 0, 7); x.fill(); }
      }, 1);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      return new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xff5a00, emissiveIntensity: 1.3, roughness: .6 });
    },
    decorCount: 55,
    decor: (rnd, i) => {
      const k = i % 4, g = new THREE.Group();
      if (k === 0) {         // obsidian spikes
        const ob = M(0x15101a, { roughness: .1, metalness: .4, flatShading: true });
        for (let j = 0; j < 3; j++) { const c = mesh(new THREE.ConeGeometry(0.22 + rnd() * .15, 1 + rnd() * 1.2, 5), ob, (rnd() - .5) * .8, 0.5, (rnd() - .5) * .8); c.rotation.z = (rnd() - .5) * .5; g.add(c); }
      } else if (k === 1) {  // charred tree
        const wood = M(0x1e1614, { roughness: 1 });
        g.add(mesh(new THREE.CylinderGeometry(0.06, 0.13, 1.6, 6), wood, 0, 0.8, 0));
        for (let j = 0; j < 3; j++) { const b = mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.7, 5), wood, 0, 1 + j * .2, 0); b.rotation.z = (j % 2 ? 1 : -1) * (0.7 + rnd() * .4); b.rotation.y = rnd() * 6; b.translateY(0.3); g.add(b); }
      } else if (k === 2) {  // lava vent
        g.add(mesh(new THREE.ConeGeometry(0.5, 0.5, 9, 1, true), M(0x2b2224, { flatShading: true, side: THREE.DoubleSide }), 0, 0.25, 0));
        g.add(mesh(new THREE.CircleGeometry(0.17, 12), M(0xff7a1a, { emissive: 0xff5a00, emissiveIntensity: 2 }), 0, 0.42, 0));
        g.children[1].rotation.x = -Math.PI / 2;
      } else {               // boulders
        for (let j = 0; j < 2; j++) g.add(mesh(new THREE.DodecahedronGeometry(0.3 + rnd() * .3), M(0x3a3034, { flatShading: true }), (rnd() - .5) * .8, 0.2, (rnd() - .5) * .8));
      }
      g.scale.multiplyScalar(0.8 + rnd() * 0.6); return g;
    },
    burrow: () => {
      const g = burrow(0xff5a00, 0x2b2224);
      g.children[0].material.emissive = new THREE.Color(0xff4a00); g.children[0].material.emissiveIntensity = 1.4;
      return g;
    },
    den: () => {
      const g = new THREE.Group(), stone = M(0x6e6a70, { flatShading: true, roughness: .9 }), dark = M(0x4a464d, { flatShading: true });
      g.add(mesh(new THREE.BoxGeometry(1.5, 0.9, 1.3), stone, 0, 0.45, 0));
      for (const [x, z] of [[-.75, -.65], [.75, -.65], [-.75, .65], [.75, .65]]) {
        g.add(mesh(new THREE.CylinderGeometry(0.24, 0.27, 1.35, 8), dark, x, 0.67, z));
        for (let c = 0; c < 4; c++) g.add(mesh(new THREE.BoxGeometry(0.1, 0.14, 0.1), dark, x + Math.cos(c * 1.57) * .19, 1.41, z + Math.sin(c * 1.57) * .19));
      }
      const gate = mesh(new THREE.CircleGeometry(0.3, 16, 0, Math.PI), M(0x241b18), 0, 0.02, -0.66); gate.rotation.y = Math.PI; g.add(gate);
      const banner = mesh(new THREE.PlaneGeometry(0.4, 0.5), M(0xffc93c, { side: THREE.DoubleSide, emissive: 0x7a4a00, emissiveIntensity: .3 }), 0, 0.95, -0.67); banner.rotation.y = Math.PI; g.add(banner);
      for (const s2 of [-1, 1]) {
        g.add(mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.3, 8), dark, s2 * 1.05, 0.15, -0.8));
        const fire = mesh(new THREE.ConeGeometry(0.12, 0.35, 8), M(0xffa020, { emissive: 0xff5a00, emissiveIntensity: 2 }), s2 * 1.05, 0.45, -0.8); fire.userData.flicker = 1; g.add(fire);
      }
      g.scale.setScalar(1.1); return g;
    },
    ambient: (board, w, h, T) => {
      // A big volcano behind the board, with a glowing crater and smoke.
      const vol = new THREE.Group();
      vol.add(mesh(new THREE.CylinderGeometry(2.2, 9, 7, 14, 1, true), M(0x2e2528, { flatShading: true, side: THREE.DoubleSide }), 0, 3.5, 0));
      vol.add(mesh(new THREE.CircleGeometry(2.2, 14), M(0xff6a10, { emissive: 0xff4a00, emissiveIntensity: 2 }), 0, 6.6, 0));
      vol.children[1].rotation.x = -Math.PI / 2;
      for (let i = 0; i < 6; i++) { const flow = mesh(new THREE.BoxGeometry(0.35, 6.5, 0.1), M(0xff5a00, { emissive: 0xff4a00, emissiveIntensity: 1.4 }), Math.cos(i) * 5, 3.2, Math.sin(i) * 5); flow.lookAt(0, 3.2, 0); flow.rotateX(-0.95); if (Math.sin(i) < 0.2) vol.add(flow); }
      vol.position.set(w / 2 + 2, -0.4, -13); board.add(vol);
      const glow = new THREE.PointLight(0xff5a1a, 60, 30, 1.6); glow.position.set(w / 2 + 2, 8, -13); board.add(glow);
      const crater = new THREE.PointLight(0xff6a1a, 6, 8, 1.5); crater.position.set(12.5, 1.2, 4.5); board.add(crater);
      // Embers and smoke.
      const n = 260, pos = new Float32Array(n * 3), v = new Float32Array(n);
      const reset = i => { pos[i * 3] = Math.random() * (w + 8) - 4; pos[i * 3 + 1] = Math.random() * 0.5; pos[i * 3 + 2] = Math.random() * (h + 8) - 4; v[i] = 0.4 + Math.random() * 0.9; };
      for (let i = 0; i < n; i++) { reset(i); pos[i * 3 + 1] = Math.random() * 6; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      board.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff8a2a, size: 0.09, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending })));
      const smoke = [], smM = new THREE.MeshBasicMaterial({ color: 0x3a3236, transparent: true, opacity: .35, depthWrite: false });
      for (let i = 0; i < 14; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), smM.clone()); p.userData.t = i / 14; board.add(p); smoke.push(p); }
      const fires = []; board.traverse(o => { if (o.userData.flicker) fires.push(o); });
      return (dt, t) => {
        for (let i = 0; i < n; i++) { pos[i * 3 + 1] += v[i] * dt; pos[i * 3] += Math.sin(t * 2 + i) * 0.2 * dt; if (pos[i * 3 + 1] > 6) reset(i); }
        geo.attributes.position.needsUpdate = true;
        for (const p of smoke) { p.userData.t = (p.userData.t + dt * 0.05) % 1; const k = p.userData.t; p.position.set(w / 2 + 2 + Math.sin(k * 9) * 1.5 + k * 4, 6.5 + k * 10, -13 + k * 2); p.scale.setScalar(1 + k * 3.5); p.material.opacity = .4 * (1 - k); }
        if (T._lava) { T._lava.map.offset.set(t * 0.03, t * 0.05); T._lava.emissiveIntensity = 1.15 + Math.sin(t * 2.3) * 0.25; }
        glow.intensity = 55 + Math.sin(t * 3) * 10; crater.intensity = 6 + Math.sin(t * 5) * 1.5;
        for (const f of fires) f.scale.set(1, 0.85 + Math.sin(t * 14 + f.position.x * 5) * 0.2, 1);
      };
    },
  },

  // Tides: a sand island in the sea, boardwalk paths, palms and umbrellas, a tiki hut, moving waves.
  tides: {
    sky: 0x6cc7ee, fogNear: 34, fogFar: 70, hemi: [0xffffff, 0x2a7fa0, 1.6], sun: [0xfff0d0, 2.5],
    ground: (w, h) => checker(w, h, '#f3dfa2', '#ead28f'), side: 0xd2b273, outer: null,
    water: [0x1bb6c9, 0xb8f6ff],
    waterDecor: rnd => { const st = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 5), M(rnd() < .5 ? 0xff8a5a : 0xffd24a, { flatShading: true })); st.rotation.y = rnd() * 6; return st; },
    path: () => {
      const tex = canvasTex(64, (x, n) => { x.fillStyle = '#a8743f'; x.fillRect(0, 0, n, n); x.fillStyle = '#8d5f31'; for (let i = 0; i < n; i += 16) x.fillRect(0, i, n, 2); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(10, 0, 2, n); x.fillRect(48, 0, 2, n); });
      const m = M(0xffffff, { map: tex, roughness: .8 });
      return () => m;
    },
    decorCount: 46, decorMaxR: 5.5,
    decor: (rnd, i) => {
      const k = i % 5, g = new THREE.Group();
      if (k <= 2) {          // palm tree with a curved trunk
        const lean = (rnd() - .5) * 0.8, pts = [];
        for (let s = 0; s <= 6; s++) pts.push(new THREE.Vector3(lean * s * s * 0.03, s * 0.42, 0));
        g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.11, 8), M(0x9a6b3e, { roughness: .9 })));
        const top = pts[6], leafM = M(0x2fa84f, { side: THREE.DoubleSide, flatShading: true });
        for (let l = 0; l < 7; l++) {
          const leaf = mesh(new THREE.ConeGeometry(0.22, 1.5, 4, 1), leafM, top.x, top.y, top.z);
          leaf.rotation.set(0, (l / 7) * Math.PI * 2, 1.15 + rnd() * 0.3); leaf.translateY(0.6); g.add(leaf);
        }
        for (let c = 0; c < 3; c++) g.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), M(0x6b4a2f), top.x + Math.cos(c * 2) * .14, top.y - .12, Math.sin(c * 2) * .14));
        g.rotation.y = rnd() * 6;
      } else if (k === 3) {  // beach umbrella
        const c = [0xff6b7a, 0x4dc3ff, 0xffc93c][Math.floor(rnd() * 3)];
        g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6), M(0xffffff), 0, 0.8, 0));
        g.add(mesh(new THREE.ConeGeometry(0.9, 0.4, 10, 1, true), M(c, { side: THREE.DoubleSide, flatShading: true }), 0, 1.65, 0));
        g.rotation.z = (rnd() - .5) * .3;
      } else {               // rock pile
        for (let r = 0; r < 3; r++) g.add(mesh(new THREE.DodecahedronGeometry(0.25 + rnd() * .2), M(0x8a8f99, { flatShading: true }), (rnd() - .5) * .7, 0.1, (rnd() - .5) * .7));
      }
      return g;
    },
    burrow: () => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 24), M(0x1d8fb8, { roughness: .1, emissive: 0x0a4a66, emissiveIntensity: .3 }), 0, 0.03, 0));
      for (let r = 0; r < 8; r++) g.add(mesh(new THREE.DodecahedronGeometry(0.17), M(0x8a8f99, { flatShading: true }), Math.cos(r / 8 * 6.28) * .66, 0.08, Math.sin(r / 8 * 6.28) * .66));
      return g;
    },
    den: () => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.9, 10), M(0xc9955a, { flatShading: true }), 0, 0.45, 0));
      g.add(mesh(new THREE.ConeGeometry(1.25, 1, 10), M(0xe2b45f, { flatShading: true }), 0, 1.35, 0));
      const door = mesh(new THREE.CircleGeometry(0.28, 16, 0, Math.PI), M(0x4a2c1d), 0, 0.02, -0.8); door.rotation.y = Math.PI; g.add(door);
      for (const s of [-1, 1]) {
        g.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.2), M(0x6b4a2f), s * 0.95, 0.6, -0.7));
        g.add(mesh(new THREE.ConeGeometry(0.1, 0.25, 8), M(0xffa020, { emissive: 0xff6a00, emissiveIntensity: 1.2 }), s * 0.95, 1.3, -0.7));
      }
      return g;
    },
    // The island floats in an animated sea.
    ambient: (board, w, h) => {
      const sea = new THREE.PlaneGeometry(120, 120, 60, 60);
      const seaM = new THREE.Mesh(sea, M(0x1fa6d1, { roughness: .25, metalness: .1, flatShading: true }));
      seaM.rotation.x = -Math.PI / 2; seaM.position.set(w / 2, -0.55, h / 2); board.add(seaM);
      const beach = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.08, 0.5, 48), M(0xe8cf8c));
      beach.scale.set(w * 0.5 + 5, 1, h * 0.5 + 5); beach.position.set(w / 2, -0.47, h / 2); beach.receiveShadow = true; board.add(beach);
      const shallow = new THREE.Mesh(new THREE.RingGeometry(1, 1.12, 64), new THREE.MeshBasicMaterial({ color: 0x9ff0ff, transparent: true, opacity: .55, side: THREE.DoubleSide }));
      shallow.rotation.x = -Math.PI / 2; shallow.scale.set(w * 0.5 + 5.2, h * 0.5 + 5.2, 1); shallow.position.set(w / 2, -0.2, h / 2); board.add(shallow);
      const p = sea.attributes.position, base = p.array.slice();
      return (dt, t) => {
        for (let i = 0; i < p.count; i++) { const x = base[i * 3], y = base[i * 3 + 1]; p.array[i * 3 + 2] = Math.sin(x * 0.35 + t * 1.3) * 0.12 + Math.cos(y * 0.3 + t) * 0.1; }
        p.needsUpdate = true; sea.computeVertexNormals();
        shallow.material.opacity = .4 + .2 * Math.sin(t * 1.5);
      };
    },
  },
  // Haunted: a moonlit graveyard. Mossy ground with dead leaves, a cobblestone lane, a murky bog, gravestones,
  // twisted trees, jack-o'-lanterns, lantern posts and iron fences; a crypt the pests climb out of and a crooked
  // manor to defend. A big moon, drifting ground fog, wisps and bats.
  haunted: {
    sky: 0x1c1033, fogNear: 30, fogFar: 62, hemi: [0xc9bcff, 0x3d2c5c, 2.1], sun: [0xdde4ff, 2.4],
    ground: (w, h) => checker(w, h, '#5f7655', '#6a825e', (x, W, H) => {
      let s = 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < W * H * 1.6; i++) {   // dead leaves and grass tufts
        x.save(); x.translate(r() * W * 32, r() * H * 32); x.rotate(r() * 6.28);
        if (r() < .55) { x.fillStyle = ['#a35a2a', '#c47a2c', '#7a3f22', '#d19a3a'][i % 4]; x.beginPath(); x.ellipse(0, 0, 3.2, 1.6, 0, 0, 7); x.fill(); }
        else { x.strokeStyle = 'rgba(120,150,90,.6)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 0); x.lineTo(-2, -5); x.moveTo(0, 0); x.lineTo(2, -5); x.stroke(); }
        x.restore();
      }
    }),
    side: 0x3a2e40, outer: 0x252e27,
    water: [0x24452f, 0x6fae6a],
    waterDecor: rnd => {   // bog: a lily pad or a glowing swamp bubble
      if (rnd() < .5) { const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CircleGeometry(0.15 + rnd() * .07, 14, 0.4, Math.PI * 2 - .4), M(0x4a6b34, { side: THREE.DoubleSide })); p.rotation.x = -Math.PI / 2; g.add(p); return g; }
      const b = mesh(new THREE.SphereGeometry(0.05 + rnd() * .04, 10, 8), M(0xa8ff7a, { emissive: 0x6aff4a, emissiveIntensity: 1.2, transparent: true, opacity: .8 })); b.userData.bob = 1; return b;
    },
    path: () => {   // cobblestones with moss in the cracks
      const mk = seed => canvasTex(64, (x, n) => {
        x.fillStyle = '#2f3a2c'; x.fillRect(0, 0, n, n);
        let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        for (let row = 0; row < 4; row++) for (let col = -1; col < 4; col++) {
          const ox = col * 18 + (row % 2) * 9 + r() * 3, oy = row * 16 + r() * 2, v = 120 + r() * 40 | 0;
          x.fillStyle = `rgb(${v},${v - 4},${v + 8})`; x.beginPath(); if (x.roundRect) x.roundRect(ox + 1, oy + 1, 15 + r() * 2, 13, 5); else x.rect(ox + 1, oy + 1, 15, 13); x.fill();
          x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(ox + 3, oy + 2, 8, 2);
        }
      });
      const a = M(0xffffff, { map: mk(3), roughness: .95 }), b = M(0xffffff, { map: mk(9), roughness: .95 });
      return (cx, cz) => (cx + cz) % 2 ? a : b;
    },
    decorCount: 64,
    decor: (rnd, i) => {
      const k = i % 6, g = new THREE.Group(), stone = M(0x8a8796, { flatShading: true, roughness: .9 });
      if (k === 0 || k === 3) {            // gravestone: rounded slab or a cross, leaning a little, with a mound of earth
        if (rnd() < .65) {
          const sh = new THREE.Shape(); sh.moveTo(-0.32, 0); sh.lineTo(0.32, 0); sh.lineTo(0.32, 0.6); sh.absarc(0, 0.6, 0.32, 0, Math.PI, false); sh.lineTo(-0.32, 0);
          const slab = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 10 }), stone);
          slab.position.z = -0.07; g.add(slab);
          const rip = canvasTex(64, (x, n) => { x.clearRect(0, 0, n, n); x.fillStyle = 'rgba(40,36,52,.85)'; x.font = 'bold 20px serif'; x.textAlign = 'center'; x.fillText('RIP', n / 2, 30); x.fillRect(16, 40, 32, 3); x.fillRect(20, 48, 24, 3); });
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshStandardMaterial({ map: rip, transparent: true })); pl.position.set(0, 0.6, 0.11); g.add(pl);
        } else {
          g.add(mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), stone, 0, 0.5, 0));
          g.add(mesh(new THREE.BoxGeometry(0.56, 0.14, 0.14), stone, 0, 0.7, 0));
        }
        const mound = mesh(new THREE.SphereGeometry(0.45, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0x3a2c24, { flatShading: true }), 0, -0.05, 0.55); mound.scale.set(0.8, 0.35, 1.3); g.add(mound);
        g.rotation.set((rnd() - .5) * .25, rnd() * 6.28, (rnd() - .5) * .3);
      } else if (k === 1) {                // twisted dead tree
        const bark = M(0x55475e, { roughness: 1, flatShading: true });
        const branch = (from, dir, len, rad, depth) => {
          const to = from.clone().add(dir.clone().multiplyScalar(len));
          const mid = from.clone().lerp(to, .5).add(new THREE.Vector3((rnd() - .5) * .3, 0, (rnd() - .5) * .3));
          g.add(mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 6, rad, 5), bark));
          if (depth > 0) for (let b = 0; b < 2; b++) {
            const d = dir.clone().add(new THREE.Vector3((rnd() - .5) * 1.6, 0.25 + rnd() * .3, (rnd() - .5) * 1.6)).normalize();
            branch(to, d, len * (0.55 + rnd() * .2), rad * 0.6, depth - 1);
          }
        };
        branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3((rnd() - .5) * .3, 1, (rnd() - .5) * .3).normalize(), 1.3 + rnd() * .5, 0.14, 3);
      } else if (k === 2) {                // jack-o'-lantern (or two), glowing
        const n = rnd() < .4 ? 2 : 1;
        for (let p = 0; p < n; p++) {
          const pk = new THREE.Group(), r = 0.28 + rnd() * .14;
          const body = mesh(new THREE.SphereGeometry(r, 16, 12), M(0xe8731c, { roughness: .6, emissive: 0x7a2a00, emissiveIntensity: .35 })); body.scale.y = 0.78; pk.add(body);
          for (let rib = 0; rib < 5; rib++) { const rb = mesh(new THREE.TorusGeometry(r * 0.98, 0.012, 4, 24), M(0xb8520f)); rb.rotation.y = rib * Math.PI / 5; rb.scale.y = 0.78; pk.add(rb); }
          pk.add(mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.12, 6), M(0x4a6b2a), 0, r * 0.82, 0));
          const face = canvasTex(64, (x, s2) => { x.clearRect(0, 0, s2, s2); x.fillStyle = '#ffe36a'; x.beginPath(); x.moveTo(14, 26); x.lineTo(24, 14); x.lineTo(28, 28); x.fill(); x.beginPath(); x.moveTo(50, 26); x.lineTo(40, 14); x.lineTo(36, 28); x.fill(); x.beginPath(); x.moveTo(12, 38); x.lineTo(20, 44); x.lineTo(26, 40); x.lineTo(32, 46); x.lineTo(38, 40); x.lineTo(44, 44); x.lineTo(52, 38); x.lineTo(44, 52); x.lineTo(20, 52); x.fill(); });
          const f = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.5, r * 1.5), new THREE.MeshBasicMaterial({ map: face, transparent: true, depthWrite: false })); f.position.set(0, 0, r * 0.95); f.userData.flicker = 1; pk.add(f);
          pk.position.set(p * 0.55, r * 0.78, p * 0.2); pk.rotation.y = (rnd() - .5) * 1.2; g.add(pk);
        }
        g.rotation.y = rnd() * 6.28;
      } else if (k === 4) {                // lantern post with a warm glow
        const iron = M(0x1e1a24, { metalness: .5, roughness: .5 });
        g.add(mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.7, 8), iron, 0, 0.85, 0));
        g.add(mesh(new THREE.BoxGeometry(0.3, 0.04, 0.04), iron, 0.12, 1.62, 0));
        const lamp = mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), M(0xffd27a, { emissive: 0xffb02a, emissiveIntensity: 2.2, transparent: true, opacity: .95 }), 0.26, 1.45, 0); lamp.userData.flicker = 1; g.add(lamp);
        g.add(mesh(new THREE.ConeGeometry(0.15, 0.12, 4), iron, 0.26, 1.62, 0));
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb04a, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(1.1); halo.position.set(0.26, 1.45, 0); g.add(halo);
      } else {                             // iron fence with spear tips
        const iron = M(0x241f2b, { metalness: .4, roughness: .6 });
        for (let p = 0; p < 6; p++) { g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), iron, p * 0.22 - 0.55, 0.45, 0)); g.add(mesh(new THREE.ConeGeometry(0.05, 0.14, 6), iron, p * 0.22 - 0.55, 0.96, 0)); }
        for (const y of [0.25, 0.75]) g.add(mesh(new THREE.BoxGeometry(1.25, 0.04, 0.04), iron, 0, y, 0));
        g.rotation.set(0, rnd() * 6.28, (rnd() - .5) * .15);
      }
      g.scale.multiplyScalar(0.85 + rnd() * 0.5); return g;
    },
    burrow: () => {   // an open crypt: a stone frame round a black pit, the lid pushed aside
      const g = new THREE.Group(), stone = M(0x7d7a8a, { flatShading: true, roughness: .9 });
      g.add(mesh(new THREE.BoxGeometry(1.2, 0.18, 1.4), stone, 0, 0.09, 0));
      const pit = mesh(new THREE.BoxGeometry(0.8, 0.2, 1.0), M(0x07040c), 0, 0.1, 0); g.add(pit);
      const glow = mesh(new THREE.PlaneGeometry(0.78, 0.98), M(0x2a7a3a, { emissive: 0x3aff6a, emissiveIntensity: .5, transparent: true, opacity: .5 }), 0, 0.205, 0); glow.rotation.x = -Math.PI / 2; g.add(glow);
      const lid = mesh(new THREE.BoxGeometry(0.95, 0.1, 1.2), stone, 0.55, 0.32, 0.2); lid.rotation.set(0.1, 0.35, 0.55); g.add(lid);
      g.add(mesh(new THREE.BoxGeometry(0.08, 0.55, 0.08), stone, -0.45, 0.45, -0.62), mesh(new THREE.BoxGeometry(0.32, 0.08, 0.08), stone, -0.45, 0.58, -0.62));
      return g;
    },
    den: () => {      // a crooked haunted manor with glowing windows
      const g = new THREE.Group(), wall = M(0x4a3f5c, { flatShading: true, roughness: .9 }), roofM = M(0x231c2e, { flatShading: true }), trim = M(0x2c2438);
      const win = (x, y, z, c = 0xffc65a, ry = Math.PI) => { const p = mesh(new THREE.PlaneGeometry(0.16, 0.22), M(c, { emissive: c, emissiveIntensity: 1.6 }), x, y, z); p.rotation.y = ry; p.userData.flicker = 1; g.add(p); };
      g.add(mesh(new THREE.BoxGeometry(1.5, 0.85, 1.15), wall, 0, 0.42, 0));
      const up = mesh(new THREE.BoxGeometry(1.25, 0.6, 1.0), wall, -0.05, 1.15, 0.02); up.rotation.z = 0.04; g.add(up);
      const roof = mesh(new THREE.ConeGeometry(1.05, 0.9, 4), roofM, -0.05, 1.9, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(1.15, 1, 0.85); g.add(roof);
      const tower = mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.9, 8), wall, 0.72, 0.95, 0.35); tower.rotation.z = -0.06; g.add(tower);
      const spire = mesh(new THREE.ConeGeometry(0.38, 0.95, 8), roofM, 0.79, 2.35, 0.35); spire.rotation.z = -0.12; g.add(spire);
      g.add(mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), trim, -0.5, 2.0, 0.25));
      const door = mesh(new THREE.CircleGeometry(0.25, 16, 0, Math.PI), M(0x1a0f12), 0, 0.02, -0.58); door.rotation.y = Math.PI; g.add(door);
      g.add(mesh(new THREE.BoxGeometry(0.6, 0.06, 0.3), trim, 0, 0.03, -0.7));
      win(-0.45, 0.5, -0.585); win(0.45, 0.5, -0.585, 0xb57bff); win(-0.4, 1.18, -0.51); win(0.25, 1.18, -0.51, 0xb57bff); win(0.62, 1.4, 0.06, 0xffc65a, Math.PI * 1.15);
      const round = mesh(new THREE.CircleGeometry(0.09, 12), M(0xfff1a8, { emissive: 0xffd26a, emissiveIntensity: 2 }), -0.05, 1.82, -0.43); round.rotation.set(-0.45, Math.PI, 0); g.add(round);
      g.scale.setScalar(1.15); return g;
    },
    ambient: (board, w, h) => {
      skyGradient(board, ['#05030d', '#1a0e33', '#3b1f5c']);
      // The moon, with a soft halo.
      const moon = mesh(new THREE.SphereGeometry(2.4, 32, 20), new THREE.MeshBasicMaterial({ color: 0xfdf6d8 }), w / 2 - 7, 6.5, -20); moon.castShadow = false; board.add(moon);
      for (let c = 0; c < 5; c++) { const cr = mesh(new THREE.CircleGeometry(0.25 + Math.random() * .4, 14), new THREE.MeshBasicMaterial({ color: 0xe6dcb8 }), moon.position.x - 1.6 + Math.random() * 3, moon.position.y - 1.4 + Math.random() * 2.6, moon.position.z + 2.55); board.add(cr); }
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xcfc6ff, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(16); halo.position.copy(moon.position); board.add(halo);
      // Glowing bits: bubbles in the bog bob, pumpkins and windows flicker.
      const bob = [], fl = []; board.traverse(o => { if (o.userData.bob) bob.push([o, o.position.y, Math.random() * 6]); if (o.userData.flicker) fl.push([o, Math.random() * 6]); });
      // Low fog drifting across the ground.
      const fogT = glowTex(), fogs = [];
      for (let i = 0; i < 14; i++) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: fogT, color: 0xb9a8e8, transparent: true, opacity: .1, depthWrite: false }));
        f.rotation.x = -Math.PI / 2; f.position.set(Math.random() * (w + 16) - 8, 0.25 + Math.random() * .3, Math.random() * (h + 16) - 8); f.userData.v = 0.15 + Math.random() * .25; board.add(f); fogs.push(f);
      }
      // Wisps: little green-blue lights drifting over the graves.
      const n = 46, pos = new Float32Array(n * 3), ph = new Float32Array(n);
      for (let i = 0; i < n; i++) { pos[i * 3] = Math.random() * (w + 12) - 6; pos[i * 3 + 1] = 0.4 + Math.random() * 2.2; pos[i * 3 + 2] = Math.random() * (h + 12) - 6; ph[i] = Math.random() * 6; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const wisps = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex(), color: 0x8affc8, size: 0.32, transparent: true, opacity: .85, depthWrite: false, blending: THREE.AdditiveBlending }));
      board.add(wisps);
      // Bats circling high up, flapping.
      const bats = [], batM = M(0x120c18, { side: THREE.DoubleSide, flatShading: true });
      for (let i = 0; i < 9; i++) {
        const b = new THREE.Group(), wingG = new THREE.BufferGeometry();
        wingG.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.12, 0, 0, -0.12, 0.55, 0.05, 0, 0.42, 0, -0.08, 0, 0, -0.12, 0.42, 0, -0.08, 0.55, 0.05, 0]), 3)); wingG.computeVertexNormals();
        const L = new THREE.Mesh(wingG, batM), R = new THREE.Mesh(wingG, batM); R.scale.x = -1;
        b.add(L, R, mesh(new THREE.SphereGeometry(0.08, 8, 6), batM)); b.userData = { L, R, r: 15 + Math.random() * 8, y: 2.5 + Math.random() * 3, sp: (0.25 + Math.random() * .35) * (Math.random() < .5 ? -1 : 1), a: Math.random() * 6.28 };
        board.add(b); bats.push(b);
      }
      return (dt, t) => {
        for (const [o, y, p] of bob) o.position.y = y + Math.sin(t * 2 + p) * 0.03;
        for (const [o, p] of fl) { const k = 0.8 + Math.sin(t * 9 + p) * 0.12 + Math.sin(t * 23 + p * 2) * 0.08; if (o.material.emissiveIntensity != null && o.material.emissive) o.material.emissiveIntensity = 1.8 * k; else o.material.opacity = k; }
        for (const f of fogs) { f.position.x += f.userData.v * dt; if (f.position.x > w + 9) f.position.x = -9; }
        for (let i = 0; i < n; i++) { pos[i * 3] += Math.sin(t * 0.6 + ph[i]) * 0.25 * dt; pos[i * 3 + 1] += Math.cos(t * 0.9 + ph[i]) * 0.18 * dt; pos[i * 3 + 2] += Math.cos(t * 0.5 + ph[i] * 2) * 0.25 * dt; }
        geo.attributes.position.needsUpdate = true; wisps.material.opacity = .65 + Math.sin(t * 1.7) * .2;
        for (const b of bats) {
          const u = b.userData; u.a += u.sp * dt; b.position.set(w / 2 + Math.cos(u.a) * u.r, u.y + Math.sin(t * 2 + u.r) * 0.4, h / 2 + Math.sin(u.a) * u.r * 0.7);
          b.rotation.y = -u.a + (u.sp > 0 ? 0 : Math.PI); const fl2 = Math.sin(t * 16 + u.r) * 0.7; u.L.rotation.z = fl2; u.R.rotation.z = -fl2;
        }
      };
    },
  },

  // Sky: an island floating above a sea of clouds. Grass with flowers, rainbow bridges for the lanes, sky pools,
  // waterfalls pouring off the edge, little floating islets, hot-air balloons, and a cloud castle in the middle.
  sky: {
    sky: 0x9fd8ff, fogNear: 40, fogFar: 90, hemi: [0xffffff, 0x7fb4e8, 1.75], sun: [0xfff3dc, 2.5],
    ground: (w, h) => checker(w, h, '#7ccf5e', '#86d866', (x, W, H) => {
      let s = 21; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const cols = ['#ffffff', '#ffe14a', '#ff9ad0', '#b57bff', '#7fd3ff'];
      for (let i = 0; i < W * H * 1.3; i++) {   // little flowers
        const px = r() * W * 32, py = r() * H * 32; x.fillStyle = cols[i % cols.length];
        for (let p = 0; p < 5; p++) { x.beginPath(); x.arc(px + Math.cos(p * 1.26) * 2, py + Math.sin(p * 1.26) * 2, 1.4, 0, 7); x.fill(); }
        x.fillStyle = '#ffcf3a'; x.beginPath(); x.arc(px, py, 1, 0, 7); x.fill();
      }
    }),
    side: 0x8a6a4a, outer: null,
    water: [0x3fb4f0, 0xe2f8ff],
    waterDecor: rnd => { const g = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = mesh(new THREE.SphereGeometry(0.09 + rnd() * .05, 10, 8), M(0xffffff, { emissive: 0xdff4ff, emissiveIntensity: .4 }), i * 0.14, 0.03, 0); c.scale.y = 0.5; g.add(c); } return g; },
    path: () => {   // rainbow bridge: a colour band per tile, with plank lines and a shine
      const cols = ['#ff6b7a', '#ffa94d', '#ffe14a', '#6ee08a', '#5fc8ff', '#a98bff'];
      const mats = cols.map(c => M(0xffffff, { map: canvasTex(64, (x, n) => { x.fillStyle = c; x.fillRect(0, 0, n, n); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, 4, n, 5); x.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < n; i += 16) x.fillRect(i, 0, 2, n); }), roughness: .35, emissive: new THREE.Color(c), emissiveIntensity: .18 }));
      return (cx, cz) => mats[((cx + cz) % 6 + 6) % 6];
    },
    decorCount: 46,
    decor: (rnd, i) => {
      const k = i % 5, g = new THREE.Group();
      if (k <= 1) {                       // a small floating islet with a tree or a little house
        const isl = new THREE.Group(), r = 0.7 + rnd() * .6;
        const rock = mesh(new THREE.ConeGeometry(r, r * 1.8, 7), M(0x8a6a4a, { flatShading: true }), 0, -r * 0.9, 0); rock.rotation.x = Math.PI; isl.add(rock);
        isl.add(mesh(new THREE.CylinderGeometry(r * 1.02, r, 0.18, 7), M(0x6fc455, { flatShading: true }), 0, 0.05, 0));
        if (rnd() < .65) {
          isl.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.6, 6), M(0x7a5434), 0, 0.4, 0));
          for (let b = 0; b < 3; b++) isl.add(mesh(new THREE.IcosahedronGeometry(0.3 + rnd() * .12, 0), M([0x4fbf5a, 0x6fd46a, 0xffa9d6][b === 2 && rnd() < .4 ? 2 : b % 2], { flatShading: true }), (rnd() - .5) * .3, 0.8 + b * .12, (rnd() - .5) * .3));
        } else {
          isl.add(mesh(new THREE.BoxGeometry(0.45, 0.35, 0.4), M(0xfff4e0), 0, 0.32, 0));
          const rf = mesh(new THREE.ConeGeometry(0.4, 0.32, 4), M(0x5fa8ff, { flatShading: true }), 0, 0.65, 0); rf.rotation.y = Math.PI / 4; isl.add(rf);
        }
        isl.position.y = -1.5 + rnd() * 3.5; isl.userData.bob = 0.25; g.add(isl);
      } else if (k === 2) {               // hot-air balloon
        const bal = new THREE.Group(), stripes = canvasTex(128, (x, n) => { const cs = [['#ff6b7a', '#ffe14a'], ['#5fc8ff', '#ffffff'], ['#a98bff', '#ffa94d']][Math.floor(rnd() * 3)]; for (let i = 0; i < 8; i++) { x.fillStyle = cs[i % 2]; x.fillRect(i * n / 8, 0, n / 8 + 1, n); } });
        const env = mesh(new THREE.SphereGeometry(0.7, 24, 16), M(0xffffff, { map: stripes, roughness: .5 }), 0, 1.0, 0); env.scale.y = 1.15; bal.add(env);
        bal.add(mesh(new THREE.CylinderGeometry(0.28, 0.12, 0.35, 12, 1, true), M(0xffffff, { map: stripes, side: THREE.DoubleSide }), 0, 0.2, 0));
        bal.add(mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), M(0x9a6b3e), 0, -0.25, 0));
        for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) bal.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.4), M(0x5a4030), sx * 0.12, -0.02, sz * 0.12));
        bal.position.y = 2 + rnd() * 4; bal.userData.bob = 0.4; g.add(bal);
      } else {                            // a puffy cloud
        const cl = new THREE.Group(), cm = M(0xffffff, { roughness: 1, emissive: 0xe8f4ff, emissiveIntensity: .25, flatShading: true });
        for (let p = 0; p < 5; p++) cl.add(mesh(new THREE.IcosahedronGeometry(0.5 + rnd() * .5, 1), cm, p * 0.6 - 1.2, (rnd() - .3) * .3, (rnd() - .5) * .5));
        cl.position.y = -2 + rnd() * 5; cl.userData.bob = 0.15; g.add(cl);
      }
      g.scale.multiplyScalar(0.8 + rnd() * 0.6); return g;
    },
    burrow: () => {   // a swirling storm-cloud portal
      const g = new THREE.Group();
      const vortex = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 32), M(0x2a3a7a, { map: canvasTex(64, (x, n) => { x.fillStyle = '#1b2456'; x.fillRect(0, 0, n, n); x.strokeStyle = '#8fb4ff'; x.lineWidth = 2; for (let a = 0; a < 3; a++) { x.beginPath(); for (let t = 0; t < 40; t++) { const r = t * .8, an = t * .25 + a * 2.1; x.lineTo(n / 2 + Math.cos(an) * r, n / 2 + Math.sin(an) * r); } x.stroke(); } }), emissive: 0x3a5aff, emissiveIntensity: .5 }), 0, 0.04, 0);
      vortex.userData.vortex = 1.5; g.add(vortex);
      const cm = M(0xe8eef8, { roughness: 1, flatShading: true });
      for (let p = 0; p < 9; p++) g.add(mesh(new THREE.IcosahedronGeometry(0.2 + (p % 3) * .05, 1), cm, Math.cos(p / 9 * 6.28) * .68, 0.12, Math.sin(p / 9 * 6.28) * .68));
      return g;
    },
    den: () => {      // a cloud castle: white towers with gold roofs and flags, sitting on a cloud
      const g = new THREE.Group(), wall = M(0xfdfaf2, { roughness: .6 }), roofM = M(0xffc93c, { metalness: .4, roughness: .3, flatShading: true }), blue = M(0x7fb8ff, { flatShading: true });
      const cm = M(0xffffff, { roughness: 1, flatShading: true, emissive: 0xe8f4ff, emissiveIntensity: .3 });
      for (let p = 0; p < 10; p++) g.add(mesh(new THREE.IcosahedronGeometry(0.3 + (p % 3) * .08, 1), cm, Math.cos(p / 10 * 6.28) * .95, 0.05, Math.sin(p / 10 * 6.28) * .85));
      g.add(mesh(new THREE.BoxGeometry(1.2, 0.75, 1.0), wall, 0, 0.45, 0));
      for (let c = 0; c < 5; c++) g.add(mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), wall, -0.48 + c * 0.24, 0.88, -0.5));
      const keep = mesh(new THREE.CylinderGeometry(0.32, 0.34, 1.3, 12), wall, 0, 1.15, 0.1); g.add(keep);
      g.add(mesh(new THREE.ConeGeometry(0.42, 0.8, 12), roofM, 0, 2.2, 0.1));
      for (const [x, z] of [[-0.62, -0.48], [0.62, -0.48], [-0.62, 0.48], [0.62, 0.48]]) {
        g.add(mesh(new THREE.CylinderGeometry(0.17, 0.18, 1.05, 10), wall, x, 0.6, z));
        g.add(mesh(new THREE.ConeGeometry(0.24, 0.5, 10), x * z > 0 ? roofM : blue, x, 1.37, z));
      }
      const flag = mesh(new THREE.PlaneGeometry(0.34, 0.2), M(0xff6b7a, { side: THREE.DoubleSide }), 0.19, 2.66, 0.1); flag.userData.wave = 1; g.add(flag);
      g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5), M(0x8a6a4a), 0.01, 2.62, 0.1));
      const gate = mesh(new THREE.CircleGeometry(0.22, 16, 0, Math.PI), M(0x5fa8ff, { emissive: 0x3a7aff, emissiveIntensity: .6 }), 0, 0.08, -0.51); gate.rotation.y = Math.PI; g.add(gate);
      for (const s of [-1, 1]) { const wn = mesh(new THREE.CircleGeometry(0.07, 12), M(0xfff1a8, { emissive: 0xffd26a, emissiveIntensity: 1 }), s * 0.3, 0.6, -0.51); wn.rotation.y = Math.PI; g.add(wn); }
      g.scale.setScalar(1.05); return g;
    },
    ambient: (board, w, h) => {
      skyGradient(board, ['#4aa8ec', '#9fd8ff', '#e8f6ff']);
      // The island under the board: dirt and rock hanging down, roughed up so it looks natural.
      const und = new THREE.CylinderGeometry(1, 0.18, 1, 14, 5);
      const p = und.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0.49) { p.setX(i, p.getX(i) * (0.85 + Math.random() * .3)); p.setZ(i, p.getZ(i) * (0.85 + Math.random() * .3)); p.setY(i, y + (Math.random() - .5) * 0.08); } }
      und.computeVertexNormals();
      const rock = new THREE.Mesh(und, [M(0x8a6a4a, { flatShading: true }), M(0x6fc455), M(0x5a4636)]);
      rock.scale.set(w * 0.62, 7, h * 0.62); rock.position.set(w / 2, -0.4 - 3.5, h / 2); board.add(rock);
      // Waterfalls pouring off the edge, with mist at the bottom.
      const fallT = canvasTex(64, (x, n) => { x.fillStyle = '#bfe8ff'; x.fillRect(0, 0, n, n); x.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 18; i++) x.fillRect(Math.random() * n, Math.random() * n, 2 + Math.random() * 3, 10 + Math.random() * 14); });
      fallT.wrapS = fallT.wrapT = THREE.RepeatWrapping; fallT.repeat.set(1, 3);
      const fallM = new THREE.MeshStandardMaterial({ map: fallT, transparent: true, opacity: .85, emissive: 0x9fd8ff, emissiveIntensity: .35, side: THREE.DoubleSide, depthWrite: false });
      for (const a of [Math.PI, 0, 4.5]) {   // off the left, right and back edges (the front would cover the board)
        const x = w / 2 + Math.cos(a) * w * 0.61, z = h / 2 + Math.sin(a) * h * 0.61;
        const f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 9), fallM); f.position.set(x, -5, z); f.lookAt(w / 2, -5, h / 2); board.add(f);
        const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, opacity: .7, depthWrite: false })); mist.scale.set(4, 2, 1); mist.position.set(x, -9.3, z); board.add(mist);
      }
      // A sea of clouds far below and around, drifting.
      const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xe8f4ff, emissiveIntensity: .35, flatShading: true });
      const clouds = [];
      for (let i = 0; i < 46; i++) {
        const c = new THREE.Group(), a = Math.random() * 6.28, r = 6 + Math.random() * 42;
        for (let k = 0; k < 4; k++) c.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.4 + Math.random() * 1.4, 1), cm).translateX(k * 1.6 - 2.4).translateY(Math.random() * .6));
        c.position.set(w / 2 + Math.cos(a) * r, -9 - Math.random() * 5, h / 2 + Math.sin(a) * r); c.scale.setScalar(0.8 + Math.random() * 1.2); c.userData.v = 0.2 + Math.random() * .3;
        board.add(c); clouds.push(c);
      }
      // The sun.
      const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xfff2b0, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }));
      sun.scale.setScalar(14); sun.position.set(w / 2 + 12, 16, -26); board.add(sun);
      // Birds gliding in a loop.
      const birds = [], bM = M(0xffffff, { side: THREE.DoubleSide });
      for (let i = 0; i < 7; i++) {
        const b = new THREE.Group(), wg = new THREE.PlaneGeometry(0.4, 0.1); wg.translate(0.2, 0, 0);
        const L = new THREE.Mesh(wg, bM), R = new THREE.Mesh(wg, bM); R.scale.x = -1; L.rotation.x = R.rotation.x = -Math.PI / 2; b.add(L, R);
        b.userData = { L, R, r: 8 + Math.random() * 8, y: 5 + Math.random() * 3, sp: 0.18 + Math.random() * .15, a: Math.random() * 6.28 }; board.add(b); birds.push(b);
      }
      const bob = [], flags = [], vort = []; board.traverse(o => { if (o.userData.bob) bob.push([o, o.position.y, Math.random() * 6]); if (o.userData.wave) flags.push(o); if (o.userData.vortex) vort.push(o); });
      return (dt, t) => {
        fallT.offset.y = -t * 0.8;
        for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > w / 2 + 48) c.position.x = w / 2 - 48; }
        for (const [o, y, ph] of bob) o.position.y = y + Math.sin(t * 0.8 + ph) * o.userData.bob;
        for (const f of flags) f.rotation.y = Math.sin(t * 4) * 0.35;
        for (const v of vort) v.rotation.y -= v.userData.vortex * dt;
        for (const b of birds) { const u = b.userData; u.a += u.sp * dt; b.position.set(w / 2 + Math.cos(u.a) * u.r, u.y + Math.sin(t + u.r) * .3, h / 2 + Math.sin(u.a) * u.r * 0.7); b.rotation.y = -u.a; const f = Math.sin(t * 6 + u.r) * 0.4; u.L.rotation.y = f; u.R.rotation.y = -f; }
      };
    },
  },
  // Jungle: mossy stone path through the rainforest, a jade river with rope bridges, a stepped pyramid.
  jungle: {
    sky: 0x173a2c, fogNear: 34, fogFar: 72, hemi: [0xeaffdc, 0x24452a, 1.55], sun: [0xfff0c8, 2.3],
    ground: (w, h) => checker(w, h, '#3f8a3a', '#47923f', (x, W, H) => {
      let s = 31; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < W * H * 2; i++) {   // grass tufts and fallen leaves
        const px = r() * W * 32, py = r() * H * 32;
        if (i % 3) { x.strokeStyle = `rgba(30,${90 + r() * 50 | 0},30,.7)`; x.lineWidth = 1; for (let b = -1; b <= 1; b++) { x.beginPath(); x.moveTo(px, py); x.lineTo(px + b * 2.5, py - 4 - r() * 3); x.stroke(); } }
        else { x.fillStyle = ['#c98a2a', '#8fbf3a', '#a5552a'][i % 3 === 0 ? (r() * 3 | 0) : 0]; x.beginPath(); x.ellipse(px, py, 2.6, 1.3, r() * 3, 0, 7); x.fill(); }
      }
    }),
    side: 0x5a4030, outer: 0x1d3a20,
    water: [0x1f8a78, 0x9fe8d0],
    waterDecor: rnd => {   // lotus pads, some with a pink flower
      const g = new THREE.Group(), pad = new THREE.Mesh(new THREE.CircleGeometry(0.15 + rnd() * 0.07, 16, 0.4, Math.PI * 2 - 0.4), M(0x3f9a3d, { side: THREE.DoubleSide }));
      pad.rotation.x = -Math.PI / 2; g.add(pad);
      if (rnd() < .5) for (let p = 0; p < 5; p++) { const pe = mesh(new THREE.ConeGeometry(0.035, 0.1, 4), M(0xff8fc0), Math.cos(p * 1.26) * .03, 0.05, Math.sin(p * 1.26) * .03); pe.rotation.z = Math.cos(p * 1.26) * .6; pe.rotation.x = -Math.sin(p * 1.26) * .6; g.add(pe); }
      return g;
    },
    path: G => {   // mossy stone slabs; wooden plank bridges where the path crosses the river
      const stone = [0, 1].map(v => M(0xffffff, { roughness: .95, map: canvasTex(64, (x, n) => {
        x.fillStyle = v ? '#9a9488' : '#a8a294'; x.fillRect(0, 0, n, n);
        x.strokeStyle = 'rgba(60,55,45,.55)'; x.lineWidth = 2; x.strokeRect(1, 1, n - 2, n - 2); x.beginPath(); x.moveTo(0, n / 2 + (v ? 6 : -4)); x.lineTo(n, n / 2 + (v ? -3 : 5)); x.stroke();
        let s = 7 + v; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 9; i++) { x.fillStyle = `rgba(${60 + r() * 30 | 0},${130 + r() * 40 | 0},50,${.35 + r() * .3})`; x.beginPath(); x.arc(r() < .5 ? r() * 10 : n - r() * 10, r() * n, 3 + r() * 6, 0, 7); x.fill(); }
      }) }));
      const plank = M(0xffffff, { roughness: .9, map: canvasTex(64, (x, n) => {
        x.fillStyle = '#8a5a2e'; x.fillRect(0, 0, n, n);
        for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#9a6a38' : '#7e5028'; x.fillRect(i * 16 + 1, 0, 14, n); x.fillStyle = 'rgba(40,20,5,.5)'; x.fillRect(i * 16, 0, 1.5, n); x.fillRect(i * 16 + 7, 10 + i * 9, 2, 2); }
        x.fillStyle = '#d9c08a'; x.fillRect(0, 2, n, 3); x.fillRect(0, n - 5, n, 3);   // rope along both edges
      }) });
      return (cx, cz) => G.water.has(cx + ',' + cz) ? plank : stone[(cx + cz) & 1];
    },
    decorCount: 62,
    decor: (rnd, i) => {
      const k = i % 6, g = new THREE.Group();
      if (k <= 1) {          // rainforest tree: a tall trunk with big drooping leaves
        const tH = 1.6 + rnd() * 1.4, trunk = M(0x6b4a2f, { flatShading: true });
        g.add(mesh(new THREE.CylinderGeometry(0.08, 0.16, tH, 7), trunk, 0, tH / 2, 0));
        const leafM = M([0x2f8a3c, 0x3fa045, 0x267a34][Math.floor(rnd() * 3)], { side: THREE.DoubleSide, flatShading: true });
        for (let l = 0; l < 7; l++) {
          const lf = mesh(new THREE.ConeGeometry(0.28, 1.3, 4, 1, true), leafM, 0, tH, 0);
          lf.scale.set(1, 1, 0.25); lf.rotation.y = l / 7 * 6.28; lf.rotateX(1.9); lf.translateY(0.5); g.add(lf);
        }
        if (rnd() < .4) g.add(mesh(new THREE.SphereGeometry(0.1, 8, 6), M(0xffc93c), 0.1, tH - 0.1, 0.08));
      } else if (k === 2) {  // giant stone head
        const st = M(0x8f8a7a, { flatShading: true, roughness: 1 }), dk = M(0x4a463c);
        const hd = mesh(new THREE.BoxGeometry(0.9, 1.1, 0.8), st, 0, 0.55, 0); g.add(hd);
        for (const s of [-1, 1]) { g.add(mesh(new THREE.BoxGeometry(0.2, 0.08, 0.05), dk, s * 0.2, 0.72, 0.41)); g.add(mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12), st, s * 0.5, 0.55, 0)); }
        g.add(mesh(new THREE.BoxGeometry(0.16, 0.25, 0.14), st, 0, 0.55, 0.45));
        g.add(mesh(new THREE.BoxGeometry(0.42, 0.07, 0.05), dk, 0, 0.3, 0.41));
        g.add(mesh(new THREE.BoxGeometry(0.95, 0.12, 0.85), M(0x3f8a3a, { flatShading: true }), 0, 1.12, 0));   // moss cap
        g.rotation.y = rnd() * 6.28;
      } else if (k === 3) {  // broken pillar wrapped in vines
        const st = M(0xa39d8c, { flatShading: true }), vine = M(0x2f8a3c);
        const ph = 0.6 + rnd() * 1.1;
        g.add(mesh(new THREE.CylinderGeometry(0.22, 0.24, ph, 8), st, 0, ph / 2, 0));
        g.add(mesh(new THREE.BoxGeometry(0.6, 0.15, 0.6), st, 0, 0.07, 0));
        for (let v = 0; v < 3; v++) { const t = mesh(new THREE.TorusGeometry(0.24, 0.03, 5, 12), vine, 0, 0.2 + v * ph / 3, 0); t.rotation.x = Math.PI / 2 + (rnd() - .5) * .5; g.add(t); }
        if (rnd() < .5) { const top = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 8), st, 0.5, 0.2, 0.2); top.rotation.z = Math.PI / 2; g.add(top); }
      } else {               // fern bush with jungle flowers
        const lm = M(0x3a9a40, { flatShading: true });
        for (let j = 0; j < 4; j++) g.add(mesh(new THREE.IcosahedronGeometry(0.3 + rnd() * .2, 0), lm, (rnd() - .5) * .7, 0.25, (rnd() - .5) * .7));
        const fc = [0xff5a7a, 0xffa020, 0xc070ff][Math.floor(rnd() * 3)];
        for (let j = 0; j < 3; j++) g.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), M(fc, { emissive: fc, emissiveIntensity: .2 }), (rnd() - .5) * .7, 0.5, (rnd() - .5) * .7));
      }
      g.scale.multiplyScalar(0.8 + rnd() * 0.5); return g;
    },
    burrow: () => {   // a dark cave mouth in a mossy rock
      const g = burrow(0x0c140c, 0x6a6458);
      const rock = M(0x7a7466, { flatShading: true });
      for (let p = 0; p < 6; p++) g.add(mesh(new THREE.DodecahedronGeometry(0.2 + (p % 2) * .08), rock, Math.cos(p * 1.05) * .7, 0.12, Math.sin(p * 1.05) * .7));
      for (let p = 0; p < 4; p++) { const lf = mesh(new THREE.ConeGeometry(0.14, 0.5, 4), M(0x3fa045, { flatShading: true }), Math.cos(p * 1.6 + .4) * .8, 0.25, Math.sin(p * 1.6 + .4) * .8); lf.rotation.z = Math.cos(p * 1.6) * .5; g.add(lf); }
      return g;
    },
    den: () => {      // stepped pyramid with a front staircase, a glowing shrine on top and torches
      const g = new THREE.Group(), st = M(0xb2a88f, { flatShading: true, roughness: .95 }), dk = M(0x8a8068, { flatShading: true }), moss = M(0x4a9a40, { flatShading: true });
      const tiers = [[1.9, 0.32], [1.5, 0.32], [1.12, 0.32], [0.76, 0.3]];
      let y = 0; tiers.forEach(([s, h], i) => { g.add(mesh(new THREE.BoxGeometry(s, h, s), i % 2 ? dk : st, 0, y + h / 2, 0)); g.add(mesh(new THREE.BoxGeometry(s + 0.02, 0.05, s + 0.02), moss, 0, y + h - 0.01, 0)); y += h; });
      const stairs = mesh(new THREE.BoxGeometry(0.42, 0.12, 1.45), dk, 0, y / 2, -0.62); stairs.rotation.x = -0.88; g.add(stairs);
      for (let s = 0; s < 6; s++) g.add(mesh(new THREE.BoxGeometry(0.46, 0.04, 0.08), st, 0, 0.1 + s * 0.2, -0.95 + s * 0.14));
      const shrine = mesh(new THREE.BoxGeometry(0.46, 0.38, 0.46), st, 0, y + 0.19, 0); g.add(shrine);
      g.add(mesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), dk, 0, y + 0.42, 0));
      const door = mesh(new THREE.PlaneGeometry(0.18, 0.24), M(0x7dff9a, { emissive: 0x2aff6a, emissiveIntensity: 1.4 }), 0, y + 0.15, -0.235); door.rotation.y = Math.PI; g.add(door);
      const gem = mesh(new THREE.OctahedronGeometry(0.13), M(0x6affa0, { emissive: 0x20ff70, emissiveIntensity: 1.6, roughness: .2 }), 0, y + 0.62, 0); gem.userData.gem = 1; g.add(gem);
      for (const s of [-1, 1]) {
        g.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.55, 6), M(0x5a3a20), s * 0.82, 0.28, -0.95));
        const fire = mesh(new THREE.ConeGeometry(0.09, 0.26, 8), M(0xffa020, { emissive: 0xff6a00, emissiveIntensity: 2 }), s * 0.82, 0.66, -0.95); fire.userData.flicker = 1; g.add(fire);
      }
      g.scale.setScalar(1.05); return g;
    },
    ambient: (board, w, h, T, G) => {
      skyGradient(board, ['#2f7a5c', '#8fd0a6', '#e9f6d2']);
      // A cliff behind the board with the river pouring off it as a waterfall into the top of the river.
      const top = [...G.water].map(k => k.split(',').map(Number)).filter(([, z]) => z === 0);
      const rx = top.length ? top.reduce((a, [x]) => a + x, 0) / top.length + 0.5 : w / 2;
      const cliffM = M(0x6f6a5c, { flatShading: true });
      for (let i = 0; i < 9; i++) { if (i === 4) continue; const c = mesh(new THREE.DodecahedronGeometry(1.4 + Math.random() * 1.2, 0), cliffM, rx - 6 + i * 1.5, 1 + Math.random(), -2.2 - Math.random()); c.scale.y = 1.6; board.add(c); }
      for (const dx of [-2.2, 2.2]) { const c = mesh(new THREE.DodecahedronGeometry(1.3, 0), cliffM, rx + dx, 1.6, -1.9); c.scale.y = 1.9; board.add(c); }
      const fallT = canvasTex(64, (x, n) => { x.fillStyle = '#9fe8d0'; x.fillRect(0, 0, n, n); x.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 18; i++) x.fillRect(Math.random() * n, Math.random() * n, 2 + Math.random() * 3, 10 + Math.random() * 14); });
      fallT.wrapS = fallT.wrapT = THREE.RepeatWrapping; fallT.repeat.set(1, 2);
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(2, 3.4), new THREE.MeshStandardMaterial({ map: fallT, transparent: true, opacity: .9, emissive: 0x6fd8b8, emissiveIntensity: .35, side: THREE.DoubleSide, depthWrite: false }));
      fall.position.set(rx, 1.6, -0.9); fall.rotation.x = -0.25; board.add(fall);
      const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, opacity: .6, depthWrite: false })); mist.scale.set(3.2, 1.4, 1); mist.position.set(rx, 0.3, 0.1); board.add(mist);
      // Rope-bridge posts at both sides of every bridge tile.
      const post = M(0x6b4a2f), rope = M(0xd9c08a);
      for (const k of G.cells) {
        if (!G.water.has(k)) continue; const [cx, cz] = k.split(',').map(Number);
        for (const s of [-1, 1]) { board.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.45, 6), post, cx + 0.5, 0.22, cz + 0.5 + s * 0.46)); board.add(mesh(new THREE.BoxGeometry(1, 0.025, 0.025), rope, cx + 0.5, 0.36, cz + 0.5 + s * 0.46)); }
      }
      // Distant jungle hills.
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28, r = 30 + Math.random() * 8; const hl = mesh(new THREE.ConeGeometry(4 + Math.random() * 4, 6 + Math.random() * 6, 7), M([0x2a6a34, 0x24603a, 0x317a3c][i % 3], { flatShading: true }), w / 2 + Math.cos(a) * r, 2, h / 2 + Math.sin(a) * r); board.add(hl); }
      // Fireflies and butterflies.
      const n = 70, pos = new Float32Array(n * 3), ph = new Float32Array(n);
      for (let i = 0; i < n; i++) { pos[i * 3] = Math.random() * (w + 6) - 3; pos[i * 3 + 1] = 0.3 + Math.random() * 2; pos[i * 3 + 2] = Math.random() * (h + 6) - 3; ph[i] = Math.random() * 6; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const ffM = new THREE.PointsMaterial({ color: 0xd8ff6a, size: 0.11, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending });
      board.add(new THREE.Points(geo, ffM));
      const flies = [];
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Group(), col = [0x3fa0ff, 0xffa020, 0xff5aa0][i % 3], wg = new THREE.CircleGeometry(0.12, 8); wg.translate(0.12, 0, 0);
        const L = new THREE.Mesh(wg, M(col, { side: THREE.DoubleSide, emissive: col, emissiveIntensity: .3 })), R = L.clone(); R.scale.x = -1; b.add(L, R);
        b.userData = { L, R, cx: Math.random() * w, cz: Math.random() * h, r: 1 + Math.random() * 2, a: Math.random() * 6, sp: 0.4 + Math.random() * .4 }; board.add(b); flies.push(b);
      }
      const fires = [], gems = []; board.traverse(o => { if (o.userData.flicker) fires.push(o); if (o.userData.gem) gems.push(o); });
      return (dt, t) => {
        fallT.offset.y = -t * 0.9;
        for (let i = 0; i < n; i++) { pos[i * 3] += Math.sin(t * 0.7 + ph[i]) * 0.3 * dt; pos[i * 3 + 1] += Math.cos(t * 0.9 + ph[i] * 2) * 0.15 * dt; pos[i * 3 + 2] += Math.cos(t * 0.6 + ph[i]) * 0.3 * dt; }
        geo.attributes.position.needsUpdate = true; ffM.opacity = 0.65 + Math.sin(t * 3) * 0.25;
        for (const b of flies) { const u = b.userData; u.a += u.sp * dt; b.position.set(u.cx + Math.cos(u.a) * u.r, 0.9 + Math.sin(t * 2 + u.r) * 0.3, u.cz + Math.sin(u.a * 1.3) * u.r); b.rotation.y = -u.a; const f = Math.sin(t * 14 + u.r) * 0.9; u.L.rotation.y = f; u.R.rotation.y = -f; u.L.rotation.x = u.R.rotation.x = -Math.PI / 2; }
        for (const f of fires) f.scale.set(1, 0.85 + Math.sin(t * 14 + f.position.x * 5) * 0.2, 1);
        for (const gm of gems) { gm.rotation.y = t * 1.2; gm.position.y += Math.sin(t * 2) * 0.002; }
      };
    },
  },

  // Foundry: steel floor plates, moving conveyor belts, molten-metal channels, giant gears and smokestacks, a clock-tower boiler house.
  foundry: {
    sky: 0x1c1411, fogNear: 30, fogFar: 64, hemi: [0xffe2c0, 0x2a2018, 1.5], sun: [0xffe0b0, 2.1],
    ground: (w, h) => checker(w, h, '#5d5853', '#66605a', (x, W, H) => {
      x.fillStyle = 'rgba(30,25,20,.55)';
      for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) for (const [a, b] of [[4, 4], [28, 4], [4, 28], [28, 28]]) { x.beginPath(); x.arc(i * 32 + a, j * 32 + b, 1.6, 0, 7); x.fill(); }
      x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; for (let i = 0; i <= W; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, H * 32); x.stroke(); } for (let j = 0; j <= H; j++) { x.beginPath(); x.moveTo(0, j * 32); x.lineTo(W * 32, j * 32); x.stroke(); }
    }),
    side: 0x3a332e, outer: 0x221c18,
    path: G => {   // conveyor belts: slats that scroll the way the pests walk
      const belt = (vert) => {
        const t = canvasTex(64, (x, n) => {
          x.fillStyle = '#2a2624'; x.fillRect(0, 0, n, n);
          x.fillStyle = '#3c3632'; for (let i = 0; i < 4; i++) vert ? x.fillRect(6, i * 16 + 2, n - 12, 10) : x.fillRect(i * 16 + 2, 6, 10, n - 12);
          for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#1a1a1a' : '#ffc21a'; vert ? (x.fillRect(0, i * 8, 4, 8), x.fillRect(n - 4, i * 8, 4, 8)) : (x.fillRect(i * 8, 0, 8, 4), x.fillRect(i * 8, n - 4, 8, 4)); }
        });
        t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
      };
      const mats = {}, belts = [];
      const dirOf = new Map();
      for (const p of G.paths) for (const s of p.segs) {
        if (s.warp) continue;
        const dx = Math.sign(s.bx - s.ax), dz = Math.sign(s.bz - s.az), steps = Math.round(Math.abs(s.bx - s.ax) + Math.abs(s.bz - s.az));
        for (let k = 0; k <= steps; k++) { const key = Math.floor(s.ax + dx * k) + ',' + Math.floor(s.az + dz * k); if (!dirOf.has(key)) dirOf.set(key, dx ? 'x' + dx : 'z' + dz); }
      }
      const matFor = d => mats[d] ||= (() => { const tex = belt(d[0] === 'z'), m = M(0xffffff, { map: tex, roughness: .7, metalness: .3 }); belts.push([tex, d]); return m; })();
      G._belts = belts;
      return (cx, cz) => matFor(dirOf.get(cx + ',' + cz) || 'x1');
    },
    lava: () => {   // molten metal: brighter and more yellow than volcano lava
      const tex = canvasTex(128, (x, n) => {
        x.fillStyle = '#ff6a00'; x.fillRect(0, 0, n, n);
        let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(110,25,0,${.5 + r() * .3})`; x.beginPath(); x.ellipse(r() * n, r() * n, 8 + r() * 16, 4 + r() * 8, r() * 3, 0, 7); x.fill(); }   // cooling crust
        x.lineCap = 'round';
        for (let i = 0; i < 10; i++) {   // white-hot streaks flowing along the channel
          const y = r() * n, x0 = r() * n, L = 20 + r() * 40;
          x.strokeStyle = `rgba(255,${200 + r() * 55 | 0},120,${.6 + r() * .4})`; x.lineWidth = 1.5 + r() * 2.5;
          x.beginPath(); x.moveTo(x0, y); x.quadraticCurveTo(x0 + L / 2, y + (r() - .5) * 10, x0 + L, y); x.stroke();
        }
      }, 1);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      return new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xff7a10, emissiveIntensity: 1.05, roughness: .35, metalness: .4 });
    },
    decorCount: 50,
    decor: (rnd, i) => {
      const k = i % 5, g = new THREE.Group(), brass = M(0xc8a040, { metalness: .7, roughness: .35, flatShading: true }), iron = M(0x5a5550, { metalness: .6, roughness: .5, flatShading: true });
      if (k <= 1) {          // a big gear standing up, turning
        const gear = new THREE.Group(), r = 0.6 + rnd() * 0.5, m = rnd() < .5 ? brass : iron;
        const body = mesh(new THREE.CylinderGeometry(r, r, 0.16, 20), m); body.rotation.x = Math.PI / 2; gear.add(body);
        const teeth = Math.round(r * 16); for (let t = 0; t < teeth; t++) { const a = t / teeth * 6.28, th = mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), m, Math.cos(a) * (r + 0.08), Math.sin(a) * (r + 0.08), 0); th.rotation.z = a; gear.add(th); }
        const hub = mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.22, 12), iron); hub.rotation.x = Math.PI / 2; gear.add(hub);
        for (let s = 0; s < 4; s++) { const sp = mesh(new THREE.BoxGeometry(r * 1.6, 0.08, 0.1), m); sp.rotation.z = s * Math.PI / 4; gear.add(sp); }
        gear.position.y = r + 0.12; gear.userData.gear = (rnd() < .5 ? 1 : -1) * (0.6 / r); g.add(gear);
        g.add(mesh(new THREE.BoxGeometry(0.3, r + 0.15, 0.3), iron, 0, (r + 0.15) / 2, 0.15));
        g.rotation.y = rnd() * 6.28;
      } else if (k === 2) {  // smokestack
        const sh = 2.2 + rnd() * 1.6;
        g.add(mesh(new THREE.CylinderGeometry(0.28, 0.38, sh, 12), M(0x7a3a2a, { roughness: .9 }), 0, sh / 2, 0));
        for (let b = 0; b < 2; b++) g.add(mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.12, 12), M(0xe8e0d0), 0, sh * (0.55 + b * 0.25), 0));
        g.add(mesh(new THREE.CylinderGeometry(0.33, 0.3, 0.18, 12), iron, 0, sh + 0.05, 0));
        g.userData.stack = sh + 0.2;
      } else if (k === 3) {  // pipes with a valve wheel and a pressure gauge
        const pm = M(0xb06a3a, { metalness: .6, roughness: .4 });
        g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 10), pm, 0, 0.6, 0));
        const hz = mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 10), pm, 0.6, 1.2, 0); hz.rotation.z = Math.PI / 2; g.add(hz);
        g.add(mesh(new THREE.SphereGeometry(0.15, 10, 8), pm, 0, 1.2, 0));
        const wheel = mesh(new THREE.TorusGeometry(0.18, 0.03, 6, 14), M(0xd02a2a), 0, 0.7, 0.16); g.add(wheel);
        const gauge = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 14), M(0xf4ecd8), 0.6, 1.42, 0); gauge.rotation.x = Math.PI / 2; g.add(gauge);
        g.rotation.y = rnd() * 6.28;
      } else {               // crates and barrels
        for (let j = 0; j < 3; j++) {
          if (rnd() < .5) g.add(mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), M(0x9a6a3a, { flatShading: true }), (rnd() - .5) * .8, 0.22 + (j === 2 ? 0.45 : 0), (rnd() - .5) * .8));
          else g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 12), M([0x3a6a8a, 0x8a2a2a, 0x4a4a4a][j]), (rnd() - .5) * .9, 0.25, (rnd() - .5) * .9));
        }
      }
      g.scale.multiplyScalar(0.85 + rnd() * 0.5); return g;
    },
    burrow: () => {   // an open manhole with a brass rim and a glow from below
      const g = burrow(0xff7a10, 0xb08a40);
      g.children[0].material.emissive = new THREE.Color(0xff5a00); g.children[0].material.emissiveIntensity = 0.9;
      const lid = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 20), M(0x4a4440, { metalness: .6 }), 0.75, 0.15, 0.35); lid.rotation.z = 0.5; g.add(lid);
      return g;
    },
    den: () => {      // brick boiler house with a clock tower whose hands turn, and a chimney
      const g = new THREE.Group(), brick = M(0x9a4a32, { roughness: .9 }), trim = M(0xc8a040, { metalness: .7, roughness: .3 }), dark = M(0x3a3230);
      g.add(mesh(new THREE.BoxGeometry(1.5, 0.85, 1.2), brick, 0, 0.43, 0));
      g.add(mesh(new THREE.BoxGeometry(1.6, 0.1, 1.3), trim, 0, 0.9, 0));
      const tower = mesh(new THREE.BoxGeometry(0.62, 1.0, 0.62), brick, 0, 1.45, 0.1); g.add(tower);
      const dome = mesh(new THREE.SphereGeometry(0.36, 14, 8, 0, 6.29, 0, Math.PI / 2), M(0x4aa08a, { metalness: .5, roughness: .4 }), 0, 1.95, 0.1); g.add(dome);
      g.add(mesh(new THREE.ConeGeometry(0.05, 0.3, 6), trim, 0, 2.4, 0.1));
      const face = mesh(new THREE.CircleGeometry(0.24, 24), M(0xfff4d8, { emissive: 0xffe0a0, emissiveIntensity: .5 }), 0, 1.5, -0.215); face.rotation.y = Math.PI; g.add(face);
      const ring = mesh(new THREE.TorusGeometry(0.25, 0.025, 6, 24), trim, 0, 1.5, -0.22); g.add(ring);
      for (const [L, sp] of [[0.18, 0.5], [0.12, 0.06]]) { const hand = new THREE.Group(); hand.add(mesh(new THREE.BoxGeometry(0.025, L, 0.01), dark, 0, L / 2, 0)); hand.position.set(0, 1.5, -0.225); hand.userData.hand = sp; g.add(hand); }
      const chim = mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.1, 10), brick, 0.55, 1.35, 0.35); g.add(chim); chim.userData.stack = 0.6;
      const furnace = mesh(new THREE.CircleGeometry(0.26, 16, 0, Math.PI), M(0xffa020, { emissive: 0xff5a00, emissiveIntensity: 1.6 }), 0, 0.02, -0.61); furnace.rotation.y = Math.PI; furnace.userData.flicker = 1; g.add(furnace);
      for (const s of [-1, 1]) { const w2 = mesh(new THREE.CircleGeometry(0.09, 12), M(0xffd27a, { emissive: 0xffa040, emissiveIntensity: 1 }), s * 0.45, 0.55, -0.61); w2.rotation.y = Math.PI; g.add(w2); }
      g.scale.setScalar(1.1); return g;
    },
    ambient: (board, w, h, T, G) => {
      skyGradient(board, ['#1a1210', '#4a2a1a', '#a0582a']);
      // Giant gears turning behind the board.
      const bigGears = [];
      for (const [x, y, r, d] of [[w / 2 - 7, 4, 4.5, 1], [w / 2 + 0.5, 7, 3, -1.5], [w / 2 + 7, 3.5, 5, 0.9]]) {
        const gm = new THREE.Group(), m = M(x > w / 2 ? 0x8a7040 : 0x5a5550, { metalness: .7, roughness: .45, flatShading: true });
        const body = mesh(new THREE.TorusGeometry(r * 0.82, r * 0.16, 6, 28), m); gm.add(body);
        const teeth = Math.round(r * 6); for (let t = 0; t < teeth; t++) { const a = t / teeth * 6.28, th = mesh(new THREE.BoxGeometry(r * 0.25, r * 0.3, r * 0.2), m, Math.cos(a) * r, Math.sin(a) * r, 0); th.rotation.z = a; gm.add(th); }
        for (let s = 0; s < 3; s++) { const sp = mesh(new THREE.BoxGeometry(r * 1.6, r * 0.12, r * 0.1), m); sp.rotation.z = s * Math.PI / 3; gm.add(sp); }
        gm.add(mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.2, r * 0.3, 12), m).rotateX(Math.PI / 2));
        gm.position.set(x, y, -9 - Math.abs(d)); gm.userData.d = d * 0.15; board.add(gm); bigGears.push(gm);
      }
      // Pistons pumping along the back edge.
      const pistons = [];
      for (let i = 0; i < 5; i++) {
        const px = 1.5 + i * (w - 3) / 4;
        board.add(mesh(new THREE.BoxGeometry(0.7, 0.5, 0.7), M(0x4a4440, { metalness: .5 }), px, 0.25, -1.6));
        const rod = mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.4, 10), M(0xcfcfcf, { metalness: .9, roughness: .2 }), px, 0.9, -1.6); board.add(rod);
        const cap = mesh(new THREE.BoxGeometry(0.6, 0.18, 0.6), M(0xc8a040, { metalness: .7 }), px, 1.6, -1.6); board.add(cap); pistons.push([rod, cap, i]);
      }
      const glow = new THREE.PointLight(0xff8a20, 10, 14, 1.6); glow.position.set(w / 2, 2, h / 2); board.add(glow);
      // Smoke from every stack, and sparks.
      const stacks = []; board.traverse(o => { if (o.userData.stack) stacks.push(o); });
      const smM = new THREE.MeshBasicMaterial({ color: 0x4a423e, transparent: true, opacity: .4, depthWrite: false }), smoke = [];
      for (const s of stacks) for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), smM.clone()); p.userData = { s, t: i / 4 }; board.add(p); smoke.push(p); }
      const n = 120, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
      const lavaCells = [...G.lava].map(k => k.split(',').map(Number));
      const reset = i => { const c = lavaCells[(Math.random() * lavaCells.length) | 0] || [w / 2, h / 2]; pos[i * 3] = c[0] + Math.random(); pos[i * 3 + 1] = 0.05; pos[i * 3 + 2] = c[1] + Math.random(); vel[i * 3] = (Math.random() - .5) * 1.2; vel[i * 3 + 1] = 1 + Math.random() * 2; vel[i * 3 + 2] = (Math.random() - .5) * 1.2; };
      for (let i = 0; i < n; i++) { reset(i); pos[i * 3 + 1] = Math.random() * 1.5; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      board.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffc040, size: 0.07, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      const gears = [], hands = [], fires = []; board.traverse(o => { if (o.userData.gear) gears.push(o); if (o.userData.hand) hands.push(o); if (o.userData.flicker) fires.push(o); });
      // Which way each belt texture scrolls so the slats move with the pests (box top: u runs +x, v runs -z).
      const belts = G._belts || [];
      return (dt, t) => {
        for (const [tex, d] of belts) { const v = 0.6 * dt, s = +d.slice(1); if (d[0] === 'x') tex.offset.x -= s * v; else tex.offset.y += s * v; }
        for (const g of gears) g.rotation.z += g.userData.gear * dt;
        for (const g of bigGears) g.rotation.z += g.userData.d * dt;
        for (const hd of hands) hd.rotation.z -= hd.userData.hand * dt;
        for (const [rod, cap, i] of pistons) { const y = Math.max(0, Math.sin(t * 2.4 + i * 1.3)) * 0.6; rod.position.y = 0.9 + y; cap.position.y = 1.6 + y; }
        for (const p of smoke) { const u = p.userData; u.t = (u.t + dt * 0.25) % 1; const wp = new THREE.Vector3(); u.s.getWorldPosition(wp); board.worldToLocal(wp); p.position.set(wp.x + u.t * 0.8, wp.y + u.s.userData.stack * u.s.scale.y + u.t * 2.5, wp.z); p.scale.setScalar(0.6 + u.t * 2.2); p.material.opacity = .45 * (1 - u.t); }
        for (let i = 0; i < n; i++) { vel[i * 3 + 1] -= 4 * dt; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; if (pos[i * 3 + 1] < 0) reset(i); }
        geo.attributes.position.needsUpdate = true;
        if (T._lava) { T._lava.map.offset.set(t * 0.12, 0); T._lava.emissiveIntensity = 1 + Math.sin(t * 2) * 0.15; }
        glow.intensity = 9 + Math.sin(t * 3.3) * 2;
        for (const f of fires) f.material.emissiveIntensity = 1.4 + Math.sin(t * 11) * 0.4;
      };
    },
  },

  // Cosmos: a floating moon-rock island in space, neon path, stardust pools, crystals, an observatory,
  // and a black hole that swallows pests and a white hole that spits them out.
  cosmos: {
    sky: 0x07051a, fogNear: 50, fogFar: 120, hemi: [0xcfc0ff, 0x1a0f3a, 1.45], sun: [0xe8e0ff, 1.9],
    ground: (w, h) => checker(w, h, '#2f2848', '#362e52', (x, W, H) => {
      let s = 41; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < W * H / 2; i++) {   // craters
        const px = r() * W * 32, py = r() * H * 32, rr = 2 + r() * 7;
        x.fillStyle = 'rgba(15,10,30,.5)'; x.beginPath(); x.arc(px, py, rr, 0, 7); x.fill();
        x.strokeStyle = 'rgba(160,140,220,.35)'; x.lineWidth = 1; x.beginPath(); x.arc(px - .6, py - .6, rr, 3.4, 5.6); x.stroke();
      }
      for (let i = 0; i < W * H; i++) { x.fillStyle = `rgba(255,255,255,${.2 + r() * .4})`; x.fillRect(r() * W * 32, r() * H * 32, 1, 1); }
    }),
    side: 0x241d38, outer: null,
    water: [0x5a2aff, 0xff9af0],
    waterDecor: rnd => { const s = mesh(new THREE.OctahedronGeometry(0.05 + rnd() * .04), M(0xffffff, { emissive: 0xfff0ff, emissiveIntensity: 1.5 }), 0, 0.05, 0); s.userData.spin = 2; return s; },
    path: () => {   // glowing neon tiles, cyan and violet
      const mk = (c, e) => { const tex = canvasTex(64, (x, n) => { x.fillStyle = '#16122c'; x.fillRect(0, 0, n, n); x.strokeStyle = c; x.lineWidth = 3; x.strokeRect(3, 3, n - 6, n - 6); x.fillStyle = c; x.globalAlpha = .5; x.beginPath(); x.arc(n / 2, n / 2, 3, 0, 7); x.fill(); }); return M(0xffffff, { map: tex, emissiveMap: tex, emissive: e, emissiveIntensity: .9, roughness: .3, metalness: .3 }); };
      const a = mk('#5ff0ff', 0x5ff0ff), b = mk('#c07aff', 0xc07aff);
      return (cx, cz) => (cx + cz) % 2 ? a : b;
    },
    decorCount: 44,
    decor: (rnd, i) => {
      const k = i % 5, g = new THREE.Group();
      // Everything out here floats: the island has no rim to stand things on.
      if (k <= 1) {          // a floating rock with glowing crystals growing out of it
        const c = [0x5ff0ff, 0xc07aff, 0xff7ad8][Math.floor(rnd() * 3)], cm = M(c, { emissive: c, emissiveIntensity: .6, roughness: .15, flatShading: true, transparent: true, opacity: .9 });
        const isl = new THREE.Group();
        const rk = mesh(new THREE.ConeGeometry(0.6, 1.1, 6), M(0x3a3256, { flatShading: true }), 0, -0.55, 0); rk.rotation.x = Math.PI; isl.add(rk);
        for (let j = 0; j < 5; j++) { const cr = mesh(new THREE.OctahedronGeometry(0.14 + rnd() * .12), cm, (rnd() - .5) * .6, 0.25, (rnd() - .5) * .6); cr.scale.y = 2 + rnd() * 1.5; cr.rotation.z = (rnd() - .5) * .6; cr.rotation.x = (rnd() - .5) * .6; isl.add(cr); }
        isl.position.y = -1.5 + rnd() * 4; isl.userData.bob = 0.3; g.add(isl);
      } else if (k === 2) {  // a little planet with a ring
        const pc = [0xff9a5a, 0x7ad8ff, 0xb8ff7a][Math.floor(rnd() * 3)];
        const pl = mesh(new THREE.SphereGeometry(0.45, 18, 14), M(pc, { roughness: .7 }), 0, 0, 0);
        const rg = mesh(new THREE.TorusGeometry(0.72, 0.05, 4, 32), M(0xf4e8ff, { emissive: 0xc8b0ff, emissiveIntensity: .4 })); rg.rotation.x = 1.2; pl.add(rg);
        pl.position.y = 1 + rnd() * 4; pl.userData.bob = 0.3; g.add(pl); g.userData.spin = 0.3;
      } else if (k === 3) {  // a satellite with solar panels and a blinking light
        const sat = new THREE.Group(), mt = M(0xdcdce8, { metalness: .6, roughness: .3 }), panel = M(0x2a4aaa, { metalness: .5, roughness: .25, emissive: 0x1a2a6a, emissiveIntensity: .4 });
        sat.add(mesh(new THREE.BoxGeometry(0.35, 0.35, 0.5), M(0xe8c060, { metalness: .7, roughness: .3 })));
        for (const sx of [-1, 1]) { sat.add(mesh(new THREE.BoxGeometry(0.7, 0.03, 0.32), panel, sx * 0.55, 0, 0)); sat.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2), mt, sx * 0.22, 0, 0).rotateZ(Math.PI / 2)); }
        const dish = mesh(new THREE.SphereGeometry(0.16, 12, 6, 0, 6.29, 0, 1.1), M(0xf4f4ff, { side: THREE.DoubleSide }), 0, 0, -0.32); dish.rotation.x = Math.PI / 2; sat.add(dish);
        const bl = mesh(new THREE.SphereGeometry(0.04, 8, 6), M(0xff4a6a, { emissive: 0xff2a4a, emissiveIntensity: 2 }), 0, 0.2, 0); bl.userData.blink = 1; sat.add(bl);
        sat.position.y = 1 + rnd() * 4; sat.rotation.z = (rnd() - .5) * .6; sat.userData.bob = 0.25; g.add(sat); g.userData.spin = 0.2;
      } else {               // drifting asteroid
        const a = mesh(new THREE.DodecahedronGeometry(0.4 + rnd() * .4, 0), M(0x4a4060, { flatShading: true }), 0, 0, 0);
        a.position.y = -2 + rnd() * 6; a.userData.bob = 0.4; g.add(a); g.userData.spin = (rnd() - .5) * 0.8;
      }
      g.scale.multiplyScalar(0.8 + rnd() * 0.5); return g;
    },
    burrow: () => {   // a glowing meteor crater with the meteor still in it
      const g = burrow(0x3a10a0, 0x4a4060);
      g.children[0].material.emissive = new THREE.Color(0x7a3aff); g.children[0].material.emissiveIntensity = 1.2;
      g.add(mesh(new THREE.DodecahedronGeometry(0.28, 0), M(0x2a2236, { flatShading: true, emissive: 0xff6a20, emissiveIntensity: .25 }), 0.35, 0.2, 0.3));
      return g;
    },
    den: () => {      // observatory: white drum, slotted dome, telescope, glowing windows and an antenna
      const g = new THREE.Group(), wht = M(0xeeeef8, { roughness: .5 }), mt = M(0x9aa0c0, { metalness: .6, roughness: .3 });
      g.add(mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.8, 24), wht, 0, 0.4, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 24), mt, 0, 0.82, 0));
      const dome = new THREE.Group(); dome.position.y = 0.84; g.add(dome);
      dome.add(mesh(new THREE.SphereGeometry(0.72, 24, 12, 0.35, 5.6, 0, Math.PI / 2), M(0xd8dcf0, { metalness: .5, roughness: .3, side: THREE.DoubleSide })));
      const scope = mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.1, 12), mt, 0, 0.45, -0.25); scope.rotation.x = -0.7; dome.add(scope);
      dome.userData.dome = 1;
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.5; const wn = mesh(new THREE.PlaneGeometry(0.14, 0.2), M(0xfff1a8, { emissive: 0xffd26a, emissiveIntensity: 1.2 }), Math.sin(a) * 0.77, 0.45, Math.cos(a) * 0.77); wn.rotation.y = a; g.add(wn); }
      const door = mesh(new THREE.CircleGeometry(0.22, 16, 0, Math.PI), M(0x5ff0ff, { emissive: 0x3ad8ff, emissiveIntensity: 1.2 }), 0, 0.02, -0.79); door.rotation.y = Math.PI; g.add(door);
      g.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.6), mt, 0.55, 1.2, 0.3));
      const blink = mesh(new THREE.SphereGeometry(0.045, 8, 6), M(0xff4a6a, { emissive: 0xff2a4a, emissiveIntensity: 2 }), 0.55, 1.52, 0.3); blink.userData.blink = 1; g.add(blink);
      g.scale.setScalar(1.05); return g;
    },
    ambient: (board, w, h, T, G) => {
      skyGradient(board, ['#03020f', '#120838', '#2a0c48']);
      // Moon-rock underside of the floating island.
      const und = new THREE.CylinderGeometry(1, 0.15, 1, 14, 5);
      const p = und.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0.49) { p.setX(i, p.getX(i) * (0.8 + Math.random() * .4)); p.setZ(i, p.getZ(i) * (0.8 + Math.random() * .4)); } }
      und.computeVertexNormals();
      const rock = new THREE.Mesh(und, M(0x3a3256, { flatShading: true })); rock.scale.set(w * 0.62, 6, h * 0.62); rock.position.set(w / 2, -0.4 - 3, h / 2); board.add(rock);
      // Stars, nebula clouds, a ringed planet, shooting stars.
      const n = 1500, sp = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const u = Math.random() * 6.28, v = Math.acos(2 * Math.random() - 1), r = 70 + Math.random() * 20; sp[i * 3] = w / 2 + Math.sin(v) * Math.cos(u) * r; sp[i * 3 + 1] = Math.cos(v) * r * 0.7; sp[i * 3 + 2] = h / 2 + Math.sin(v) * Math.sin(u) * r; }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      const starM = new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: .9, depthWrite: false, fog: false });
      const stars = new THREE.Points(sg, starM); board.add(stars);
      for (const [x, y, z, c, s] of [[-20, 10, -40, 0xff4ac8, 40], [25, 14, -45, 0x4a8aff, 46], [0, 22, -55, 0x9a4aff, 50], [-35, -8, -10, 0x4affd8, 30]]) {
        const nb = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); nb.scale.setScalar(s); nb.position.set(w / 2 + x, y, h / 2 + z); board.add(nb);
      }
      const planet = new THREE.Group(); planet.position.set(w / 2 + 16, 12, -30); board.add(planet);
      planet.add(new THREE.Mesh(new THREE.SphereGeometry(6, 32, 24), new THREE.MeshStandardMaterial({ fog: false, map: canvasTex(128, (x, s2) => { for (let i = 0; i < 16; i++) { x.fillStyle = ['#e8a060', '#f4c890', '#c8784a', '#f0b878'][i % 4]; x.fillRect(0, i * s2 / 16, s2, s2 / 16 + 1); } }) })));
      const pring = new THREE.Mesh(new THREE.RingGeometry(8, 11.5, 64), new THREE.MeshBasicMaterial({ color: 0xf4dcb0, transparent: true, opacity: .55, side: THREE.DoubleSide, fog: false })); pring.rotation.x = 1.25; pring.rotation.y = 0.3; planet.add(pring);
      const shoot = []; for (let i = 0; i < 3; i++) { const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.08, 4, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false })); s2.userData.t = i * 2.3; board.add(s2); shoot.push(s2); }
      // The wormhole: a black hole with a spinning accretion disk where pests go in, a white hole where they come out.
      const warp = G.paths[0].segs.find(s => s.warp), holes = [];
      if (warp) {
        const diskTex = canvasTex(128, (x, s2) => { const g2 = x.createRadialGradient(s2 / 2, s2 / 2, s2 * 0.16, s2 / 2, s2 / 2, s2 / 2); g2.addColorStop(0, 'rgba(255,240,200,1)'); g2.addColorStop(.3, 'rgba(255,140,40,.9)'); g2.addColorStop(.6, 'rgba(200,40,160,.5)'); g2.addColorStop(1, 'rgba(60,0,120,0)'); x.fillStyle = g2; x.fillRect(0, 0, s2, s2); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 3; for (let a = 0; a < 5; a++) { x.beginPath(); for (let t = 0; t < 30; t++) { const r = 20 + t * 1.4, an = t * .18 + a * 1.26; x.lineTo(s2 / 2 + Math.cos(an) * r, s2 / 2 + Math.sin(an) * r); } x.stroke(); } });
        const bh = new THREE.Group(); bh.position.set(warp.ax, 0.55, warp.az); board.add(bh);
        bh.add(new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshBasicMaterial({ color: 0x000000 })));
        const disk = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ map: diskTex, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); disk.rotation.x = -Math.PI / 2 + 0.35; bh.add(disk);
        const lens = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xb04aff, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false })); lens.scale.setScalar(1.8); bh.add(lens);
        const wh = new THREE.Group(); wh.position.set(warp.bx, 0.55, warp.bz); board.add(wh);
        wh.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff })));
        const whGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9af4ff, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false })); whGlow.scale.setScalar(2); wh.add(whGlow);
        const rayTex = canvasTex(128, (x, s2) => { x.translate(s2 / 2, s2 / 2); for (let r = 0; r < 10; r++) { x.rotate(Math.PI / 5); const g2 = x.createLinearGradient(0, 0, 0, s2 / 2); g2.addColorStop(0, 'rgba(255,255,255,.9)'); g2.addColorStop(1, 'rgba(160,240,255,0)'); x.fillStyle = g2; x.beginPath(); x.moveTo(-3, 0); x.lineTo(0, s2 / 2 * (r % 2 ? .7 : 1)); x.lineTo(3, 0); x.fill(); } });
        const rays = new THREE.Sprite(new THREE.SpriteMaterial({ map: rayTex, color: 0xcffaff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); rays.scale.setScalar(2.6); wh.add(rays);
        const bhLight = new THREE.PointLight(0xb04aff, 4, 5, 1.6); bhLight.position.copy(bh.position); board.add(bhLight);
        const whLight = new THREE.PointLight(0x9af4ff, 5, 5, 1.6); whLight.position.copy(wh.position); board.add(whLight);
        // Specks spiralling into the black hole.
        const m = 60, ip = new Float32Array(m * 3), ia = new Float32Array(m), ir = new Float32Array(m);
        for (let i = 0; i < m; i++) { ia[i] = Math.random() * 6.28; ir[i] = 0.3 + Math.random() * 1.4; }
        const ig = new THREE.BufferGeometry(); ig.setAttribute('position', new THREE.BufferAttribute(ip, 3));
        board.add(new THREE.Points(ig, new THREE.PointsMaterial({ color: 0xffb07a, size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
        holes.push((dt, t) => {
          disk.rotation.z += dt * 1.6; lens.material.opacity = 0.5 + Math.sin(t * 3) * 0.15;
          rays.material.rotation -= dt * 0.8;
          whGlow.scale.setScalar(1.8 + Math.sin(t * 4) * 0.25);
          for (let i = 0; i < m; i++) { ir[i] -= dt * (0.4 + 0.6 / ir[i]) * 0.5; ia[i] += dt * 3 / Math.max(0.3, ir[i]); if (ir[i] < 0.3) { ir[i] = 1.2 + Math.random() * 0.6; ia[i] = Math.random() * 6.28; } ip[i * 3] = warp.ax + Math.cos(ia[i]) * ir[i]; ip[i * 3 + 1] = 0.55 + Math.sin(ia[i]) * ir[i] * 0.3; ip[i * 3 + 2] = warp.az + Math.sin(ia[i]) * ir[i]; }
          ig.attributes.position.needsUpdate = true;
        });
      }
      const bob = [], domes = [], blinks = []; board.traverse(o => { if (o.userData.bob) bob.push([o, o.position.y, Math.random() * 6]); if (o.userData.dome) domes.push(o); if (o.userData.blink) blinks.push(o); });
      return (dt, t) => {
        stars.rotation.y += dt * 0.004; starM.opacity = 0.8 + Math.sin(t * 1.7) * 0.1;
        planet.rotation.y += dt * 0.03;
        for (const s2 of shoot) { const u = s2.userData; u.t += dt; const k = u.t % 7; if (k < 1) { if (!u.on) { u.on = 1; u.x = w / 2 - 30 + Math.random() * 60; u.y = 14 + Math.random() * 8; u.z = -30 - Math.random() * 10; } s2.position.set(u.x + k * 18, u.y - k * 7, u.z); s2.rotation.z = 1.2; s2.material.opacity = Math.sin(k * Math.PI) * 0.9; } else { u.on = 0; s2.material.opacity = 0; } }
        for (const [o, y, ph] of bob) o.position.y = y + Math.sin(t * 0.8 + ph) * o.userData.bob;
        for (const d of domes) d.rotation.y = Math.sin(t * 0.2) * 0.8;
        for (const b of blinks) b.visible = (t % 1.4) < 0.7;
        for (const f of holes) f(dt, t);
      };
    },
  },
};
