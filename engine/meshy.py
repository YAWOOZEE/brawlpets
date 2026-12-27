#!/usr/bin/env python3
"""Turn pet art into 3D models with Meshy (image-to-3D), for the pet viewer on the site.

For each pet image in docs/art/pets/<id>.png that has no model yet, this sends the image to Meshy, waits for the
model, shrinks its textures for the web, and saves docs/art/models/<id>.glb (plus the list docs/art/models/index.json
that the site reads). Spends Meshy credits (about 30 per pet), so it shows the cost and asks first.

API key: never put it in the repo. Either
    export MESHY_API_KEY=msy_...            (this terminal only), or
    save it in ~/.config/meshy/key           (one line)

Examples:
    python3 engine/meshy.py --dry-run                 # what would be made and what it would cost
    python3 engine/meshy.py --limit 3                 # make 3 models (pets you two own come first)
    python3 engine/meshy.py --ids lou-cub,crow-chick  # these pets
    python3 engine/meshy.py --import ~/Downloads/x.glb --id spike-hedgehog   # use a model you made on meshy.ai
    python3 engine/meshy.py --redo lou-cub            # make a pet's model again (replaces it)
                                                      # extra angles in engine/views/<id>-top.png (or -back, -left,
                                                      # -right, -bottom) are sent too, so Meshy sees more than the front;
                                                      # engine/views/<id>-front.png replaces the site art as the front
    python3 engine/meshy.py --redo lou-cub --test
                                                      # make a test model in engine/meshy_test/ to compare first;
                                                      # keep it with --import engine/meshy_test/lou-cub.glb --id lou-cub

Safe to stop and rerun: tasks already sent to Meshy are remembered in engine/meshy_tasks.json (not committed), so a
rerun picks them up instead of paying twice.
"""
import argparse, base64, json, os, shutil, struct, subprocess, sys, tempfile, time, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "docs", "art", "pets")
OUT = os.path.join(ROOT, "docs", "art", "models")
INDEX = os.path.join(OUT, "index.json")
TASKS = os.path.join(ROOT, "engine", "meshy_tasks.json")
TEST_OUT = os.path.join(ROOT, "engine", "meshy_test")
VIEWS = os.path.join(ROOT, "engine", "views")   # extra views: engine/views/<id>-<left|back|right|top|bottom>.png   # --test models (not committed, not on the site)
API = "https://api.meshy.ai/openapi/v2"
CREDITS_PER_PET = 30          # image-to-3D with texture (meshy-7.5 + meshy-7 textures), per Meshy's pricing page
MAX_TRIS = 150_000            # bigger than this is too heavy for phones
TEX_SIZE = 1024               # longest side of each texture after shrinking
SETTINGS = {                  # same settings for every pet
    "ai_model": "latest",
    "should_texture": True,
    "texture_model": "meshy-7",
    "enable_pbr": False,       # colour texture only: smaller files, looks the same in the viewer
    "should_remesh": True,
    "topology": "triangle",
    "target_polycount": 30000,
    "origin_at": "bottom",
    "target_formats": ["glb"],
}


def api_key():
    k = os.environ.get("MESHY_API_KEY")
    if not k:
        p = os.path.expanduser("~/.config/meshy/key")
        if os.path.exists(p):
            k = open(p).read().strip()
    if not k:
        sys.exit("No Meshy API key. Make one at https://www.meshy.ai/developers/keys, then either\n"
                 "  export MESHY_API_KEY=msy_...\nor save it (one line) in ~/.config/meshy/key")
    return k


def call(method, path, body=None, key=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors="replace")
            if e.code == 429 and "NoMore" not in msg and attempt < 5:
                time.sleep(int(e.headers.get("Retry-After") or 5)); continue
            if e.code == 402:
                sys.exit("Meshy says: not enough credits (or the plan can't use the API). " + msg)
            raise SystemExit(f"Meshy {method} {path} failed ({e.code}): {msg}")
        except (urllib.error.URLError, OSError) as e:   # includes dropped connections
            if attempt < 5:
                time.sleep(5); continue
            raise SystemExit(f"Can't reach Meshy: {e}")


def load_json(p, default):
    try:
        return json.load(open(p))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def save_json(p, v):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    tmp = p + ".tmp"
    json.dump(v, open(tmp, "w"), indent=1)
    os.replace(tmp, p)


