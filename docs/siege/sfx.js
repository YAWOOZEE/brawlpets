// Pet Siege sound effects: every sound is synthesized live with Web Audio (no files to download).
// Sound is local to each player's device and never touches the game state, so it can't split a duo.
// Crowd control: each sound has a minimum gap (longer at 2x/3x speed), a little random pitch so repeats
// don't sound robotic, and a cap on voices playing at once; big rare sounds are louder and always get through.

const KEY = 'siege.sfx';          // localStorage: '1' full, '0.4' low, '0' muted
const LEVELS = [1, 0.4, 0];
let ctx = null, master = null, noiseBuf = null, voices = 0, speed = 1;
let level = (() => { const v = parseFloat(localStorage.getItem(KEY)); return LEVELS.includes(v) ? v : 1; })();
const lastAt = new Map();

export const sfxLevel = () => level;
export function cycleSfx() {
  level = LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length];
  localStorage.setItem(KEY, String(level));
  if (master) master.gain.value = level * 0.9;
  if (level) play('ui');
  return level;
}
export const setSfxSpeed = v => { speed = v || 1; };

// Browsers only allow sound after the player touches the page, so the audio starts on the first tap or key.
export function unlockSfx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = level * 0.9;
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}
addEventListener('pointerdown', unlockSfx, { passive: true });
addEventListener('keydown', unlockSfx);
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });

// ---- building blocks -------------------------------------------------------------------------------------------
const R = (a, b) => a + Math.random() * (b - a);
function out(pan, dur) {   // a voice's output: its own pan, counted toward the voice cap until it ends
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
  if (p.pan) p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(master); voices++;
  setTimeout(() => { voices--; p.disconnect(); }, (dur + 0.1) * 1000);
  return p;
}
function env(g, t, peak, a, d) {   // quick attack, exponential-ish decay
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
// A pitched tone that slides from f0 to f1. vib: [rate Hz, depth Hz] wobble.
function tone(dst, { type = 'sine', f0, f1 = f0, t = 0, a = 0.005, d = 0.15, v = 0.2, vib = null, lp = 0 }) {
  const now = ctx.currentTime + t, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + a + d);
  if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib[0]; lg.gain.value = vib[1]; l.connect(lg).connect(o.frequency); l.start(now); l.stop(now + a + d + 0.05); }
  env(g, now, v, a, d);
  let n = o; if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; n = o.connect(f); }
  n.connect(g).connect(dst); o.start(now); o.stop(now + a + d + 0.05);
}
// Filtered noise: hisses, cracks, booms and splats. ff0 -> ff1 sweeps the filter.
function noise(dst, { kind = 'lowpass', ff0, ff1 = ff0, q = 1, t = 0, a = 0.003, d = 0.2, v = 0.2 }) {
  const now = ctx.currentTime + t, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = kind; f.Q.value = q; f.frequency.setValueAtTime(ff0, now); f.frequency.exponentialRampToValueAtTime(Math.max(30, ff1), now + a + d);
  env(g, now, v, a, d);
  s.connect(f).connect(g).connect(dst); s.start(now, Math.random() * 0.8); s.stop(now + a + d + 0.05);
}

// A coin ringing: a struck disc's partials are not in tune with each other, and the high ones die first.
function clink(dst, f, t = 0, v = 0.05, d = 0.2) {
  [[1, 1, 1], [1.52, 0.6, 0.7], [2.31, 0.35, 0.45]].forEach(([m, k, l]) => { if (f * m < 15000) tone(dst, { f0: f * m, f1: f * m * 0.995, t, a: 0.001, d: d * l, v: v * k }); });
}
function coinRow(o, p, n) {
  const up = [1, 1.12, 1.26][n];
  noise(o, { kind: 'bandpass', ff0: 1900 * up, ff1: 500, q: 0.8, a: 0.001, d: 0.07, v: 0.26 });   // the pump: a tight knock of air...
  tone(o, { f0: 210 * up * p, f1: 75, a: 0.002, d: 0.1, v: 0.24 });                               // ...with weight behind it
  noise(o, { kind: 'highpass', ff0: 6500, ff1: 9000, a: 0.002, d: 0.09, v: 0.08 });
  for (let i = 0; i < 4; i++) clink(o, [1865, 2349, 2794, 3520][i] * up * R(0.97, 1.03), i * 0.013, 0.034, n === 2 ? 0.34 : 0.15);
}

