// Low-poly 3D models, built from code: animal × brawler / artist hybrids, brawler figures, eggs.
import * as THREE from 'three';

const GEO = new Map();
function geo(key, make) { let g = GEO.get(key); if (!g) { g = make(); GEO.set(key, g); } return g; }
const sphere = (d = 1) => geo('s' + d, () => new THREE.IcosahedronGeometry(1, d));
const hemi = () => geo('h', () => new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2));
const box = () => geo('b', () => new THREE.BoxGeometry(1, 1, 1));
const cyl = (rt, rb, open) => geo(`c${rt}:${rb}:${open}`, () => new THREE.CylinderGeometry(rt, rb, 1, 10, 1, !!open));
const cone = () => geo('k', () => new THREE.ConeGeometry(1, 1, 8));
const torus = (tube, arc = 6.2832) => geo(`t${tube}:${arc}`, () => new THREE.TorusGeometry(1, tube, 6, 16, arc));
const oct = () => geo('o', () => new THREE.OctahedronGeometry(1, 0));

const NAMED = { k: '#1c1b22', w: '#f5f3ee', m: '#9aa2b1', g: '#ffc93c', skin: '#ffd2a8', pink: '#ff8ab4', red: '#e8423f',
  orange: '#ff8a2e', yel: '#ffd84d', grn: '#5fc95a', blue: '#4d9bff', glass: '#bfe8ff', brown: '#8a5a33', wood: '#b07a45', dark: '#3a3a46' };

// ---------------------------------------------------------------- material context
class Ctx {
  constructor(colors = {}) { this.colors = colors; this.mats = []; this.cache = new Map(); }
  col(c) {
    if (c == null) return '#ff00ff';
    if (typeof c === 'number') return this.colors.c?.[c] ?? '#888';
    if (c === 'h') return this.colors.hair ?? this.colors.c?.[1] ?? '#222';
    if (c === 'a') return this.colors.animal ?? '#ccc';
    if (c === 'ab') return this.colors.belly ?? '#fff';
    return NAMED[c] ?? c;
  }
  mat(c, o = {}) {
    const hex = this.col(c);
    const key = hex + JSON.stringify(o);
    let m = this.cache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: hex, flatShading: true, roughness: o.rough ?? .62, metalness: o.metal ?? 0,
        transparent: o.opacity != null, opacity: o.opacity ?? 1, emissive: o.emissive ?? '#000', emissiveIntensity: o.ei ?? 0 });
      m.userData = { base: new THREE.Color(hex), keep: !!o.keep, glass: o.opacity != null };
      this.cache.set(key, m); this.mats.push(m);
    }
    return m;
  }
}

// prim: [shape, sx,sy,sz, x,y,z, color, rx,ry,rz, opts]
// shapes: s sphere, h dome, b box, c cylinder, k cone, t torus (sx=radius, sy=tube), o octahedron, r ring (open cyl)
function prim(ctx, p) {
  const [sh, sx, sy, sz, x = 0, y = 0, z = 0, c = 0, rx = 0, ry = 0, rz = 0, o = {}] = p;
  let g;
  switch (sh) {
    case 's': g = sphere(o.d ?? 1); break;
    case 'h': g = hemi(); break;
    case 'b': g = box(); break;
    case 'c': g = cyl(1, o.taper ?? 1); break;
    case 'r': g = cyl(1, 1, true); break;
    case 'k': g = cone(); break;
    case 't': g = torus(sy, o.arc); break;
    case 'o': g = oct(); break;
  }
  const mesh = new THREE.Mesh(g, ctx.mat(c, o));
  if (sh === 't') mesh.scale.setScalar(sx); else mesh.scale.set(sx, sy, sz);
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
  if (o.side === 2) mesh.material.side = THREE.DoubleSide;
  return mesh;
}
function group(ctx, prims) { const g = new THREE.Group(); for (const p of prims) g.add(prim(ctx, p)); return g; }
const mirror = (list) => list.flatMap(p => [p, [p[0], p[1], p[2], p[3], -p[4], p[5], p[6], p[7], p[8] ?? 0, -(p[9] ?? 0), -(p[10] ?? 0), p[11]]]);