# ---------------------------------------------------------------- GLB: count triangles, shrink textures
def read_glb(data):
    magic, ver, length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        raise ValueError("not a .glb file")
    off, js, binc = 12, None, b""
    while off < length:
        n, kind = struct.unpack_from("<I4s", data, off)
        chunk = data[off + 8: off + 8 + n]
        if kind == b"JSON":
            js = json.loads(chunk)
        elif kind == b"BIN\x00":
            binc = chunk
        off += 8 + n
    return js, binc


def write_glb(js, binc):
    j = json.dumps(js, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    binc += b"\x00" * (-len(binc) % 4)
    total = 12 + 8 + len(j) + (8 + len(binc) if binc else 0)
    out = struct.pack("<4sII", b"glTF", 2, total) + struct.pack("<I4s", len(j), b"JSON") + j
    if binc:
        out += struct.pack("<I4s", len(binc), b"BIN\x00") + binc
    return out


def triangles(js):
    acc = js.get("accessors", [])
    t = 0
    for m in js.get("meshes", []):
        for p in m.get("primitives", []):
            if "indices" in p:
                t += acc[p["indices"]]["count"] // 3
            elif "POSITION" in p.get("attributes", {}):
                t += acc[p["attributes"]["POSITION"]]["count"] // 3
    return t


def shrink_glb(data):
    """Re-encode every embedded texture at TEX_SIZE (JPEG unless the material needs transparency) and repack the
    binary chunk. Uses macOS `sips`, or Pillow where there is no `sips`."""
    js, binc = read_glb(data)
    views = js.get("bufferViews", [])
    see_through = set()   # images used by transparent materials keep PNG (JPEG has no alpha)
    for mat in js.get("materials", []):
        if mat.get("alphaMode", "OPAQUE") != "OPAQUE":
            tex = (mat.get("pbrMetallicRoughness") or {}).get("baseColorTexture")
            if tex is not None:
                see_through.add(js["textures"][tex["index"]].get("source"))
    new_bytes = {}
    with tempfile.TemporaryDirectory() as d:
        for i, img in enumerate(js.get("images", [])):
            if "bufferView" not in img:
                continue
            bv = views[img["bufferView"]]
            raw = binc[bv.get("byteOffset", 0): bv.get("byteOffset", 0) + bv["byteLength"]]
            src = os.path.join(d, f"in{i}")
            open(src, "wb").write(raw)
            png = i in see_through
            dst = os.path.join(d, f"out{i}." + ("png" if png else "jpg"))
            if not shutil.which("sips"):
                from PIL import Image
                im = Image.open(src); im = im.convert("RGBA" if png else "RGB"); im.thumbnail((TEX_SIZE, TEX_SIZE), Image.LANCZOS)
                im.save(dst, **({} if png else {"quality": 82, "optimize": True}))
                cmd = None
            else:
                cmd = ["sips", "-Z", str(TEX_SIZE), "-s", "format", "png" if png else "jpeg"]
            if cmd and not png:
                cmd += ["-s", "formatOptions", "82"]
            if cmd:
                subprocess.run(cmd + [src, "--out", dst], check=True, capture_output=True)
            small = open(dst, "rb").read()
            if len(small) < len(raw):
                new_bytes[img["bufferView"]] = small
                img["mimeType"] = "image/png" if png else "image/jpeg"
    # rebuild the binary chunk with the smaller images, keeping every view 4-byte aligned
    out = bytearray()
    for k, bv in enumerate(views):
        if bv.get("buffer", 0) != 0:
            continue
        piece = new_bytes.get(k) or binc[bv.get("byteOffset", 0): bv.get("byteOffset", 0) + bv["byteLength"]]
        out += b"\x00" * (-len(out) % 4)
        bv["byteOffset"] = len(out)
        bv["byteLength"] = len(piece)
        out += piece
    js["buffers"][0]["byteLength"] = len(out)
    return write_glb(js, bytes(out))


def install(pet_id, data, force=False, test=False):
    js, _ = read_glb(data)
    tris = triangles(js)
    if tris > MAX_TRIS and not force:
        print(f"  ✗ {pet_id}: {tris:,} triangles is too heavy for phones (max {MAX_TRIS:,}). On meshy.ai, use Remesh "
              f"to about 30,000 triangles before downloading, or add --force.")
        return False
    small = shrink_glb(data)
    if test:
        os.makedirs(TEST_OUT, exist_ok=True)
        open(os.path.join(TEST_OUT, f"{pet_id}.glb"), "wb").write(small)
        print(f"  ✓ {pet_id}: test model, {tris:,} triangles → {os.path.relpath(os.path.join(TEST_OUT, pet_id + '.glb'), ROOT)}")
        return True
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, f"{pet_id}.glb"), "wb").write(small)
    idx = sorted(set(load_json(INDEX, [])) | {pet_id})
    save_json(INDEX, idx)
    print(f"  ✓ {pet_id}: {tris:,} triangles, {len(data) / 1e6:.1f} MB → {len(small) / 1e6:.1f} MB")
    return True


