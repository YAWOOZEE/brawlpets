#!/usr/bin/env python3
"""Brawl Pets engine.

Reads the stats site's battles.json, copies new games into docs/state/games.json,
then advances the boss chain: spawns bosses, applies damage game by game, handles
kills / escapes and rolls the eggs. Everything it decides is saved in
docs/state/game.json, so hatched pets never change.

  python3 engine/engine.py                 # normal run (fetch + advance)
  python3 engine/engine.py --file X.json   # read games from a local file instead
  python3 engine/engine.py --rebuild       # throw away the boss chain and replay all games
"""
import argparse, datetime as dt, hashlib, json, os, random, re, urllib.request
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "docs")
CONFIG = os.path.join(DOCS, "config.json")
POOLS = os.path.join(DOCS, "roster.json")
LEDGER = os.path.join(DOCS, "state", "games.json")
STATE = os.path.join(DOCS, "state", "game.json")


def load(path, default=None):
    try:
        with open(path) as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def save(path, obj, compact=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        if compact:
            json.dump(obj, f, separators=(",", ":"), ensure_ascii=False)
        else:
            json.dump(obj, f, indent=1, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)


def ts(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def iso(d):
    return d.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def rng_for(cfg, *parts):
    h = hashlib.sha256(":".join([cfg["seed"], *map(str, parts)]).encode()).hexdigest()
    return random.Random(int(h[:16], 16))


# ---------------------------------------------------------------- ledger

def compact_game(g, cfg):
    keys = {p["tag"]: p["key"] for p in cfg["players"]}
    res = {"victory": "v", "defeat": "l", "draw": "d"}.get(g.get("result"), "d")
    ours = []
    for p in g.get("ours", []):
        gr = p.get("grade") or {}
        ours.append({
            "w": keys.get(p.get("tag"), "R"), "n": p.get("name"), "tag": p.get("tag"),
            "b": (p.get("brawler") or {}).get("id"), "bn": (p.get("brawler") or {}).get("name"),
            "g": gr.get("letter"), "o": gr.get("ovr"),
        })
    ours.sort(key=lambda p: "YCR".index(p["w"]) if p["w"] in "YCR" else 3)
    enemies = [{"n": e.get("name"), "tag": e.get("tag"), "b": (e.get("brawler") or {}).get("id"),
                "bn": (e.get("brawler") or {}).get("name")} for e in g.get("enemies", [])]
    return {"t": g["time"], "r": res, "mode": g.get("mode"), "map": g.get("map"),
            "s": bool(g.get("short")), "p": ours, "e": enemies}


def merge_ledger(ledger, battles, cfg):
    have = {g["t"] for g in ledger}
    start = cfg.get("startAt") or "1970"
    added = 0
    for g in battles.get("games", []):
        if g["time"] in have or g["time"] < start:
            continue
        if len(g.get("ours", [])) != 3:
            continue
        ledger.append(compact_game(g, cfg))
        have.add(g["time"])
        added += 1
    ledger.sort(key=lambda g: g["t"])
    return added


# ---------------------------------------------------------------- damage

def raw_damage(g, cfg):
    d = cfg["damage"]
    mult = d["result"].get(g["r"], 1.0) * (d["shortGame"] if g.get("s") else 1.0)
    parts = []
    for p in g["p"]:
        letter = p.get("g") or "C"
        base = d["letters"].get(letter, d["letters"]["C"])
        ovr = p.get("o") if p.get("o") is not None else 65
        base *= 1 + d["ovrSwing"] * (ovr - 70) / 30
        crit = letter == "S"
        if crit:
            base *= d["critMult"]
        parts.append((p["w"], max(d["floor"], base) * mult, crit))
    return parts


def ensure_scale(cfg, ledger):
    """damage.scale makes the average past game deal damage.perGame. Frozen once set."""
    d = cfg["damage"]
    if d.get("scale"):
        return d["scale"], False
    if not ledger:
        return 0, False
    avg = sum(sum(x[1] for x in raw_damage(g, cfg)) for g in ledger) / len(ledger)
    d["scale"] = round(d["perGame"] / avg, 4)
    return d["scale"], True


def game_hit(g, cfg):
    sc = cfg["damage"]["scale"]
    parts = [[w, max(1, round(v * sc)), 1 if c else 0] for w, v, c in raw_damage(g, cfg)]
    return {"t": g["t"], "d": sum(p[1] for p in parts), "p": parts}


# ---------------------------------------------------------------- boss choice

def pct_ranks(vals):
    """value -> percentile 0..1 (ties share)."""
    s = sorted(vals)
    n = len(s)
    if n <= 1:
        return lambda v: 0.5
    def f(v):
        lo = sum(1 for x in s if x < v)
        eq = sum(1 for x in s if x == v)
        return (lo + (eq - 1) / 2) / (n - 1)
    return f


def rival_pool(history, cfg):
    bc = cfg["bosses"]
    faced = {}
    for g in history:
        for bid, bn in {(e["b"], e["bn"]) for e in g["e"] if e.get("b")}:
            f = faced.setdefault(bid, {"id": bid, "name": bn, "n": 0, "lost": 0, "won": 0})
            f["n"] += 1
            f["lost"] += g["r"] == "l"
            f["won"] += g["r"] == "v"
    if not faced:
        return []
    base = sum(g["r"] == "l" for g in history) / max(1, len(history))
    k = bc["rivalShrink"]
    for f in faced.values():
        f["str"] = (f["lost"] + k * base) / (f["n"] + k)
    need = bc["rivalMinFaced"]
    pool = []
    while need >= 1 and len(pool) < 6:
        pool = [f for f in faced.values() if f["n"] >= need]
        need -= 1
    rank = pct_ranks([f["str"] for f in pool])
    for f in pool:
        f["pct"] = rank(f["str"])
    return pool


def random_pool(history, cfg):
    k = cfg["bosses"]["randomShrink"]
    ppl = {}
    for g in history:
        for p in g["p"]:
            if p["w"] != "R" or not p.get("tag"):
                continue
            r = ppl.setdefault(p["tag"], {"tag": p["tag"], "name": p["n"], "n": 0, "sum": 0, "graded": 0,
                                          "won": 0, "lost": 0, "brawlers": {}, "best": None})
            r["n"] += 1
            r["name"] = p["n"] or r["name"]
            r["won"] += g["r"] == "v"
            r["lost"] += g["r"] == "l"
            if p.get("o") is not None:
                r["sum"] += p["o"]
                r["graded"] += 1
            if p.get("b"):
                key = (p["b"], p["bn"])
                r["brawlers"][key] = r["brawlers"].get(key, 0) + 1
    graded = [r for r in ppl.values() if r["graded"]]
    if not graded:
        return []
    mean = sum(r["sum"] for r in graded) / sum(r["graded"] for r in graded)
    for r in graded:
        r["str"] = (r["sum"] + k * mean) / (r["graded"] + k)
        r["avg"] = r["sum"] / r["graded"]
        (bid, bn), _ = max(r["brawlers"].items(), key=lambda kv: kv[1])
        r["b"], r["bn"] = bid, bn
    rank = pct_ranks([r["str"] for r in graded])
    for r in graded:
        r["pct"] = rank(r["str"])
    return graded


def tier_from(pct, rng, cfg, bonus=0):
    n = len(cfg["tiers"])
    t = min(n - 1, int(pct * n)) + bonus
    if rng.random() < cfg["bosses"]["swingChance"]:
        t += rng.choice((-1, 1))
    return max(0, min(n - 1, t))


def letter_for(ovr, cfg_letters={"S": 88, "A": 80, "B": 68, "C": 58}):
    for L, cut in cfg_letters.items():
        if ovr >= cut:
            return L
    return "D"


def choose_boss(n, history, recent, cfg, t=None):
    rng = rng_for(cfg, "boss", n)
    bc = cfg["bosses"]
    rivals = [r for r in rival_pool(history, cfg) if ("rival", r["id"]) not in recent]
    randoms = [r for r in random_pool(history, cfg) if ("random", r["tag"]) not in recent]
    weights = dict(bc["typeWeights"])
    if len(rivals) < 1:
        weights["rival"] = 0
    if len(rivals) < 3:
        weights["team"] = 0
    if len(randoms) < 1:
        weights["random"] = 0
    if not sum(weights.values()):
        return None
    kinds = list(weights)
    kind = rng.choices(kinds, [weights[k] for k in kinds])[0]

    if kind == "rival":
        r = rng.choice(rivals)
        tier = tier_from(r["pct"], rng, cfg)
        boss = {"type": "rival", "name": r["name"], "key": r["id"],
                "brawlers": [{"id": r["id"], "name": r["name"]}],
                "facts": {"faced": r["n"], "beatUs": r["lost"], "weWon": r["won"]}}
    elif kind == "random":
        r = rng.choice(randoms)
        tier = tier_from(r["pct"], rng, cfg)
        boss = {"type": "random", "name": r["name"], "key": r["tag"],
                "brawlers": [{"id": r["b"], "name": r["bn"]}],
                "facts": {"games": r["n"], "avg": round(r["avg"]), "letter": letter_for(r["avg"]),
                          "won": r["won"], "lost": r["lost"]}}
    else:
        picks = []
        pool = list(rivals)
        for _ in range(3):
            w = [p["n"] for p in pool]
            p = rng.choices(pool, w)[0]
            picks.append(p)
            pool.remove(p)
        pct = sum(p["pct"] for p in picks) / 3
        tier = tier_from(pct, rng, cfg, bc["teamTierBonus"])
        boss = {"type": "team", "name": " · ".join(p["name"] for p in picks), "key": tuple(p["id"] for p in picks),
                "brawlers": [{"id": p["id"], "name": p["name"]} for p in picks],
                "facts": {"members": [{"name": p["name"], "faced": p["n"], "beatUs": p["lost"]} for p in picks]}}
    games = cfg["hp"]["gamesByTier"][tier]
    if boss["type"] == "team":
        games *= cfg["hp"].get("teamMult", 1)
    hp = round(games * cfg["damage"]["perGame"] * (1 + rng.uniform(-1, 1) * cfg["hp"]["jitter"]))
    boss.update({"id": n, "tier": tier, "hp": hp, "eggs": bc["eggs"][boss["type"]]})
    # Event modifier (own rng so it never changes the rest of the boss roll): same HP and egg count,
    # but every egg it drops is an event egg with a guaranteed event pet.
    ev = active_event(cfg, t)
    if ev and boss["type"] in ev[1].get("bossTypes", []) and rng_for(cfg, "event-boss", n).random() < ev[1].get("bossChance", 0):
        boss["event"] = ev[0]
    return boss


def recent_keys(bosses, cfg):
    out = set()
    for b in bosses[-cfg["bosses"]["noRepeat"]:]:
        if b["type"] == "rival":
            out.add(("rival", b["key"]))
        elif b["type"] == "random":
            out.add(("random", b["key"]))
        else:
            for x in b["brawlers"]:
                out.add(("rival", x["id"]))
    return out


# ---------------------------------------------------------------- eggs / pets

def active_event(cfg, t):
    """The limited-time event running at time t (ISO string), or None."""
    for name, ev in (cfg["eggs"].get("events") or {}).items():
        if t and ev["from"] <= t < ev["to"]:
            return name, ev
    return None


# Pets each player has unlocked outside game.json (shop buys, Siege reward eggs, pets received in trades), keyed by sync key.
# Read once per run from the sync database (read-only). If it can't be read, only the eggs in game.json count.
UNLOCKED_EXTRA = {}


def sync_key(tag):
    return re.sub(r"[^A-Za-z0-9]", "", tag)


def load_unlocked(cfg, state):
    url = (cfg.get("sync") or {}).get("url", "").rstrip("/")
    if not url:
        return {}
    def get(path):
        req = urllib.request.Request(f"{url}/{path}.json", headers={"User-Agent": "brawl-pets"})
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r) or {}
    buys, siege, trades = get("buys"), get("siege"), get("trades")
    out, pet_of = {}, {}   # pet_of: egg uid "<key>_<egg id>" -> pet id
    for tag, eggs in state.get("eggs", {}).items():
        for e in eggs:
            pet_of[f"{sync_key(tag)}_{e['id']}"] = e["pet"]["id"]
    for lst in buys.values():
        for eid, b in (lst or {}).items():
            for key, pet in ((b or {}).get("pets") or {}).items():
                if pet and pet.get("id"):
                    out.setdefault(key, set()).add(pet["id"]); pet_of[f"{key}_{eid}"] = pet["id"]
    for key, runs in siege.items():
        for run in (runs or {}).values():
            for eid, x in (((run or {}).get("end") or {}).get("eggs") or {}).items():
                if (x or {}).get("pet", {}).get("id"):
                    out.setdefault(key, set()).add(x["pet"]["id"]); pet_of[f"{key}_{eid}"] = x["pet"]["id"]
    try:   # Pet Safari catches they kept (its rules may not be published yet)
        safari = get("safari")
    except Exception:
        safari = {}
    for key, evs in safari.items():
        for eid, x in (evs or {}).items():
            if (x or {}).get("a") == "keep" and x.get("id"):
                out.setdefault(key, set()).add(x["id"]); pet_of[f"{key}_{eid}"] = x["id"]
    for tr in trades.values():
        if (tr or {}).get("status") != "accepted":
            continue
        for side, to in (("give", tr.get("to")), ("get", tr.get("from"))):
            for uid in (tr.get(side) or {}):
                if to and uid in pet_of:
                    out.setdefault(sync_key(to), set()).add(pet_of[uid])
    return out


def unlocked(state, tag):
    got = {e["pet"]["id"] for e in (state or {}).get("eggs", {}).get(tag, [])}
    return got | UNLOCKED_EXTRA.get(sync_key(tag), set())


def roll_pet(cfg, roster, egg_id, tag, tier, t=None, state=None, force_event=None):
    """Egg tier sets the kaiju, candy, fruit, plush, olympian, titan, gem, jaeger, toy, patient, alchemy, prism, artist and sin chances and the variant boost; the pet is picked from its kind, with pets this player hasn't unlocked newPetWeight times as likely.
    Pets only drop once their art is in docs/art/pets."""
    rng = rng_for(cfg, "pet", egg_id, tag)
    e = cfg["eggs"]
    boost = e["boostByTier"][tier]
    r = rng.random()
    # kinds in roll order, each taking its chance out of [0, 1); sin comes last (out of the brawler share); the rest are brawler pets
    order = ["kaiju", "candy", "fruit", "plush", "olympian", "titan", "gem", "jaeger", "toy", "patient", "alchemy", "prism", "artist", "sin"]
    kind, special = "brawler", 0.0
    for k in order:
        special += e.get(f"{k}ChanceByTier", [0] * 5)[tier]
        if kind == "brawler" and r < special:
            kind = k
    # force_event: an event name (Christmas boss / gift egg) gives that event's pet even if the egg drops after the event ends
    ev = (force_event, cfg["eggs"]["events"][force_event]) if force_event else active_event(cfg, t)
    if ev and (force_event or (kind == "brawler" and r < special + ev[1]["chanceByTier"][tier])):
        # Event pet. Ones neither of us has gotten yet are missingWeight times as likely; repeats still happen.
        pool = [p for p in roster["pets"] if p["kind"] == "event" and p.get("event") == ev[0]]
        got = {x["pet"]["id"] for lst in (state or {}).get("eggs", {}).values() for x in lst}
        w = [1 if p["id"] in got else ev[1].get("missingWeight", 1) for p in pool]
        pet = rng.choices(pool, weights=w)[0]
        kind = "event"
        if force_event:   # Christmas eggs (Christmas bosses, gift) roll finishes and sizes like this egg tier (3 = Mythic)
            boost = e["boostByTier"][ev[1].get("variantTier", tier)]
    if kind != "event":
        # Pets only drop once their art is in docs/art/pets, so new roster entries never show up blank.
        has_art = lambda p: os.path.exists(os.path.join(DOCS, "art", "pets", p["id"] + ".png"))
        pool = [p for p in roster["pets"] if p["kind"] == kind and has_art(p)]
        if not pool:   # none of this kind has art yet: fall back to a brawler pet
            kind, pool = "brawler", [p for p in roster["pets"] if p["kind"] == "brawler" and has_art(p)]
        # pets this player hasn't unlocked yet are newPetWeight times as likely (their own collection only)
        got, nw = unlocked(state, tag), e.get("newPetWeight", 1)
        pet = rng.choices(pool, weights=[1 if p["id"] in got else nw for p in pool])[0]
    def pick(table):
        r, acc = rng.random(), 0.0
        for name, p in table.items():
            acc += p * boost
            if r < acc:
                return name
        return None
    finish = pick(e["finishes"])
    size = pick(e["sizes"])
    return {"kind": kind, "id": pet["id"], "finish": finish, "size": size}


def drop_eggs(state, boss, cfg, pools):
    for p in cfg["players"]:
        lst = state["eggs"].setdefault(p["tag"], [])
        for k in range(boss["eggs"]):
            eid = f"b{boss['id']}-{k + 1}"
            egg = {"id": eid, "boss": boss["id"], "tier": boss["tier"], "t": boss["end"],
                   "pet": roll_pet(cfg, pools, eid, p["tag"], boss["tier"], boss["end"], state, boss.get("event"))}
            if boss.get("event") and egg["pet"]["kind"] == "event":
                egg["event"] = boss["event"]
            lst.append(egg)


def season_reward(rank, rewards):
    """Egg tiers for ending a ranked season at this rank, e.g. 'MYTHIC II' -> [4, 3].
    An exact name ('MYTHIC II') wins over its league ('MYTHIC'); unknown or low ranks get nothing."""
    rank = (rank or "").upper().strip()
    return rewards.get(rank, rewards.get(rank.split(" ")[0], []))


def bonus_eggs(state, cfg, roster, now, ranked):
    """Eggs that don't come from beating a boss. Safe to run every update: each egg has a fixed id
    and is only added once. Ids keep the b<number>-<number> shape the hatch/trade database expects:
      pity   b<boss>-0         Common egg each when a boss escapes (bosses ending after pityFrom)
      daily  b<YYYYMMDD>-1     Common egg each per Pacific day from dailyFrom to dailyUntil (ended; coins replaced it)
      season b99<season>-<k>   eggs for where each of us ended a ranked season (seasons >= seasonFrom)"""
    bc = cfg.get("bonusEggs")
    if not bc:
        return 0
    added = 0
    for p in cfg["players"]:
        tag = p["tag"]
        lst = state["eggs"].setdefault(tag, [])
        have = {e["id"] for e in lst}
        def give(eid, tier, t, force_event=None, **extra):
            nonlocal added
            if eid in have:
                return
            lst.append(dict({"id": eid, "boss": None, "tier": tier, "t": t,
                             "pet": roll_pet(cfg, roster, eid, tag, tier, t, state, force_event)}, **extra))
            have.add(eid)
            added += 1
        for b in state["bosses"]:
            if b["status"] == "escaped" and b.get("end", "") >= bc["pityFrom"]:
                give(f"b{b['id']}-0", bc["pityTier"], b["end"], boss=b["id"], src="pity")
        tz = ZoneInfo(bc.get("dailyZone", "America/Los_Angeles"))
        day = dt.date.fromisoformat(bc["dailyFrom"])
        today = now.astimezone(tz).date()
        last = dt.date.fromisoformat(bc["dailyUntil"]) if bc.get("dailyUntil") else today   # daily eggs ended (coins replaced them)
        while day <= min(today, last):
            start = dt.datetime.combine(day, dt.time(bc.get("dailyHour", 7)), tz).astimezone(dt.timezone.utc)
            if start <= now:
                give(f"b{day:%Y%m%d}-1", bc["dailyTier"], iso(start), src="daily")
            day += dt.timedelta(days=1)
        # Event gift days (e.g. Christmas): giftCount event eggs each, from dailyHour that day. Ids b<YYYYMMDD>-2, -3...
        for name, ev in (cfg["eggs"].get("events") or {}).items():
            for gd in ev.get("giftDays", []):
                d = dt.date.fromisoformat(gd)
                start = dt.datetime.combine(d, dt.time(bc.get("dailyHour", 7)), tz).astimezone(dt.timezone.utc)
                if start <= now and ev["from"] <= iso(start) < ev["to"]:
                    for k in range(ev.get("giftCount", 1)):
                        give(f"b{d:%Y%m%d}-{k + 2}", ev.get("giftTier", 0), iso(start), name, src="gift", event=name)
        seasons = ((ranked or {}).get("seasons") or {}).get(tag, {})
        latest = max([int(k) for k in seasons] + list(((ranked or {}).get("current") or {}).values()) or [0])
        for sid in sorted(int(k) for k in seasons):
            if sid < bc["seasonFrom"] or sid >= latest:
                continue   # only seasons that are over
            rank = seasons[str(sid)]["rank"]
            for k, tier in enumerate(season_reward(rank, bc["seasonRewards"])):
                give(f"b99{sid}-{k + 1}", tier, iso(now), src="season", season=sid, rank=rank)
    return added


# ---------------------------------------------------------------- chain

def strip(boss):
    b = dict(boss)
    if isinstance(b.get("key"), tuple):
        b["key"] = list(b["key"])
    return b


def advance(state, ledger, cfg, pools, now):
    bosses = state["bosses"]
    done = {g["t"] for b in bosses for g in b.get("hits", [])}
    last_t = state.get("processed") or ""
    history = [g for g in ledger if g["t"] <= last_t]
    def hours(b):
        h = cfg["timer"]["teamHours"] if b["type"] == "team" and "teamHours" in cfg["timer"] else cfg["timer"]["hours"]
        return dt.timedelta(hours=h)

    spawn_t = None
    def spawn():
        nb = choose_boss(len(bosses) + 1, history, recent_keys(bosses, cfg), cfg, spawn_t)
        if nb:
            nb.update({"status": "waiting", "dealt": 0, "hits": []})
            bosses.append(strip(nb))

    for g in ledger:
        if g["t"] <= last_t or g["t"] in done:
            continue
        cur = bosses[-1] if bosses else None
        if cur and cur["status"] == "alive" and ts(g["t"]) > ts(cur["deadline"]):
            cur["status"], cur["end"] = "escaped", cur["deadline"]
        if not cur or cur["status"] in ("dead", "escaped"):
            spawn_t = g["t"]
            spawn()
            cur = bosses[-1] if bosses else None
        if cur and cur["status"] == "waiting":
            cur["status"], cur["start"] = "alive", g["t"]
            cur["deadline"] = iso(ts(g["t"]) + hours(cur))
        if cur and cur["status"] == "alive":
            hit = game_hit(g, cfg)
            cur["hits"].append(hit)
            cur["dealt"] += hit["d"]
            if cur["dealt"] >= cur["hp"]:
                cur["status"], cur["end"] = "dead", g["t"]
                ev = cfg["eggs"].get("events", {}).get(cur.get("event"))
                if ev and cur["end"] >= ev["to"]:   # beaten after the event ended: normal eggs
                    del cur["event"]
                drop_eggs(state, cur, cfg, pools)
        history.append(g)
        state["processed"] = g["t"]

    cur = bosses[-1] if bosses else None
    if cur and cur["status"] == "alive" and now > ts(cur["deadline"]):
        cur["status"], cur["end"] = "escaped", cur["deadline"]
    if history and (not cur or cur["status"] in ("dead", "escaped")):
        spawn_t = iso(now)
        spawn()


def summary(state, cfg):
    bs = [b for b in state["bosses"] if b["status"] in ("dead", "escaped")]
    dead = sum(b["status"] == "dead" for b in bs)
    return f"{len(bs)} bosses finished, {dead} beaten ({dead / max(1, len(bs)):.0%}), " \
           f"{sum(len(v) for v in state['eggs'].values())} eggs total"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--file")
    ap.add_argument("--rebuild", action="store_true")
    ap.add_argument("--now")
    ap.add_argument("--ranked", help="local ranked.json for testing")
    a = ap.parse_args()
    cfg = load(CONFIG)
    pools = load(POOLS)
    ledger = load(LEDGER, [])
    if a.file:
        battles = load(a.file)
    else:
        req = urllib.request.Request(cfg["source"] + f"?t={int(dt.datetime.now().timestamp())}",
                                     headers={"User-Agent": "brawl-pets"})
        with urllib.request.urlopen(req, timeout=30) as r:
            battles = json.load(r)
    added = merge_ledger(ledger, battles, cfg)
    scale, new_scale = ensure_scale(cfg, ledger)
    if new_scale:
        with open(CONFIG) as f:
            text = f.read()
        with open(CONFIG, "w") as f:
            f.write(re.sub(r'"scale":\s*0(\.0)?\s*,', f'"scale": {scale},', text, count=1))
        print(f"damage.scale set to {scale}")
    state = load(STATE) if not a.rebuild else None
    if not state:
        state = {"version": 1, "bosses": [], "eggs": {}, "processed": None}
    now = ts(a.now) if a.now else dt.datetime.now(dt.timezone.utc)
    before = json.dumps(state, sort_keys=True)
    # Shiny and Golden were replaced by Frost and Cosmic: rename them on eggs that already dropped
    for eggs in state["eggs"].values():
        for e in eggs:
            e["pet"]["finish"] = {"Shiny": "Frost", "Golden": "Cosmic"}.get(e["pet"]["finish"], e["pet"]["finish"])
    global UNLOCKED_EXTRA
    try:
        UNLOCKED_EXTRA = load_unlocked(cfg, state)
    except Exception as ex:   # sync database unreachable: new-pet weighting uses game.json eggs only this run
        print(f"collections unavailable: {ex}")
    advance(state, ledger, cfg, pools, now)
    ranked = None
    if cfg.get("bonusEggs", {}).get("rankedSource") and not a.file:
        try:
            req = urllib.request.Request(cfg["bonusEggs"]["rankedSource"] + f"?t={int(now.timestamp())}",
                                         headers={"User-Agent": "brawl-pets"})
            with urllib.request.urlopen(req, timeout=30) as r:
                ranked = json.load(r)
        except Exception as ex:   # no ranked.json yet, or the stats site is down: try again next run
            print(f"ranked seasons unavailable: {ex}")
    if a.ranked:
        ranked = load(a.ranked)
    bonus_eggs(state, cfg, pools, now, ranked)
    changed = added or json.dumps(state, sort_keys=True) != before
    if changed:
        state["updated"] = iso(now)
        save(LEDGER, ledger, compact=True)
        save(STATE, state, compact=True)
    print(f"{added} new games; {len(ledger)} in ledger; {summary(state, cfg)}")


if __name__ == "__main__":
    main()