// ---------------------------------------------------------------- parts registry
// Anchors: head = unit head sphere at origin (+z face), body = unit torso, hand = absolute units at right hand, above = over head.
const HAIRCAP = ['h', 1.06, 1.06, 1.06, 0, .05, -.04, 'h'];
const P = {
  // hats & hair (head)
  cap: { a: 'head', p: [['h', 1.05, .95, 1.05, 0, .12, 0, 0], ['b', .95, .07, .7, 0, .2, .85, 0, -.15], ['s', .12, .12, .12, 0, 1.05, 0, 1]] },
  capback: { a: 'head', p: [['h', 1.05, .95, 1.05, 0, .12, 0, 0], ['b', .95, .07, .7, 0, .2, -.85, 0, .15], ['s', .12, .12, .12, 0, 1.05, 0, 1]] },
  beanie: { a: 'head', p: [['h', 1.07, 1.05, 1.07, 0, .12, 0, 0], ['r', 1.08, .25, 1.08, 0, .2, 0, 1], ['s', .22, .22, .22, 0, 1.2, 0, 1]] },
  bandana: { a: 'head', p: [['r', 1.03, .28, 1.03, 0, .45, 0, 0], ['s', .18, .18, .18, 0, .45, -1.02, 0], ['b', .12, .45, .06, .12, .15, -1.05, 0, 0, 0, .3], ['b', .12, .45, .06, -.1, .15, -1.05, 0, 0, 0, -.3]] },
  headband: { a: 'head', p: [['r', 1.03, .2, 1.03, 0, .5, 0, 0], ['b', .1, .5, .05, .1, .3, -1.02, 0, 0, 0, .4]] },
  tophat: { a: 'head', p: [['c', .6, .9, .6, 0, 1.25, 0, 'k'], ['c', 1.05, .07, 1.05, 0, .82, 0, 'k'], ['r', .62, .18, .62, 0, .92, 0, 0]] },
  fedora: { a: 'head', p: [['c', .65, .45, .65, 0, 1.0, 0, 0, 0, 0, 0, { taper: 1.1 }], ['c', 1.25, .06, 1.25, 0, .78, 0, 0], ['r', .67, .14, .67, 0, .87, 0, 'k']] },
  cowboy: { a: 'head', p: [['c', .62, .6, .62, 0, 1.05, 0, 0, 0, 0, 0, { taper: 1.15 }], ['c', 1.45, .06, 1.45, 0, .76, 0, 0, .12, 0, 0], ['r', .65, .14, .65, 0, .85, 0, 1]] },
  sombrero: { a: 'head', p: [['k', .55, .8, .55, 0, 1.15, 0, 0], ['c', 1.9, .06, 1.9, 0, .75, 0, 0], ['t', 1.85, .06, 0, 0, .78, 0, 1, Math.PI / 2]] },
  witch: { a: 'head', p: [['k', .75, 1.6, .75, 0, 1.55, 0, 0, -.15], ['c', 1.4, .06, 1.4, 0, .75, 0, 0], ['r', .72, .16, .72, 0, .86, 0, 1]] },
  wizard: { a: 'head', p: [['k', .8, 1.8, .8, 0, 1.6, 0, 0, -.2], ['c', 1.3, .06, 1.3, 0, .75, 0, 0], ['o', .14, .14, .14, .3, 1.4, .5, 'g'], ['o', .1, .1, .1, -.25, 1.1, .6, 'g']] },
  crown: { a: 'head', p: [['r', .65, .4, .65, 0, 1.0, 0, 'g', 0, 0, 0, { metal: .8, rough: .3 }], ...[0, 1, 2, 3, 4].map(i => ['k', .14, .3, .14, Math.sin(i * 1.2566) * .6, 1.3, Math.cos(i * 1.2566) * .6, 'g', 0, 0, 0, { metal: .8, rough: .3 }]), ['o', .12, .12, .12, 0, 1.05, .66, 'red']] },
  tiara: { a: 'head', p: [['t', .75, .07, 0, 0, .85, .1, 'g', Math.PI / 2 - .3, 0, 0, { arc: 3.14 }], ['o', .17, .2, .12, 0, 1.0, .75, 1]] },
  halo: { a: 'head', p: [['t', .6, .1, 0, 0, 1.55, 0, 'yel', Math.PI / 2, 0, 0, { emissive: '#ffd84d', ei: .8 }]] },
  horns: { a: 'head', p: mirror([['k', .18, .7, .18, .55, 1.0, 0, 'w', 0, 0, -.5]]) },
  unicornhorn: { a: 'head', p: [['k', .16, .9, .16, 0, 1.15, .45, 'g', .5]] },
  antenna: { a: 'head', p: mirror([['c', .04, .6, .04, .35, 1.15, 0, 'k', 0, 0, -.3], ['s', .13, .13, .13, .5, 1.45, 0, 1]]) },
  mohawk: { a: 'head', p: [0, 1, 2, 3, 4].map(i => ['k', .16, .55, .3, 0, 1.0 + Math.sin(i / 4 * 3.14) * .15, .7 - i * .35, 'h', 0, 0, 0]) },
  spiky: { a: 'head', p: [HAIRCAP, ...[[0, 1, .2], [.45, .9, .1], [-.45, .9, .1], [.2, .95, -.45], [-.25, .95, -.4], [0, .7, .7]].map(([x, y, z]) => ['k', .2, .55, .2, x, y + .2, z, 'h', z * .6, 0, -x * .8])] },
  flattop: { a: 'head', p: [['b', 1.6, .55, 1.5, 0, .85, 0, 'h']] },
  pompadour: { a: 'head', p: [HAIRCAP, ['s', .55, .4, .7, 0, .95, .35, 'h']] },
  longhair: { a: 'head', p: [HAIRCAP, ['b', 1.7, 1.4, .5, 0, -.35, -.6, 'h']] },
  ponytail: { a: 'head', p: [HAIRCAP, ['s', .3, .55, .3, 0, .3, -1.15, 'h', -.5], ['s', .12, .12, .12, 0, .75, -.95, 0]] },
  pigtails: { a: 'head', p: [HAIRCAP, ...mirror([['s', .3, .5, .3, .95, .2, -.3, 'h', 0, 0, .4], ['s', .12, .12, .12, .8, .55, -.25, 0]])] },
  bun: { a: 'head', p: [HAIRCAP, ['s', .38, .38, .38, 0, 1.15, -.2, 'h']] },
  curlyhair: { a: 'head', p: [HAIRCAP, ...[[0, 1, 0], [.6, .8, .2], [-.6, .8, .2], [.8, .3, -.4], [-.8, .3, -.4], [0, .7, -.7], [.4, .9, -.4], [-.4, .9, -.4]].map(([x, y, z]) => ['s', .35, .35, .35, x, y, z, 'h'])] },
  sidepart: { a: 'head', p: [HAIRCAP, ['b', 1.1, .3, .4, .25, .55, .75, 'h', .3, 0, -.4]] },
  emohair: { a: 'head', p: [HAIRCAP, ['b', 1.2, .9, .35, .2, .3, .8, 'h', .1, 0, -.3]] },
  leaf: { a: 'head', p: [['s', .22, .06, .5, 0, 1.12, .1, 'grn', .4], ['c', .04, .3, .04, 0, 1.0, 0, 'grn']] },
  flower: { a: 'head', p: [...[0, 1, 2, 3, 4].map(i => ['s', .16, .16, .08, .75 + Math.cos(i * 1.256) * .2, .75 + Math.sin(i * 1.256) * .2, .35, 'pink', 0, .6]), ['s', .12, .12, .12, .75, .75, .42, 'yel']] },
  bow: { a: 'head', p: [...mirror([['k', .2, .35, .2, .45, 1.05, .1, 1, 0, 0, Math.PI / 2]]), ['s', .12, .12, .12, .2, 1.05, .1, 1]] },
  flame: { a: 'head', p: [['k', .45, 1.1, .45, 0, 1.35, 0, 'orange', 0, 0, 0, { emissive: '#ff6a00', ei: .5 }], ['k', .3, .8, .3, .2, 1.3, .2, 'yel', 0, 0, 0, { emissive: '#ffd84d', ei: .6 }]] },
  icecream: { a: 'head', p: [['k', .35, .7, .35, 0, 1.0, 0, 'wood', Math.PI], ['s', .38, .38, .38, 0, 1.4, 0, 'pink'], ['s', .3, .3, .3, 0, 1.75, 0, 'w']] },
  mushroom: { a: 'head', p: [['h', 1.35, .8, 1.35, 0, .65, 0, 'red'], ...[[.5, 1.25, .5], [-.6, 1.2, .3], [0, 1.4, -.5], [.7, 1.0, -.6]].map(([x, y, z]) => ['s', .14, .08, .14, x, y, z, 'w'])] },
  helmet: { a: 'head', p: [['h', 1.12, 1.05, 1.12, 0, .05, 0, 0, 0, 0, 0, { metal: .5, rough: .4 }], ['r', 1.13, .15, 1.13, 0, .1, 0, 1]] },
  hardhat: { a: 'head', p: [['h', 1.1, 1.0, 1.1, 0, .2, 0, 'yel'], ['c', 1.3, .06, 1.3, 0, .2, .1, 'yel'], ['b', .1, .4, 1.6, 0, .85, 0, 'yel', 0, 0, 0]] },
  helmetlamp: { a: 'head', p: [['h', 1.1, 1.0, 1.1, 0, .15, 0, 0], ['c', .2, .25, .2, 0, .7, .95, 'yel', Math.PI / 2, 0, 0, { emissive: '#fff3a0', ei: .9 }]] },
  hood: { a: 'head', p: [['h', 1.18, 1.15, 1.18, 0, -.05, -.05, 0], ['r', 1.18, .5, 1.18, 0, -.3, -.05, 0, 0, 0, 0, { side: 2 }], ['k', .4, .6, .4, 0, .2, -1.2, 0, -1.2]] },
  bearhood: { a: 'head', p: [['h', 1.15, 1.1, 1.15, 0, 0, -.05, 0], ...mirror([['s', .32, .32, .2, .7, .95, 0, 0]])] },
  eaglehood: { a: 'head', p: [['h', 1.15, 1.1, 1.15, 0, 0, -.05, 0], ['k', .25, .55, .25, 0, .75, 1.05, 'yel', Math.PI / 2], ...mirror([['s', .12, .12, .12, .35, .9, .9, 'w']])] },
  lizardhood: { a: 'head', p: [['h', 1.15, 1.1, 1.15, 0, 0, -.05, 0], ...mirror([['s', .25, .25, .25, .55, .9, .55, 1]]), ...[0, 1, 2].map(i => ['k', .12, .3, .12, 0, 1.1 - i * .15, .2 - i * .45, 1, -i * .5])] },
  dinohood: { a: 'head', p: [['h', 1.15, 1.1, 1.15, 0, 0, -.05, 0], ...[0, 1, 2, 3].map(i => ['k', .18, .35, .18, 0, 1.15 - i * .2, .4 - i * .45, 1, -i * .45]), ['b', .9, .25, .6, 0, .75, .95, 0]] },
  gatorhood: { a: 'head', p: [['h', 1.15, 1.1, 1.15, 0, 0, -.05, 0], ['b', 1.1, .3, 1.0, 0, .85, .9, 0], ...mirror([['k', .07, .15, .07, .4, .65, 1.35, 'w', Math.PI]])] },
  luchador: { a: 'head', p: [['r', 1.04, .7, 1.04, 0, .3, 0, 0], ...mirror([['s', .3, .2, .05, .38, .25, .95, 1, 0, .4]]), ['k', .2, .5, .1, 0, .9, .8, 1]] },
  crest: { a: 'head', p: [0, 1, 2].map(i => ['k', .14, .5, .1, 0, 1.05 - i * .05, .1 - i * .35, 1, -.4 - i * .3]) },
  beak: { a: 'face', p: [['k', .22, .55, .22, 0, -.1, 1.15, 'yel', Math.PI / 2]] },
  turban: { a: 'head', p: [['s', 1.1, .65, 1.1, 0, .65, 0, 0], ['t', .95, .22, 0, 0, .45, 0, 0, Math.PI / 2], ['o', .15, .2, .1, 0, .7, 1.05, 'g']] },
  lamphat: { a: 'head', p: [['s', 1.05, .5, 1.05, 0, .7, 0, 0], ['o', .15, .2, .1, 0, .7, 1.0, 'g']] },
  pirate: { a: 'head', p: [['s', 1.3, .35, .95, 0, .9, 0, 'k'], ['s', .18, .18, .05, 0, .95, .92, 'w']] },
  barrel: { a: 'body', p: [['r', 1.1, 1.2, 1.1, 0, -.1, 0, 'wood', 0, 0, 0, { side: 2 }], ['t', 1.1, .05, 0, 0, .35, 0, 'm', Math.PI / 2], ['t', 1.1, .05, 0, 0, -.5, 0, 'm', Math.PI / 2]] },
  bolts: { a: 'head', p: mirror([['c', .12, .4, .12, 1.0, -.4, 0, 'm', 0, 0, Math.PI / 2]]) },
  bubble: { a: 'face', p: [['s', .35, .35, .35, 0, -.35, 1.25, 'pink', 0, 0, 0, { opacity: .8 }]] },
  arcadehead: { a: 'head', p: [['b', 1.9, 1.5, 1.6, 0, .1, -.05, 0], ['b', 1.3, .8, .1, 0, .2, .78, 'k', 0, 0, 0, { emissive: '#4dc3ff', ei: .2 }]] },
  robohead: { a: 'head', p: [...mirror([['c', .3, .25, .3, 1.0, .1, 0, 'm', 0, 0, Math.PI / 2, { metal: .6, rough: .3 }]]), ['c', .05, .5, .05, 0, 1.15, 0, 'm'], ['s', .12, .12, .12, 0, 1.45, 0, 'red', 0, 0, 0, { emissive: '#ff2020', ei: .6 }]] },
  sleepcap: { a: 'head', p: [['k', .8, 1.3, .8, .2, 1.1, -.2, 0, -.4, 0, -.5], ['s', .18, .18, .18, .75, 1.45, -.6, 'w'], ['r', .9, .2, .9, 0, .5, 0, 'w']] },
  bellhop: { a: 'head', p: [['c', .45, .4, .45, .2, 1.05, 0, 'red', 0, 0, -.2], ['r', .46, .1, .46, .2, .92, 0, 'g', 0, 0, -.2]] },
  fishbowl: { a: 'head', p: [['s', 1.45, 1.45, 1.45, 0, .1, 0, 'glass', 0, 0, 0, { d: 2, opacity: .28, rough: .05, keep: true }], ['r', 1.0, .15, 1.0, 0, -1.05, 0, 'm']] },
  icecap: { a: 'head', p: [] },
  goggles: { a: 'head', p: [['r', 1.03, .16, 1.03, 0, .55, 0, 'k'], ...mirror([['c', .25, .2, .25, .35, .6, .92, 'glass', Math.PI / 2 - .2, 0, 0, { emissive: '#7fd8ff', ei: .3 }]])] },
  visor: { a: 'head', p: [['r', 1.05, .3, 1.05, 0, .25, 0, 'glass', 0, 0, 0, { opacity: .7, emissive: '#4dc3ff', ei: .4, keep: true }]] },
  sunglasses: { a: 'face', p: [...mirror([['b', .5, .28, .1, .33, .22, .95, 'k', 0, .25]]), ['b', .3, .06, .05, 0, .28, 1.0, 'k']] },
  shades: { a: 'face', p: [...mirror([['b', .5, .24, .1, .33, .22, .95, 'k', 0, .25, 0, { metal: .5, rough: .2 }]]), ['b', .3, .06, .05, 0, .28, 1.0, 'g']] },
  glasses: { a: 'face', p: mirror([['t', .22, .05, 0, .34, .2, .98, 'k', 0, .25]]) },
  monocle: { a: 'face', p: [['t', .24, .05, 0, .34, .2, .98, 'g', 0, .25], ['c', .015, .7, .015, .5, -.2, .9, 'g']] },
  eyepatch: { a: 'face', p: [['s', .26, .26, .06, .34, .2, .97, 'k', 0, .3], ['t', 1.02, .03, 0, 0, .35, 0, 'k', Math.PI / 2 - .3]] },
  mustache: { a: 'face', p: mirror([['s', .3, .1, .1, .2, -.25, 1.0, 'h', 0, .2, -.3]]) },
  beard: { a: 'face', p: [['s', .75, .55, .4, 0, -.65, .55, 'h']] },
  mask: { a: 'face', p: [['s', .85, .45, .4, 0, -.4, .62, 0]] },
  mimepaint: { a: 'face', p: [['s', .7, .6, .2, 0, 0, .85, 'w']] },
  nosering: { a: 'face', p: [['t', .1, .03, 0, 0, -.3, 1.2, 'g']] },
  bowtie: { a: 'head', p: [...mirror([['k', .14, .3, .14, .16, -1.0, .6, 'red', 0, 0, Math.PI / 2]]), ['s', .08, .08, .08, 0, -1.0, .62, 'red']] },
  headphones: { a: 'head', p: [['t', 1.05, .07, 0, 0, .1, 0, 'k', 0, 0, 0, { arc: 3.14 }], ...mirror([['c', .3, .2, .3, 1.02, .05, 0, 1, 0, 0, Math.PI / 2]])] },
  jesterhat: { a: 'head', p: [['h', 1.05, .7, 1.05, 0, .3, 0, 0], ...mirror([['k', .3, .9, .3, .6, 1.1, 0, 1, 0, 0, -.9], ['s', .13, .13, .13, 1.05, 1.35, 0, 'g']])] },
  beret: { a: 'head', p: [['s', 1.05, .3, 1.05, .15, .85, 0, 0, 0, 0, -.25], ['c', .04, .15, .04, .2, 1.1, 0, 0]] },
  hotdog: { a: 'head', p: [['s', .45, .45, 1.3, 0, .85, 0, 'wood', 0, 0, 0], ['s', .3, .3, 1.5, 0, 1.15, 0, 'red'], ['b', .05, .05, 1.4, 0, 1.45, 0, 'yel']] },
  chef: { a: 'head', p: [['c', .65, .6, .65, 0, 1.0, 0, 'w'], ...[[0, 1.4, 0], [.35, 1.35, .2], [-.35, 1.35, .2], [0, 1.35, -.35]].map(([x, y, z]) => ['s', .35, .3, .35, x, y, z, 'w'])] },
  conductor: { a: 'head', p: [['c', .8, .4, .8, 0, .95, 0, 0], ['b', .9, .06, .5, 0, .78, .7, 'k', -.2]] },
  sailor: { a: 'head', p: [['c', .75, .25, .75, 0, .95, 0, 'w'], ['b', .8, .05, .4, 0, .85, .65, 'k', -.15], ['r', .76, .1, .76, 0, .9, 0, 1]] },
  kanzashi: { a: 'head', p: [['c', .03, .9, .03, .35, 1.2, -.2, 'g', 0, 0, -.6], ['s', .1, .1, .1, .6, 1.55, -.2, 'red']] },
  pharaoh: { a: 'head', p: [['h', 1.12, 1.05, 1.12, 0, .1, 0, 'g', 0, 0, 0, { metal: .6 }], ...mirror([['b', .35, 1.2, .55, .95, -.5, -.1, 'blue']]), ['k', .12, .3, .12, 0, 1.1, .75, 'g']] },
  spiderlegs: { a: 'head', p: mirror([0, 1, 2].map(i => ['c', .05, .8, .05, .6, .9, .3 - i * .4, 'k', 0, 0, -.9 + i * .1])).flat().length ? mirror([['c', .05, .8, .05, .6, .9, .2, 'k', 0, 0, -.9], ['c', .05, .8, .05, .6, .9, -.3, 'k', 0, 0, -.8]]) : [] },
  catears: { a: 'head', p: mirror([['k', .3, .5, .2, .55, .95, 0, 1, 0, 0, -.35]]) },
  dogears: { a: 'head', p: mirror([['s', .25, .55, .2, 1.0, .1, 0, 1, 0, 0, .3]]) },
  mouseears: { a: 'head', p: mirror([['c', .5, .08, .5, .7, .9, -.1, 1, Math.PI / 2, 0, -.4]]) },
  monkeyears: { a: 'head', p: mirror([['c', .35, .1, .35, 1.0, .2, 0, 1, 0, 0, Math.PI / 2]]) },
  frogears: { a: 'head', p: mirror([['s', .35, .35, .35, .45, .95, .3, 'grn']]) },
  tentacles: { a: 'head', p: [0, 1, 2, 3, 4].map(i => ['s', .14, .5, .14, Math.cos(i * 1.26) * .7, 1.0, Math.sin(i * 1.26) * .7, 1, Math.sin(i * 1.26) * .5, 0, -Math.cos(i * 1.26) * .5]) },
  blob: { a: 'head', p: [['s', 1.1, .5, 1.1, 0, .75, 0, 0, 0, 0, 0, { opacity: .85, rough: .1 }], ['s', .25, .4, .25, .7, .3, .6, 0, 0, 0, 0, { opacity: .85 }]] },
  skull: { a: 'head', p: [['s', .22, .22, .2, .55, .95, .5, 'w'], ...mirror([['s', .05, .05, .05, .62, .97, .69, 'k']]).slice(0, 1)] },
  // outfit (body)
  vest: { a: 'body', p: [['r', 1.04, 1.1, 1.04, 0, .05, 0, 1, 0, 0, 0, { side: 2 }]] },
  spikes: { a: 'body', p: [[0, .9, 0], [.9, .1, 0], [-.9, .1, 0], [.6, .6, .5], [-.6, .6, .5], [.5, -.3, .8], [-.5, -.3, .8], [0, .3, -.95], [.6, .5, -.6]].map(([x, y, z]) => ['k', .1, .35, .1, x, y, z, 'w', z * 1.2, 0, -x * 1.2]) },
  apron: { a: 'body', p: [['b', 1.0, 1.3, .08, 0, -.1, .95, 'w']] },
  cape: { a: 'body', p: [['b', 1.6, 1.8, .08, 0, -.2, -1.0, 1, .15]] },
  belt: { a: 'body', p: [['t', 1.02, .1, 0, 0, -.35, 0, 'k', Math.PI / 2], ['b', .45, .32, .1, 0, -.35, 1.05, 'g', 0, 0, 0, { metal: .8, rough: .3 }]] },
  poncho: { a: 'body', p: [['k', 1.25, 1.0, 1.25, 0, .3, 0, 1]] },
  wings: { a: 'body', p: mirror([['s', .7, .35, .06, .65, .55, -.95, 'w', 0, -.5, .5, { opacity: .6, keep: true }]]) },
  scarf: { a: 'body', p: [['t', .65, .22, 0, 0, .85, 0, 1, Math.PI / 2], ['b', .3, .9, .1, .3, .3, -.75, 1, .2]] },
  wheel: { a: 'body', p: [['c', .55, .4, .55, 0, -.9, 0, 'k', 0, 0, Math.PI / 2]] },
  lifebuoy: { a: 'body', p: [['t', 1.05, .25, 0, 0, -.3, 0, 'orange', Math.PI / 2]] },
  mechsuit: { a: 'body', p: [['b', 1.9, 1.4, 1.6, 0, 0, 0, 'm', 0, 0, 0, { metal: .6, rough: .35 }], ['s', .3, .3, .1, 0, .2, .82, 1, 0, 0, 0, { emissive: '#4dc3ff', ei: .5 }]] },
  backpack: { a: 'body', p: [['b', 1.1, 1.2, .55, 0, .1, -1.0, 1]] },
  chain: { a: 'body', p: [['t', .7, .07, 0, 0, .65, .2, 'g', Math.PI / 2 - .5, 0, 0, { metal: .9, rough: .25 }], ['o', .2, .25, .1, 0, .15, 1.0, 'g', 0, 0, 0, { metal: .9, rough: .25 }]] },
  cloud: { a: 'above', p: [[0, 0, 0, .35], [.3, -.05, 0, .25], [-.3, -.05, 0, .25], [.15, .15, 0, .25]].map(([x, y, z, r]) => ['s', r, r * .8, r, x, y, z, 'w']).concat([0, 1, 2].map(i => ['c', .02, .2, .02, -.2 + i * .2, -.35, 0, 'blue'])) },
  // held items (hand)
  shotgun: { a: 'hand', p: [['b', .1, .12, .6, 0, 0, .2, 'dark'], ['b', .08, .15, .2, 0, -.1, -.05, 'wood'], ['c', .04, .2, .04, 0, .05, .5, 'm', Math.PI / 2]] },
  pistols: { a: 'hand', p: [['b', .07, .1, .35, 0, 0, .15, 'm'], ['b', .06, .14, .08, 0, -.08, .02, 'wood'], ['b', .07, .1, .35, -1.0, 0, .15, 'm'], ['b', .06, .14, .08, -1.0, -.08, .02, 'wood']] },
  gun: { a: 'hand', p: [['b', .12, .14, .45, 0, 0, .15, 0], ['c', .05, .2, .05, 0, .02, .45, 'm', Math.PI / 2], ['b', .08, .15, .1, 0, -.1, 0, 'dark']] },
  rocket: { a: 'hand', p: [['c', .12, .7, .12, 0, .1, .1, 'dark', Math.PI / 2], ['k', .1, .15, .1, 0, .1, .53, 'red', Math.PI / 2]] },
  minigun: { a: 'hand', p: [['c', .16, .6, .16, 0, 0, .2, 'm', Math.PI / 2, 0, 0, { metal: .6 }], ['c', .18, .15, .18, 0, 0, -.1, 0, Math.PI / 2]] },
  cannon: { a: 'hand', p: [['c', .14, .5, .14, 0, .05, .2, 'dark', Math.PI / 2 - .3], ['s', .1, .1, .1, 0, -.1, -.05, 'wood']] },
  sniper: { a: 'hand', p: [['b', .07, .1, .85, 0, 0, .3, 'wood'], ['c', .05, .2, .05, 0, .1, .2, 'k', Math.PI / 2]] },
  bottle: { a: 'hand', p: [['c', .1, .25, .1, 0, 0, 0, 'grn', 0, 0, 0, { opacity: .8 }], ['c', .04, .12, .04, 0, .18, 0, 'grn'], ['s', .05, .05, .05, 0, .25, 0, 'orange', 0, 0, 0, { emissive: '#ff6a00', ei: .8 }]] },
  wrench: { a: 'hand', p: [['b', .06, .5, .06, 0, .1, 0, 'm', 0, 0, 0, { metal: .7 }], ['t', .1, .04, 0, 0, .4, 0, 'm', 0, 0, 0, { arc: 4.5, metal: .7 }]] },
  claw: { a: 'hand', p: [0, 1, 2].map(i => ['k', .04, .2, .04, -.08 + i * .08, .1, .1, 'w', .6])  },
  dynamite: { a: 'hand', p: [['c', .06, .3, .06, 0, .05, 0, 'red'], ['c', .01, .1, .01, 0, .25, 0, 'k'], ['s', .03, .03, .03, 0, .31, 0, 'yel', 0, 0, 0, { emissive: '#ffd84d', ei: 1 }]] },
  gloves: { a: 'hand', p: [['s', .17, .15, .2, 0, 0, .05, 'red'], ['s', .17, .15, .2, -1.0, 0, .05, 'red']] },
  shovel: { a: 'hand', p: [['c', .03, .8, .03, 0, .1, 0, 'wood'], ['b', .2, .25, .04, 0, -.35, 0, 'm']] },
  dagger: { a: 'hand', p: [['b', .05, .35, .015, 0, .2, 0, 'm', 0, 0, 0, { metal: .8, rough: .2 }], ['b', .15, .03, .05, 0, .02, 0, 'g']] },
  kunai: { a: 'hand', p: [['k', .05, .3, .02, 0, .25, 0, 'm', 0, 0, 0, { metal: .8 }], ['t', .05, .015, 0, 0, -.02, 0, 'k']] },
  sword: { a: 'hand', p: [['b', .07, .7, .02, 0, .4, 0, 'm', 0, 0, 0, { metal: .8, rough: .2 }], ['b', .2, .04, .06, 0, .03, 0, 'g'], ['c', .03, .15, .03, 0, -.06, 0, 'k']] },
  guitar: { a: 'hand', p: [['s', .2, .25, .07, 0, -.05, .1, 0], ['b', .05, .45, .03, 0, .3, .1, 'wood'], ['c', .05, .02, .05, 0, -.05, .17, 'k', Math.PI / 2]] },
  bowweapon: { a: 'hand', p: [['t', .3, .025, 0, 0, .1, .1, 'wood', 0, Math.PI / 2, 0, { arc: 3.14 }], ['c', .005, .6, .005, 0, .1, .1, 'w']] },
  umbrella: { a: 'hand', p: [['c', .015, .8, .015, 0, .1, 0, 'k'], ['h', .4, .2, .4, 0, .5, 0, 0], ['t', .04, .015, 0, .04, -.3, 0, 'k', 0, 0, 0, { arc: 3.14 }]] },
  cards: { a: 'hand', p: [0, 1, 2].map(i => ['b', .12, .17, .01, -.08 + i * .08, .1, .1, 'w', 0, 0, .3 - i * .3]) },
  hammer: { a: 'hand', p: [['c', .03, .6, .03, 0, .1, 0, 'wood'], ['b', .35, .18, .18, 0, .42, 0, 'm', 0, 0, 0, { metal: .5 }]] },
  lamp: { a: 'hand', p: [['s', .15, .1, .2, 0, 0, .05, 'g', 0, 0, 0, { metal: .8 }], ['k', .04, .15, .04, 0, .05, .25, 'g', Math.PI / 2]] },
  bomb: { a: 'hand', p: [['s', .17, .17, .17, 0, .05, .05, 'k'], ['c', .02, .1, .02, 0, .25, .05, 'w'], ['s', .03, .03, .03, 0, .3, .05, 'orange', 0, 0, 0, { emissive: '#ff8a2e', ei: 1 }]] },
  pickaxe: { a: 'hand', p: [['c', .03, .6, .03, 0, .1, 0, 'wood'], ['t', .2, .03, 0, 0, .35, 0, 'm', 0, 0, .3, { arc: 2.6 }]] },
  bat: { a: 'hand', p: [['c', .07, .6, .07, 0, .25, 0, 'wood', 0, 0, 0, { taper: .5 }]] },
  spray: { a: 'hand', p: [['c', .07, .25, .07, 0, .05, 0, 1], ['c', .03, .06, .03, 0, .2, 0, 'w']] },
  suitcase: { a: 'hand', p: [['b', .35, .25, .1, 0, -.1, 0, 'brown'], ['t', .06, .015, 0, 0, .05, 0, 'k', 0, 0, 0, { arc: 3.14 }]] },
  drill: { a: 'hand', p: [['c', .1, .2, .1, 0, 0, 0, 'yel', Math.PI / 2], ['k', .08, .3, .08, 0, 0, .25, 'm', Math.PI / 2, 0, 0, { metal: .6 }]] },
  fan: { a: 'hand', p: [['c', .35, .02, .35, 0, .25, 0, 1, Math.PI / 2, 0, 0, { arc: 3 }]] },
  orb: { a: 'hand', p: [['s', .15, .15, .15, 0, .1, .05, 1, 0, 0, 0, { emissive: '#ffffff', ei: .4, d: 2 }]] },
  seed: { a: 'hand', p: [['s', .12, .16, .12, 0, .05, 0, 'grn'], ['s', .05, .02, .1, .03, .2, 0, 'grn']] },
  can: { a: 'hand', p: [['c', .08, .2, .08, 0, 0, 0, 1], ['c', .07, .02, .07, 0, .11, 0, 'm']] },
  book: { a: 'hand', p: [['b', .25, .32, .07, 0, .05, .05, 0], ['b', .22, .3, .06, .01, .05, .05, 'w']] },
  torch: { a: 'hand', p: [['c', .04, .4, .04, 0, 0, 0, 'wood'], ['k', .08, .2, .08, 0, .3, 0, 'orange', 0, 0, 0, { emissive: '#ff6a00', ei: 1 }]] },
  cone: { a: 'hand', p: [['k', .08, .25, .08, 0, 0, 0, 'wood', Math.PI], ['s', .1, .1, .1, 0, .15, 0, 'pink']] },
  syringe: { a: 'hand', p: [['c', .05, .35, .05, 0, .1, 0, 'glass', 0, 0, 0, { opacity: .7 }], ['c', .01, .15, .01, 0, .35, 0, 'm'], ['c', .03, .26, .03, 0, .1, 0, 'grn']] },
  goo: { a: 'hand', p: [['s', .17, .14, .17, 0, .05, .05, 0, 0, 0, 0, { opacity: .85, rough: .1 }]] },
  coins: { a: 'hand', p: [0, 1, 2].map(i => ['c', .1, .02, .1, 0, i * .03, 0, 'g', 0, 0, 0, { metal: .9, rough: .3 }]) },
  broom: { a: 'hand', p: [['c', .025, .8, .025, 0, .15, 0, 'wood'], ['k', .14, .3, .14, 0, -.35, 0, 'yel', Math.PI]] },
  shoe: { a: 'hand', p: [['s', .12, .1, .22, 0, 0, .05, 1], ['b', .22, .04, .44, 0, -.07, .05, 'w']] },
  egg: { a: 'hand', p: [['s', .12, .16, .12, 0, .05, 0, 'w']] },
  mic: { a: 'hand', p: [['c', .03, .25, .03, 0, 0, 0, 'k'], ['s', .07, .07, .07, 0, .16, 0, 'm', 0, 0, 0, { metal: .6 }]] },
  knuckles: { a: 'hand', p: [['t', .1, .04, 0, 0, 0, .05, 'g', 0, 0, 0, { metal: .8 }]] },
  balloon: { a: 'hand', p: [['c', .005, .6, .005, 0, .3, 0, 'w'], ['s', .2, .25, .2, 0, .75, 0, 1]] },
  projector: { a: 'hand', p: [['b', .2, .15, .2, 0, 0, 0, 'k'], ['c', .06, .1, .06, 0, 0, .14, 'glass', Math.PI / 2, 0, 0, { emissive: '#fff', ei: .5 }]] },
  bell: { a: 'hand', p: [['k', .12, .18, .12, 0, .05, 0, 'g', 0, 0, 0, { metal: .8 }]] },
  cane: { a: 'hand', p: [['c', .025, .7, .025, 0, -.1, 0, 'k'], ['t', .08, .025, 0, .08, .25, 0, 'k', 0, 0, 0, { arc: 3.14 }]] },
  candy: { a: 'hand', p: [['c', .015, .4, .015, 0, 0, 0, 'w'], ['c', .14, .04, .14, 0, .25, 0, 'pink', Math.PI / 2]] },
  badge: { a: 'hand', p: [['o', .1, .12, .04, 0, .05, .05, 'g', 0, 0, 0, { metal: .8 }]] },
  staff: { a: 'hand', p: [['c', .03, .9, .03, 0, .2, 0, 'wood'], ['o', .1, .14, .1, 0, .72, 0, 1, 0, 0, 0, { emissive: '#ffffff', ei: .4 }]] },
  wand: { a: 'hand', p: [['c', .02, .4, .02, 0, .1, 0, 'k'], ['o', .07, .07, .03, 0, .33, 0, 'g', 0, 0, 0, { emissive: '#ffd84d', ei: .7 }]] },
  racket: { a: 'hand', p: [['c', .025, .3, .025, 0, 0, 0, 'k'], ['t', .13, .02, 0, 0, .28, 0, 0], ['c', .12, .005, .12, 0, .28, 0, 'w', Math.PI / 2, 0, 0, { opacity: .5 }]] },
  mustard: { a: 'hand', p: [['c', .07, .25, .07, 0, 0, 0, 'yel'], ['k', .04, .1, .04, 0, .17, 0, 'red']] },
  pan: { a: 'hand', p: [['c', .2, .04, .2, 0, .25, .1, 'k', .3], ['c', .025, .3, .025, 0, 0, 0, 'k']] },
  post: { a: 'hand', p: [['c', .04, .7, .04, 0, .15, 0, 'm'], ['b', .3, .2, .03, 0, .45, 0, 'yel']] },
  yoyo: { a: 'hand', p: [['c', .1, .07, .1, 0, -.2, 0, 1, Math.PI / 2], ['c', .005, .3, .005, 0, -.05, 0, 'w']] },
  skateboard: { a: 'hand', p: [['b', .15, .03, .55, 0, -.1, 0, 0], ...[-.18, .18].map(z => ['c', .04, .03, .04, 0, -.14, z, 'yel', 0, 0, Math.PI / 2])] },
  dice: { a: 'hand', p: [['b', .18, .18, .18, 0, .05, 0, 'w', .4, .4]] },
  scissors: { a: 'hand', p: [['b', .03, .4, .02, 0, .2, 0, 'm', 0, 0, .2, { metal: .8 }], ['b', .03, .4, .02, 0, .2, 0, 'm', 0, 0, -.2, { metal: .8 }]] },
  doll: { a: 'hand', p: [['s', .08, .1, .06, 0, 0, 0, 'wood'], ['s', .07, .07, .07, 0, .14, 0, 'wood'], ['c', .005, .15, .005, .05, .2, 0, 'red', 0, 0, .7]] },
  shield: { a: 'hand', p: [['c', .25, .04, .25, 0, 0, .1, 1, Math.PI / 2], ['o', .06, .06, .03, 0, 0, .13, 'g']] },
  kite: { a: 'hand', p: [['o', .2, .28, .02, 0, .5, 0, 1], ['c', .004, .5, .004, 0, .15, 0, 'w']] },
  pillow: { a: 'hand', p: [['s', .24, .12, .18, 0, .05, 0, 'w']] },
  paint: { a: 'hand', p: [['c', .025, .4, .025, 0, .1, 0, 'wood'], ['s', .06, .11, .06, 0, .33, 0, 1]] },
  drum: { a: 'hand', p: [['c', .16, .14, .16, 0, 0, 0, 'red'], ['c', .165, .02, .165, 0, .08, 0, 'w']] },
  // artist hair
  dreads: { a: 'head', p: [HAIRCAP, ...dreadRing(10, .9, .7, false)] },
  longdreads: { a: 'head', p: [HAIRCAP, ...dreadRing(12, 1.5, .85, false)] },
  shortdreads: { a: 'head', p: [HAIRCAP, ...dreadRing(9, .45, .6, false)] },
  spikydreads: { a: 'head', p: [HAIRCAP, ...dreadRing(9, .6, .9, true)] },
  rainbowdreads: { a: 'head', p: [HAIRCAP, ...dreadRing(10, .9, .7, false, ['#ff4fb0', '#ffd34d', '#5ad94d', '#4dc3ff', '#b57bff'])] },
  braids: { a: 'head', p: [HAIRCAP, ...[-.5, -.17, .17, .5].map(x => ['s', .12, .1, .9, x, .95, -.1, 'h']), ...dreadRing(6, 1.1, .6, false).map(p => { p[1] = .07; p[3] = .07; return p; })] },
  twists: { a: 'head', p: [HAIRCAP, ...[[0, 1.1, .2], [.45, 1.0, .1], [-.45, 1.0, .1], [.25, 1.05, -.35], [-.25, 1.05, -.35], [.6, .8, -.3], [-.6, .8, -.3], [0, .95, -.6]].map(([x, y, z]) => ['c', .1, .35, .1, x, y, z, 'h', z * .5, 0, -x * .5])] },
  messy: { a: 'head', p: [HAIRCAP, ...[[0, .95, .3], [.5, .85, .2], [-.5, .85, .2], [.3, 1.0, -.3], [-.3, 1.0, -.3], [.75, .5, -.3], [-.75, .5, -.3]].map(([x, y, z]) => ['s', .32, .26, .32, x, y, z, 'h'])] },
  durag: { a: 'head', p: [['h', 1.05, 1.0, 1.05, 0, .1, 0, 'h', 0, 0, 0, { rough: .2, metal: .2 }], ['b', .3, .7, .05, 0, .0, -1.05, 'h', .2]] },
};
function dreadRing(n, len, spread, up, colors) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI * .28 + (i / (n - 1)) * Math.PI * 1.44; // sides and back, never over the face
    const sx = Math.sin(a), cz = Math.cos(a);
    const col = colors ? colors[i % colors.length] : 'h';
    if (up) out.push(['c', .1, len, .1, sx * .75, .95, cz * .75, col, cz * .8, 0, -sx * .8, { taper: .55 }]);
    else out.push(['c', .11, len, .11, sx * 1.04, .45 - len / 2, cz * 1.04, col, -cz * .12, 0, sx * .12]);
  }
  return out;
}
export const PART_NAMES = Object.keys(P);

