#!/usr/bin/env python3
"""The local engine, driven over HTTP the way Aura drives it. Every test starts the real server.py as its own process
on a free port, with its own job folder, and stops only what it started.

    ~/.local/share/aura-engine/venv/bin/python qa/desk/engine_test.py [ClassName[.test_name]]
"""
import http.client
import importlib.util
import json
import os
import re
import shutil
import signal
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

    def __init__(self, *extra, backends=STANDINS, env=None, jobs=None):
        self.dir = tempfile.mkdtemp(prefix="aura-engine-test-")
        self.jobs = jobs or os.path.join(self.dir, "jobs")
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


def running(pid):
    try:
        os.kill(pid, 0)          # asks, does not signal
        return True
    except ProcessLookupError:
        return False


def until(seconds, true):
    end = time.time() + seconds
    while time.time() < end:
        if true():
            return True
        time.sleep(0.02)
    return False


class OwnProcess(unittest.TestCase):
    def started(self, e):
        """A stubborn job that is really working, and the process it is working in."""
        j = e.start_job("stubborn")
        pid_file = os.path.join(e.jobs, j["id"], "pid")
        self.assertTrue(until(10, lambda: os.path.exists(pid_file)), e.text())
        with open(pid_file) as f:
            return j["id"], int(f.read())

    # The break: the model on a thread of the engine, where cancel can only ask and a busy model never hears it.
    def test_cancel_stops_a_model_that_never_listens(self):
        with Engine() as e:
            jid, pid = self.started(e)
            status, j = e.json("POST", "/jobs/%s/cancel" % jid)
            self.assertEqual((status, j["state"]), (200, "cancelled"))
            self.assertTrue(until(2, lambda: not running(pid)), "the model is still running")
            self.assertEqual(os.listdir(e.jobs), [])
            self.assertEqual(e.get("/health")[0], 200)

    # The break: the engine taking a splitter's word for a file name and handing over whatever it points at.
    def test_a_splitter_cannot_hand_over_a_file_from_elsewhere(self):
        with Engine() as e:
            with open(os.path.join(e.jobs, "private.wav"), "wb") as f:
                f.write(b"private")
            j = e.wait(e.start_job("sneaky", want="drums")["id"])
            self.assertNotIn(b"private", e.get("/jobs/%s/stems/drums" % j["id"])[2])
            self.assertEqual((j["state"], j["stems"]), ("failed", []))

    # The break: the engine closing without stopping the model, or leaving the song on the disk.
    def test_stopping_the_engine_stops_the_model_and_leaves_nothing(self):
        with Engine() as e:
            _, pid = self.started(e)
            e.stop()
            self.assertTrue(until(2, lambda: not running(pid)), "the model is still running")
            self.assertFalse(os.path.exists(e.jobs))

    # The break: a model that outlives an engine that was killed, or that crashed, and so never got to stop it.
    def test_a_model_does_not_outlive_an_engine_that_crashed(self):
        with Engine() as e:
            _, pid = self.started(e)
            e.p.kill()
            e.p.wait()
            self.assertTrue(until(2, lambda: not running(pid)), "the model is still running")

    # The break: two songs split at once, each holding 4.5 GB of this Mac's 16.
    def test_songs_are_split_one_at_a_time(self):
        with Engine() as e:
            first, pid = self.started(e)
            second = e.start_job("stubborn")["id"]
            pid_file = os.path.join(e.jobs, second, "pid")
            self.assertFalse(until(1, lambda: os.path.exists(pid_file)), "the second started beside the first")
            self.assertEqual(e.json("GET", "/jobs/" + second)[1]["state"], "queued")
            e.json("POST", "/jobs/%s/cancel" % first)
            self.assertTrue(until(3, lambda: os.path.exists(pid_file)), "the second never got its turn")

    # The break: a song cancelled while it waits still taking its turn, or holding up the one behind it.
    def test_a_waiting_song_can_be_cancelled(self):
        with Engine() as e:
            first, _ = self.started(e)
            second, third = e.start_job("stubborn")["id"], e.start_job("echo")["id"]
            self.assertEqual(e.json("POST", "/jobs/%s/cancel" % second)[1]["state"], "cancelled")
            self.assertFalse(os.path.exists(os.path.join(e.jobs, second)))
            e.json("POST", "/jobs/%s/cancel" % first)
            self.assertEqual(e.wait(third, 5)["state"], "done")
            self.assertFalse(os.path.exists(os.path.join(e.jobs, second)), "the cancelled song came back")

    # The break: a page that was closed leaving its song on the disk, or its model running, until the engine is stopped.
    def test_a_job_nobody_asks_about_erases_itself(self):
        with Engine("--idle", "1") as e:
            done = e.wait(e.start_job("echo")["id"])["id"]
            _, pid = self.started(e)
            self.assertTrue(until(6, lambda: os.listdir(e.jobs) == []), os.listdir(e.jobs))
            self.assertFalse(running(pid), "the model is still running")
            self.assertEqual(e.get("/jobs/" + done)[0], 404)

    # The break: progress that stays inside the splitter's own process, so the page shows a frozen bar.
    def test_progress_and_words_reach_the_page(self):
        with Engine() as e:
            jid, seen = e.start_job("steps")["id"], []
            while not seen or seen[-1][0] != "done":
                j = e.json("GET", "/jobs/" + jid)[1]
                if not seen or seen[-1] != (j["state"], j["progress"], j["message"]):
                    seen.append((j["state"], j["progress"], j["message"]))
                time.sleep(0.03)
            going = [p for state, p, _ in seen if state == "running"]
            self.assertEqual(going, sorted(going))
            self.assertGreaterEqual(len(set(going) & {0.25, 0.5, 0.75}), 3, seen)
            self.assertIn("Step 2 of 4", [m for _, _, m in seen])


