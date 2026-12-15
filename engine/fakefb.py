#!/usr/bin/env python3
"""Local stand-in for the Firebase Realtime Database REST API, for testing only.
GET/PUT/PATCH/POST/DELETE on /path.json, plus streaming (Accept: text/event-stream) like Firebase.
Usage: python3 fakefb.py PORT [seed.json]
"""
import json, sys, threading, time, queue, random, string
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse

DB = {}
LOCK = threading.Lock()
LISTENERS = []   # (path_parts, queue)


def parts(p):
    return [x for x in p.strip('/').split('/') if x]


def get(tree, ps):
    for k in ps:
        if not isinstance(tree, dict) or k not in tree:
            return None
        tree = tree[k]
    return tree


def clean(v):
    if isinstance(v, dict):
        out = {k: clean(x) for k, x in v.items()}
        out = {k: x for k, x in out.items() if x is not None and x != {}}
        return out or None
    return v


def put(ps, val):
    global DB
    val = clean(val)
    if not ps:
        DB = val if isinstance(val, dict) else {}
        return
    t = DB
    for k in ps[:-1]:
        if not isinstance(t.get(k), dict):
            t[k] = {}
        t = t[k]
    if val is None:
        t.pop(ps[-1], None)
    else:
        t[ps[-1]] = val
    DB = clean(DB) or {}


def notify(ps, kind, data):
    for lp, q in list(LISTENERS):
        n = min(len(lp), len(ps))
        if lp[:n] != ps[:n]:
            continue
        if len(ps) >= len(lp):   # change inside the listened subtree
            q.put((kind, '/' + '/'.join(ps[len(lp):]), data))
        else:                    # change above it: send the new value of the listened node
            q.put(('put', '/', get(DB, lp)))


class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,PUT,PATCH,POST,DELETE,OPTIONS')
        self.send_header('Access-Control-Allow-Headers', '*')

    def reply(self, code, obj):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.cors()
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def path_parts(self):
        p = urlparse(self.path).path
        if not p.endswith('.json'):
            return None
        return parts(p[:-5])

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return json.loads(self.rfile.read(n) or b'null')

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_GET(self):
        ps = self.path_parts()
        if ps is None:
            return self.reply(404, {'error': 'not found'})
        if 'text/event-stream' in (self.headers.get('Accept') or ''):
            return self.stream(ps)
        with LOCK:
            v = get(DB, ps)
        self.reply(200, v)

    def stream(self, ps):
        q = queue.Queue()
        with LOCK:
            LISTENERS.append((ps, q))
            first = get(DB, ps)
        self.send_response(200)
        self.cors()
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('Connection', 'close')
        self.end_headers()
        self.close_connection = True
        try:
            self.event('put', '/', first)
            while True:
                try:
                    kind, path, data = q.get(timeout=25)
                    self.event(kind, path, data)
                except queue.Empty:
                    self.wfile.write(b'event: keep-alive\ndata: null\n\n')
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            with LOCK:
                LISTENERS[:] = [x for x in LISTENERS if x[1] is not q]

    def event(self, kind, path, data):
        self.wfile.write(f'event: {kind}\ndata: {json.dumps({"path": path, "data": data})}\n\n'.encode())
        self.wfile.flush()

    def write(self, kind):
        ps = self.path_parts()
        if ps is None:
            return self.reply(404, {'error': 'not found'})
        val = self.body() if kind != 'delete' else None
        with LOCK:
            if kind == 'put' or kind == 'delete':
                put(ps, val)
                notify(ps, 'put', clean(val))
                out = val
            elif kind == 'patch':
                for k, v in (val or {}).items():
                    put(ps + parts(k), v)
                notify(ps, 'patch', val)
                out = val
            else:   # post = push
                key = '-' + ''.join(random.choices(string.ascii_letters, k=19))
                put(ps + [key], val)
                notify(ps + [key], 'put', val)
                out = {'name': key}
        self.reply(200, out)

    def do_PUT(self):
        self.write('put')

    def do_PATCH(self):
        self.write('patch')

    def do_POST(self):   # like Firebase: ?x-http-method-override=PATCH turns a POST (e.g. sendBeacon) into a PATCH
        self.write('patch' if 'x-http-method-override=patch' in self.path.lower() else 'post')

    def do_DELETE(self):
        self.write('delete')


if __name__ == '__main__':
    port = int(sys.argv[1])
    if len(sys.argv) > 2:
        DB = json.load(open(sys.argv[2])) or {}
    print(f'fake firebase on http://127.0.0.1:{port}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