// ---------------------------------------------------------------- animal pieces (head-unit / body-unit)
const EARS = {
  cat: mirror([['k', .3, .5, .2, .55, .9, 0, 'a', 0, 0, -.35], ['k', .17, .3, .1, .55, .88, .06, 'pink', 0, 0, -.35]]),
  round: mirror([['s', .32, .32, .16, .68, .72, 0, 'a'], ['s', .18, .18, .1, .68, .72, .06, 'ab']]),
  long: mirror([['s', .22, .75, .14, .35, 1.4, 0, 'a', 0, 0, -.12], ['s', .12, .55, .08, .35, 1.4, .06, 'pink', 0, 0, -.12]]),
  floppy: mirror([['s', .25, .55, .2, .98, .05, 0, 'a', 0, 0, .25]]),
  tufts: mirror([['k', .16, .4, .12, .5, .95, 0, 'a', 0, 0, -.4]]),
  big: mirror([['c', .55, .06, .55, .85, .6, -.1, 'a', Math.PI / 2, -.3, -.3], ['c', .4, .065, .4, .85, .6, -.07, 'pink', Math.PI / 2, -.3, -.3]]),
  fluffy: mirror([['s', .45, .45, .25, .9, .45, 0, 'a'], ['s', .3, .3, .2, .9, .45, .08, 'ab']]),
  antenna: mirror([['c', .03, .6, .03, .3, 1.15, 0, 'k', 0, 0, -.35], ['s', .1, .1, .1, .45, 1.43, 0, 'k']]),
  horns: mirror([['k', .15, .55, .15, .45, 1.0, -.2, 'w', -.3, 0, -.4]]),
  gills: mirror([0, 1, 2].map(i => ['b', .07, .45, .07, .95, .3 + (i - 1) * .3, -.1, 'pink', 0, 0, -1.0 + i * .5])).length ? mirror([['b', .08, .45, .08, .95, .55, -.1, 'pink', 0, 0, -1.0], ['b', .08, .45, .08, 1.0, .2, -.1, 'pink', 0, 0, -1.4], ['b', .08, .45, .08, .95, -.15, -.1, 'pink', 0, 0, -1.9]]) : [],
  ossicones: mirror([['c', .06, .35, .06, .3, 1.1, -.1, 'a'], ['s', .1, .1, .1, .3, 1.28, -.1, 'brown']]),
  eyestalks: mirror([['c', .05, .4, .05, .35, 1.0, .3, 'a']]),
  none: [],
};
const SNOUT = {
  small: [['s', .1, .08, .08, 0, -.12, 1.0, 'k']],
  muzzle: [['s', .45, .32, .35, 0, -.3, .78, 'ab'], ['s', .12, .09, .08, 0, -.2, 1.1, 'k']],
  wide: [['b', .8, .04, .05, 0, -.38, .9, 'k', 0, 0, 0]],
  beak: [['k', .2, .4, .2, 0, -.15, 1.1, 'orange', Math.PI / 2]],
  bill: [['s', .4, .12, .4, 0, -.25, 1.0, 'orange']],
  pointy: [['k', .3, .6, .3, 0, -.2, 1.05, 'ab', Math.PI / 2], ['s', .09, .08, .08, 0, -.2, 1.35, 'k']],
  snout: [['c', .3, .2, .3, 0, -.2, .98, 'pink', Math.PI / 2], ...mirror([['s', .06, .08, .03, .1, -.2, 1.09, 'k']])],
  bignose: [['s', .3, .35, .22, 0, -.15, .95, 'k']],
  trunk: [['c', .22, .45, .22, 0, -.4, 1.0, 'a', 1.0, 0, 0, { taper: 1.2 }], ['c', .18, .4, .18, 0, -.8, 1.25, 'a', .3]],
  none: [],
};
const TAIL = {
  long: [['t', .55, .08, 0, 0, .1, -1.35, 'a', 0, Math.PI / 2, 0, { arc: 2.4 }]],
  wag: [['s', .15, .45, .15, 0, .45, -1.05, 'a', -.6]],
  puff: [['s', .28, .28, .28, 0, -.2, -1.05, 'w']],
  short: [['k', .2, .35, .2, 0, -.3, -1.05, 'a', -1.8]],
  curl: [['t', .25, .06, 0, 0, .1, -1.25, 'a', 0, Math.PI / 2, 0, { arc: 5 }]],
  fluffy: [['s', .32, .75, .32, 0, .35, -1.25, 'a', -.7], ['s', .2, .3, .2, 0, .9, -1.55, 'w', -.7]],
  fin: [['k', .45, .6, .1, 0, 0, -1.3, 'a', -Math.PI / 2]],
  stinger: [['k', .15, .4, .15, 0, -.2, -1.15, 'k', -Math.PI / 2]],
  spiked: [['k', .25, 1.0, .25, 0, -.2, -1.3, 'a', -1.9], ['k', .15, .3, .05, 0, .2, -1.65, 'ab', -1.0]],
  tuft: [['c', .05, .6, .05, 0, .1, -1.15, 'a', -.9], ['s', .13, .2, .13, 0, .35, -1.4, 'brown']],
  ringed: [['s', .3, .85, .3, 0, .3, -1.2, 'a', -.8], ...[0, 1, 2].map(i => ['t', .29 - i * .03, .06, 0, 0, .05 + i * .25, -1.0 - i * .2, 'k', -.8 + Math.PI / 2])],
  none: [],
};
const EXTRA = {
  whiskers: { a: 'head', p: mirror([['b', .5, .015, .015, .55, -.25, .85, 'k', 0, 0, .15], ['b', .5, .015, .015, .55, -.35, .85, 'k', 0, 0, -.1]]) },
  teeth: { a: 'head', p: mirror([['b', .1, .14, .04, .06, -.45, .9, 'w']]) },
  fangs: { a: 'head', p: mirror([['k', .05, .15, .05, .15, -.45, .88, 'w', Math.PI]]) },
  eyepatches: { a: 'head', p: mirror([['s', .26, .32, .1, .33, .12, .85, 'k', 0, .3, .3]]) },
  mask: { a: 'head', p: [['s', .95, .28, .3, 0, .12, .78, 'k']] },
  tuft: { a: 'head', p: [0, 1, 2].map(i => ['k', .06, .3, .06, (i - 1) * .12, 1.05, .1, 'a', 0, 0, (1 - i) * .4]) },
  mane: { a: 'head', p: [...Array(10)].map((_, i) => ['s', .35, .35, .25, Math.cos(i * .628) * 1.05, Math.sin(i * .628) * 1.05, -.2, 'brown']) },
  horn: { a: 'head', p: [['k', .13, .7, .13, 0, 1.15, .4, 'g', .5]] },
  orange: { a: 'head', p: [['s', .28, .25, .28, 0, 1.05, 0, 'orange'], ['s', .06, .03, .1, 0, 1.3, 0, 'grn']] },
  flippers: { a: 'body', p: mirror([['s', .15, .65, .35, 1.0, -.05, 0, 'a', 0, 0, .4]]) },
  wings: { a: 'body', p: mirror([['s', .15, .55, .5, 1.0, .05, -.1, 'a', 0, 0, .3]]) },
  batwings: { a: 'body', p: mirror([['k', .6, 1.0, .05, 1.2, .35, -.4, 'a', 0, -.3, -1.2]]) },
  dorsal: { a: 'body', p: [['k', .35, .7, .1, 0, 1.15, -.2, 'a', -.4]] },
  shell: { a: 'body', p: [['h', 1.12, .95, 1.12, 0, .05, -.15, '#5a8a3a', -.2], ...[[0, .9, -.15], [.5, .6, .3], [-.5, .6, .3], [.5, .6, -.6], [-.5, .6, -.6]].map(([x, y, z]) => ['c', .25, .05, .25, x, y, z, '#3a6a2a', 0, 0, 0])] },
  stripes: { a: 'body', p: [-.4, 0, .4].map(y => ['t', Math.sqrt(1 - y * y) * 1.01, .07, 0, 0, y, 0, 'k', Math.PI / 2]) },
  spines: { a: 'body', p: [0, 1, 2, 3].map(i => ['k', .15, .35, .15, 0, .95 - i * .1, .3 - i * .5, 'ab', -.3 - i * .4]) },
  wool: { a: 'body', p: [[0, .8, 0], [.7, .4, 0], [-.7, .4, 0], [0, .4, .7], [0, .4, -.7], [.5, .7, .5], [-.5, .7, .5], [.5, .7, -.5], [-.5, .7, -.5]].map(([x, y, z]) => ['s', .45, .45, .45, x, y, z, 'w']) },
  quills: { a: 'body', p: [...Array(12)].map((_, i) => { const a = (i / 12) * Math.PI * 1.6 - Math.PI * .8; const y = .2 + (i % 3) * .3; return ['k', .1, .45, .1, Math.sin(a) * .9, y, -Math.cos(a) * .8 - .1, 'brown', -Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2]; }) },
  spots: { a: 'body', p: [[.6, .4, .6], [-.5, .2, .75], [.8, -.2, .3], [-.8, .3, -.2], [0, .7, -.6], [.4, -.3, -.8]].map(([x, y, z]) => ['s', .2, .2, .05, x, y, z, 'brown', -y, Math.atan2(x, z)]) },
  claws: { a: 'body', p: mirror([['s', .35, .3, .3, 1.25, .1, .6, 'a'], ['k', .12, .3, .1, 1.35, .35, .8, 'a', 0, 0, -.3]]) },
  tentacles: { a: 'body', p: [...Array(8)].map((_, i) => ['c', .12, .7, .12, Math.cos(i * .785) * .7, -.9, Math.sin(i * .785) * .7, 'a', Math.sin(i * .785) * .5, 0, -Math.cos(i * .785) * .5, { taper: .4 }]) },
  bigeyes: { a: 'none', p: [] }, longneck: { a: 'none', p: [] },
};

