#!/usr/bin/env python3
"""Upload firebase-rules.json to the Realtime Database (instead of pasting it into the Firebase console).

Needs the database secret saved outside the repo (Firebase console > Project settings > Service accounts >
Database secrets), one line, in ~/.config/firebase/brawlpets-secret. Never commit it or print it.

    python3 engine/push_rules.py           # show what would change, then ask
    python3 engine/push_rules.py --check   # only say whether the live rules match the file
    python3 engine/push_rules.py --yes     # upload without asking

After uploading it reads the rules back to confirm they match.
"""
import argparse, difflib, json, os, sys, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RULES = os.path.join(ROOT, "firebase-rules.json")
SECRET = os.path.expanduser("~/.config/firebase/brawlpets-secret")


def db_url():
    cfg = json.load(open(os.path.join(ROOT, "docs", "config.json")))
    return cfg["sync"]["url"].rstrip("/")


def call(method, body=None):
    if not os.path.exists(SECRET):
        sys.exit(f"No database secret at {SECRET}. See the top of this file for where to get it.")
    key = open(SECRET).read().strip()
    url = f"{db_url()}/.settings/rules.json?auth={urllib.parse.quote(key)}"
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:   # never echo the url: it carries the secret
        msg = e.read().decode(errors="replace")[:300]
        sys.exit(f"Firebase said {e.code}: {msg}" + ("\n(The secret may be wrong or deleted.)" if e.code in (401, 403) else ""))
    except urllib.error.URLError as e:
        sys.exit(f"Can't reach Firebase: {e.reason}")


def pretty(x):
    return json.dumps(x, indent=2, sort_keys=True).splitlines()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="only compare, never upload")
    ap.add_argument("--yes", action="store_true", help="upload without asking")
    a = ap.parse_args()

    local = json.load(open(RULES))
    live = call("GET")
    if live == local:
        print("Live rules already match firebase-rules.json. Nothing to upload.")
        return
    print("Changes (live → firebase-rules.json):")
    for line in difflib.unified_diff(pretty(live), pretty(local), "live", "firebase-rules.json", lineterm="", n=2):
        print("  " + line)
    if a.check:
        sys.exit(1)
    if not a.yes and input("\nUpload these rules? [y/N] ").strip().lower() != "y":
        print("Stopped. Nothing was changed.")
        return
    call("PUT", local)
    if call("GET") != local:
        sys.exit("Uploaded, but reading them back doesn't match. Check the Firebase console.")
    print("Uploaded and confirmed: the live rules now match firebase-rules.json.")


if __name__ == "__main__":
    main()
