// Patients: test subjects that turn into another random tower every so often, as you see it. Same deal as toy.js. Looks only.
// The Patient itself never changes. Over its head hangs a bubble with the icon of what it is right now, and round its feet a
// ring runs down to the next turn. Just before it turns it shakes and bubbles while the icon spins like a slot machine; then
// a tube of serum shoots up round it, and it comes out as something else (with gold and stars if it's a really expensive one).
import * as THREE from 'three';
import { pt, burst, glow } from './jaeger.js?v=2';

let C = null;
const rr = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, HALF = Math.PI / 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), out3 = f => 1 - (1 - f) ** 3;
const TEAL = 0x35f0b8, VIO = 0xa06bff, PINK = 0xff6fb5, GOLD = 0xffc83a, ROLL = 1.3;   // ROLL: seconds of slot machine before a turn
const icons = new Map(), seats = new Map();
function iconTex(icon) {
  if (icons.has(icon)) return icons.get(icon);
  const c = document.createElement('canvas'); c.width = c.height = 128; const k = c.getContext('2d');
  k.fillStyle = '#123a34'; k.beginPath(); k.arc(64, 64, 60, 0, TAU); k.fill(); k.fillStyle = '#e9fff7'; k.beginPath(); k.arc(64, 64, 52, 0, TAU); k.fill();
  k.fillStyle = 'rgba(53,240,184,.28)'; k.beginPath(); k.arc(64, 64, 52, .15, Math.PI - .15); k.fill(); k.fillStyle = '#000';
  k.font = '62px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(icon, 64, 69);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; icons.set(icon, t); return t;
}
const icon = role => iconTex(C.S.ROLES[role]?.icon || '🧪');
const SEG = 60; let ringG = null;
function make(o) {
  ringG ||= new THREE.RingGeometry(.53, .6, SEG, 1, HALF, TAU);
  const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: icon(o.userData.t.spec.role), transparent: true, depthWrite: false, depthTest: false, toneMapped: false })); badge.renderOrder = 8;
  const mk = (color, op) => { const m = new THREE.Mesh(ringG.clone(), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.rotation.x = -HALF; m.raycast = () => {}; return m; };
  const v = { badge, back: mk(0x0d2a2a, .5), ring: mk(TEAL, .95), pop: 0, roll: 0, n: 0 }; badge.raycast = () => {}; C.board().add(badge, v.back, v.ring); return v;
}
function drop(v) { for (const m of [v.badge, v.back, v.ring]) { m.material.dispose(); if (m.isMesh) m.geometry.dispose(); m.removeFromParent(); } }