// ---------------------------------------------------------------- eyes
function eyes(ctx, big = false, angry = false) {
  const g = new THREE.Group();
  const r = big ? .2 : .14;
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(sphere(1), ctx.mat('k', { keep: true, rough: .2 }));
    e.scale.set(r, r * 1.2, r * .6); e.position.set(s * .36, .15, .9);
    const hl = new THREE.Mesh(sphere(0), ctx.mat('w', { keep: true, emissive: '#fff', ei: .6 }));
    hl.scale.setScalar(r * .35); hl.position.set(s * .36 + r * .3, .15 + r * .4, .9 + r * .5);
    g.add(e, hl);
    if (angry) {
      const b = new THREE.Mesh(box(), ctx.mat('k', { keep: true }));
      b.scale.set(.32, .07, .06); b.position.set(s * .36, .42, .93); b.rotation.z = s * .4; g.add(b);
    }
  }
  return g;
}

function attach(ctx, anchors, name, extraTable) {
  const def = (extraTable || P)[name];
  if (!def || def.a === 'none' || !def.p.length) return;
  const g = group(ctx, def.p);
  (anchors[def.a] || anchors.head).add(g);
}

// ---------------------------------------------------------------- symbol decal (chest)
function symbolDecal(text, fg, bg) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill();
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  const size = text.length > 2 ? 46 : text.length > 1 ? 60 : 78;
  x.font = `900 ${size}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  x.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  m.userData = { keep: true };
  const mesh = new THREE.Mesh(geo('plane', () => new THREE.CircleGeometry(1, 20)), m);
  return mesh;
}

// ---------------------------------------------------------------- pet
export function buildPet(pet, pools) {
  const animal = pools.animalsBy[pet.animal] || pools.animals[0];
  let kit, look = null;
  if (pet.kind === 'artist') {
    const a = pools.artistsBy[pet.base];
    look = a?.look || {}; kit = { c: look.c, h: [look.hair], o: look.o || [], s: look.s, hair: look.hairColor };
  } else {
    kit = (pools.brawlersBy[pet.base] || {}).kit || { c: ['#888', '#ccc', '#444'] };
  }
  const ctx = new Ctx({ c: kit.c, hair: kit.hair || kit.c?.[1], animal: animal.body, belly: animal.belly });
  const root = new THREE.Group();
  const pivot = new THREE.Group(); root.add(pivot);
  const flying = animal.legs === 0;
  const longneck = animal.extra.includes('longneck');
  const bodyY = flying ? .7 : .55, headY = bodyY + (longneck ? 1.05 : .62);

  // torso wears the brawler/artist colors; head, ears, legs, tail stay the animal
  const body = new THREE.Group(); body.position.set(0, bodyY, 0); body.scale.set(.45, .42, .4); pivot.add(body);
  body.add(prim(ctx, ['s', 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, { d: 1 }]));
  body.add(prim(ctx, ['s', .6, .65, .35, 0, -.1, .72, pet.kind === 'artist' ? 1 : 'ab']));
  if (longneck) pivot.add(prim(ctx, ['c', .13, 1.0, .13, 0, bodyY + .55, .1, 'a']));
  // legs
  const L = animal.legs;
  const legPos = L === 4 ? [[.22, .17], [-.22, .17], [.22, -.17], [-.22, -.17]] : L === 2 ? [[.18, .1], [-.18, .1]] : L === 6 ? [[.3, .2], [-.3, .2], [.35, 0], [-.35, 0], [.3, -.2], [-.3, -.2]] : [];
  for (const [x, z] of legPos) {
    if (L === 6) pivot.add(prim(ctx, ['c', .035, .4, .035, x, .16, z, 'k', 0, 0, x > 0 ? .6 : -.6]));
    else if (L === 2) pivot.add(prim(ctx, ['s', .13, .08, .18, x, .06, z, 'orange' === animal.snout ? 'orange' : 'a']));
    else pivot.add(prim(ctx, ['c', .1, .26, .1, x, .13, z, 'a']));
  }
  // head
  const head = new THREE.Group(); head.position.set(0, headY, .05); head.scale.setScalar(.4); pivot.add(head);
  head.add(prim(ctx, ['s', 1, .95, .95, 0, 0, 0, 'a', 0, 0, 0, { d: 1 }]));
  head.add(group(ctx, EARS[animal.ears] || []));
  head.add(group(ctx, SNOUT[animal.snout] || []));
  head.add(eyes(ctx, animal.extra.includes('bigeyes')));
  // cheeks
  head.add(group(ctx, mirror([['s', .14, .09, .05, .55, -.2, .82, 'pink', 0, .5, 0, { opacity: .55 }]])));
  const tail = group(ctx, TAIL[animal.tail] || []); body.add(tail);

  const hand = new THREE.Group(); hand.position.set(.42, bodyY - .05, .22); pivot.add(hand);
  const above = new THREE.Group(); above.position.set(0, headY + .75, 0); pivot.add(above);
  const anchors = { head, face: head, body, hand, above };
  for (const e of animal.extra) attach(ctx, anchors, e, EXTRA);
  for (const h of kit.h || []) attach(ctx, anchors, h);
  for (const o of kit.o || []) attach(ctx, anchors, o);
  if (kit.x) attach(ctx, anchors, kit.x);
  if (kit.s) {
    const d = symbolDecal(kit.s, kit.c[2] || '#fff', kit.c[0]);
    d.scale.setScalar(.17); d.position.set(0, bodyY + .03, .405 * (1 + (pet.kind === 'artist' ? .02 : 0)) + .02);
    pivot.add(d);
  }
  // the hand of a 2-legged/0-legged pet = little arm
  pivot.add(prim(ctx, ['s', .09, .09, .09, .42, bodyY - .05, .2, 0]));

  root.userData = { ctx, pivot, tickers: [] };
  applyVariant(root, pet);
  const s = pet.size === 'Titanic' ? 2.1 : pet.size === 'Huge' ? 1.45 : 1;
  pivot.scale.setScalar(s);
  root.userData.height = (headY + .6) * s;
  return root;
}

// ---------------------------------------------------------------- variants
const GOLD = new THREE.Color('#ffc93c'), SHADOW = new THREE.Color('#1c1230');
export function applyVariant(root, pet) {
  const { ctx, pivot, tickers } = root.userData;
  const mats = ctx.mats.filter(m => !m.userData.keep);
  const f = pet.finish;
  if (f === 'Golden') for (const m of mats) { m.color.copy(m.userData.base).lerp(GOLD, .72); m.metalness = .85; m.roughness = .28; }
  if (f === 'Shiny') {
    for (const m of mats) { m.metalness = .35; m.roughness = .12; m.color.copy(m.userData.base).offsetHSL(0, .1, .05); }
    tickers.push(sparkles(pivot, '#ffffff', 10));
  }
  if (f === 'Shadow') {
    for (const m of mats) { m.color.copy(m.userData.base).lerp(SHADOW, .62); m.emissive.set('#6a2aff'); m.emissiveIntensity = .22; }
    tickers.push(sparkles(pivot, '#9a6bff', 8));
  }
  if (f === 'Rainbow') {
    const hsl = {};
    tickers.push(t => mats.forEach((m, i) => { m.userData.base.getHSL(hsl); m.color.setHSL((hsl.h + t * .25 + i * .07) % 1, Math.max(.65, hsl.s), Math.min(.62, Math.max(.45, hsl.l))); }));
  }
  if (f === 'Glitch') {
    tickers.push(t => {
      const on = (Math.sin(t * 13) + Math.sin(t * 31)) > 1.55;
      pivot.position.x = on ? (Math.random() - .5) * .08 : 0;
      for (const m of mats) { m.emissive.set(on ? (Math.random() < .5 ? '#00ffd5' : '#ff00aa') : '#000'); m.emissiveIntensity = on ? .7 : 0; }
    });
  }
  if (pet.size === 'Titanic') {
    const ring = new THREE.Mesh(torus(.03), new THREE.MeshBasicMaterial({ color: '#ffc93c', transparent: true, opacity: .8 }));
    ring.rotation.x = Math.PI / 2; ring.scale.setScalar(.75); root.add(ring);
    tickers.push(t => { ring.scale.setScalar(1.25 + Math.sin(t * 2) * .08); ring.material.opacity = .5 + Math.sin(t * 3) * .3; });
  }
}
function sparkles(parent, color, n) {
  const g = new THREE.Group(); parent.add(g);
  const m = new THREE.MeshBasicMaterial({ color, transparent: true });
  const list = [...Array(n)].map((_, i) => { const s = new THREE.Mesh(oct(), m); s.userData.p = i / n; g.add(s); return s; });
  return t => list.forEach((s, i) => {
    const a = s.userData.p * 6.283 + t * .8; const y = .3 + ((s.userData.p * 3.7 + t * .35) % 1) * 1.3;
    s.position.set(Math.cos(a) * .7, y, Math.sin(a) * .7);
    const k = Math.max(0, Math.sin(t * 4 + i * 2)); s.scale.setScalar(.035 * k + .005);
  });
}

// ---------------------------------------------------------------- brawler figure (bosses, our team)
export function buildFigure(kit, opts = {}) {
  kit = kit || { c: ['#888', '#ccc', '#444'] };
  const ctx = new Ctx({ c: kit.c, hair: kit.hair || '#3a2a1a' });
  const root = new THREE.Group(); const pivot = new THREE.Group(); root.add(pivot);
  const robot = (kit.h || []).some(h => ['robohead', 'arcadehead'].includes(h));
  const skin = robot ? 'm' : (opts.skin || 'skin');
  // legs, body, arms
  for (const x of [.16, -.16]) pivot.add(prim(ctx, ['c', .1, .35, .1, x, .18, 0, 2]));
  pivot.add(prim(ctx, ['s', .4, .42, .33, 0, .65, 0, 0, 0, 0, 0, { d: 1 }]));
  pivot.add(prim(ctx, ['s', .3, .3, .1, 0, .65, .25, 1]));
  pivot.add(prim(ctx, ['s', .11, .11, .11, -.42, .62, .08, skin]));
  const head = new THREE.Group(); head.position.set(0, 1.28, 0); head.scale.setScalar(.42); pivot.add(head);
  head.add(prim(ctx, ['s', 1, .95, .95, 0, 0, 0, skin, 0, 0, 0, { d: 1 }]));
  head.add(eyes(ctx, false, !!opts.angry));
  const hand = new THREE.Group(); hand.position.set(.42, .62, .12); pivot.add(hand);
  pivot.add(prim(ctx, ['s', .11, .11, .11, .42, .62, .08, skin]));
  const body = new THREE.Group(); body.position.set(0, .65, 0); body.scale.set(.4, .42, .33); pivot.add(body);
  const above = new THREE.Group(); above.position.set(0, 2.0, 0); pivot.add(above);
  const anchors = { head, face: head, body, hand, above };
  for (const h of kit.h || []) attach(ctx, anchors, h);
  for (const o of kit.o || []) attach(ctx, anchors, o);
  if (kit.x) attach(ctx, anchors, kit.x);
  root.userData = { ctx, pivot, tickers: [], head, hand, height: 1.9 };
  return root;
}

// ---------------------------------------------------------------- egg
export function buildEgg(color, opts = {}) {
  const pts = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; const a = t * Math.PI; pts.push(new THREE.Vector2(Math.sin(a) * (.42 + .1 * (1 - t)) * (t < .5 ? 1 : 1), -Math.cos(a) * .58)); }
  const g = geo('egg', () => new THREE.LatheGeometry(pts, 14));
  const m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: .35, metalness: .15, emissive: color, emissiveIntensity: opts.glow ?? .12 });
  const egg = new THREE.Mesh(g, m); egg.position.y = .58;
  const root = new THREE.Group(); root.add(egg);
  const band = new THREE.Mesh(torus(.05), new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: .4 }));
  band.rotation.x = Math.PI / 2; band.scale.setScalar(.5); band.position.y = .62; root.add(band);
  root.userData = { egg, mat: m, tickers: [] };
  return root;
}

// ---------------------------------------------------------------- shared helpers for scenes
export function makeRenderer(canvas, maxDpr = 1.75) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}
export function lights(scene) {
  scene.add(new THREE.HemisphereLight('#fff4e8', '#3a3360', 1.6));
  const d = new THREE.DirectionalLight('#ffffff', 1.6); d.position.set(2, 4, 3); scene.add(d);
  const r = new THREE.DirectionalLight('#9ab8ff', .7); r.position.set(-3, 2, -2); scene.add(r);
}
export function tick(obj, t) { obj.traverse(o => o.userData?.tickers?.forEach(f => f(t))); }
export { THREE };