// ---- the sounds ------------------------------------------------------------------------------------------------
// gap: minimum ms between two of this sound (x speed), big: always plays even when many voices are busy.
const SOUNDS = {
  // Damage Dealer: a bright laser "pew"
  dd: { gap: 70, len: 0.14, fn: (o, p) => { tone(o, { type: 'square', f0: 1100 * p, f1: 380 * p, d: 0.11, v: 0.07, lp: 3200 }); } },
  // Marksman: a sharp rifle crack with a ringing tail
  marks: { gap: 90, len: 0.4, fn: (o, p) => {
    noise(o, { kind: 'highpass', ff0: 2200, ff1: 900, d: 0.07, v: 0.32 });
    noise(o, { kind: 'lowpass', ff0: 1400, ff1: 200, t: 0.01, d: 0.3, v: 0.14 });
    tone(o, { type: 'triangle', f0: 2400 * p, f1: 1600 * p, d: 0.22, v: 0.04 });
  } },
  // Artillery: a deep mortar thump going up...
  artyFire: { gap: 120, len: 0.3, fn: (o, p) => {
    tone(o, { f0: 150 * p, f1: 55, d: 0.2, v: 0.32 });
    noise(o, { ff0: 700, ff1: 150, d: 0.18, v: 0.16 });
  } },
  // ...and the boom when it lands
  artyBoom: { gap: 110, len: 0.7, big: true, fn: (o, p) => {
    noise(o, { ff0: 1600, ff1: 120, a: 0.004, d: 0.55, v: 0.42 });
    tone(o, { f0: 95 * p, f1: 32, d: 0.45, v: 0.4 });
    noise(o, { kind: 'bandpass', ff0: 300, ff1: 80, q: 0.8, t: 0.05, d: 0.5, v: 0.14 });
  } },
  // Controller: a wobbly "bwoing" (the slow)
  ctrl: { gap: 90, len: 0.3, fn: (o, p) => { tone(o, { type: 'sine', f0: 620 * p, f1: 210 * p, d: 0.24, v: 0.14, vib: [26, 60] }); } },
  // Assassin: a fast blade swish
  assn: { gap: 55, len: 0.12, fn: (o, p) => { noise(o, { kind: 'bandpass', ff0: 2500 * p, ff1: 7000 * p, q: 3, a: 0.02, d: 0.07, v: 0.22 }); } },
  // Support: a soft healing chime
  supp: { gap: 140, len: 0.5, fn: (o, p) => {
    tone(o, { type: 'triangle', f0: 1320 * p, d: 0.35, v: 0.05 });
    tone(o, { type: 'sine', f0: 1980 * p, t: 0.04, d: 0.3, v: 0.035 });
  } },
  // Tank: a heavy ground stomp
  stomp: { gap: 120, len: 0.4, fn: (o, p) => {
    tone(o, { f0: 110 * p, f1: 38, d: 0.3, v: 0.42 });
    noise(o, { ff0: 500, ff1: 90, d: 0.25, v: 0.2 });
  } },
  // Festive: an icy shimmer as the freeze ring goes out
  frost: { gap: 160, len: 0.8, big: true, fn: (o, p) => {
    for (let i = 0; i < 5; i++) tone(o, { f0: R(2200, 4200) * p, t: i * 0.04, d: R(0.3, 0.55), v: 0.035 });
    noise(o, { kind: 'highpass', ff0: 5000, ff1: 9000, a: 0.02, d: 0.5, v: 0.07 });
    tone(o, { type: 'triangle', f0: 880 * p, f1: 1320 * p, d: 0.25, v: 0.05 });
  } },
  // Artist: a soft note from a pentatonic scale, so overlapping beats still sound musical
  note: { gap: 220, len: 0.5, fn: (o) => {
    const f = [523, 587, 659, 784, 880, 1047][Math.floor(Math.random() * 6)];
    tone(o, { type: 'triangle', f0: f, d: 0.4, v: 0.06 }); tone(o, { f0: f * 2, t: 0.01, d: 0.2, v: 0.015 });
  } },
  // Candy: a gentle "fwoop" as the bottle is tossed, with a liquid slosh
  candyLob: { gap: 160, len: 0.45, fn: (o, p) => {
    tone(o, { f0: 260 * p, f1: 720 * p, a: 0.02, d: 0.28, v: 0.1 });
    tone(o, { f0: 420 * p, f1: 300 * p, t: 0.08, d: 0.15, v: 0.04, vib: [18, 50] });
  } },
  // Candy landing: the glass shatters, then a thick gloopy splat and a few bubbles
  candyPop: { gap: 140, len: 1.1, big: true, fn: (o, p) => {
    noise(o, { kind: 'highpass', ff0: 3500, ff1: 6000, d: 0.12, v: 0.22 });
    for (let i = 0; i < 6; i++) tone(o, { f0: R(3000, 6500), t: R(0, 0.09), d: R(0.08, 0.2), v: 0.03 });
    noise(o, { ff0: 900, ff1: 120, q: 4, t: 0.02, d: 0.35, v: 0.3 });
    tone(o, { f0: 240 * p, f1: 55, t: 0.02, d: 0.28, v: 0.3 });
    for (let i = 0; i < 4; i++) { const f = R(280, 520); tone(o, { f0: f, f1: f * 1.9, t: 0.2 + i * R(0.08, 0.14), d: 0.06, v: 0.06 }); }
  } },
  // Kaiju: a huge low blast
  kaiju: { gap: 150, len: 0.8, big: true, fn: (o, p) => {
    tone(o, { type: 'sawtooth', f0: 110 * p, f1: 40, d: 0.5, v: 0.22, lp: 900 });
    noise(o, { ff0: 2200, ff1: 150, d: 0.6, v: 0.36 });
    tone(o, { f0: 70, f1: 28, d: 0.6, v: 0.35 });
  } },
  // Atomic Breath: a charging hum that builds into a roaring beam
  beam: { gap: 400, len: 2.2, big: true, fn: (o) => {
    tone(o, { type: 'sawtooth', f0: 70, f1: 220, a: 0.5, d: 1.4, v: 0.18, lp: 2400 });
    tone(o, { type: 'square', f0: 140, f1: 440, a: 0.5, d: 1.3, v: 0.05, lp: 3000 });
    noise(o, { kind: 'bandpass', ff0: 400, ff1: 3200, q: 0.7, a: 0.6, d: 1.4, v: 0.25 });
  } },
  // Kaiju abilities without their own sound: a whoosh with a low rumble
  ability: { gap: 300, len: 1.2, big: true, fn: (o, p) => {
    noise(o, { kind: 'bandpass', ff0: 300, ff1: 2600, q: 0.8, a: 0.15, d: 0.8, v: 0.3 });
    tone(o, { type: 'sawtooth', f0: 90 * p, f1: 45, a: 0.05, d: 0.9, v: 0.14, lp: 700 });
  } },
  // Electric chains and Triple Bolt: a crackling zap
  zap: { gap: 70, len: 0.2, fn: (o, p) => {
    tone(o, { type: 'sawtooth', f0: R(1200, 1800) * p, f1: 300, d: 0.1, v: 0.06, vib: [90, 400] });
    noise(o, { kind: 'highpass', ff0: 3000, d: 0.06, v: 0.08 });
  } },
  bolt: { gap: 120, len: 0.6, big: true, fn: (o) => {
    noise(o, { kind: 'highpass', ff0: 1800, ff1: 500, d: 0.25, v: 0.35 });
    tone(o, { type: 'sawtooth', f0: 2200, f1: 120, d: 0.35, v: 0.12, vib: [70, 600] });
    tone(o, { f0: 80, f1: 35, t: 0.03, d: 0.4, v: 0.3 });
  } },
  // Olympian pea: a peashooter-style hollow cork "thwomp": a puff of air out of the stem, a round hollow pop
  // that drops in pitch, and a soft low body thump under it
  pea: { gap: 70, len: 0.2, fn: (o, p) => {
    noise(o, { kind: 'bandpass', ff0: 900 * p, ff1: 380 * p, q: 1.6, a: 0.004, d: 0.06, v: 0.22 });
    tone(o, { type: 'triangle', f0: 560 * p, f1: 230 * p, a: 0.004, d: 0.075, v: 0.2 });
    tone(o, { f0: 170 * p, f1: 85 * p, t: 0.005, d: 0.08, v: 0.22 });
  } },
  // Olympian lightning call: static crackles building up under a rising heavenly shimmer (two notes a fifth apart)
  charge: { gap: 200, len: 0.45, fn: (o) => {
    noise(o, { kind: 'highpass', ff0: 2500, ff1: 6000, a: 0.3, d: 0.1, v: 0.06 });
    for (let i = 0; i < 5; i++) noise(o, { kind: 'bandpass', ff0: R(3000, 7000), q: 6, t: R(0.03, 0.32), d: 0.02, v: 0.12 });
    tone(o, { type: 'triangle', f0: 523, f1: 1046, a: 0.3, d: 0.1, v: 0.035 });
    tone(o, { type: 'triangle', f0: 784, f1: 1568, a: 0.3, d: 0.1, v: 0.025 });
  } },
  // Olympian lightning strike: a white-hot crack, an electric sizzle, a deep boom, thunder rolling away in two echoes,
  // and a little golden chime on top (it's a god's bolt)
  thunder: { gap: 200, len: 2.0, big: true, fn: (o) => {
    noise(o, { kind: 'highpass', ff0: 3000, ff1: 900, a: 0.001, d: 0.12, v: 0.5 });
    tone(o, { type: 'sawtooth', f0: 2800, f1: 160, d: 0.22, v: 0.1, vib: [110, 800] });
    noise(o, { ff0: 900, ff1: 90, t: 0.03, a: 0.02, d: 0.9, v: 0.45 });
    tone(o, { f0: 75, f1: 32, t: 0.03, d: 0.9, v: 0.38 });
    noise(o, { ff0: 420, ff1: 70, t: 0.32, a: 0.12, d: 0.7, v: 0.2 });
    noise(o, { ff0: 300, ff1: 60, t: 0.7, a: 0.15, d: 0.9, v: 0.12 });
    [1568, 2093, 2637].forEach((f, i) => tone(o, { type: 'triangle', f0: f, t: 0.05 + i * 0.04, d: 0.5, v: 0.03 }));
  } },
  // Gem Fossil claw swipe: an airy "shhk" whoosh across the cone, a gritty scrape of claws, a short thud as they land
  // and a tiny crystalline glint at the end
  claw: { gap: 90, len: 0.25, fn: (o, p) => {
    noise(o, { kind: 'bandpass', ff0: 1100 * p, ff1: 4600 * p, q: 1.3, a: 0.035, d: 0.08, v: 0.24 });
    noise(o, { kind: 'highpass', ff0: 4200, ff1: 2400, q: 4, t: 0.03, a: 0.003, d: 0.06, v: 0.14 });
    tone(o, { f0: 160 * p, f1: 70, t: 0.035, d: 0.1, v: 0.16 });   // the claws landing: a short meaty thud
    tone(o, { type: 'triangle', f0: 3100 * p, f1: 2900 * p, t: 0.08, d: 0.08, v: 0.02 });
  } },
  // Gem Fossil crystal bursting out of the ground: a deep earthy crunch and rumble, then a huge glassy chime that rings
  // upward (a bright crystal chord) with a shimmer on top
  crystal: { gap: 150, len: 1.2, big: true, fn: (o, p) => {
    noise(o, { ff0: 900, ff1: 80, a: 0.004, d: 0.35, v: 0.4 });
    tone(o, { f0: 110 * p, f1: 45, d: 0.35, v: 0.35 });
    noise(o, { kind: 'bandpass', ff0: 2400, ff1: 1200, q: 2, a: 0.002, d: 0.08, v: 0.22 });
    [1319, 1661, 1976, 2637].forEach((f, i) => tone(o, { type: i % 2 ? 'sine' : 'triangle', f0: f * 0.94 * p, f1: f * p, t: 0.05 + i * 0.035, a: 0.004, d: 0.75 - i * 0.1, v: 0.05 }));
    noise(o, { kind: 'highpass', ff0: 6000, ff1: 9000, t: 0.08, a: 0.05, d: 0.5, v: 0.05 });
  } },
  // Gem Fossil crystal shattering: a sharp glassy crash, a scatter of little shards tinkling down at random pitches, and a
  // low thud under it
  shatter: { gap: 120, len: 1.0, big: true, fn: (o, p) => {
    noise(o, { kind: 'highpass', ff0: 5000, ff1: 1800, a: 0.001, d: 0.2, v: 0.42 });
    noise(o, { kind: 'bandpass', ff0: 3200, ff1: 1500, q: 3, a: 0.002, d: 0.12, v: 0.2 });
    tone(o, { f0: 140 * p, f1: 50, d: 0.25, v: 0.3 });
    for (let i = 0; i < 10; i++) tone(o, { type: 'sine', f0: R(2600, 6200), t: 0.02 + R(0, 0.55) * (i / 10 + 0.2), a: 0.001, d: R(0.05, 0.16), v: R(0.025, 0.05) });
  } },
  // Finish bursts (Meteor fire, Toxic clouds): a small pop of flame
  burst: { gap: 110, len: 0.35, fn: (o, p) => { noise(o, { ff0: 1800 * p, ff1: 250, d: 0.22, v: 0.14 }); } },
  crit: { gap: 90, len: 0.2, fn: (o) => { tone(o, { type: 'square', f0: 1760, f1: 2640, d: 0.08, v: 0.04, lp: 5000 }); } },
  // A pest popping: a tiny bubbly plink
  pop: { gap: 40, len: 0.12, fn: (o, p) => { tone(o, { f0: 600 * p, f1: 1250 * p, d: 0.06, v: 0.09 }); } },
  bossPop: { gap: 300, len: 1.6, big: true, fn: (o) => {
    noise(o, { ff0: 2500, ff1: 100, d: 1.0, v: 0.45 }); tone(o, { f0: 120, f1: 30, d: 0.9, v: 0.45 });
    [523, 659, 784, 1047].forEach((f, i) => tone(o, { type: 'triangle', f0: f, t: 0.25 + i * 0.09, d: 0.4, v: 0.08 }));
  } },
  leak: { gap: 350, len: 0.35, big: true, fn: (o) => { tone(o, { type: 'square', f0: 150, f1: 95, d: 0.26, v: 0.08, lp: 1200 }); } },
  farm: { gap: 160, len: 0.3, fn: (o, p) => { tone(o, { type: 'square', f0: 1320 * p, d: 0.05, v: 0.03, lp: 4000 }); tone(o, { type: 'square', f0: 1760 * p, t: 0.06, d: 0.14, v: 0.03, lp: 4000 }); } },
  lucky: { gap: 160, len: 0.45, big: true, fn: (o) => { [1320, 1760, 2093, 2637].forEach((f, i) => tone(o, { type: 'square', f0: f, t: i * 0.05, d: 0.12, v: 0.03, lp: 5000 })); } },
  summon: { gap: 250, len: 0.5, fn: (o, p) => { tone(o, { type: 'triangle', f0: 180 * p, f1: 120 * p, a: 0.05, d: 0.35, v: 0.1, vib: [7, 12] }); } },
  place: { gap: 80, len: 0.25, big: true, fn: (o) => { tone(o, { f0: 220, f1: 90, d: 0.12, v: 0.25 }); tone(o, { f0: 700, f1: 1100, t: 0.03, d: 0.08, v: 0.06 }); } },
  upgrade: { gap: 80, len: 0.4, big: true, fn: (o) => { [660, 880, 1320].forEach((f, i) => tone(o, { type: 'triangle', f0: f, t: i * 0.06, d: 0.16, v: 0.09 })); } },
  sell: { gap: 80, len: 0.3, big: true, fn: (o) => { tone(o, { type: 'square', f0: 988, d: 0.06, v: 0.05, lp: 4000 }); tone(o, { type: 'square', f0: 1319, t: 0.07, d: 0.2, v: 0.05, lp: 4000 }); } },
  wave: { gap: 500, len: 0.7, big: true, fn: (o) => { tone(o, { type: 'triangle', f0: 440, d: 0.16, v: 0.12 }); tone(o, { type: 'triangle', f0: 660, t: 0.16, d: 0.35, v: 0.12 }); } },
  bossWave: { gap: 500, len: 2.0, big: true, fn: (o) => {
    tone(o, { type: 'sawtooth', f0: 73, f1: 55, a: 0.3, d: 1.5, v: 0.2, lp: 600, vib: [5, 3] });
    tone(o, { type: 'sawtooth', f0: 110, f1: 82, a: 0.3, d: 1.5, v: 0.1, lp: 800 });
    noise(o, { ff0: 300, ff1: 80, a: 0.4, d: 1.4, v: 0.18 });
  } },
  // Space Titan throwing its cosmic ball: a deep "whum" as it gathers, a slow wobbling space hum (two detuned voices
  // beating against each other), a soft rushing launch and a high starry shimmer that twinkles over it
  orb: { gap: 250, len: 1.4, big: true, fn: (o, p) => {
    tone(o, { f0: 55 * p, f1: 130 * p, a: 0.12, d: 0.5, v: 0.34 });
    tone(o, { type: 'sawtooth', f0: 98 * p, f1: 82 * p, a: 0.08, d: 1.1, v: 0.07, lp: 900, vib: [5, 6] });
    tone(o, { type: 'sawtooth', f0: 99.5 * p, f1: 83 * p, a: 0.08, d: 1.1, v: 0.07, lp: 900, vib: [6.3, 5] });
    noise(o, { kind: 'bandpass', ff0: 250, ff1: 1600, q: 0.8, a: 0.18, d: 0.55, v: 0.22 });
    [1568, 1976, 2349, 2960, 3136].forEach((f, i) => tone(o, { f0: f * p, f1: f * 1.02 * p, t: 0.1 + i * 0.07, a: 0.01, d: 0.5, v: 0.028, vib: [11, 18] }));
  } },
  // the pest swallowing the ball: an inhale that swells up (a backwards-sounding hiss), then a deep warbling gulp that
  // sinks away, and a glassy chord sliding down after it
  absorb: { gap: 150, len: 1.3, big: true, fn: (o, p) => {
    noise(o, { kind: 'bandpass', ff0: 400, ff1: 4200, q: 1.2, a: 0.22, d: 0.06, v: 0.26 });
    tone(o, { type: 'triangle', f0: 620 * p, f1: 70 * p, t: 0.2, a: 0.01, d: 0.6, v: 0.24, vib: [16, 40] });
    tone(o, { f0: 90 * p, f1: 40, t: 0.2, a: 0.01, d: 0.7, v: 0.3 });
    [1047, 1319, 1568].forEach((f, i) => tone(o, { f0: f * p, f1: f * 0.5 * p, t: 0.24 + i * 0.04, a: 0.01, d: 0.8, v: 0.035, vib: [7, 12] }));
  } },
  // each pulse of the absorbed ball eating into the pest: a soft hollow throb
  drain: { gap: 110, len: 0.35, fn: (o, p) => {
    tone(o, { f0: 240 * p, f1: 150 * p, a: 0.01, d: 0.22, v: 0.13, vib: [22, 25] });
    tone(o, { type: 'triangle', f0: 1760 * p, f1: 1500 * p, t: 0.02, a: 0.005, d: 0.18, v: 0.025 });
  } },
  // a black hole tearing open: a sub-bass drop that keeps sinking, a dark detuned drone that wobbles slower and slower,
  // a long inhaling rush of air, and an eerie whistle bending down
  hole: { gap: 500, len: 3.4, big: true, fn: (o, p) => {
    tone(o, { f0: 95 * p, f1: 28, a: 0.05, d: 2.6, v: 0.4 });
    tone(o, { type: 'sawtooth', f0: 55 * p, f1: 41 * p, a: 0.3, d: 2.6, v: 0.11, lp: 420, vib: [3, 3] });
    tone(o, { type: 'sawtooth', f0: 56 * p, f1: 40 * p, a: 0.3, d: 2.6, v: 0.11, lp: 420, vib: [1.7, 4] });
    noise(o, { kind: 'bandpass', ff0: 5000, ff1: 220, q: 1.4, a: 0.9, d: 2.0, v: 0.22 });
    tone(o, { f0: 1900 * p, f1: 520 * p, t: 0.15, a: 0.4, d: 2.2, v: 0.035, vib: [6, 30] });
  } },
  // a pest getting pulled in: a quick rising slurp with a little twist of pitch
  suck: { gap: 70, len: 0.4, fn: (o, p) => {
    noise(o, { kind: 'bandpass', ff0: 500, ff1: 3800, q: 2.5, a: 0.12, d: 0.12, v: 0.18 });
    tone(o, { type: 'triangle', f0: 300 * p, f1: 1300 * p, a: 0.02, d: 0.22, v: 0.07, vib: [28, 60] });
  } },
  // the black hole bursting: everything goes quiet for a split second (a tiny reverse swell), then a huge deep boom with a
  // crack on top, a rush of debris, and a bright cosmic chord ringing out as the stars scatter
  holeBoom: { gap: 300, len: 2.6, big: true, fn: (o, p) => {
    noise(o, { kind: 'highpass', ff0: 600, ff1: 6000, a: 0.18, d: 0.02, v: 0.12 });
    noise(o, { ff0: 2400, ff1: 50, t: 0.2, a: 0.004, d: 1.4, v: 0.6 });
    tone(o, { f0: 120 * p, f1: 26, t: 0.2, a: 0.004, d: 1.3, v: 0.5 });
    noise(o, { kind: 'highpass', ff0: 3500, ff1: 1200, t: 0.2, a: 0.002, d: 0.12, v: 0.3 });
    noise(o, { kind: 'bandpass', ff0: 3000, ff1: 500, q: 0.6, t: 0.25, a: 0.05, d: 0.9, v: 0.16 });
    [523, 784, 1047, 1568, 2093].forEach((f, i) => tone(o, { type: i % 2 ? 'triangle' : 'sine', f0: f * 0.97 * p, f1: f * p, t: 0.26 + i * 0.05, a: 0.01, d: 1.4 - i * 0.15, v: 0.045, vib: [5 + i, 6] }));
  } },
  // a ball with nothing left to chase fading out: a soft sparkly fizz
  // Sloth blowing its bubble: a slow breathy blow, then a soft wobbly "bloop" swelling up as the bubble grows
  blow: { gap: 200, len: 0.9, fn: (o, p) => {
    noise(o, { kind: 'bandpass', ff0: 700, ff1: 1400, q: 0.7, a: 0.12, d: 0.35, v: 0.12 });
    tone(o, { f0: 260 * p, f1: 520 * p, t: 0.12, a: 0.08, d: 0.45, v: 0.13, vib: [7, 18] });
    tone(o, { type: 'triangle', f0: 780 * p, f1: 1170 * p, t: 0.2, a: 0.05, d: 0.35, v: 0.03, vib: [9, 25] });
  } },
  // the bubble popping on a pest: a bright wet "pop" with a tiny click, droplets tinkling and a soft splash of foam
  bpop: { gap: 80, len: 0.5, fn: (o, p) => {
    tone(o, { f0: 700 * p, f1: 2400 * p, a: 0.002, d: 0.06, v: 0.22 });
    noise(o, { kind: 'highpass', ff0: 3000, ff1: 7000, a: 0.001, d: 0.04, v: 0.2 });
    noise(o, { kind: 'bandpass', ff0: 2200, ff1: 700, q: 1, t: 0.03, a: 0.005, d: 0.22, v: 0.1 });
    [2637, 3136, 3951].forEach((f, i) => tone(o, { f0: f * p, f1: f * 0.9 * p, t: 0.05 + i * 0.04, a: 0.002, d: 0.09, v: 0.03 }));
  } },
  // a pest dozing off: a music-box lullaby falling asleep (three soft notes, slowing down), a sleepy yawn and a low hum
  lull: { gap: 400, len: 1.8, big: true, fn: (o, p) => {
    [[784, 0], [659, 0.2], [523, 0.46]].forEach(([f, t]) => { tone(o, { type: 'triangle', f0: f * p, t, a: 0.005, d: 0.7, v: 0.07 }); tone(o, { f0: f * 2 * p, t, a: 0.003, d: 0.35, v: 0.02 }); });
    noise(o, { kind: 'bandpass', ff0: 900, ff1: 300, q: 2, t: 0.1, a: 0.35, d: 0.8, v: 0.07 });
    tone(o, { type: 'sawtooth', f0: 220 * p, f1: 150 * p, t: 0.1, a: 0.3, d: 0.9, v: 0.035, lp: 600, vib: [4, 6] });
    tone(o, { f0: 98, f1: 92, t: 0.4, a: 0.3, d: 1.0, v: 0.08 });
  } },
  // each pulse of dream damage: a dreamy celesta twinkle with an airy shimmer, sinking a little each time
  dream: { gap: 90, len: 0.6, fn: (o, p) => {
    const r = [1047, 1175, 1319, 1568][(Math.random() * 4) | 0] * p;
    tone(o, { f0: r, f1: r * 0.985, a: 0.003, d: 0.45, v: 0.05, vib: [6, 8] });
    tone(o, { type: 'triangle', f0: r * 1.5, a: 0.003, d: 0.25, v: 0.025 });
    tone(o, { f0: 330 * p, f1: 220 * p, a: 0.01, d: 0.25, v: 0.07 });
    noise(o, { kind: 'highpass', ff0: 6000, ff1: 4000, a: 0.05, d: 0.3, v: 0.04 });
  } },
  // a bubble with nothing to chase drifting apart: a tiny soft pop
  bubFizz: { gap: 120, len: 0.3, fn: (o, p) => {
    tone(o, { f0: 900 * p, f1: 1800 * p, a: 0.002, d: 0.05, v: 0.1 });
    noise(o, { kind: 'highpass', ff0: 4000, ff1: 6000, a: 0.001, d: 0.1, v: 0.05 });
  } },
  // Envy spitting its cloud: a snake's hiss swelling into a long aerosol spray, a rattling tail and a low, gassy whoomph
  spray: { gap: 130, len: 1.5, fn: (o, p) => {
    noise(o, { kind: 'highpass', ff0: 5200, ff1: 3600, a: 0.05, d: 0.35, v: 0.13 });
    noise(o, { kind: 'bandpass', ff0: 3400 * p, ff1: 900, q: 0.8, t: 0.06, a: 0.08, d: 1.0, v: 0.17 });
    noise(o, { ff0: 900, ff1: 180, t: 0.05, a: 0.06, d: 0.7, v: 0.2 });
    tone(o, { f0: 130 * p, f1: 62, t: 0.04, a: 0.03, d: 0.5, v: 0.16 });
    for (let i = 0; i < 7; i++) noise(o, { kind: 'bandpass', ff0: 6500 * p, q: 5, t: i * 0.032, a: 0.002, d: 0.018, v: 0.12 * (1 - i * 0.1) });
    tone(o, { type: 'sawtooth', f0: 330 * p, f1: 208 * p, t: 0.05, a: 0.08, d: 0.45, v: 0.022, lp: 900, vib: [23, 30] });
  } },
  // each pulse of the cloud: poison sizzling on the pests, with a few thick bubbles popping
  gas: { gap: 170, len: 0.45, fn: (o, p) => {
    noise(o, { kind: 'bandpass', ff0: 4200 * p, ff1: 2200, q: 1.4, a: 0.01, d: 0.24, v: 0.07 });
    for (let i = 0; i < 3; i++) { const f = R(240, 520); tone(o, { f0: f, f1: f * 2.1, t: i * 0.07 + R(0, 0.03), a: 0.004, d: 0.06, v: 0.09 }); }
    tone(o, { type: 'triangle', f0: 185 * p, f1: 130 * p, a: 0.01, d: 0.2, v: 0.05 });
  } },
  // a pest walking into the envious aura: a sly glassy glint sliding down a sour little interval, and a whispered hiss
  envyMark: { gap: 650, len: 0.8, fn: (o, p) => {
    tone(o, { f0: 1480 * p, f1: 1397 * p, a: 0.004, d: 0.5, v: 0.035, vib: [6, 14] });
    tone(o, { f0: 1047 * p, f1: 988 * p, t: 0.09, a: 0.004, d: 0.55, v: 0.035, vib: [5, 10] });
    noise(o, { kind: 'highpass', ff0: 4500, ff1: 6500, t: 0.04, a: 0.1, d: 0.25, v: 0.035 });
  } },
  // Greed's coin blast: three rows, each a meaty pump-action "chunk" with a spray of ringing coins, stepping up in pitch
  coinRow0: { gap: 90, len: 0.45, fn: (o, p) => coinRow(o, p, 0) },
  coinRow1: { gap: 90, len: 0.45, fn: (o, p) => coinRow(o, p, 1) },
  coinRow2: { gap: 90, len: 0.7, fn: (o, p) => coinRow(o, p, 2) },
  // a coin hitting a pest: a bright clink
  coinHit: { gap: 45, len: 0.25, fn: (o, p) => { clink(o, R(2300, 3300) * p, 0, 0.05, 0.14); noise(o, { kind: 'bandpass', ff0: 1500, ff1: 600, q: 1, a: 0.001, d: 0.045, v: 0.12 }); } },
  // a coin that missed: it lands, bounces twice and settles with a little rattle
  coinDrop: { gap: 130, len: 0.6, fn: (o, p) => { const f = R(2600, 3200) * p; [[0.05, 1], [0.2, 0.6], [0.29, 0.38], [0.34, 0.26], [0.375, 0.2], [0.4, 0.14]].forEach(([t, k]) => clink(o, f * (1 + 0.02 * k), t, 0.03 * k, 0.1)); } },
  // a pest stepping into the golden aura: a small greedy glint, two notes going up
  goldMark: { gap: 500, len: 0.5, fn: (o, p) => { clink(o, 1760 * p, 0, 0.025, 0.2); clink(o, 2637 * p, 0.07, 0.03, 0.3); } },
  // extra cash: the register's drawer thumps open, "cha-ching", and coins pour out
  goldPay: { gap: 110, len: 1.0, fn: (o, p) => {
    noise(o, { kind: 'bandpass', ff0: 2600, ff1: 1200, q: 1.5, a: 0.001, d: 0.03, v: 0.18 });
    noise(o, { kind: 'bandpass', ff0: 3400, ff1: 1800, q: 1.5, t: 0.055, a: 0.001, d: 0.03, v: 0.16 });
    tone(o, { f0: 150 * p, f1: 70, a: 0.002, d: 0.09, v: 0.14 });
    clink(o, 2093 * p, 0.08, 0.07, 0.5); clink(o, 2637 * p, 0.14, 0.075, 0.6);
    for (let i = 0; i < 7; i++) clink(o, R(2500, 4400) * p, 0.24 + i * 0.05 + R(0, 0.03), 0.026 * (1 - i * 0.09), 0.1);
  } },
  // a boss paying out: the register, a slot-machine bell, a rising fanfare and a long pour of coins
  jackpot: { gap: 800, len: 2.6, big: true, fn: (o, p) => {
    noise(o, { kind: 'bandpass', ff0: 2600, ff1: 1000, q: 1.2, a: 0.001, d: 0.05, v: 0.25 }); tone(o, { f0: 130, f1: 45, a: 0.003, d: 0.35, v: 0.3 });
    for (let i = 0; i < 14; i++) clink(o, (i % 2 ? 2489 : 2093) * p, 0.1 + i * 0.075, 0.045, 0.16);
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(o, { type: 'triangle', f0: f, t: 0.1 + i * 0.09, a: 0.006, d: 0.5, v: 0.075 }));
    for (let i = 0; i < 28; i++) clink(o, R(2400, 4800), 0.5 + i * 0.05 + R(0, 0.04), 0.03 * (1 - i / 34), 0.12);
    noise(o, { kind: 'highpass', ff0: 5000, ff1: 7500, t: 0.45, a: 0.2, d: 1.3, v: 0.05 });
  } },
  // coins landing in Greed's hands: quick soft tinks
  coinIn: { gap: 55, len: 0.16, fn: (o, p) => { clink(o, R(3000, 4200) * p, 0, 0.02, 0.08); } },
  orbFizz: { gap: 150, len: 0.6, fn: (o, p) => {
    noise(o, { kind: 'highpass', ff0: 5000, ff1: 2500, a: 0.02, d: 0.4, v: 0.08 });
    tone(o, { f0: 900 * p, f1: 300 * p, a: 0.01, d: 0.4, v: 0.05, vib: [14, 30] });
  } },
  cleared: { gap: 500, len: 0.8, big: true, fn: (o) => { [523, 659, 784, 1047].forEach((f, i) => tone(o, { type: 'triangle', f0: f, t: i * 0.08, d: 0.3, v: 0.08 })); } },
  won: { gap: 1000, len: 2.0, big: true, fn: (o) => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(o, { type: 'triangle', f0: f, t: i * 0.13, d: 0.45, v: 0.11 })); } },
  lost: { gap: 1000, len: 2.0, big: true, fn: (o) => { [392, 349, 311, 233].forEach((f, i) => tone(o, { type: 'triangle', f0: f, t: i * 0.28, d: 0.5, v: 0.11 })); } },
  ui: { gap: 50, len: 0.15, big: true, fn: (o) => { tone(o, { type: 'triangle', f0: 880, d: 0.08, v: 0.08 }); } },
};

export const sfxPlayed = {};   // how many times each sound played (for testing)
export const sfxState = () => ctx?.state || 'none';
// Plays a sound by name. pan: -1 (left) .. 1 (right).
export function play(name, pan = 0) {
  if (!level || !ctx || ctx.state !== 'running') return;
  const s = SOUNDS[name]; if (!s) return;
  const now = performance.now(), gap = s.gap * Math.max(1, speed);
  if (now - (lastAt.get(name) || -1e9) < gap) return;
  if (!s.big && voices > 22) return;
  lastAt.set(name, now);
  sfxPlayed[name] = (sfxPlayed[name] || 0) + 1;
  s.fn(out(pan * 0.6, s.len), R(0.94, 1.06));
}
