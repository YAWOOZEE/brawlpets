// Pet Safari catching: win a wild pet over with treats. No luck involved: reading its moves and feeding it at the right
// moment is everything. Flick a treat up (or tap where it should land). When its hungry ring opens, a hit counts more.
import { TYPES, typeOf } from './battle.js?v=1';
import { sfx, buzz, burst, floatText } from './fx.js?v=1';

export const PERKS = { Frost: 'Chill: wild pets move 30% slower', Aqua: 'Calm: wild pets stay 6 s longer', Electric: 'Buzz: the hungry ring stays open longer', Cosmic: 'Far sight: catch from 25 m further away', Rainbow: 'Lucky paws: snack stands give 2 more treats', Shadow: 'Sneaky: misses don\'t scare wild pets', Glitch: 'Copy-paste: every 4th hit counts twice', Meteor: 'Warm: treats work 15% better', Toxic: 'Weird smell: perfect hits work 25% better' };
export const perkOf = pet => pet?.finish ? PERKS[pet.finish] : 'Good company: treats work 5% better';
const RAR = { brawler: 1, artist: 1, candy: 1.2, fruit: 1.2, plush: 1.2, olympian: 1.2, toy: 1.2, patient: 1.2, event: 1.2, alchemy: 1.3, gem: 1.4, titan: 1.45, prism: 1.5, kaiju: 1.6, jaeger: 1.6, sin: 1.9 };