# ---------------------------------------------------------------- which pets
def owned_ids():
    """Pets either of you has: daily hatches (docs/state/game.json), eggs bought with coins and eggs won in
    Pet Siege (the shared database's /buys and /siege, read only)."""
    g = load_json(os.path.join(ROOT, "docs", "state", "game.json"), {})
    ids = {e["pet"]["id"] for lst in (g.get("eggs") or {}).values() for e in lst if e.get("pet")}
    url = (load_json(os.path.join(ROOT, "docs", "config.json"), {}).get("sync") or {}).get("url", "").rstrip("/")
    if url:
        try:
            with urllib.request.urlopen(url + "/buys.json", timeout=20) as r:
                buys = json.load(r) or {}
            for per in buys.values():
                for b in (per or {}).values():
                    pets = (b or {}).get("pets") or []   # {player tag: {id, kind, finish...}}: an egg hatches for both of you
                    for p in (pets.values() if isinstance(pets, dict) else pets.split(",") if isinstance(pets, str) else pets):
                        pid = p.get("id") if isinstance(p, dict) else p
                        if isinstance(pid, str): ids.add(pid)
        except Exception as e:
            print(f"  (couldn't read shop buys: {e})")
        try:   # eggs won in Pet Siege: /siege/{player}/{run}/end/eggs/{id}/pet
            with urllib.request.urlopen(url + "/siege.json", timeout=20) as r:
                runs = json.load(r) or {}
            for per in runs.values():
                for run in (per or {}).values():
                    for egg in (((run or {}).get("end") or {}).get("eggs") or {}).values():
                        pid = ((egg or {}).get("pet") or {}).get("id")
                        if isinstance(pid, str): ids.add(pid)
        except Exception as e:
            print(f"  (couldn't read siege rewards: {e})")
    return ids


def candidates():
    roster = load_json(os.path.join(ROOT, "docs", "roster.json"), {"pets": []})
    have = set(load_json(INDEX, []))
    ids = [p["id"] for p in roster["pets"] if os.path.exists(os.path.join(ART, f"{p['id']}.png")) and p["id"] not in have]
    own = owned_ids()
    return sorted(ids, key=lambda i: (i not in own, ids.index(i)))   # pets you two have first


def image_uri(pet_id):
    front = os.path.join(VIEWS, f"{pet_id}-front.png")   # a straight-on front picture beats the site art for Meshy
    raw = open(front if os.path.exists(front) else os.path.join(ART, f"{pet_id}.png"), "rb").read()
    return "data:image/png;base64," + base64.b64encode(raw).decode()


def extra_views(pet_id):
    """Extra pictures of a pet (sent after the main art, which Meshy treats as the front), at most 3."""
    order = ["left", "back", "right", "top", "bottom"]
    out = [v for v in order if os.path.exists(os.path.join(VIEWS, f"{pet_id}-{v}.png"))]
    return [os.path.join(VIEWS, f"{pet_id}-{v}.png") for v in out][:3]


def file_uri(path):
    return "data:image/png;base64," + base64.b64encode(open(path, "rb").read()).decode()