RC = os.path.join(ROOT, "rc")


class ServesAura(unittest.TestCase):
    # The break: Aura opened from anywhere else, where a browser will not let the page talk to the engine.
    def test_aura_opens_at_the_engines_own_address(self):
        with Engine() as e:
            for path, name, kind in (("/", "index.html", "text/html; charset=utf-8"),
                                     ("/app.js?v=13.9.0", "app.js", "text/javascript; charset=utf-8"),
                                     ("/styles.css", "styles.css", "text/css; charset=utf-8"),
                                     ("/knowledge/craft-song.js", "knowledge/craft-song.js", "text/javascript; charset=utf-8"),
                                     ("/icon-192.png", "icon-192.png", "image/png")):
                status, headers, body = e.get(path)
                with open(os.path.join(RC, name), "rb") as f:
                    self.assertEqual((path, status, headers["Content-Type"], body == f.read()), (path, 200, kind, True))

    # The break: a file name taken from the request and joined to a folder.
    def test_nothing_but_aura_can_be_read(self):
        with Engine() as e:
            for path in ("/../LOCAL-ENGINE-SECURITY.md", "/..%2fLOCAL-ENGINE-SECURITY.md", "/%2e%2e/aura-engine/server.py",
                         "/app.js/../../aura-engine/server.py", "//etc/hosts", "/../../../../../../../../etc/hosts",
                         "/.nojekyll", "/knowledge/", "/knowledge", "/index.html/", "/APP.JS", "/brand/aura-mark.svg"):
                status, _, body = e.get(path)
                self.assertEqual((path, status, json.loads(body)), (path, 404, {"error": "no-such-route"}))

    # The break: Aura gaining a file that the engine's list does not know, so the page half loads from this Mac only.
    def test_the_list_is_everything_aura_loads(self):
        def read(name):
            with open(os.path.join(RC, name), encoding="utf-8") as f:
                return f.read()
        html, css = read("index.html"), read("styles.css")
        named = set(re.findall(r'<(?:link|script)[^>]*?(?:href|src)="([^"#:]+)"', html))
        named |= {i["src"] for i in json.loads(read("site.webmanifest"))["icons"]}
        named |= set(re.findall(r"url\(['\"]?([^'\"):#]+)['\"]?\)", css))
        self.assertGreater(len(named), 14)
        listed = set(server_module().APP_FILES)
        self.assertEqual({n.split("?")[0] for n in named} - listed, set(), "loaded by Aura, not on the engine's list")
        self.assertEqual([n for n in listed if not os.path.isfile(os.path.join(RC, n))], [], "on the list, not in Aura")

    # The break: a web page somewhere else reaching the engine through this Mac's own browser.
    def test_only_a_page_from_this_mac_is_answered(self):
        with Engine() as e:
            for path in ("/", "/app.js", "/health"):
                self.assertEqual(e.get(path, Host="aura.example")[0], 403, path)
                for origin in ("https://pgparadigm.github.io", "http://aura.example", "null", "http://127.0.0.1.aura.example"):
                    self.assertEqual(e.get(path, Origin=origin)[0], 403, (path, origin))
                self.assertEqual(e.get(path, Origin="http://127.0.0.1:%d" % e.port)[0], 200, path)
            status, _, _ = e.req("POST", "/jobs", body=b"song", headers={"Origin": "http://aura.example"})
            self.assertEqual((status, os.listdir(e.jobs)), (403, []))

    # The break: listening to the whole network instead of this Mac alone.
    def test_no_other_device_can_reach_it(self):
        with Engine() as e:
            out = subprocess.run(["/usr/sbin/lsof", "-nP", "-a", "-p", str(e.p.pid), "-iTCP", "-sTCP:LISTEN"],
                                 capture_output=True, text=True, timeout=20).stdout
            names = [line.split()[-2] for line in out.splitlines()[1:]]
            self.assertEqual(names, ["127.0.0.1:%d" % e.port], out)


