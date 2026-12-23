#!/usr/bin/env python3
"""The local engine, driven over HTTP the way Aura drives it. Every test starts the real server.py as its own process
on a free port, with its own job folder, and stops only what it started.

    ~/.local/share/aura-engine/venv/bin/python qa/desk/engine_test.py [ClassName[.test_name]]
"""
import http.client
import importlib.util
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SERVER = os.path.join(ROOT, "aura-engine", "server.py")
STANDINS = os.path.join(HERE, "standin")


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Engine:
    """The real engine, running. Use it in a `with`."""

    def __init__(self, *extra, backends=STANDINS, env=None):
        self.dir = tempfile.mkdtemp(prefix="aura-engine-test-")
        self.jobs = os.path.join(self.dir, "jobs")
        self.port = free_port()
        self.log_path = os.path.join(self.dir, "log.txt")
        self.log = open(self.log_path, "w+b")
        args = [sys.executable, SERVER, "--port", str(self.port), "--root", self.jobs]
        if backends:
            args += ["--backends", backends]
        self.p = subprocess.Popen(args + list(extra), stdout=self.log, stderr=self.log,
                                  env={**os.environ, **(env or {})})

    def __enter__(self):
        end = time.time() + 15
        while time.time() < end:
            if self.p.poll() is not None:
                raise AssertionError("the engine did not start:\n" + self.text())
            try:
                self.get("/health")
                return self
            except OSError:
                time.sleep(0.05)
        raise AssertionError("the engine never answered:\n" + self.text())

    def __exit__(self, *_):
        self.stop()
        self.log.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def stop(self):
        if self.p.poll() is None:
            self.p.terminate()
            try:
                self.p.wait(8)
            except subprocess.TimeoutExpired:
                self.p.kill()
                self.p.wait()

    def text(self):
        with open(self.log_path, "rb") as f:
            return f.read().decode("utf-8", "replace")

    def req(self, method, path, body=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        try:
            c.request(method, path, body=body, headers=headers or {})
            r = c.getresponse()
            return r.status, dict(r.getheaders()), r.read()
        finally:
            c.close()

    def get(self, path, **headers):
        return self.req("GET", path, headers=headers)

    def json(self, method, path, **kw):
        status, _, body = self.req(method, path, **kw)
        return status, json.loads(body)

    def start_job(self, backend, want="vocals", body=b"a song"):
        status, j = self.json("POST", "/jobs", body=body,
                              headers={"X-Aura-Want": want, "X-Aura-Backend": backend})
        assert status == 202, (status, j)
        return j

    def wait(self, jid, seconds=20, until=("done", "failed", "cancelled")):
        end = time.time() + seconds
        while time.time() < end:
            status, j = self.json("GET", "/jobs/" + jid)
            if status != 200 or j["state"] in until:
                return j
            time.sleep(0.05)
        raise AssertionError("the job never ended: %r" % (j,))


def server_module():
    """server.py loaded as a module, for the few facts that need no running engine."""
    spec = importlib.util.spec_from_file_location("aura_engine_server", SERVER)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Contract(unittest.TestCase):
    # The break this catches: `vocals` missing from the closed list, so the request falls back to something else.
    def test_the_voice_can_be_asked_for(self):
        with Engine() as e:
            j = e.wait(e.start_job("echo", want="vocals")["id"])
            self.assertEqual((j["state"], j["stems"]), ("done", ["vocals"]))

    # The break: the old default, 8788, which Mnemosyne listens on (and 8789 beside it).
    def test_it_keeps_off_the_ports_other_apps_use(self):
        self.assertEqual(server_module().options([]).port, 8798)

    # The break: the model's own error text sent to the page as it is, folder names and all.
    def test_a_failure_says_so_without_showing_a_folder(self):
        with Engine() as e:
            j = e.wait(e.start_job("broken")["id"])
            self.assertEqual(j["state"], "failed")
            self.assertTrue(j["message"])
            for private in ("/", "Users", "someone", "private folder", "model.ckpt"):
                self.assertNotIn(private, json.dumps(j))
            self.assertIn("bad magic number", e.text())      # the whole reason is still in the engine's own window

    # The break: a splitter looked at once, when the engine starts, so a model downloaded afterwards is never seen.
    def test_a_model_that_arrives_later_is_seen(self):
        with tempfile.TemporaryDirectory() as d:
            model = os.path.join(d, "model")
            with Engine(env={"AURA_TEST_LATE": model}) as e:
                def late():
                    return [b for b in e.json("GET", "/health")[1]["backends"] if b["name"] == "late"][0]
                before = late()
                self.assertEqual((before["available"], before["why"]), (False, "Its file is not here yet."))
                open(model, "w").close()
                after = late()
                self.assertEqual((after["available"], after["why"]), (True, None))


if __name__ == "__main__":
    unittest.main(verbosity=2)
