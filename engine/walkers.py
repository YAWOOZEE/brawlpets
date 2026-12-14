#!/usr/bin/env python3
"""Pet Siege walkers: 3D models with a walk animation for the walkers that Summoners (horror plushies) send out.

For each T-pose picture in walker-art/<plush-id>.png that has no walker yet, this:
  1. sends it to Meshy image-to-3D (textured, kept light: many walkers can be on screen at once),
  2. rigs the model with Meshy's Rigging API, which comes with a basic walking animation,
  3. shrinks the textures of that walking model and saves docs/siege/walkers/<plush-id>.glb
     (plus the list docs/siege/walkers/index.json that the game reads).

About 30 credits for the model + 5 for rigging, per walker. Same API key as engine/meshy.py.
Tasks in progress are remembered in engine/walker_tasks.json, so rerunning resumes instead of paying again.

  python3 engine/walkers.py --dry-run            # what would be made, and the cost
  python3 engine/walkers.py --ids chucky-plush   # just these
  python3 engine/walkers.py --all --yes          # every picture without a walker
"""
import argparse, base64, json, os, sys, time, urllib.request, urllib.error

sys.path.insert(0, os.path.dirname(__file__))
import meshy   # api key, GLB texture shrinking, json helpers

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "walker-art")
OUT = os.path.join(ROOT, "docs", "siege", "walkers")
INDEX = os.path.join(OUT, "index.json")
TASKS = os.path.join(ROOT, "engine", "walker_tasks.json")
CREDITS = 35
SETTINGS = dict(meshy.SETTINGS, target_polycount=12000)   # light: a dozen walkers can be on screen together


def call(method, url, body=None, key=None):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors="replace")
            if e.code in (429, 503) and attempt < 5:
                time.sleep(int(e.headers.get("Retry-After") or 5)); continue
            raise RuntimeError(f"Meshy {method} {url.split('/openapi')[-1]} failed ({e.code}): {msg}")
        except (urllib.error.URLError, OSError) as e:
            if attempt < 5:
                time.sleep(5); continue
            raise RuntimeError(f"Can't reach Meshy: {e}")


V2, V1 = "https://api.meshy.ai/openapi/v2", "https://api.meshy.ai/openapi/v1"


def download(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=300) as r:
                return r.read()
        except OSError:
            time.sleep(5)
    return None


def candidates():
    have = set(meshy.load_json(INDEX, []))
    return sorted(f[:-4] for f in os.listdir(ART) if f.endswith(".png") and f[:-4] not in have)


def run(ids, key, parallel):
    tasks = meshy.load_json(TASKS, {})
    todo = [i for i in ids if i not in tasks]
    live = {i: tasks[i] for i in ids if i in tasks}   # resume earlier runs
    done = failed = 0
    while todo or live:
        while todo and len(live) < parallel:
            i = todo.pop(0)
            img = "data:image/png;base64," + base64.b64encode(open(os.path.join(ART, f"{i}.png"), "rb").read()).decode()
            try:
                t = call("POST", V2 + "/image-to-3d", dict(SETTINGS, image_url=img), key)
            except RuntimeError as e:
                print(f"  ✗ {i}: {e}"); failed += 1; continue
            live[i] = tasks[i] = {"model": t["result"] if "result" in t else t["id"]}; meshy.save_json(TASKS, tasks)
            print(f"  … {i}: model sent to Meshy")
        time.sleep(10)
        for i, s in list(live.items()):
            try:
                if "rig" not in s:   # waiting for the model
                    t = call("GET", V2 + f"/tasks/{s['model']}", None, key)   # same poll as meshy.py
                    st = t.get("status")
                    if st == "SUCCEEDED":
                        r = call("POST", V1 + "/rigging", {"input_task_id": s["model"], "height_meters": 1.0}, key)
                        s["rig"] = r["result"]; meshy.save_json(TASKS, tasks)
                        print(f"  … {i}: model done, rigging")
                        continue
                    if st not in ("FAILED", "CANCELED", "EXPIRED"):
                        continue
                    print(f"  ✗ {i}: model {st} {(t.get('task_error') or {}).get('message', '')}")
                    failed += 1
                else:                # waiting for the rig and its walk
                    t = call("GET", V1 + f"/rigging/{s['rig']}", None, key)
                    st = t.get("status")
                    if st == "SUCCEEDED":
                        url = ((t.get("result") or {}).get("basic_animations") or {}).get("walking_glb_url")
                        data = url and download(url)
                        if not data:
                            print(f"  ✗ {i}: no walking model to download; rerun to try again"); continue
                        small = meshy.shrink_glb(data)
                        os.makedirs(OUT, exist_ok=True)
                        open(os.path.join(OUT, f"{i}.glb"), "wb").write(small)
                        meshy.save_json(INDEX, sorted(set(meshy.load_json(INDEX, [])) | {i}))
                        js, _ = meshy.read_glb(data)
                        print(f"  ✓ {i}: {meshy.triangles(js):,} triangles, walk animation, {len(data) / 1e6:.1f} MB → {len(small) / 1e6:.1f} MB")
                        done += 1
                    elif st in ("FAILED", "CANCELED", "EXPIRED"):
                        print(f"  ✗ {i}: rigging {st} {(t.get('task_error') or {}).get('message', '')}")
                        failed += 1
                    else:
                        continue
            except RuntimeError as e:
                print(f"  ✗ {i}: {e}"); failed += 1
            live.pop(i); tasks.pop(i, None); meshy.save_json(TASKS, tasks)
    print(f"\nDone: {done} made{f', {failed} failed' if failed else ''}.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ids", help="comma-separated plush ids")
    ap.add_argument("--all", action="store_true", help="every picture in walker-art without a walker yet")
    ap.add_argument("--parallel", type=int, default=5)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--yes", action="store_true", help="don't ask before spending credits")
    a = ap.parse_args()
    ids = [x.strip() for x in a.ids.split(",")] if a.ids else candidates() if a.all else []
    missing = [i for i in ids if not os.path.exists(os.path.join(ART, f"{i}.png"))]
    if missing:
        sys.exit(f"No picture in walker-art for: {', '.join(missing)}")
    if not ids:
        sys.exit("Nothing to make (use --ids or --all).")
    print(f"{len(ids)} walkers to make, about {len(ids) * CREDITS} credits ({CREDITS} each).")
    if a.dry_run:
        return
    if not a.yes and input("Spend them? [y/N] ").strip().lower() != "y":
        return
    run(ids, meshy.api_key(), a.parallel)


if __name__ == "__main__":
    main()
