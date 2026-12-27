// Pet Safari battle screen: draws battle.js and turns taps into commands. net (live battles) = siege/net.js Lockstep.
import * as B from './battle.js?v=1';
import { makeRng } from './world.js?v=1';
import { sfx, buzz, burst, floatText } from './fx.js?v=1';

// Resolves { won: true | false | null }  (null = nobody won: you or they left early)
export function fight(scene, { BP, mine, theirs, name, giant = false, skill = .6, seed = 1, net = null, keys = null, esc, hab = 'street' }) {
  return new Promise(done => {
    const me = net && !net.isHost ? 1 : 0, foe = 1 - me, teams = me ? [theirs, mine] : [mine, theirs];
    const G = B.newBattle(teams, { boost: me ? [1, 1] : [1, giant ? BP.CFG.safari.giantHp : 1] }), ai = net ? null : B.makeAI(foe, skill, makeRng(seed)), slow = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let acc = 0, last = performance.now(), raf = 0, over = false, begun = net ? 0 : 1800, beatFor = -1, needle = null, tick0 = performance.now();
    scene.className = `scene battle h-${hab}`; scene.hidden = false; scene.onpointerdown = scene.onpointermove = scene.onpointerup = scene.onpointercancel = null;
    const T = p => B.TYPES[B.active(G, p).type];
    scene.innerHTML = `<div class="ground"></div><div class="fside foe"></div><div class="fside me"></div><div class="cfx"></div>
      <div class="fhud hi"><button class="hb" data-leave aria-label="Leave the battle">✕</button><div class="fcard" data-card="${foe}"></div></div><div class="fclock"></div>
      <div class="fhud lo"><div class="fcard" data-card="${me}"></div></div>
      <button class="beat" data-beat aria-label="Tap on the beat for energy"><span class="bring"></span><b>TAP</b><small>on the beat</small></button>
      <div class="spec">${[0, 1].map(i => `<button data-s="${i}"><i class="fillr"></i><b></b><small></small></button>`).join('')}</div>
      <div class="bench"></div><div class="moment" hidden></div><div class="fwait" hidden></div>`;
    const $ = s => scene.querySelector(s), fx = $('.cfx'), el = p => $(p === me ? '.fside.me' : '.fside.foe');
    const at = p => { const r = el(p).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * .5]; };
    const label = p => p === me ? 'You' : name;
    const shown = [-1, -1];
    function pets() {
      for (const p of [0, 1]) { const s = G.side[p]; if (shown[p] === s.cur) continue; shown[p] = s.cur; const e = el(p); e.innerHTML = BP.petStage(s.pets[s.cur].pet, { tier: 1, size: 'lg' }); e.classList.toggle('giant', giant && p === foe); if (!slow) e.animate([{ opacity: 0, scale: .5 }, { opacity: 1, scale: 1 }], { duration: 320, easing: 'cubic-bezier(.2,1.4,.4,1)' }); }
    }
    function cards() {
      for (const p of [0, 1]) {
        const s = G.side[p], x = s.pets[s.cur], t = B.TYPES[x.type], c = scene.querySelector(`[data-card="${p}"]`), key = s.cur;
        if (c.dataset.k !== String(key)) { c.dataset.k = key; c.innerHTML = `<div class="l1"><span class="ty" style="--c:${t.color}">${t.icon}</span><b>${esc(BP.petName(x.pet))}</b><span class="sh"></span></div><div class="hpb"><u></u><i></i></div><div class="l2"><span>${esc(label(p))}</span><span class="dots"></span></div>`; }
        c.querySelector('.hpb i').style.width = c.querySelector('.hpb u').style.width = x.hp / x.max * 100 + '%'; c.querySelector('.hpb').classList.toggle('low', x.hp / x.max < .3);
        c.querySelector('.sh').textContent = '🛡️'.repeat(s.shields); const d = s.pets.length > 1 ? s.pets.map(y => y.hp > 0 ? '●' : '○').join('') : ''; c.querySelector('.dots').textContent = d;
      }
      const x = B.active(G, me), mv = B.MOVES[x.pet.kind] || B.MOVES.brawler;
      scene.querySelectorAll('[data-s]').forEach((b, i) => { const k = Math.min(1, x.e / B.SPECIALS[i].cost); b.style.setProperty('--k', k); b.style.setProperty('--c', T(me).color); b.classList.toggle('ready', B.canSpecial(G, me, i)); b.disabled = !B.canSpecial(G, me, i); const h = `${mv[i][1]}`; if (b.children[1].textContent !== h) { b.children[1].textContent = h; b.children[2].textContent = mv[i][0]; } });
      const s = G.side[me], f = B.active(G, foe), cd = s.need ? 0 : Math.max(0, Math.ceil((s.swapAt - G.tick) / B.TPS)), sig = s.pets.map((y, i) => i === s.cur ? '-' : `${Math.ceil(y.hp)}${B.canSwap(G, me, i)}`).join() + cd + f.type + !!s.need;
      const bench = $('.bench'); if (bench.dataset.sig !== sig) {
        bench.dataset.sig = sig; bench.classList.toggle('must', !!s.need);
        bench.innerHTML = (s.need ? '<p>Pick your next pet!</p>' : '') + s.pets.map((y, i) => { if (i === s.cur) return ''; const t = B.TYPES[y.type], m = B.matchup(y.type, f.type); return `<button data-w="${i}" ${B.canSwap(G, me, i) ? '' : 'disabled'}><img src="${BP.artUrl(`art/pets/sm/${encodeURIComponent(y.pet.id)}.png`)}" alt="${esc(BP.petName(y.pet))}"><span class="ty" style="--c:${t.color}">${t.icon}</span>${m > 1 ? '<em>▲</em>' : m < 1 ? '<em class="dn">▼</em>' : ''}<i style="width:${y.hp / y.max * 100}%"></i>${cd && y.hp > 0 ? `<b>${cd}</b>` : ''}</button>`; }).join('');
      }
    }
    function send(t) { const c = { t }; if (net) net.send(c, G.tick, 1); else B.apply(G, { ...c, p: me }); }
    function moment() {   // the special move: you stop the needle, or you decide on a shield
      const m = $('.moment'), sp = G.sp;
      if (!sp) { if (!m.hidden) { m.hidden = true; m.innerHTML = ''; needle = null; } return; }
      const a = G.side[sp.p].pets[G.side[sp.p].cur], mv = (B.MOVES[a.pet.kind] || B.MOVES.brawler)[sp.i], left = (sp.at - G.tick) / B.SP_TICKS;
      if (m.hidden) {
        m.hidden = false; needle = null;
        if (sp.p === me) { needle = { t0: performance.now(), done: false }; m.innerHTML = `<h3>${mv[1]} ${esc(mv[0])}</h3><button class="meter" data-stop><span class="zone"></span><i></i></button><p>Tap to stop it in the middle!</p>`; }
        else { const n = G.side[me].shields; m.innerHTML = `<h3 class="warn">${mv[1]} ${esc(mv[0])} incoming!</h3>${n ? `<button class="btn big" data-shield>🛡️ Block it (${n} left)</button>` : '<p>No shields left. Brace!</p>'}<div class="fuse"><i></i></div>`; }
      }
      if (needle && !needle.done) { const s = (performance.now() - needle.t0) / 1000, k = .5 - .5 * Math.cos(s * 5.4); needle.k = k; $('.meter i').style.left = k * 100 + '%'; if (s > 1.45) stop(); }
      const fu = $('.fuse i'); if (fu) fu.style.width = Math.max(0, left) * 100 + '%';
    }
    function stop() { if (!needle || needle.done) return; needle.done = true; const q = Math.max(0, Math.round(10 - Math.abs(needle.k - .5) * 20)); send('q' + q); $('.moment p').textContent = q >= 9 ? 'PERFECT POWER!' : q >= 6 ? 'Strong!' : q >= 3 ? 'Okay' : 'Weak…'; $('.meter').classList.add(q >= 9 ? 'gold' : 'set'); sfx(q >= 6 ? 'perfect' : 'nice'); }
    function events() {
      for (const e of G.events) {
        if (e.k === 'hit') { const [x, y] = at(e.p); if (!e.tox && !slow) el(1 - e.p).animate([{ translate: '0 0' }, { translate: e.p === foe ? '34px -26px' : '-34px 26px' }, { translate: '0 0' }], 240); el(e.p).animate([{ filter: 'brightness(1)' }, { filter: 'brightness(2)' }, { filter: 'brightness(1)' }], 180); floatText(fx, x + (Math.random() * 60 - 30), y - 40, Math.max(1, Math.round(e.d)), e.tox ? 'tox' : 'sm'); if (!e.tox) sfx('hit'); }
        else if (e.k === 'beat' && e.p === me) { const [x, y] = at(me); floatText(fx, x + 60, y - 10, '+⚡', 'gold sm'); }
        else if (e.k === 'charge') { sfx('charge'); el(e.p).classList.add('charging'); }
        else if (e.k === 'special') {
          const a = el(e.p), o = 1 - e.p, [x, y] = at(o), mv = (B.MOVES[G.side[e.p].pets[shown[e.p]].pet.kind] || B.MOVES.brawler)[e.i]; a.classList.remove('charging');
          const [x0, y0] = at(e.p); if (!slow) for (let i = 0; i < 9; i++) { const q = document.createElement('i'); q.className = 'pt shot'; q.textContent = mv[1]; q.style.left = x0 + 'px'; q.style.top = y0 + 'px'; fx.appendChild(q); q.animate([{ transform: 'translate(-50%,-50%) scale(.5)' }, { transform: `translate(${x - x0 + Math.random() * 60 - 30}px, ${y - y0 + Math.random() * 60 - 30}px) scale(1.5)` }], { duration: 230 + i * 28, easing: 'ease-in' }).onfinish = () => q.remove(); }
          setTimeout(() => { if (e.shield) { sfx('shield'); el(o).classList.add('shielded'); setTimeout(() => el(o).classList.remove('shielded'), 600); floatText(fx, x, y - 60, 'BLOCKED!', 'big'); } else { sfx('boom'); buzz(60); burst(fx, x, y, [mv[1], '💥', '✨'], slow ? 5 : 20, 170); floatText(fx, x, y - 60, Math.round(e.dmg), 'big gold'); if (e.eff !== 1) floatText(fx, x, y - 104, e.eff > 1 ? 'Super strong!' : 'Resisted', e.eff > 1 ? 'gold' : 'dim'); if (!slow) scene.animate([{ translate: '0 0' }, { translate: '9px -6px' }, { translate: '-8px 5px' }, { translate: '0 0' }], 260); } }, slow ? 0 : 250);
        } else if (e.k === 'swap') { sfx('swap'); if (e.tag) { const [x, y] = at(e.p); floatText(fx, x, y - 90, 'TAG TEAM! +⚡', 'gold'); } }
        else if (e.k === 'faint') { const [x, y] = at(e.p); burst(fx, x, y, ['💫', '⭐'], 8, 90); el(e.p).animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .6 }], { duration: 420, fill: 'forwards' }); }
      }
      G.events.length = 0;
    }
    const end = async won => {
      if (over) return; over = true;
      if (won !== null) { sfx(won ? 'win' : 'lose'); $('.moment').hidden = true; const [x, y] = [scene.clientWidth / 2, scene.clientHeight * .42]; floatText(fx, x, y, won ? 'YOU WIN!' : 'Beaten…', 'big huge' + (won ? ' gold' : ' dim')); if (won) burst(fx, x, y, ['🎉', '⭐', '✨', '🏆'], 28, 220); await new Promise(r => setTimeout(r, 1700)); }
      cancelAnimationFrame(raf); clearInterval(bg); scene.hidden = true; scene.innerHTML = ''; scene.onclick = scene.onpointerdown = null; done({ won });
    };
    const beat = () => { const x = B.active(G, me), nx = x.next, f = (G.tick + Math.min(1, acc / 100)) - nx; if (G.phase !== 'fight' || beatFor === nx) return; beatFor = nx; const ok = f > -2.6, b = $('.beat'); b.classList.remove('good', 'bad'); void b.offsetWidth; b.classList.add(ok ? 'good' : 'bad'); if (ok) { sfx('beat'); buzz(10); send('beat'); } };
    scene.onpointerdown = e => {
      const b = e.target.closest('button'); if (!b || over) return;
      if ('beat' in b.dataset) beat(); else if ('stop' in b.dataset) stop(); else if ('shield' in b.dataset) { send('shield'); b.disabled = true; b.textContent = '🛡️ Shield up!'; }
      else if (b.dataset.s && !b.disabled) send('s' + b.dataset.s); else if (b.dataset.w && !b.disabled) { send('swap' + b.dataset.w); sfx('tap'); }
    };
    scene.onclick = e => { const b = e.target.closest('[data-leave]'); if (b && confirm(net ? 'Leave the battle? It won\'t count for either of you.' : giant ? 'Leave the battle? This is your only try at this giant.' : 'Leave the battle? It won\'t count.')) { net?.leave(); end(null); } };
    addEventListener('keydown', function k(e) { if (over) { removeEventListener('keydown', k); return; } if (e.repeat) return; if (e.code === 'Space') { e.preventDefault(); if (needle && !needle.done) stop(); else beat(); } else if (e.key === '1' || e.key === '2') { if (B.canSpecial(G, me, e.key - 1)) send('s' + (e.key - 1)); } });
    let snapAt = 0;
    function one() {   // one tick; false = waiting for the other phone
      if (net) {
        if (!net.canStep(G.tick)) return false;
        for (const { c } of net.cmdsAt(G.tick)) B.apply(G, { p: keys.indexOf(c.p), t: c.t });
      } else for (const c of ai(G)) B.apply(G, c);
      B.step(G); if (net && G.tick % 30 === 0) net.checkpoint(G.tick, B.stateHash(G)); return true;
    }
    if (net) net.onData = d => {
      net.update(d); if (!d) return;
      if (net.isHost && net.split(d) && performance.now() - snapAt > 3000) { snapAt = performance.now(); net.lobby.put('snap', `${G.tick}|${B.snapshot(G)}`).catch(() => { }); }
      if (!net.isHost && d.snap && d.snap !== net.snapSeen) { net.snapSeen = d.snap; Object.assign(G, JSON.parse(d.snap.slice(d.snap.indexOf('|') + 1))); net.myHashes.clear(); acc = 0; }
    };
    function advance(dt) {
      if (over) return; if (begun > 0) { begun -= dt; return; }
      acc += dt; let n = 0; while (acc >= 100 && n < 40 && G.phase !== 'over') { if (!one()) { acc = Math.min(acc, 100); break; } acc -= 100; n++; }
      if (net) { net.flush(G.tick, 1); const w = net.canStep(G.tick) ? 0 : net.waitingFor(), f = $('.fwait'); f.hidden = w < 2000; if (w >= 2000) f.textContent = `Waiting for ${name}…`; if ((net.gone !== null && G.tick > net.gone && G.phase !== 'over') || w > 25000 || net.kicked) { if (!over) { floatText(fx, scene.clientWidth / 2, scene.clientHeight * .4, `${name} left`, 'big dim'); end(null); } } }
    }
    const loop = now => {
      advance(Math.min(net ? 4000 : 120, now - last)); last = now; if (over) return;
      events(); pets(); cards(); moment();
      const nx = B.active(G, me).next, k = Math.max(0, Math.min(1, (nx - G.tick - Math.min(1, acc / 100)) / B.TPS)); $('.bring').style.transform = `scale(${1 + k * .9})`; $('.beat').classList.toggle('now', k < .24 && G.phase === 'fight');
      $('.fclock').textContent = Math.max(0, Math.ceil((B.LIMIT - G.tick) / B.TPS));
      if (G.phase === 'over') { end(G.win === me); return; }
      raf = requestAnimationFrame(loop);
    };
    const bg = setInterval(() => { if (net && document.hidden) { const n = performance.now(); advance(Math.min(4000, n - last)); last = n; G.events.length = 0; } }, 400);   // live battles keep going if you peek at another app
    pets(); cards(); floatText(fx, scene.clientWidth / 2, scene.clientHeight * .42, giant ? 'GIANT!' : 'READY?', 'big huge gold');
    raf = requestAnimationFrame(loop);
  });
}
