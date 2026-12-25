// Small helpers for the Safari screens: sounds made in code, buzzes and little particle bursts.
let ac = null, on = localStorage.getItem('bps_sound') !== '0';
export const soundOn = () => on;
export function toggleSound() { on = !on; localStorage.setItem('bps_sound', on ? '1' : '0'); return on; }
function tone(f0, f1, dur, { type = 'sine', vol = .16, at = 0 } = {}) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, freq, vol = .2, at = 0) {
  const t = ac.currentTime + at, n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f).connect(g).connect(ac.destination); s.start(t);
}
const S = {
  tap: () => tone(620, 880, .07, { vol: .08 }), throw: () => { noise(.16, 1800, .1); tone(300, 640, .16, { vol: .06 }); }, nice: () => tone(520, 780, .12), perfect: () => [660, 880, 1180].forEach((f, i) => tone(f, f, .13, { at: i * .06, type: 'triangle' })),
  miss: () => tone(240, 120, .18, { vol: .1 }), caught: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f * 1.01, .24, { at: i * .09, type: 'triangle' })), fled: () => [440, 370, 294].forEach((f, i) => tone(f, f * .96, .2, { at: i * .13 })),
  stand: () => [784, 988, 1175].forEach((f, i) => tone(f, f, .12, { at: i * .07, type: 'triangle' })), hit: () => { noise(.09, 900, .16); tone(180, 80, .09, { vol: .1 }); }, beat: () => tone(1180, 1480, .06, { vol: .06, type: 'triangle' }),
  charge: () => tone(120, 900, .9, { type: 'sawtooth', vol: .05 }), boom: () => { noise(.5, 700, .4); tone(160, 34, .5, { vol: .3 }); }, shield: () => { tone(900, 1500, .3, { type: 'triangle' }); tone(1350, 2100, .3, { vol: .07 }); }, swap: () => tone(330, 700, .14, { type: 'triangle' }),
  win: () => [523, 523, 784, 659, 1047].forEach((f, i) => tone(f, f, .22, { at: i * .12, type: 'triangle' })), lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, f, .28, { at: i * .18 })), find: () => [880, 1108, 1318, 1760].forEach((f, i) => tone(f, f, .1, { at: i * .05, type: 'triangle' })),
};
export function sfx(n) { if (!on) return; try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); S[n]?.(); } catch { } }
export const buzz = p => { try { navigator.vibrate?.(p); } catch { } };
export function burst(host, x, y, chars, n = 14, spread = 130) {
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i'), a = Math.random() * 6.283, d = spread * (.35 + Math.random() * .65); e.className = 'pt'; e.textContent = chars[i % chars.length]; e.style.left = x + 'px'; e.style.top = y + 'px'; host.appendChild(e);
    e.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(1.1) rotate(${Math.random() * 200 - 100}deg)`, opacity: 1, offset: .6 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d * 1.15}px), calc(-50% + ${Math.sin(a) * d + 60}px)) scale(.4)`, opacity: 0 }], { duration: 650 + Math.random() * 400, easing: 'cubic-bezier(.15,.8,.4,1)' }).onfinish = () => e.remove();
  }
}
export function floatText(host, x, y, text, cls = '') { const e = document.createElement('b'); e.className = 'ft ' + cls; e.textContent = text; e.style.left = x + 'px'; e.style.top = y + 'px'; host.appendChild(e); setTimeout(() => e.remove(), 950); }