// Resolves { ok, used: [treats used by type] } when the pet is won over, runs off, or you leave.
export function catchPet(scene, { BP, pet, buddy, treats, hab, night, giant, esc }) {
  return new Promise(done => {
    const type = typeOf(pet), T = TYPES[type], perk = buddy?.finish, used = [0, 0, 0, 0, 0], reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const need = 140 * (RAR[pet.kind] || 1) * (pet.finish ? 1.12 : 1) * (giant ? .8 : 1);
    let left = 30 + (perk === 'Aqua' ? 6 : 0) + (giant ? 6 : 0), trust = 0, combo = 0, hits = 0, sel = treats[type] > 0 ? type : -1, over = false, t = 0, last = performance.now(), raf = 0, stream = null, flying = 0, started = false;
    scene.className = `scene catch h-${hab}${night ? ' night' : ''}`; scene.hidden = false;
    scene.innerHTML = `<video class="cam" playsinline muted hidden></video><div class="ground"></div><div class="cfx"></div>
      <div class="ctop"><button class="hb" data-leave aria-label="Leave">✕</button><div class="cname"><b>${esc(BP.petName(pet))}</b><span>${BP.tagHTML(pet)}<span class="tag ty" style="--c:${T.color}">${T.icon} ${T.name}</span></span></div><button class="hb" data-cam aria-label="Camera background">📷</button></div>
      <div class="bars"><div class="bar trust"><i></i><span>💛 Trust</span></div><div class="bar pat"><i></i></div></div>
      <div class="wpet" style="--c:${T.color}"><div class="hungry"><b>${T.treat}</b></div><div class="wring"></div>${BP.petStage(pet, { tier: 1, size: 'lg' })}</div>
      <div class="chint">Flick a treat up to the pet</div>
      <div class="hand"></div>
      <div class="treats">${[-1, 0, 1, 2, 3, 4].map(i => `<button data-t="${i}" aria-label="${i < 0 ? 'Kibble' : TYPES[i].treatName}"><i>${i < 0 ? '🥜' : TYPES[i].treat}</i><small></small></button>`).join('')}</div>`;
    const $ = s => scene.querySelector(s), wild = $('.wpet'), hand = $('.hand'), fx = $('.cfx'), icon = () => sel < 0 ? '🥜' : TYPES[sel].treat;
    const paint = () => { hand.textContent = icon(); scene.querySelectorAll('[data-t]').forEach(b => { const i = +b.dataset.t; b.classList.toggle('on', i === sel); b.classList.toggle('fav', i === type); b.querySelector('small').textContent = i < 0 ? '∞' : treats[i]; b.disabled = i >= 0 && !treats[i]; }); };
    paint();
    let W = 1, H = 1, px = 0, py = 0, op = 1, hungry = false; const size = () => { W = scene.clientWidth; H = scene.clientHeight; }; size(); addEventListener('resize', size);
    const slow = (perk === 'Frost' ? .7 : 1) * (reduce ? .6 : 1), win = perk === 'Electric' ? 1.35 : .95, CY = 2.6;
    // each type moves its own way
    const move = s => {
      const a = Math.min(W * .3, 210), y0 = H * .4; op = 1;
      if (type === 0) { const k = s * .55 % 1, n = Math.floor(s * .55), xs = [-.8, .5, -.2, .9, -.5, .15]; px = W / 2 + a * (xs[n % 6] + (xs[(n + 1) % 6] - xs[n % 6]) * k); py = y0 - 4 * k * (1 - k) * H * .13; }          // Power: big hops
      else if (type === 1) { px = W / 2 + a * Math.sin(s * .9); py = y0 + Math.sin(s * 1.7) * H * .03; op = .22 + .78 * Math.max(0, Math.min(1, .5 + Math.sin(s * 1.5) * 1.1)); }                                            // Spooky: fades out
      else if (type === 2) { const b = s * 1.05, n = Math.floor(b), k = Math.min(1, (b - n) * 2.4), z = i => [-.75, 0, .75, 0][i % 4]; px = W / 2 + a * (z(n) + (z(n + 1) - z(n)) * k); py = y0 - Math.abs(Math.sin(b * Math.PI)) * H * .035; }   // Vibe: steps on the beat
      else if (type === 3) { const b = s * .5, n = Math.floor(b), k = b - n, h = i => ((i * 7919 + 13) % 97) / 97 * 2 - 1; px = W / 2 + a * h(n); py = y0 + h(n + 5) * H * .06; op = k < .09 ? k / .09 : k > .91 ? (1 - k) / .09 : 1; }                    // Cosmic: blinks about
      else { px = W / 2 + a * .75 * Math.sin(s * .7) + Math.sin(s * 5) * 7; py = y0 + Math.sin(s * 2.4) * H * .025; }                                                                                                  // Sweet: wobbles
    };
    const finish = async ok => {
      if (over) return; over = true;
      if (ok === true) { sfx('caught'); buzz([30, 40, 80]); wild.classList.add('won'); burst(fx, px, py, ['💛', '✨', '⭐', T.treat], reduce ? 6 : 26, 190); floatText(fx, W / 2, H * .22, giant ? 'GIANT FRIEND!' : 'NEW FRIEND!', 'big'); await new Promise(r => setTimeout(r, 1250)); }
      else if (ok === false) { sfx('fled'); wild.classList.add('fled'); floatText(fx, W / 2, H * .24, 'It wandered off', 'big dim'); await new Promise(r => setTimeout(r, 1100)); }
      cancelAnimationFrame(raf); removeEventListener('resize', size); stream?.getTracks().forEach(x => x.stop()); scene.hidden = true; scene.innerHTML = ''; done({ ok: ok === true, left: ok === null, used });
    };
    const land = (x, y, tr) => {
      flying--; if (over) return;
      const dx = x - px, dy = y - py, r = Math.min(W * .21, 96), hit = op > .35 && dx * dx + dy * dy * .8 < r * r;
      if (!hit) { combo = 0; sfx('miss'); floatText(fx, x, y, op <= .35 ? 'Faded!' : 'Missed', 'dim'); if (perk !== 'Shadow') left -= 1.2; return; }
      hits++; let k = 18 * (tr < 0 ? 1 : tr === type ? 1.7 : 1.12) * (1 + Math.min(5, combo) * .08) * (perk === 'Meteor' ? 1.15 : !perk ? 1.05 : 1);
      if (hungry) k *= 1.6 * (perk === 'Toxic' ? 1.25 : 1); if (perk === 'Glitch' && hits % 4 === 0) k *= 2;
      trust += k; combo++; wild.animate([{ scale: 1 }, { scale: 1.14 }, { scale: 1 }], 260);
      sfx(hungry ? 'perfect' : 'nice'); buzz(hungry ? [18, 20, 30] : 14); burst(fx, x, y, hungry ? ['💛', '✨', '💛'] : ['💛', '·'], reduce ? 3 : hungry ? 14 : 6, hungry ? 110 : 60);
      floatText(fx, x, y - 46, (hungry ? 'PERFECT' : tr === type ? 'Yum!' : 'Nice') + (combo > 1 ? ` ×${combo}` : ''), hungry ? 'gold' : '');
      if (trust >= need) finish(true);
    };
    const toss = (x, y) => {
      if (over || flying > 1) return; started = true; $('.chint').classList.add('gone');
      let tr = sel; if (tr >= 0) { if (treats[tr] <= 0) { sel = tr = -1; } else { treats[tr]--; used[tr]++; if (!treats[tr]) sel = -1; } }
      flying++; sfx('throw'); const e = document.createElement('div'); e.className = 'fly'; e.textContent = tr < 0 ? '🥜' : TYPES[tr].treat; fx.appendChild(e); paint(); hand.animate([{ transform: 'translate(-50%,40px) scale(.4)' }, { transform: 'translate(-50%,0) scale(1)' }], 260);
      const x0 = W / 2, y0 = H - 150, t0 = performance.now(), D = 400;
      const go = n => { const k = Math.min(1, (n - t0) / D), arc = 4 * k * (1 - k) * H * .16; e.style.transform = `translate(${x0 + (x - x0) * k}px, ${y0 + (y - y0) * k - arc}px) translate(-50%,-50%) scale(${1.25 - .65 * k}) rotate(${k * 420}deg)`; if (k < 1 && !over) requestAnimationFrame(go); else { e.remove(); land(x, y, tr); } }; requestAnimationFrame(go);
    };
    let trail = null;
    const down = e => { if (e.target.closest('button')) return; trail = [[e.clientX, e.clientY, e.timeStamp]]; scene.setPointerCapture?.(e.pointerId); };
    const mv = e => { if (trail) { trail.push([e.clientX, e.clientY, e.timeStamp]); if (trail.length > 24) trail.shift(); } };
    const up = e => {
      if (!trail) return; const a = trail[0], z = [e.clientX, e.clientY, e.timeStamp], q = trail; trail = null;
      if (Math.abs(z[0] - a[0]) + Math.abs(z[1] - a[1]) < 14) { if (z[1] < H - 190) toss(z[0], z[1]); return; }
      const b = q.find(p => z[2] - p[2] < 110) || a, dt = Math.max(8, z[2] - b[2]), vx = (z[0] - b[0]) / dt, vy = (z[1] - b[1]) / dt; if (vy > -.15) return;
      const far = H - 150 - py, y = vy > -.5 ? H - 150 - far * -vy * 1.6 : py;   // any proper flick reaches the pet, a limp one falls short: what counts is direction and timing
      let x = W / 2 + vx / -vy * far; if (Math.abs(x - px) < 130) x += (px - x) * .3;   // a little help for thumbs
      toss(Math.max(20, Math.min(W - 20, x)), y);
    };
    scene.onpointerdown = down; scene.onpointermove = mv; scene.onpointerup = up; scene.onpointercancel = () => { trail = null; };
    scene.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.t) { sel = +b.dataset.t; sfx('tap'); paint(); }
      else if ('leave' in b.dataset) finish(null);
      else if ('cam' in b.dataset) {
        const v = $('.cam'); if (stream) { stream.getTracks().forEach(x => x.stop()); stream = null; v.hidden = true; scene.classList.remove('camon'); return; }
        try { const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); if (over) { s.getTracks().forEach(x => x.stop()); return; } stream = s; v.srcObject = s; v.hidden = false; scene.classList.add('camon'); await v.play(); } catch { floatText(fx, W / 2, H * .3, 'No camera access', 'dim'); }
      }
    };
    const loop = n => {
      const dt = Math.min(.05, (n - last) / 1000); last = n; if (!over) { t += dt * slow; if (started) left -= dt; move(t); }   // the clock starts with your first throw
      hungry = t % CY > CY - win * slow; wild.classList.toggle('hot', hungry && !over); wild.style.transform = `translate(${px}px, ${py}px)`; wild.style.setProperty('--op', op);
      $('.trust i').style.width = Math.min(100, trust / need * 100) + '%'; $('.pat i').style.width = Math.max(0, Math.min(1, left / 30)) * 100 + '%'; $('.pat').classList.toggle('low', left < 8);
      if (left <= 0 && !flying) finish(false);
      if (!scene.hidden) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  });
}
