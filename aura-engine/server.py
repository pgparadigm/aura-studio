#!/usr/bin/env python3
"""Aura engine: the optional splitter on this Mac, behind Aura's "Sample a song".

Aura Studio works completely without this. The browser does its own analysis, its own reconstruction,
and its own approximate split. This companion exists only for work a browser tab cannot reasonably do, and
the app must never require it, wait on it, or degrade when it is absent.

WHAT IT IS
    A loopback-only HTTP service. No account, no cloud, no telemetry, and no request to anywhere but this Mac.
    It also hands out Aura's own page, from a fixed list of files: browsers let a page talk to a program on this
    Mac only when the page came from this Mac.
    Audio the singer hands it is written to a per-job directory. That is erased as soon as Aura has the parts, on
    cancel, after three minutes in which nobody asks about it, when the process stops, and, after a crash, at the
    next start.

WHAT IT DOES NOT SHIP
    Model weights. Not one. backends/scnet.py drives SCNet-large, whose author gives its model file under MIT; the
    singer downloads that file himself. Without it the engine says what is missing, and the page offers its own
    approximate split. No licence-clean model exists for telling a lead vocal from backing vocals: the page does
    that part by its own rules, and calls it approximate. See MODEL-LICENSES.md.

    Start Sample Desk.command                # a double-click: starts it and opens Aura at 127.0.0.1:8798
    ~/.local/share/aura-engine/venv/bin/python aura-engine/server.py --open

SECURITY SHAPE
    * binds 127.0.0.1 only, never 0.0.0.0, so no other device on the network can reach it
    * Origin and Host are both validated; a browser page from anywhere else is refused
    * no arbitrary file read: a job only ever touches its own directory, and stem names are matched
      against a fixed set rather than joined into a path
    * the splitter runs in a process of its own (worker.py), which cancel ends at once
    * uploads are capped, and the whole job root lives under the system temp directory by default
"""
from __future__ import annotations

import argparse
import http.server
import importlib.util
import json
import os
import re
import shutil
import signal
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import urllib.request
import uuid

sys.dont_write_bytecode = True          # nothing of its own is written into Aura's folder
HERE = os.path.dirname(os.path.abspath(__file__))
WORKER = os.path.join(HERE, "worker.py")
VERSION = "0.1.0"
NAME = "aura-engine"

# A job is abandoned if nothing touches it for this long. The browser polls four times a second while it cares (once a minute at
# worst, in a tab left in the background); silence means the tab was closed and the audio must not be left on disk. Counted on
# a clock that stands still while the Mac sleeps, so a lid closed in the middle of a split does not throw it away.
JOB_TTL_SECONDS = 3 * 60
MAX_UPLOAD_BYTES = 512 * 1024 * 1024

# Stem names are a closed set. They are used to build filenames, so they must never come from the
# request as free text.
STEM_NAMES = ("instrumental", "lead", "backing", "vocals", "drums", "bass", "other", "full")
JOB_ID_RE = re.compile(r"^[0-9a-f]{32}$")

# Aura itself, so that the page and the engine share one address: browsers let a page talk to a program on this Mac only
# when the page came from this Mac too. This is the whole list. A request is looked up in it and never made into a path.
APP_FILES = (
    "index.html", "app.js", "beatgen.js", "sampledesk.js", "styles.css", "site.webmanifest",
    "favicon.ico", "favicon-16.png", "favicon-32.png", "favicon-48.png", "apple-touch-icon.png",
    "icon-192.png", "icon-512.png",
    "knowledge/aura-knowledge.js", "knowledge/craft-rhythm.js", "knowledge/craft-song.js",
    "knowledge/craft-voice.js", "knowledge/tools-router.js",
    "vendor/lame-1.2.1.js",
)
APP_ROUTES = {"/": "index.html", **{"/" + name: name for name in APP_FILES}}
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".webmanifest": "application/manifest+json", ".png": "image/png", ".ico": "image/x-icon"}