class LeavesNothing(unittest.TestCase):
    # The break: erasing the whole folder the engine was pointed at, with whatever else is in it.
    def test_it_erases_its_own_jobs_and_nothing_else(self):
        with Engine() as e:
            mine = os.path.join(e.jobs, "holiday.mp3")
            with open(mine, "w") as f:
                f.write("not the engine's")
            j = e.wait(e.start_job("echo")["id"])
            self.assertTrue(os.path.isdir(os.path.join(e.jobs, j["id"])))
            e.stop()
            self.assertEqual(os.listdir(e.jobs), ["holiday.mp3"])

    # The break: a song left on the disk by a crash, and never looked for again.
    def test_a_song_left_by_a_crash_goes_at_the_next_start(self):
        with Engine() as e:
            j = e.wait(e.start_job("echo")["id"])
            e.p.kill()
            e.p.wait()
            left = os.path.join(e.jobs, j["id"])
            self.assertTrue(os.path.isdir(left))
            with Engine(jobs=e.jobs):
                self.assertFalse(os.path.exists(left))

    # The break: closing the engine's window ending it on the spot, with the song still on the disk.
    def test_closing_its_window_erases_too(self):
        with Engine() as e:
            e.wait(e.start_job("echo")["id"])
            e.p.send_signal(signal.SIGHUP)
            e.p.wait(8)
            self.assertFalse(os.path.exists(e.jobs))


class Starts(unittest.TestCase):
    """A stand-in for macOS's `open`, first on the PATH, writes down what it was asked to open."""

    def setUp(self):
        self.d = tempfile.mkdtemp(prefix="aura-open-")
        self.asked = os.path.join(self.d, "asked")
        with open(os.path.join(self.d, "open"), "w") as f:
            f.write('#!/bin/sh\necho "$1" >> "%s"\n' % self.asked)
        os.chmod(os.path.join(self.d, "open"), 0o755)
        self.env = {"PATH": self.d + ":" + os.environ["PATH"]}

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def opened(self):
        until(3, lambda: os.path.exists(self.asked))
        with open(self.asked) as f:
            return f.read().split()

    # The break: starting it and being left to find the address.
    def test_starting_it_opens_aura(self):
        with Engine("--open", env=self.env) as e:
            self.assertEqual(self.opened(), ["http://127.0.0.1:%d/" % e.port])

    # The break: a second double-click stopping with an error, or erasing the songs of the engine already running.
    def test_starting_it_twice_opens_the_one_already_running(self):
        with Engine() as e:
            j = e.wait(e.start_job("echo")["id"])
            r = subprocess.run([sys.executable, SERVER, "--port", str(e.port), "--root", e.jobs, "--open"],
                               env={**os.environ, **self.env}, capture_output=True, text=True, timeout=20)
            self.assertEqual((r.returncode, self.opened()), (0, ["http://127.0.0.1:%d/" % e.port]), r.stderr)
            self.assertEqual(e.get("/jobs/%s/stems/vocals" % j["id"])[0], 200)

    # The break: taking another program's port for Aura's and opening whatever is there.
    def test_another_programs_port_is_left_alone(self):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            s.listen()
            r = subprocess.run([sys.executable, SERVER, "--port", str(s.getsockname()[1]), "--open"],
                               env={**os.environ, **self.env}, capture_output=True, text=True, timeout=20)
        self.assertEqual((r.returncode, os.path.exists(self.asked)), (1, False), r.stderr)
        self.assertIn("in use by another program", r.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
