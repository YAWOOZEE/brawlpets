#!/usr/bin/env python3
"""Checks boss difficulty against our real games.

  python3 engine/simulate.py            # uses docs/config.json
  python3 engine/simulate.py --hours 72 # try another timer

1. Replay:   the real boss chain over our real history.
2. Real pace: 300 runs of 60 days built by shuffling our real play days (same games, grades, times of day).
3. 20/day:    same, but each day thinned to ~20 games (the pace we planned around).
4. Lighter:   same, but with 1 in 5 days skipped entirely (life happens).
Reports % of bosses beaten, by tier, plus average days per boss and eggs per month."""
import argparse, copy, datetime as dt, random, sys, os, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import engine as E

PT = dt.timezone(dt.timedelta(hours=-8))

def days_of(ledger):
    d = collections.OrderedDict()
    for g in ledger:
        t = E.ts(g["t"]).astimezone(PT)
        d.setdefault(t.date(), []).append((t - t.replace(hour=0, minute=0, second=0, microsecond=0), g))
    return list(d.values())

def timeline(days, n_days, rng, thin=None, skip=0.0):
    start = dt.datetime(2030, 1, 1, tzinfo=PT)
    out = []
    for i in range(n_days):
        if rng.random() < skip:
            continue
        day = rng.choice(days)
        if thin and len(day) > thin:
            k = max(1, round(rng.gauss(thin, thin * 0.35)))
            k = min(len(day), max(3, k))
            s = rng.randrange(0, len(day) - k + 1)   # a contiguous session-ish chunk
            day = day[s:s + k]
        for off, g in day:
            h = dict(g); h["t"] = E.iso(start + dt.timedelta(days=i) + off)
            out.append(h)
    out.sort(key=lambda g: g["t"])
    return out

def run_chain(ledger, cfg, pools, now):
    st = {"version": 1, "bosses": [], "eggs": {}, "processed": None}
    E.advance(st, ledger, cfg, pools, now)
    return [b for b in st["bosses"] if b["status"] in ("dead", "escaped")], st

def report(name, bosses, n_days, cfg, players=2):
    if not bosses:
        print(f"{name}: no bosses"); return
    dead = [b for b in bosses if b["status"] == "dead"]
    by = collections.defaultdict(lambda: [0, 0])
    for b in bosses:
        by[b["tier"]][0] += 1; by[b["tier"]][1] += b["status"] == "dead"
    tiers = "  ".join(f"{cfg['tiers'][t][:4]} {v[1]/v[0]:.0%} (n={v[0]})" for t, v in sorted(by.items()))
    days = [(E.ts(b["end"]) - E.ts(b["start"])).total_seconds() / 86400 for b in dead]
    games = [len(b["hits"]) for b in dead]
    eggs = sum(b["eggs"] for b in dead)
    print(f"{name}: beat {len(dead)}/{len(bosses)} = {len(dead)/len(bosses):.1%}   "
          f"avg kill {sum(days)/max(1,len(days)):.1f} days / {sum(games)/max(1,len(games)):.0f} games   "
          f"eggs/player/month {eggs / n_days * 30:.1f}")
    print("    " + tiers)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--hours", type=float)
    ap.add_argument("--runs", type=int, default=150)
    a = ap.parse_args()
    cfg = E.load(E.CONFIG); pools = E.load(E.POOLS); ledger = E.load(E.LEDGER)
    if a.hours: cfg["timer"]["hours"] = a.hours
    print(f"timer {cfg['timer']['hours']}h, HP {cfg['hp']['gamesByTier']} games, {len(ledger)} real games\n")
    last = E.ts(ledger[-1]["t"])
    bosses, _ = run_chain(ledger, cfg, pools, last)
    report("1. Replay of our real history", bosses, (last - E.ts(ledger[0]["t"])).days + 1, cfg)
    days = days_of(ledger)
    print(f"   real days: {[len(d) for d in days]} games\n")
    for label, thin, skip in [("2. Real pace (shuffled real days)", None, 0), ("3. ~20 games/day", 20, 0),
                              ("4. ~20/day + 1 in 5 days off", 20, 0.2)]:
        allb, n = [], 0
        for r in range(a.runs):
            rng = random.Random(r)
            c = copy.deepcopy(cfg); c["seed"] = f"sim{r}"
            tl = timeline(days, 60, rng, thin, skip)
            b, _ = run_chain(tl, c, pools, E.ts(tl[-1]["t"]))
            allb += b; n += 60
        report(label, allb, n, cfg)

if __name__ == "__main__":
    main()
