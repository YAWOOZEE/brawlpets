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
};