def run(ids, key, parallel, extra=None, test=False):
    tasks = load_json(TASKS, {})
    todo, live = list(ids), {}
    for i in ids:   # resume tasks sent on an earlier run
        if i in tasks:
            live[i] = tasks[i]; todo.remove(i)
    done = failed = 0
    while todo or live:
        while todo and len(live) < parallel:
            i = todo.pop(0)
            views = extra_views(i)
            if views:   # several pictures: Meshy's multi-image task (same price)
                t = call("POST", "/multi-image-to-3d",
                         dict(SETTINGS, **(extra or {}), image_urls=[image_uri(i)] + [file_uri(v) for v in views]), key)
            else:
                t = call("POST", "/image-to-3d", dict(SETTINGS, **(extra or {}), image_url=image_uri(i)), key)
            live[i] = tasks[i] = t["id"]; save_json(TASKS, tasks)
            print(f"  … {i}: sent to Meshy" + (f" with {len(views)} extra view{'s' if len(views) > 1 else ''}" if views else ""))
        time.sleep(10)
        for i, tid in list(live.items()):
            t = call("GET", f"/tasks/{tid}", None, key)
            st = t.get("status")
            if st == "SUCCEEDED":
                url = ((t.get("output") or {}).get("model_urls") or {}).get("glb")
                data = None
                for attempt in range(5):
                    try:
                        with urllib.request.urlopen(url, timeout=300) as r:
                            data = r.read()
                        break
                    except OSError:
                        time.sleep(5)
                if data is None:
                    print(f"  ✗ {i}: download kept failing; rerun to try again"); continue
                ok = install(i, data, test=test)
                done += ok; failed += not ok
            elif st in ("FAILED", "CANCELED", "EXPIRED"):
                print(f"  ✗ {i}: {st} {(t.get('task_error') or {}).get('message', '')}")
                failed += 1
            else:
                continue
            live.pop(i); tasks.pop(i, None); save_json(TASKS, tasks)
    print(f"\nDone: {done} made{f', {failed} failed' if failed else ''}. Now commit docs/art/models and push.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--limit", type=int, default=3, help="how many pets to make (default 3)")
    ap.add_argument("--ids", help="comma-separated pet ids to make")
    ap.add_argument("--redo", help="comma-separated pet ids to make again, replacing their models")
    ap.add_argument("--all", action="store_true", help="every pet without a model")
    ap.add_argument("--parallel", type=int, default=5, help="tasks running at once (Pro plan allows 10)")
    ap.add_argument("--dry-run", action="store_true", help="show what would be made and the cost, then stop")
    ap.add_argument("--yes", action="store_true", help="don't ask before spending credits")
    ap.add_argument("--import", dest="imp", help="a .glb you downloaded from meshy.ai (use with --id)")
    ap.add_argument("--id", help="pet id for --import")
    ap.add_argument("--test", action="store_true", help="save to engine/meshy_test/ instead of the site, to compare first")
    ap.add_argument("--force", action="store_true", help="--import even if the model is very heavy")
    a = ap.parse_args()

    roster_ids = {p["id"] for p in load_json(os.path.join(ROOT, "docs", "roster.json"), {"pets": []})["pets"]}
    if a.imp:
        if a.id not in roster_ids:
            sys.exit(f"--id must be a pet id from docs/roster.json (got {a.id!r})")
        ok = install(a.id, open(os.path.expanduser(a.imp), "rb").read(), a.force)
        sys.exit(0 if ok else 1)

    if a.ids or a.redo:
        ids = [s.strip() for s in (a.ids or a.redo).split(",") if s.strip()]
        bad = [i for i in ids if i not in roster_ids or not os.path.exists(os.path.join(ART, f"{i}.png"))]
        if bad:
            sys.exit("Unknown pet id or no art: " + ", ".join(bad))
        if not a.redo:
            have = set(load_json(INDEX, []))
            ids = [i for i in ids if i not in have]
    else:
        ids = candidates()
        if not a.all:
            ids = ids[:a.limit]
    if not ids:
        print("Nothing to make: every chosen pet already has a model."); return
    left = len(candidates())
    print(f"{len(ids)} pet{'s' if len(ids) != 1 else ''} to make, about {len(ids) * CREDITS_PER_PET} credits "
          f"({CREDITS_PER_PET} each). {left} pets have no model yet in total (~{left * CREDITS_PER_PET} credits for all).")
    print("  " + ", ".join(ids[:30]) + (" …" if len(ids) > 30 else ""))
    if a.dry_run:
        return
    key = api_key()
    if not a.yes and input("Spend the credits? [y/N] ").strip().lower() != "y":
        print("Stopped. Nothing was spent."); return
    run(ids, key, max(1, a.parallel), test=a.test)


if __name__ == "__main__":
    main()