const EVENTS = {
  morph(ev) {   // siege.js has just rebuilt the pet (that's what drops the old tower's aura), so it starts this fresh
    const o = C.towerObjs.get(ev.id); if (!o) return; const { x, z } = o.position, H = C.height(o), big = ev.big, a = big ? GOLD : TEAL, b = big ? 0xfff2b0 : VIO, v = seats.get(ev.id);
    if (v) { v.pop = 1; v.badge.material.map = icon(ev.role); } o.userData.pm = 1;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 1, 28, 1, true), new THREE.MeshBasicMaterial({ color: a, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); tube.renderOrder = 5;
    C.gfx(tube, .5, f => { const h = (H + .5) * out3(Math.min(1, f * 2.2)); tube.scale.set(1 + .25 * f, h, 1 + .25 * f); tube.position.set(x, .12 + h / 2, z); tube.material.opacity = .55 * (1 - f) ** 1.2; if (f >= 1) { tube.geometry.dispose(); tube.material.dispose(); } });
    for (let i = 0; i < 26; i++) { const sd = i % 2, w = (i >> 1) * .62 + sd * Math.PI; pt(0, x + Math.sin(w) * .5, .16 + (i >> 1) * H * .075, z + Math.cos(w) * .5, 0, 1.1, 0, rr(.55, .75), .15, .05, sd ? a : b, 1, { orb: [x, z, 7, -.15], hard: .9 }); }   // two strands winding up round it
    burst(0, 12, x, .3, z, 2, 1.3, .8, .5, [0xd8fff2, a, b], { dr: 3, hard: .1 }); burst(0, 14, x, H * .6, z, 2.4, 3.6, .7, .13, [a, b, PINK], { g: 9, hard: .95 });
    glow(x, H * .5, z, 2.1, a, .2, .85); C.shockRing(x, z, big ? 1.7 : 1.1, a, .42); C.shake(big ? .12 : .04);
    if (big) { for (let i = 0; i < 9; i++) { const w = i / 9 * TAU; C.twinkle(x + Math.sin(w) * .7, H * .5 + rr(-.2, .7), z + Math.cos(w) * .7, .55, GOLD, rr(.45, .8), .5); } burst(1, 16, x, H * .7, z, 2.6, 4.6, .9, .13, [GOLD, 0xfff2b0], { g: 8 }); }
  },
};
export function initPatient(tools) {
  C = tools;
  return {
    has: k => k in EVENTS, event(ev) { EVENTS[ev.e](ev); }, reset() { for (const v of seats.values()) drop(v); seats.clear(); },
    sync(alpha, dt, time) {
      const G = C.G(), gdt = C.paused() ? 0 : dt * C.speed();
      for (const o of C.towerObjs.values()) {
        const u = o.userData, t = u.t; if (!t?.spec.home) continue;
        let v = seats.get(t.id); if (v && v.badge.parent !== C.board()) { drop(v); v = null; } if (!v) seats.set(t.id, v = make(o));
        const { x, z } = o.position, H = C.height(o), every = C.S.ROLES.Patient.turn.every * C.S.TPS, left = t.next == null ? every : Math.max(0, t.next - G.tick - alpha), others = G.towers.filter(q => !q.spec.home), rolling = others.length && left < ROLL * C.S.TPS && t.next != null, k = rolling ? 1 - left / (ROLL * C.S.TPS) : 0;
        v.pop = Math.max(0, v.pop - gdt * 2.6);
        if (rolling) {   // the slot machine: slower and slower
          if (!v.on) { v.on = 1; if (gdt) C.sfx('ptRoll', (x / G.w) * 2 - 1); }
          v.roll -= gdt; if (v.roll <= 0 && gdt) { v.roll = .05 + .13 * k * k; v.badge.material.map = icon(others[Math.floor(Math.random() * others.length)].spec.role); v.pop = Math.max(v.pop, .3); }
          if (Math.random() < gdt * (8 + 26 * k)) { const a = rr(0, TAU), r = rr(.1, .42); pt(0, x + Math.sin(a) * r, .2, z + Math.cos(a) * r, 0, rr(.8, 1.7), 0, rr(.5, .9), .06, rr(.12, .22), Math.random() < .6 ? TEAL : VIO, .85, { hard: .9 }); }
        } else if (v.on) { v.on = 0; v.badge.material.map = icon(t.spec.role); }
        // the bubble bobs over its head; the ring round its feet runs out
        v.badge.position.set(x, .14 + H + .3 + Math.sin(time * 2.2 + t.id) * .03, z); v.badge.scale.setScalar(.42 * (1 + .55 * Math.sin(v.pop * Math.PI) + .1 * k));
        v.back.position.set(x, .165, z); v.ring.position.set(x, .172, z); v.ring.geometry.setDrawRange(0, 6 * Math.ceil(SEG * clamp(left / every))); v.ring.material.color.setHex(rolling && Math.sin(time * 26) > 0 ? PINK : TEAL); v.ring.visible = v.back.visible = others.length > 0;
        // shaking harder and harder, then stretched tall as it comes out
        u.pm = Math.max(0, (u.pm || 0) - gdt * 2.4); const m = u.pm, st = Math.sin(m * Math.PI * 3) * m * .3;
        o.scale.set(1 - st * .5, 1 + st, 1 - st * .5); o.rotation.z = rolling && gdt ? Math.sin(time * 48 + t.id) * .1 * k : 0; o.position.x = t.x + (rolling && gdt ? Math.sin(time * 61) * .035 * k : 0);
      }
      for (const [id, v] of seats) if (!C.towerObjs.has(id)) { drop(v); seats.delete(id); }
    },
  };
}