# What the page is told when a splitter fails. A backend may raise an exception with a `plain` sentence of its own;
# anything else is a library's words, which can carry folder names, and stays in the engine's own window.
STOPPED = "The splitter stopped before it finished. The engine's own window says why."

ALLOWED_ORIGIN_RE = re.compile(r"^https?://(127\.0\.0\.1|localhost)(:\d+)?$")


class Job:
    def __init__(self, root: str):
        self.id = uuid.uuid4().hex
        self.dir = os.path.join(root, self.id)
        os.makedirs(self.dir, mode=0o700, exist_ok=True)
        self.state = "queued"          # queued | running | done | cancelled | failed
        self.progress = 0.0
        self.message = "Waiting its turn"
        self.error = None
        self.stems = {}                # name -> filename inside self.dir
        self.touched = time.monotonic()
        self.cancel = threading.Event()
        self.lock = threading.Lock()   # held while the splitter's process is started or stopped
        self.proc = None               # that process, while there is one

    def touch(self):
        self.touched = time.monotonic()

    def public(self):
        return {
            "id": self.id,
            "state": self.state,
            "progress": round(self.progress, 3),
            "message": self.message,
            "error": self.error,
            "stems": sorted(self.stems.keys()),
        }

    def erase(self):
        """Stop the splitter, then remove every byte of this job. Called on cancel, delete, timeout and shutdown."""
        with self.lock:
            self.cancel.set()
            if self.proc and self.proc.poll() is None:
                self.proc.kill()
                self.proc.wait()
        shutil.rmtree(self.dir, ignore_errors=True)


