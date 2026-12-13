#!/usr/bin/env python3
"""Second try at dog_run for the Pet Siege pests, on Meshy's v2 rigging (fails cleanly and refunds if it can't rig).

For each pest model already made by siege_pests.py: rig as a four-legged animal (riggable ones by task id, the rest by
sending the GLB itself), then apply dog_run (action 1106). Saves docs/siege/pests/<type>.glb with the animation.
Task ids go in engine/siege_pest_tasks.json (keys rig2, anim2) so a rerun never pays twice.
    python3 engine/siege_pests_rig2.py [types...]
"""
import base64, json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import meshy, siege_pests as sp  # noqa: E402

ACTION = 1106
BY_TASK = {"beetle"}          # Meshy's rigging check said these are four-legged; the rest go in as GLB files


def main():
    key = meshy.api_key()
    st = meshy.load_json(sp.STATE, {})
    types = sys.argv[1:] or sp.TYPES
    live = [t for t in types if st[t].get("done2") is None]
    for t in live:
        s = st[t]
        if "rig2" in s:
            continue
        body = {"animation_type": "quadruped", "height_meters": 0.6}   # a set height gives Meshy a fresh skeleton
        if t in BY_TASK:
            body["input_task_id"] = s["model"]
        else:
            # SRC_DIR: rig a prepared copy instead (e.g. wings squashed so the body is longer than it is wide)
            glb = open(os.path.join(os.environ.get("SRC_DIR", sp.OUT), t + ".glb"), "rb").read()
            body["model_url"] = "data:model/gltf-binary;base64," + base64.b64encode(glb).decode()
        s["rig2"] = meshy.call("POST", "/rigging", body, key)["id"]
        meshy.save_json(sp.STATE, st)
        print(f"  … {t}: rigging (v2{', by task' if t in BY_TASK else ', from GLB'})", flush=True)
    while live:
        time.sleep(8)
        for t in list(live):
            s = st[t]
            if "anim2" not in s:
                r = meshy.call("GET", f"/tasks/{s['rig2']}", None, key)
                if r["status"] in ("FAILED", "CANCELED", "EXPIRED"):
                    err = r.get("task_error") or {}
                    print(f"  ✗ {t}: rig failed: {err.get('code', '')} {err.get('message', '')}", flush=True)
                    s["done2"] = "rig failed"; live.remove(t); meshy.save_json(sp.STATE, st); continue
                if r["status"] != "SUCCEEDED":
                    continue
                try:
                    s["anim2"] = meshy.call("POST", "/animations", {"rig_task_id": s["rig2"], "action_id": ACTION}, key)["id"]
                    print(f"  … {t}: rigged, applying dog_run", flush=True)
                except SystemExit as err:
                    print(f"  ✗ {t}: dog_run refused: {err}", flush=True)
                    s["done2"] = "anim refused"; live.remove(t)
                meshy.save_json(sp.STATE, st); continue
            r = meshy.call("GET", f"/tasks/{s['anim2']}", None, key)
            if r["status"] in ("FAILED", "CANCELED", "EXPIRED"):
                print(f"  ✗ {t}: animation failed: {(r.get('task_error') or {}).get('message', '')}", flush=True)
                s["done2"] = "anim failed"; live.remove(t); meshy.save_json(sp.STATE, st); continue
            if r["status"] != "SUCCEEDED":
                continue
            out = r.get("result") or r.get("output") or {}
            sp.save(t, s, sp.fetch(out["animation_glb_url"]), "dog_run")
            s["done2"] = "dog_run"; live.remove(t); meshy.save_json(sp.STATE, st)
    print("Done.")


if __name__ == "__main__":
    main()
