#!/usr/bin/env python3
"""Make the Pet Siege pests with Meshy: image -> textured 3D model -> four-legged rig -> dog_run animation.

Art: engine/pest_art/<type>.png (type = grub, skitter, beetle, ghost, glow, mom, gremlin).
Out: docs/siege/pests/<type>.glb (textures shrunk for phones), read by docs/siege/siege.js.
Cost: about 38 credits per pest (30 model + 5 rig + 3 animation). Asks first unless --yes.
Every Meshy task id is saved in engine/siege_pest_tasks.json (not committed) as soon as it exists, so a rerun picks
up where it stopped instead of paying again.

    python3 engine/siege_pests.py                 # all pests that have no model yet
    python3 engine/siege_pests.py --only grub     # one pest
"""
import argparse, base64, json, os, sys, time, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import meshy  # noqa: E402  (key, API calls, texture shrinking)

ROOT = meshy.ROOT
ART = os.path.join(ROOT, "engine", "pest_art")
OUT = os.path.join(ROOT, "docs", "siege", "pests")
STATE = os.path.join(ROOT, "engine", "siege_pest_tasks.json")
V1 = "https://api.meshy.ai/openapi/v1"
ACTION = 1106          # dog_run
COST = 38
TYPES = ["grub", "skitter", "beetle", "ghost", "glow", "mom", "gremlin"]
MODEL = dict(meshy.SETTINGS, target_polycount=12000)   # pests are small and there are many on screen


def v1(method, path, body, key):
    old = meshy.API
    meshy.API = V1
    try:
        return meshy.call(method, path, body, key)
    finally:
        meshy.API = old


def fetch(url):
    for _ in range(5):
        try:
            with urllib.request.urlopen(url, timeout=300) as r:
                return r.read()
        except OSError:
            time.sleep(5)
    raise SystemExit("download kept failing; rerun to try again")


def step(t, st, key):
    """Advance one pest by at most one stage. Returns True when finished (or failed)."""
    s = st[t]
    if "model" not in s:
        img = "data:image/png;base64," + base64.b64encode(open(os.path.join(ART, t + ".png"), "rb").read()).decode()
        s["model"] = meshy.call("POST", "/image-to-3d", dict(MODEL, image_url=img), key)["id"]
        print(f"  … {t}: model sent", flush=True)
        return False
    if "rig" not in s:
        r = meshy.call("GET", f"/tasks/{s['model']}", None, key)
        if r["status"] in ("FAILED", "CANCELED", "EXPIRED"):
            print(f"  ✗ {t}: model {r['status']} {(r.get('task_error') or {}).get('message', '')}", flush=True); s["failed"] = 1; return True
        if r["status"] != "SUCCEEDED":
            return False
        s["rig"] = v1("POST", "/rigging", {"input_task_id": s["model"], "animation_type": "quadruped"}, key)["result"]
        print(f"  … {t}: model done, rigging", flush=True)
        return False
    if "anim" not in s:
        r = v1("GET", f"/rigging/{s['rig']}", None, key)
        if r["status"] in ("FAILED", "CANCELED", "EXPIRED"):
            print(f"  ✗ {t}: rig {r['status']} {(r.get('task_error') or {}).get('message', '')}", flush=True); s["failed"] = 1; return True
        if r["status"] != "SUCCEEDED":
            return False
        try:
            s["anim"] = v1("POST", "/animations", {"rig_task_id": s["rig"], "action_id": ACTION}, key)["result"]
        except SystemExit as err:   # e.g. Meshy didn't recognize the skeleton: fall back, never re-rig (costs credits)
            print(f"  ! {t}: dog_run not possible ({err}).", flush=True)
            run = ((r.get("result") or {}).get("basic_animations") or {}).get("running_glb_url")
            if run:
                print(f"  … {t}: using the rig's own run clip instead", flush=True)
                return save(t, s, fetch(run), "rig run clip")
            m = meshy.call("GET", f"/tasks/{s['model']}", None, key)
            return save(t, s, fetch(m["output"]["model_urls"]["glb"]), "still model (game bounces it)")
        print(f"  … {t}: rigged, animating", flush=True)
        return False
    r = v1("GET", f"/animations/{s['anim']}", None, key)
    if r["status"] in ("FAILED", "CANCELED", "EXPIRED"):
        print(f"  ✗ {t}: animation {r['status']} {(r.get('task_error') or {}).get('message', '')}", flush=True); s["failed"] = 1; return True
    if r["status"] != "SUCCEEDED":
        return False
    return save(t, s, fetch(r["result"]["animation_glb_url"]), "dog_run")


def save(t, s, data, kind):
    js, _ = meshy.read_glb(data)
    small = meshy.shrink_glb(data)
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, t + ".glb"), "wb").write(small)
    s["done"] = kind
    print(f"  ✓ {t}: {kind}, {meshy.triangles(js):,} triangles, {len(js.get('animations', []))} animation(s), "
          f"{len(data) / 1e6:.1f} MB → {len(small) / 1e6:.1f} MB", flush=True)
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()
    key = meshy.api_key()
    st = meshy.load_json(STATE, {})
    todo = [t for t in ([a.only] if a.only else TYPES) if not os.path.exists(os.path.join(OUT, t + ".glb"))]
    new = [t for t in todo if t not in st]
    print(f"{len(todo)} pest(s) to make; {len(new)} new, about {len(new) * COST} credits.")
    if new and not a.yes and input("Spend the credits? [y/N] ").strip().lower() != "y":
        return
    for t in todo:
        st.setdefault(t, {}); st[t].pop("failed", None)
    live = list(todo)
    while live:
        for t in list(live):
            if step(t, st, key):
                live.remove(t)
            meshy.save_json(STATE, st)
        if live:
            time.sleep(10)
    print("Done.")


if __name__ == "__main__":
    main()