def load_backend(folder: str, name: str):
    """One backend module, by its file name, from the folder the engine was started with."""
    spec = importlib.util.spec_from_file_location("aura_backend_" + name, os.path.join(folder, name + ".py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Registry:
    """Backends are discovered, never bundled.

    A backend is a module in aura-engine/backends/ exposing:
        NAME, DESCRIPTION, LICENCE_NOTE
        available() -> bool          # are its dependencies AND its weights actually present?
        missing() -> None or str     # optional: the same question, answered with a plain sentence and no folder names
        separate(job, in_path, want) # writes stem wav files into job.dir, honouring job.cancel
    """

    def __init__(self, folder: str):
        self.folder = folder
        self.backends = {}
        self._load()

    def _load(self):
        if not os.path.isdir(self.folder):
            return
        for fn in sorted(os.listdir(self.folder)):
            if not fn.endswith(".py") or fn.startswith("_"):
                continue
            try:
                mod = load_backend(self.folder, fn[:-3])
            except Exception as e:                      # a broken backend must not stop the engine
                sys.stderr.write("aura-engine: backend %s failed to load: %s\n" % (fn, e))
                continue
            if not hasattr(mod, "separate") or not hasattr(mod, "available"):
                continue
            self.backends[getattr(mod, "NAME", fn[:-3])] = {"module": mod, "file": fn[:-3]}

    @staticmethod
    def missing(b):
        """None when this backend can run right now, else a plain sentence. Asked every time, never remembered:
        a model file can arrive, or go, while the engine is running."""
        try:
            why = getattr(b["module"], "missing", None)
            if why:
                return why()
            return None if b["module"].available() else "It is not set up on this Mac."
        except Exception:
            traceback.print_exc()
            return "It could not be checked. The engine's own window says why."

    def public(self):
        return [
            {
                "name": n,
                "available": why is None,
                "why": why,
                "description": getattr(b["module"], "DESCRIPTION", ""),
                "licenceNote": getattr(b["module"], "LICENCE_NOTE", ""),
            }
            for n, b, why in ((n, b, self.missing(b)) for n, b in sorted(self.backends.items()))
        ]

    def pick(self, name=None):
        if name:
            b = self.backends.get(name)
            return b if (b and self.missing(b) is None) else None
        for _, b in sorted(self.backends.items()):
            if self.missing(b) is None:
                return b
        return None


class Engine:
    def __init__(self, root: str, backends: str, app: str, idle: float = JOB_TTL_SECONDS):
        self.root = root
        self.app = app
        self.idle = idle
        os.makedirs(self.root, mode=0o700, exist_ok=True)
        for name in os.listdir(self.root):              # songs left by an engine that crashed
            if JOB_ID_RE.match(name):
                shutil.rmtree(os.path.join(self.root, name), ignore_errors=True)
        self.jobs = {}
        self.lock = threading.Lock()
        self.registry = Registry(backends)
        self.turn = threading.Lock()   # held by the one job being split
        self._stop = threading.Event()
        t = threading.Thread(target=self._sweeper, daemon=True)
        t.start()

    def _sweeper(self):
        """Erase abandoned jobs. A closed browser tab must not leave a singer's music on disk."""
        while not self._stop.wait(min(30, self.idle / 2)):
            now = time.monotonic()
            with self.lock:
                stale = [j for j in self.jobs.values() if now - j.touched > self.idle]
                for j in stale:
                    self.jobs.pop(j.id, None)
            for j in stale:
                j.state = "cancelled" if j.state in ("queued", "running") else j.state
                j.message = "expired and erased"
                j.erase()

    def create(self, data: bytes, want, backend_name=None):
        b = self.registry.pick(backend_name)
        job = Job(self.root)
        with self.lock:
            self.jobs[job.id] = job
        in_path = os.path.join(job.dir, "input")
        with open(in_path, "wb") as f:
            f.write(data)
        if not b:
            job.state = "failed"
            job.error = "no-backend"
            job.message = ("No separation backend is installed. Aura's own vocal balance still works "
                           "in the browser — this engine is optional.")
            return job
        t = threading.Thread(target=self._run, args=(job, b, in_path, want), daemon=True)
        t.start()
        return job

    def _run(self, job, b, in_path, want):
        """One job, when its turn comes. A big model holds gigabytes, so songs are split one at a time."""
        while not self.turn.acquire(timeout=0.2):
            if job.cancel.is_set():
                return
        try:
            self._split(job, b, in_path, want)
        finally:
            self.turn.release()

    def _split(self, job, b, in_path, want):
        """The splitter in its own process (worker.py), its messages read as they come."""
        with job.lock:
            if job.cancel.is_set():
                return
            job.state = "running"
            job.message = "Starting the splitter"
            job.proc = subprocess.Popen(
                [sys.executable, WORKER, self.registry.folder, b["file"], job.dir, ",".join(want)],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, start_new_session=True)
        stems, error = None, None
        for line in job.proc.stdout:
            try:
                d = json.loads(line)
            except ValueError:
                continue
            if "p" in d:
                job.progress, job.message = d["p"], d["m"] or job.message
            stems, error = d.get("stems", stems), d.get("error", error)
        job.proc.stdout.close()
        job.proc.stdin.close()
        job.proc.wait()
        if job.cancel.is_set():
            return
        if stems and all(self._own(job, stem, name) for stem, name in stems.items()):
            job.stems = stems
            job.progress = 1.0
            job.message = "ready"
            job.state = "done"
        else:
            job.message = error or STOPPED
            job.error = "backend-error"
            job.state = "failed"
        try:
            os.remove(in_path)              # the song itself goes as soon as it is not needed
        except OSError:
            pass

    @staticmethod
    def _own(job, stem, name):
        """A stem counts only when its name is on the closed list and its file is that name, really there, in this job."""
        p = os.path.join(job.dir, stem + ".wav") if stem in STEM_NAMES else ""
        return name == stem + ".wav" and os.path.isfile(p) and not os.path.islink(p)

    def get(self, jid):
        with self.lock:
            j = self.jobs.get(jid)
        if j:
            j.touch()
        return j

    def drop(self, jid):
        with self.lock:
            j = self.jobs.pop(jid, None)
        if j:
            j.state = "cancelled" if j.state in ("queued", "running") else j.state
            j.erase()
        return j is not None

    def shutdown(self):
        self._stop.set()
        with self.lock:
            for j in list(self.jobs.values()):
                j.erase()
            self.jobs.clear()
        try:
            os.rmdir(self.root)          # only when it is empty: the folder may hold things that are not the engine's
        except OSError:
            pass


ENGINE: Engine | None = None


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "%s/%s" % (NAME, VERSION)
    protocol_version = "HTTP/1.1"

    # ---------- helpers ----------
    def _origin_ok(self):
        origin = self.headers.get("Origin")
        if origin is None:
            return True                                  # curl and same-origin navigations
        return bool(ALLOWED_ORIGIN_RE.match(origin.strip()))

    def _host_ok(self):
        host = (self.headers.get("Host") or "").split(":")[0]
        return host in ("127.0.0.1", "localhost")

    def _send(self, code, payload=None, ctype="application/json", raw=None):
        body = raw if raw is not None else json.dumps(payload or {}).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        origin = self.headers.get("Origin")
        if origin and ALLOWED_ORIGIN_RE.match(origin.strip()):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _guard(self):
        if not self._host_ok():
            self._send(403, {"error": "host-not-loopback"})
            return False
        if not self._origin_ok():
            self._send(403, {"error": "origin-not-allowed"})
            return False
        return True

    def log_message(self, fmt, *args):                   # one line, no payloads, no filenames
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    # ---------- routes ----------
    def do_OPTIONS(self):
        if not self._guard():
            return
        self.send_response(204)
        origin = self.headers.get("Origin")
        if origin and ALLOWED_ORIGIN_RE.match(origin.strip()):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type,X-Aura-Want,X-Aura-Backend")
            self.send_header("Vary", "Origin")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        if not self._guard():
            return
        path = self.path.split("?")[0]
        if path in APP_ROUTES:
            name = APP_ROUTES[path]
            try:
                with open(os.path.join(ENGINE.app, name), "rb") as f:
                    return self._send(200, raw=f.read(), ctype=TYPES[os.path.splitext(name)[1]])
            except OSError:
                return self._send(404, {"error": "aura-is-not-here"})
        if path == "/health":
            return self._send(200, {
                "name": NAME, "version": VERSION, "ready": True,
                "shipsWeights": False,
                "backends": ENGINE.registry.public(),
                "note": "Aura works without this engine. It is optional and ships no model weights.",
            })
        m = re.match(r"^/jobs/([0-9a-f]{32})$", path)
        if m:
            j = ENGINE.get(m.group(1))
            return self._send(200, j.public()) if j else self._send(404, {"error": "no-such-job"})
        m = re.match(r"^/jobs/([0-9a-f]{32})/stems/([a-z]+)$", path)
        if m:
            jid, stem = m.group(1), m.group(2)
            j = ENGINE.get(jid)
            if not j:
                return self._send(404, {"error": "no-such-job"})
            # Closed set, then a lookup — never a path join from request text.
            if stem not in STEM_NAMES or stem not in j.stems:
                return self._send(404, {"error": "no-such-stem"})
            p = os.path.join(j.dir, j.stems[stem])
            if not os.path.isfile(p):
                return self._send(410, {"error": "erased"})
            with open(p, "rb") as f:
                return self._send(200, raw=f.read(), ctype="audio/wav")
        return self._send(404, {"error": "no-such-route"})

    def do_POST(self):
        if not self._guard():
            return
        path = self.path.split("?")[0]
        if path == "/jobs":
            try:
                n = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                return self._send(400, {"error": "bad-length"})
            if n <= 0:
                return self._send(400, {"error": "empty-body"})
            if n > MAX_UPLOAD_BYTES:
                return self._send(413, {"error": "too-large",
                                        "limit": MAX_UPLOAD_BYTES})
            data = self.rfile.read(n)
            if len(data) < n:                           # the page went away while it was handing the song over
                self.close_connection = True
                return
            want = [w for w in (self.headers.get("X-Aura-Want") or "instrumental").split(",")
                    if w.strip() in STEM_NAMES]
            backend = self.headers.get("X-Aura-Backend") or None
            job = ENGINE.create(data, want or ["instrumental"], backend)
            return self._send(202, job.public())
        m = re.match(r"^/jobs/([0-9a-f]{32})/cancel$", path)
        if m:
            j = ENGINE.get(m.group(1))
            if not j:
                return self._send(404, {"error": "no-such-job"})
            j.cancel.set()
            j.state = "cancelled"
            j.message = "cancelled"
            j.erase()
            return self._send(200, j.public())
        return self._send(404, {"error": "no-such-route"})

    def do_DELETE(self):
        if not self._guard():
            return
        m = re.match(r"^/jobs/([0-9a-f]{32})$", self.path.split("?")[0])
        if not m:
            return self._send(404, {"error": "no-such-route"})
        return self._send(200, {"erased": ENGINE.drop(m.group(1))})


class Server(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True


def options(argv=None):
    ap = argparse.ArgumentParser(description="Aura engine: the optional splitter on this Mac")
    # 8788 and 8789 belong to Mnemosyne on this Mac.
    ap.add_argument("--port", type=int, default=8798)
    ap.add_argument("--root", default=os.path.join(tempfile.gettempdir(), "aura-engine-jobs"))
    ap.add_argument("--backends", default=os.path.join(HERE, "backends"),
                    help="the folder of splitters (the tests give their own)")
    ap.add_argument("--app", default=os.path.join(os.path.dirname(HERE), "rc"), help="Aura's own folder")
    ap.add_argument("--open", action="store_true", help="open Aura in the browser once it is ready")
    ap.add_argument("--idle", type=float, default=JOB_TTL_SECONDS,
                    help="seconds without a question about a job before it is stopped and erased")
    return ap.parse_args(argv)


def already_running(port):
    """True when the program on this port is an Aura engine. Anything else there is someone else's and is left alone."""
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d/health" % port, timeout=2) as r:
            return json.load(r).get("name") == NAME
    except (OSError, ValueError):
        return False


def main():
    global ENGINE
    args = options()
    url = "http://127.0.0.1:%d/" % args.port
    try:
        httpd = Server(("127.0.0.1", args.port), Handler)
    except OSError:
        ours = already_running(args.port)
        sys.stderr.write("Aura is already running. Opening it.\n" if ours else
                         "Port %d is in use by another program, so the splitter cannot start.\n" % args.port)
        if ours and args.open:
            subprocess.run(["open", url], check=False)
        return 0 if ours else 1

    ENGINE = Engine(args.root, args.backends, args.app, args.idle)

    stops = (signal.SIGINT, signal.SIGTERM, signal.SIGHUP)          # Ctrl+C, a request to stop, a closed window

    def bye(*_):
        # A closing window sends more than one signal, and can no longer be written to. Neither may break off the erasing.
        for sig in stops:
            signal.signal(sig, signal.SIG_IGN)
        try:
            sys.stderr.write("\nErasing any songs and stopping.\n")
        except OSError:
            pass
        ENGINE.shutdown()
        sys.exit(0)

    for sig in stops:
        signal.signal(sig, bye)

    sys.stderr.write("Aura is at %s\nIt answers this Mac only. Songs are erased once Aura has their parts.\n" % url)
    for b in ENGINE.registry.public():
        sys.stderr.write("  %s: %s\n" % (b["name"], b["why"] or "ready"))
    if args.open:
        subprocess.run(["open", url], check=False)
    try:
        with httpd:
            httpd.serve_forever()
    finally:
        ENGINE.shutdown()
    return 0


if __name__ == "__main__":
    sys.exit(main())
