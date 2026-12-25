// Pet Safari team-up screen: draws raid.js (two players against a mega giant) and turns taps into commands over the lockstep.
import * as B from './battle.js?v=1';
import * as R from './raid.js?v=1';
import { makeRng } from './world.js?v=1';
import { sfx, buzz, burst, floatText } from './fx.js?v=1';

// Resolves { won: true | false | null, share }  (null = you left or lost signal; share = your part of the damage)
export function raid(scene, { BP, teams, boss, name, seed, hp, net, keys, esc, hab = 'street' }) {
  return new Promise(done => {
    const me = net.isHost ? 0 : 1, al = 1 - me, G = R.newRaid(teams, boss, { hp, seed }), slow = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let acc = 0, last = performance.now(), raf = 0, over = false, beatFor = -1, needle = null, ally = null, snapAt = 0, madeUp = 0;
    scene.className = `scene battle raid h-${hab}`; scene.hidden = false; scene.onpointerdown = scene.onpointermove = scene.onpointerup = scene.onpointercancel = null;
    const mv = (p, i) => (B.MOVES[(p === 2 ? boss : R.active(G, p).pet).kind] || B.MOVES.brawler)[i], bt = B.TYPES[G.boss.type];
    scene.innerHTML = `<div class="ground"></div><div class="fside r2 giant">${BP.petStage(boss, { tier: 1, size: 'lg' })}</div><div class="fside r${al} mate"></div><div class="fside r${me} mine"></div><div class="cfx"></div>
      <div class="fhud hi"><button class="hb" data-leave aria-label="Leave the battle">✕</button><div class="fcard"><div class="l1"><span class="ty" style="--c:${bt.color}">${bt.icon}</span><b>Mega ${esc(BP.petName(boss))}</b><span id="rclock"></span></div><div class="hpb rboss"><u></u><i></i></div></div></div>
      <div class="rwarn" hidden><b></b><button class="btn big" data-shield></button><div class="fuse"><i></i></div></div><div class="rduo" hidden></div>
      <div class="fhud lo"><div class="fcard" data-card="${me}"></div><div class="fcard" data-card="${al}"></div></div>
      <button class="beat" data-beat aria-label="Tap on the beat for energy"><span class="bring"></span><b>TAP</b><small>on the beat</small></button>
      <div class="spec">${[0, 1].map(i => `<button data-s="${i}"><i class="fillr"></i><b></b><small></small></button>`).join('')}</div>
      <div class="bench"></div><div class="moment" hidden></div><div class="fwait" hidden></div>`;
    const $ = s => scene.querySelector(s), fx = $('.cfx'), el = p => $('.r' + p), text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    const at = p => { const r = el(p).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * .5]; }, shown = [-1, -1];
    function pets() { for (const p of [0, 1]) { const s = G.side[p]; el(p).classList.toggle('down', s.out || s.pets[s.cur].hp <= 0); if (shown[p] === s.cur) continue; shown[p] = s.cur; const e = el(p); e.innerHTML = BP.petStage(s.pets[s.cur].pet, { tier: 1, size: 'lg' }); e.classList.remove('charging'); if (!slow) e.animate([{ opacity: 0, scale: .5 }, { opacity: 1, scale: 1 }], { duration: 320 }); } }
    function cards() {
      const b = G.boss, bh = $('.rboss'); for (const q of bh.children) q.style.width = b.hp / b.max * 100 + '%'; bh.classList.toggle('low', b.mad);
      text($('#rclock'), Math.max(0, Math.ceil((R.LIMIT - G.tick) / B.TPS)) + ' s');
      for (const p of [0, 1]) {
        const s = G.side[p], x = s.pets[s.cur], t = B.TYPES[x.type], c = scene.querySelector(`[data-card="${p}"]`), key = String(s.cur);
        if (c.dataset.k !== key) { c.dataset.k = key; c.innerHTML = `<div class="l1"><span class="ty" style="--c:${t.color}">${t.icon}</span><b>${esc(p === me ? 'You' : name)}</b><span class="sh"></span></div><div class="hpb"><u></u><i></i></div>${p === me ? '' : '<div class="hpb ren"><i></i></div>'}<div class="l2"><span class="dots"></span><span class="st"></span></div>`; }
        for (const q of c.querySelector('.hpb').children) q.style.width = x.hp / x.max * 100 + '%'; c.querySelector('.hpb').classList.toggle('low', x.hp / x.max < .3); const en = c.querySelector('.ren i'); if (en) en.style.width = x.e + '%';
        text(c.querySelector('.sh'), '🛡️' + s.shields); text(c.querySelector('.dots'), s.pets.map(y => y.hp > 0 ? '●' : '○').join('')); text(c.querySelector('.st'), s.out ? 'Out, cheering' : s.sp ? 'Charging!' : s.need ? 'Swapping' : p === al && ally ? 'On their own' : '');
      }
      const s = G.side[me], x = R.active(G, me), cd = s.need ? 0 : Math.max(0, Math.ceil((s.swapAt - G.tick) / B.TPS));
      scene.querySelectorAll('[data-s]').forEach((b, i) => { const m = mv(me, i), ok = R.canSpecial(G, me, i); b.style.setProperty('--k', s.out ? 0 : Math.min(1, x.e / B.SPECIALS[i].cost)); b.style.setProperty('--c', B.TYPES[x.type].color); b.classList.toggle('ready', ok); b.disabled = !ok; text(b.children[1], m[1]); text(b.children[2], m[0]); });
      const bench = $('.bench'), sig = s.pets.map((y, i) => i === s.cur ? '-' : `${Math.ceil(y.hp)}${R.canSwap(G, me, i)}`).join() + cd + !!s.need + s.out;
      if (bench.dataset.sig !== sig) {
        bench.dataset.sig = sig; bench.classList.toggle('must', !!s.need);
        bench.innerHTML = s.out ? `<p>Tap the beat to cheer ${esc(name)} on!</p>` : (s.need ? '<p>Pick your next pet!</p>' : '') + s.pets.map((y, i) => { if (i === s.cur) return ''; const t = B.TYPES[y.type], m = B.matchup(y.type, G.boss.type), w = B.matchup(G.boss.type, y.type); return `<button data-w="${i}" ${R.canSwap(G, me, i) ? '' : 'disabled'}><img src="${BP.artUrl(`art/pets/sm/${encodeURIComponent(y.pet.id)}.png`)}" alt="${esc(BP.petName(y.pet))}"><span class="ty" style="--c:${t.color}">${t.icon}</span>${m > 1 ? '<em>▲</em>' : w > 1 ? '<em class="dn">▼</em>' : ''}<i style="width:${y.hp / y.max * 100}%"></i>${cd && y.hp > 0 ? `<b>${cd}</b>` : ''}</button>`; }).join('');
      }
      // the giant winding up: block for yourself, or cover your teammate
      const w = $('.rwarn'), a = b.atkNow; w.hidden = !a;
      if (a) {
        const left = a.at - G.tick, k = `${a.at}`, mineToo = a.t === 'slam' || a.p === me, blocked = a.block[a.t === 'slam' ? me : a.p], btn = $('.rwarn button');
        if (w.dataset.k !== k) { w.dataset.k = k; delete btn.dataset.sent; } w.classList.toggle('calm', !mineToo);
        text($('.rwarn b'), a.t === 'slam' ? '💥 SLAM on both of you!' : a.p === me ? '☄️ BEAM at you!' : `☄️ BEAM at ${name}!`);
        const sent = btn.dataset.sent && !blocked; btn.disabled = sent || blocked || !R.canBlock(G, me) || left < 10;
        text(btn, blocked ? '🛡️ Blocked!' : sent ? '🛡️ Shield up!' : !s.shields ? 'No shields left' : s.out ? 'You\'re out' : mineToo ? `🛡️ Block it (${s.shields} left)` : `🛡️ Cover ${name} (${s.shields} left)`); $('.rwarn .fuse i').style.width = Math.max(0, left / R.WIND) * 100 + '%';
      }
      const mate = G.side[al].sp || (G.combo && G.combo.p === al && G.combo.until > G.tick), d = $('.rduo'), can = !s.sp && !s.out && (R.canSpecial(G, me, 0) || R.canSpecial(G, me, 1)) && !!G.side[al].sp; d.hidden = !(mate && can) || !!a; if (!d.hidden) text(d, `🤝 ${name} is charging. Hit yours now!`); scene.classList.toggle('duo', !d.hidden);
    }
    const send = t => { net.send({ t }, G.tick, 1); };
    function moment() {   // your special: stop the needle
      const m = $('.moment'), sp = G.side[me].sp;
      if (!sp || G.phase === 'over') { if (!m.hidden) { m.hidden = true; m.innerHTML = ''; } needle = null; return; }
      if (!needle || needle.at !== sp.at) { needle = { at: sp.at, t0: performance.now(), done: false }; m.hidden = false; const v = mv(me, sp.i); m.innerHTML = `<h3>${v[1]} ${esc(v[0])}</h3><button class="meter" data-stop><span class="zone"></span><i></i></button><p>Tap to stop it in the middle!</p>`; }
      if (!needle.done) { const s = (performance.now() - needle.t0) / 1000, k = .5 - .5 * Math.cos(s * 5.4); needle.k = k; $('.meter i').style.left = k * 100 + '%'; if (s > 1.45) stop(); }
      else if (!m.hidden && performance.now() - needle.shut > 450) m.hidden = true;   // the controls come back while it flies
    }
    function stop() { if (!needle || needle.done) return; needle.done = true; needle.shut = performance.now(); const q = Math.max(0, Math.round(10 - Math.abs(needle.k - .5) * 20)); send('q' + q); $('.moment p').textContent = q >= 9 ? 'PERFECT POWER!' : q >= 6 ? 'Strong!' : q >= 3 ? 'Okay' : 'Weak…'; $('.meter').classList.add(q >= 9 ? 'gold' : 'set'); sfx(q >= 6 ? 'perfect' : 'nice'); }
    const shake = () => { if (!slow) scene.animate([{ translate: '0 0' }, { translate: '9px -6px' }, { translate: '-8px 5px' }, { translate: '0 0' }], 260); };
    const throwIt = (from, to, ch, n) => { if (slow) return; const [x0, y0] = at(from), [x, y] = at(to); for (let i = 0; i < n; i++) { const q = document.createElement('i'); q.className = 'pt shot'; q.textContent = ch; q.style.left = x0 + 'px'; q.style.top = y0 + 'px'; fx.appendChild(q); q.animate([{ transform: 'translate(-50%,-50%) scale(.5)' }, { transform: `translate(${x - x0 + Math.random() * 60 - 30}px, ${y - y0 + Math.random() * 60 - 30}px) scale(1.5)` }], { duration: 230 + i * 28, easing: 'ease-in' }).onfinish = () => q.remove(); } };
    function events() {
      for (const e of G.events) {
        if (e.k === 'hit') {
          const [x, y] = at(e.p); if (e.by >= 0 && !slow) el(e.by).animate([{ translate: '0 0' }, { translate: e.by === 2 ? '0 24px' : '0 -24px' }, { translate: '0 0' }], 220); el(e.p).animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.8)' }, { filter: 'brightness(1)' }], 160);
          floatText(fx, x + (e.p === 2 ? (e.by === me ? -46 : 46) : 0) + Math.random() * 30 - 15, y - 30, Math.max(1, Math.round(e.d)), e.tox ? 'tox' : e.p === al || e.by === al ? 'sm dim' : 'sm'); if (e.by === me || e.p === me) sfx('hit');
        } else if ((e.k === 'beat' || e.k === 'cheer') && e.p === me) { const [x, y] = at(e.k === 'cheer' ? al : me); floatText(fx, x + 40, y - 10, e.k === 'cheer' ? '📣 +⚡' : '+⚡', 'gold sm'); }
        else if (e.k === 'charge') { if (e.p === me) sfx('charge'); el(e.p).classList.add('charging'); }
        else if (e.k === 'special') {
          el(e.p).classList.remove('charging'); const [x, y] = at(2), m = mv(e.p, e.i); throwIt(e.p, 2, m[1], e.p === me ? 9 : 6);
          setTimeout(() => { if (over && !G.win) return; sfx('boom'); if (e.p === me) buzz(60); burst(fx, x, y, [m[1], '💥', '✨'], slow ? 5 : e.duo ? 26 : 14, e.duo ? 210 : 150); floatText(fx, x, y - 40, Math.round(e.dmg), 'big gold'); if (e.duo) { floatText(fx, x, y - 96, 'DOUBLE TEAM!', 'big gold'); sfx('perfect'); shake(); } else if (e.eff !== 1) floatText(fx, x, y - 84, e.eff > 1 ? 'Super strong!' : 'Resisted', e.eff > 1 ? 'gold' : 'dim'); }, slow ? 0 : 250);
        } else if (e.k === 'wind') { sfx('charge'); buzz([30, 40, 30]); el(2).classList.add('charging'); }
        else if (e.k === 'boom') { el(2).classList.remove('charging'); shake(); sfx('boom'); }
        else if (e.k === 'took') { throwIt(2, e.p, mv(2, 1)[1], 6); const [x, y] = at(e.p); if (e.block) { sfx('shield'); el(e.p).classList.add('shielded'); setTimeout(() => el(e.p).classList.remove('shielded'), 600); floatText(fx, x, y - 50, 'BLOCKED!', 'gold'); } else { if (e.p === me) buzz(80); floatText(fx, x, y - 50, Math.round(e.d), 'big'); } }
        else if (e.k === 'shield' && e.p !== e.to) { const [x, y] = at(e.to); floatText(fx, x, y - 80, e.p === me ? 'You covered them!' : `${name} covered you!`, 'gold'); }
        else if (e.k === 'swap') { if (e.p === me) sfx('swap'); if (e.tag) { const [x, y] = at(e.p); floatText(fx, x, y - 70, 'TAG TEAM! +⚡', 'gold sm'); } }
        else if (e.k === 'faint') { const [x, y] = at(e.p); burst(fx, x, y, ['💫', '⭐'], 8, 90); el(e.p).classList.remove('charging'); }
        else if (e.k === 'mad') { const [x, y] = at(2); el(2).classList.add('mad'); floatText(fx, x, y - 60, 'IT\'S FURIOUS!', 'big'); sfx('charge'); }
      }
      G.events.length = 0;
    }
    const end = async won => {
      if (over) return; over = true;
      if (won !== null) { sfx(won ? 'win' : 'lose'); $('.moment').hidden = $('.rwarn').hidden = $('.rduo').hidden = true; const x = scene.clientWidth / 2, y = scene.clientHeight * .42; floatText(fx, x, y, won ? 'YOU DID IT!' : 'Too strong…', 'big huge' + (won ? ' gold' : ' dim')); if (won) burst(fx, x, y, ['🎉', '⭐', '✨', '🏆'], 28, 220); } else await new Promise(r => setTimeout(r, 300));
      if (won !== null) await new Promise(r => setTimeout(r, 1800));
      cancelAnimationFrame(raf); clearInterval(bg); removeEventListener('keydown', onKey); scene.hidden = true; scene.innerHTML = ''; scene.onclick = scene.onpointerdown = null; const sum = G.side[0].dealt + G.side[1].dealt; done({ won, share: sum ? G.side[me].dealt / sum : 0 });
    };
    const beat = () => {
      if (G.phase === 'over') return; const b = $('.beat'), s = G.side[me], flash = ok => { b.classList.remove('good', 'bad'); void b.offsetWidth; b.classList.add(ok ? 'good' : 'bad'); if (ok) { sfx('beat'); buzz(10); send('beat'); } };
      if (s.out) { const n = performance.now(); if (n - madeUp < 950) return; madeUp = n; return flash(true); }
      if (s.sp || s.need) return; const nx = R.active(G, me).next; if (beatFor === nx) return; beatFor = nx; flash(G.tick + Math.min(1, acc / 100) - nx > -2.6);
    };
    scene.onpointerdown = e => {
      const b = e.target.closest('button'); if (!b || over || b.disabled) return;
      if ('beat' in b.dataset) beat(); else if ('stop' in b.dataset) stop(); else if ('shield' in b.dataset) { b.dataset.sent = 1; b.disabled = true; send('shield'); }
      else if (b.dataset.s) send('s' + b.dataset.s); else if (b.dataset.w) { send('swap' + b.dataset.w); sfx('tap'); }
    };
    scene.onclick = e => { if (e.target.closest('[data-leave]') && !over && confirm(`Leave ${name} to it? You won't get anything for this one.`)) { net.leave(); end(null); } };
    function onKey(e) { if (over || e.repeat) return; if (e.code === 'Space') { e.preventDefault(); if (needle && !needle.done) stop(); else beat(); } else if (e.key === '1' || e.key === '2') { if (R.canSpecial(G, me, e.key - 1)) send('s' + (e.key - 1)); } else if (e.key === '3') { const b = $('.rwarn button'); if (!$('.rwarn').hidden && !b.disabled) { b.dataset.sent = 1; send('shield'); } } }
    addEventListener('keydown', onKey);
    function one() {
      if (!net.canStep(G.tick)) return false;
      for (const { c } of net.cmdsAt(G.tick)) R.apply(G, { p: keys.indexOf(c.p), t: c.t });
      if (net.gone !== null && G.tick > net.gone) { if (!ally) { ally = R.makeAlly(al, .6, makeRng(seed + 1)); floatText(fx, scene.clientWidth / 2, scene.clientHeight * .36, `${name} left. Their pets fight on!`, 'gold'); } for (const c of ally(G)) R.apply(G, c); }
      R.step(G); if (!ally && G.tick % 30 === 0) net.checkpoint(G.tick, R.stateHash(G)); return true;
    }
    net.onData = d => {
      net.update(d); if (!d) return;
      if (net.isHost && !ally && net.split(d) && performance.now() - snapAt > 3000) { snapAt = performance.now(); net.lobby.put('snap', `${G.tick}|${R.snapshot(G)}`).catch(() => { }); }
      if (!net.isHost && d.snap && d.snap !== net.snapSeen) { net.snapSeen = d.snap; Object.assign(G, JSON.parse(d.snap.slice(d.snap.indexOf('|') + 1))); net.myHashes.clear(); acc = 0; }
    };
    function advance(dt) {
      if (over) return; acc += dt; let n = 0; while (acc >= 100 && n < 40 && G.phase !== 'over') { if (!one()) { acc = Math.min(acc, 100); break; } acc -= 100; n++; }
      if (net.kicked && G.phase !== 'over') { floatText(fx, scene.clientWidth / 2, scene.clientHeight * .4, 'You lost signal', 'big dim'); return end(null); }
      net.flush(G.tick, 1); const w = net.canStep(G.tick) ? 0 : net.waitingFor(), f = $('.fwait'); f.hidden = w < 2000; if (w >= 2000) text(f, `Waiting for ${name}…`);
      if (w > 15000 && net.gone === null) net.dropOther();   // their pets play on without them
    }
    const loop = now => {
      advance(Math.min(4000, now - last)); last = now; if (over) return;
      events(); pets(); cards(); moment(); const s = G.side[me], idle = s.out || s.sp || s.need, k = idle ? 1 : Math.max(0, Math.min(1, (R.active(G, me).next - G.tick - Math.min(1, acc / 100)) / B.TPS));
      $('.bring').style.transform = `scale(${1 + k * .9})`; $('.beat').classList.toggle('now', !idle && k < .24); text($('.beat b'), s.out ? '📣' : 'TAP'); text($('.beat small'), s.out ? 'cheer' : 'on the beat');
      if (G.phase === 'over') { end(G.win); return; } raf = requestAnimationFrame(loop);
    };
    const bg = setInterval(() => { if (document.hidden) { const n = performance.now(); advance(Math.min(4000, n - last)); last = n; G.events.length = 0; } }, 400);
    pets(); cards(); floatText(fx, scene.clientWidth / 2, scene.clientHeight * .42, 'TEAM UP!', 'big huge gold'); raf = requestAnimationFrame(loop);
  });
}
