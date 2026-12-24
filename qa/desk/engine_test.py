#!/usr/bin/env python3
"""The local engine, driven over HTTP the way Aura drives it. Every test starts the real server.py as its own process
on a free port, with its own job folder, and stops only what it started.

    ~/.local/share/aura-engine/venv/bin/python qa/desk/engine_test.py [ClassName[.test_name]]
"""
import http.client
import importlib.util
import json
import os
import pty
import re
import shutil
import signal
import socket
import struct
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

    def __init__(self, *extra, backends=STANDINS, env=None, jobs=None, out=None):
        self.dir = tempfile.mkdtemp(prefix="aura-engine-test-")
        self.jobs = jobs or os.path.join(self.dir, "jobs")
        self.port = free_port()
        self.log_path = os.path.join(self.dir, "log.txt")
        self.log = open(self.log_path, "w+b")
        args = [sys.executable, SERVER, "--port", str(self.port), "--root", self.jobs]
        if backends:
            args += ["--backends", backends]
        self.p = subprocess.Popen(args + list(extra), stdout=out or self.log, stderr=out or self.log,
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

    # The break: a bare "working" on the screen between two sentences. What a waiting or running job says is shown as it is.
    def test_what_it_says_while_he_waits_is_fit_for_the_screen(self):
        with Engine() as e:
            ids, seen = [e.start_job("steps")["id"] for _ in range(2)], set()
            for jid in ids:
                while (j := e.json("GET", "/jobs/" + jid)[1])["state"] in ("queued", "running"):
                    seen |= {m["message"] for m in (e.json("GET", "/jobs/" + i)[1] for i in ids) if m["state"] in ("queued", "running")}
                    time.sleep(0.02)
            self.assertGreaterEqual(len(seen), 3, seen)
            self.assertEqual([m for m in seen if not m[0].isupper()], [], seen)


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

    # The break: a page reloaded while it hands the song over. Half a song would be split for nobody, and the next one would wait.
    def test_half_a_song_is_not_taken(self):
        with Engine() as e:
            with socket.create_connection(("127.0.0.1", e.port), 5) as s:
                s.sendall(b"POST /jobs HTTP/1.1\r\nHost: 127.0.0.1:%d\r\nContent-Length: 200000\r\n"
                          b"X-Aura-Want: vocals\r\nX-Aura-Backend: stubborn\r\n\r\n" % e.port + b"x" * 100000)
            self.assertFalse(until(1.5, lambda: os.path.isdir(e.jobs) and os.listdir(e.jobs)), "a job was made of it")
            self.assertEqual(e.wait(e.start_job("echo")["id"], 3)["state"], "done")

    # The break: a window closed in the middle of a split. What the engine writes to it then fails, and the second of a closing
    # window's signals breaks off the erasing that the first one began.
    def test_closing_its_window_during_a_split_erases_too(self):
        for _ in range(4):
            window, its_end = pty.openpty()
            with Engine(out=its_end) as e:
                os.close(its_end)
                folder = os.path.join(e.jobs, e.start_job("stubborn", body=b"x" * 2000000)["id"])
                self.assertTrue(until(10, lambda: os.path.exists(os.path.join(folder, "pid"))))
                os.close(window)
                for _ in range(2):
                    e.p.send_signal(signal.SIGHUP)
                    time.sleep(0.001)
                e.p.wait(8)
                self.assertFalse(os.path.exists(folder), "the song is still on the disk")

    # The break: Python's own working files written into Aura's folder, there to be published with the app one day.
    def test_auras_own_folder_is_left_as_it_was(self):
        with tempfile.TemporaryDirectory() as d:
            own = os.path.join(d, "backends")
            shutil.copytree(STANDINS, own, ignore=shutil.ignore_patterns("__pycache__"))
            before = sorted(os.listdir(own))
            with Engine(backends=own, env={"PYTHONDONTWRITEBYTECODE": ""}) as e:    # a developer's shell may hide this fault
                e.wait(e.start_job("echo")["id"])
            self.assertEqual(sorted(os.listdir(own)), before)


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


SCNET = os.path.join(ROOT, "aura-engine", "backends", "scnet.py")


def scnet_module():
    spec = importlib.util.spec_from_file_location("aura_scnet", SCNET)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Scnet(unittest.TestCase):
    """The splitter around SCNet-large. The network itself is a stand-in here: its real file is the singer's to download."""

    SHARES = (0.5, 0.25, 0.15, 0.1)

    def shares(self, x):
        """A stand-in network that gives each stem a fixed share of what it hears, and wrecks the ends of every piece, as a
        real network does when it cannot hear what comes before or after."""
        import torch
        y = torch.stack([x * s for s in self.SHARES], dim=1)
        y[..., :200] *= 0.0
        y[..., -200:] *= 3.0
        return y

    # The break: pieces joined with a gap, a bump or a shift, or a song that comes back longer or shorter than it went in.
    def test_the_pieces_join_without_a_seam(self):
        import torch
        m, piece = scnet_module(), 44100
        for n in (30000, 44100, 44101, 100000, 154321):
            g = torch.Generator().manual_seed(n)
            song = torch.randn(2, n, generator=g) * 0.2
            song -= song.mean()
            got = m.split(lambda x: torch.stack([x * s for s in self.SHARES], dim=1), song, "cpu", piece=piece)
            self.assertEqual(tuple(got.shape), (4, 2, n))
            for k, share in enumerate(self.SHARES):
                self.assertLess(float((got[k] - song * share).abs().max()), 1e-4, (n, share))

    # The break: the first moments of a song, or a line across the middle of it, taken from the edge of a piece, where the
    # network cannot hear what comes before or after.
    def test_no_moment_is_taken_from_the_edge_of_a_piece(self):
        import torch
        m, n = scnet_module(), 154321
        song = torch.ones(2, n) * 0.2
        song[:, ::2] *= -1
        got = m.split(self.shares, song, "cpu", piece=44100)
        for k, share in enumerate(self.SHARES):
            self.assertLess(float((got[k] - song * share).abs().max()), 0.2 * share * 0.03, share)

    # The break: the voice's pieces joined with a gap, a bump or a shift, taken from a piece's edge, or a length that comes back changed.
    def test_the_voices_pieces_join_without_a_seam(self):
        import torch
        m = scnet_module()
        def deaf_at_its_ends(x):
            y = x * 0.6
            y[..., :200] *= 0.0
            y[..., -200:] *= 3.0
            return y
        for n in (3000, 44100, 100000, 154321):
            song, heard = torch.randn(2, n, generator=torch.Generator().manual_seed(n)) * 0.2, []
            got = m.voice(lambda x: x * 0.6, song, "cpu", piece=44100, tell=heard.append)
            self.assertEqual((tuple(got.shape), heard[-1], heard == sorted(heard)), ((2, n), 1.0, True))
            self.assertLess(float((got - song * 0.6).abs().max()), 1e-5, n)
            flat = torch.full((2, n), 0.2)
            self.assertLess(float((m.voice(deaf_at_its_ends, flat, "cpu", piece=44100) - 0.12).abs().max()), 0.12 * 0.06, n)

    # The break: a network quick enough only because it is no longer the same one, or that answers silence with nothing a file can hold.
    def test_the_voice_network_runs_light_and_stays_itself(self):
        import torch
        if not torch.backends.mps.is_available():
            self.skipTest("this Mac has no graphics chip PyTorch can use")
        m = scnet_module()
        torch.manual_seed(5)
        net = m.voice_network(dim=48, depth=1).eval()
        song = torch.randn(1, 2, 88200, generator=torch.Generator().manual_seed(2)) * 0.1
        with torch.no_grad():
            whole = net(song)
            net.lighten().to("mps")
            light = net(song.to("mps")).to("cpu")
            still = net(torch.zeros(1, 2, 88200, device="mps")).to("cpu")
        self.assertEqual({p.dtype for n, p in net.named_parameters() if not n.endswith("freqs")}, {torch.float16})
        self.assertEqual((light.dtype, tuple(light.shape)), (torch.float32, (1, 2, 88200)))
        self.assertLess(float((light - whole).norm() / whole.norm()), 0.005)
        self.assertTrue(bool(still.isfinite().all()) and float(still.abs().max()) < 1e-4)

    # The break: what each step of the network leaves behind piling up until the splitter holds 4.6 GB of a 16 GB Mac. No step
    # needs more than 2.4 at once. The author's network in full size, with blank weights.
    def test_it_gives_memory_back_between_the_steps(self):
        import torch
        if not torch.backends.mps.is_available():
            self.skipTest("this Mac has no graphics chip PyTorch can use")
        m = scnet_module()
        net, x = m.on_the_chip(m.network().eval()), torch.zeros(1, 2, m.PIECE // 2 * 2, device="mps")
        with torch.no_grad():
            net(x)
        torch.mps.synchronize()
        self.assertLess(torch.mps.driver_allocated_memory() / 1e9, 2.5)

    LEFT, RIGHT = (0.0, 0.5, -0.5, 0.25, -1.0), (0.125, -0.25, 0.75, 0.0, 0.5)     # exact in 16 bits and up

    def wav(self, kind, bits, frames, channels=2, rate=44100, extra=b""):
        fmt = struct.pack("<HHIIHH", kind, channels, rate, rate * channels * bits // 8, channels * bits // 8, bits)
        body = b"WAVE" + extra + b"fmt " + struct.pack("<I", len(fmt)) + fmt + b"data" + struct.pack("<I", len(frames)) + frames
        return b"RIFF" + struct.pack("<I", len(body)) + body

    def packed(self, bits, values):
        if bits == 32:
            return struct.pack("<%df" % len(values), *values)
        full = 1 << (bits - 1)
        return b"".join(int(max(-full, min(full - 1, v * full))).to_bytes(bits // 8, "little", signed=True) for v in values)

    # The break: a sound file read at the wrong size, the wrong level, or with its left and right swapped.
    def test_it_reads_the_files_aura_sends(self):
        m = scnet_module()
        both = [v for pair in zip(self.LEFT, self.RIGHT) for v in pair]
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "input")
            for kind, bits, extra in ((1, 16, b""), (1, 24, b""), (3, 32, b""), (1, 24, b"LIST" + struct.pack("<I", 3) + b"abc\0")):
                with open(p, "wb") as f:
                    f.write(self.wav(kind, bits, self.packed(bits, both), extra=extra))
                song, rate = m.read_wav(p)
                self.assertEqual((rate, song[0].tolist(), song[1].tolist()), (44100, list(self.LEFT), list(self.RIGHT)), (bits, extra))
            with open(p, "wb") as f:
                f.write(self.wav(1, 16, self.packed(16, self.LEFT), channels=1))
            song, _ = m.read_wav(p)
            self.assertEqual((song[0].tolist(), song[1].tolist()), (list(self.LEFT), list(self.LEFT)))

    # The break: a part written with the wrong rate, the wrong length, or its left and right swapped.
    def test_it_writes_files_aura_reads(self):
        import torch
        m = scnet_module()
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "drums.wav")
            m.write_wav(p, torch.tensor([self.LEFT, self.RIGHT]), 44100)
            with open(p, "rb") as f:
                raw = f.read()
        self.assertEqual((raw[:4], raw[8:16], struct.unpack("<I", raw[4:8])[0]), (b"RIFF", b"WAVEfmt ", len(raw) - 8))
        self.assertEqual(struct.unpack("<IHHIIHH", raw[16:36]), (16, 3, 2, 44100, 352800, 8, 32))
        self.assertEqual((raw[36:40], struct.unpack("<I", raw[40:44])[0], len(raw)), (b"data", 40, 84))
        self.assertEqual(struct.unpack("<10f", raw[44:]), tuple(v for pair in zip(self.LEFT, self.RIGHT) for v in pair))

    # The break: a half-finished download, a stray file, or one of two models picked without a word.
    def test_it_knows_whether_the_model_file_is_there(self):
        m = scnet_module()
        with tempfile.TemporaryDirectory() as d:
            put = lambda name: open(os.path.join(d, name), "w").close()
            self.assertEqual(m.find_model(os.path.join(d, "nowhere")), (None, "The model file is not here yet."))
            put("notes.txt"), put(".DS_Store"), put("checkpoint.th.crdownload")
            self.assertEqual(m.find_model(d), (None, "The model file is not here yet."))
            put("SCNet-large.th")
            self.assertEqual(m.find_model(d), (os.path.join(d, "SCNet-large.th"), None))
            self.assertEqual(m.find_model(d, m.VOICE), (None, "The vocal remover's model file is not here yet."))
            put("MelBandRoformer.ckpt")                                  # the two live side by side, and neither is taken for the other
            self.assertEqual(m.find_model(d), (os.path.join(d, "SCNet-large.th"), None))
            self.assertEqual(m.find_model(d, m.VOICE), (os.path.join(d, "MelBandRoformer.ckpt"), None))
            put("another.CKPT"), put("roformer-2.pt")
            self.assertEqual(m.find_model(d), (None, "There are 2 model files for the parts in the folder. Keep only SCNet-large."))
            self.assertEqual(m.find_model(d, m.VOICE), (None, "There are 2 model files for the voice in the folder. Keep only MelBandRoformer."))

    def small(self):
        """A stand-in for the network, small enough to save in a test."""
        import torch
        return torch.nn.Linear(3, 2)

    def refusal(self, m, path):
        with self.assertRaises(m.Plain) as c:
            m.load(path, self.small)
        self.assertNotIn("/", c.exception.plain)
        return c.exception.plain

    # The break: a "model" that is really a program, run by the act of opening it.
    def test_a_model_file_cannot_run_anything(self):
        import torch
        m = scnet_module()
        with tempfile.TemporaryDirectory() as d:
            marker, path = os.path.join(d, "it-ran"), os.path.join(d, "SCNet-large.th")

            class Program:
                def __reduce__(self):
                    return os.system, ("touch '%s'" % marker,)

            torch.save({"best_state": Program()}, path)
            self.assertEqual(self.refusal(m, path), "That file is not a model Aura can open safely, so it was left alone.")
            self.assertFalse(os.path.exists(marker), "the file ran its program")

    # The break: another model's file taken for this one, and a library's long error where a sentence should be.
    def test_the_wrong_model_file_is_named_as_that(self):
        import torch
        m = scnet_module()
        wrong = "That is not the SCNet-large model file. Check that it came from the SCNet-large link."
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "SCNet.th")
            for saved in ({"best_state": torch.nn.Linear(4, 2).state_dict()}, {"weights": 1}, [1, 2], {"best_state": 5}):
                torch.save(saved, path)
                self.assertEqual(self.refusal(m, path), wrong, saved)
            right = self.small()
            for i, saved in enumerate((right.state_dict(), {"module." + k: v for k, v in right.state_dict().items()})):
                own = os.path.join(d, str(i))                               # each its own folder: one model is remembered
                os.mkdir(own)
                torch.save({"best_state": saved, "epoch": 3}, os.path.join(own, "SCNet.th"))
                net = m.load(os.path.join(own, "SCNet.th"), self.small)
                self.assertTrue(all(torch.equal(a, b) for a, b in zip(net.parameters(), right.parameters())))

    # The break: a model file swapped after the first use, and used without a word.
    def test_a_model_file_that_changed_is_refused(self):
        import hashlib
        import torch
        m = scnet_module()
        with tempfile.TemporaryDirectory() as d:
            path, record = os.path.join(d, "SCNet-large.th"), os.path.join(d, "known.json")
            torch.save([1], path)
            self.refusal(m, path)
            self.assertFalse(os.path.exists(record), "a file that was refused was written down as the known one")
            torch.save({"best_state": self.small().state_dict()}, path)
            m.load(path, self.small)
            with open(path, "rb") as f:
                first = hashlib.sha256(f.read()).hexdigest()
            with open(record) as f:
                known = json.load(f)
            self.assertEqual((known["file"], known["sha256"]), ("SCNet-large.th", first))
            m.load(path, self.small)                                        # the same file again: no complaint
            torch.save({"best_state": self.small().state_dict(), "epoch": 1}, path)
            self.assertEqual(self.refusal(m, path), "The model file has changed since it was first used. If you replaced it "
                             "yourself, delete known.json beside it and try again.")

    # The break: the vocal remover's file refused because it is laid out differently, or remembered in the other model's record.
    def test_the_voices_own_model_file_is_opened_too(self):
        import torch
        m, right = scnet_module(), self.small()
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "MelBandRoformer.ckpt")
            torch.save(right.state_dict(), path)
            net = m.load(path, self.small, m.VOICE)
            self.assertTrue(all(torch.equal(a, b) for a, b in zip(net.parameters(), right.parameters())))
            self.assertEqual(sorted(os.listdir(d)), ["MelBandRoformer.ckpt", "known-voice.json"])
            os.remove(os.path.join(d, "known-voice.json"))
            for saved in ([1], {"a": 1}):
                torch.save(saved, path)
                with self.assertRaises(m.Plain) as c:
                    m.load(path, self.small, m.VOICE)
                self.assertEqual(c.exception.plain, "That is not the MelBandRoformer model file. Check that it came from the MelBandRoformer link.")

    # The break: a control offered that then fails, because the engine said yes without PyTorch or without the model.
    def test_it_says_what_is_missing(self):
        m = scnet_module()
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual((m.missing(d), m.available(d)), ("The model file is not here yet.", False))
            open(os.path.join(d, "SCNet-large.th"), "w").close()
            self.assertEqual((m.missing(d), m.available(d)), ("The vocal remover's model file is not here yet.", False))
            open(os.path.join(d, "MelBandRoformer.ckpt"), "w").close()
            self.assertEqual((m.missing(d), m.available(d)), (None, True))
            r = subprocess.run(["/usr/bin/python3", "-I", "-c", "import importlib.util as u,sys\n"
                                "s=u.spec_from_file_location('m',sys.argv[1]);m=u.module_from_spec(s);s.loader.exec_module(m)\n"
                                "print(m.missing(sys.argv[2]))", SCNET, d], capture_output=True, text=True, timeout=30)
            self.assertEqual(r.stdout.strip(), "PyTorch is not set up for the splitter on this Mac.", r.stderr)

    def split_with(self, m, song, want, rate=44100):
        """One song through separate(), with stand-ins: the voice is half of what is heard, the parts are SHARES of what is left.
        Gives the parts by name, and what each network heard."""
        import types
        import torch
        shares, heard = self.SHARES, {"voice": [], "parts": []}

        class Voice(torch.nn.Module):
            def lighten(self):
                return self

            def forward(self, x):
                heard["voice"].append(x.to("cpu"))
                return x * 0.5

        class Net(torch.nn.Module):
            def forward(self, x):
                heard["parts"].append(x.to("cpu"))
                return torch.stack([x * s for s in shares], dim=1)

        m.find_model = lambda folder=None, kind=None: ("model", None)
        m.load = lambda path, build, kind=m.PARTS: Voice() if kind is m.VOICE else Net()
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "input"), "wb") as f:
                f.write(self.wav(3, 32, struct.pack("<%df" % song.numel(), *song.t().reshape(-1).tolist()), rate=rate))

            class Job(types.SimpleNamespace):
                def __setattr__(self, name, value):
                    if name == "progress":
                        self.seen.append(value)
                    super().__setattr__(name, value)

            job = Job(dir=d, stems={}, seen=[], message="")
            m.separate(job, os.path.join(d, "input"), want)
            self.assertEqual((job.seen, 0 < job.seen[0], 0.9 < job.seen[-1] < 1), (sorted(job.seen), True, True))   # a bar that never goes back
            return {k: m.read_wav(os.path.join(d, v)) for k, v in job.stems.items()}, heard

    # The break: the drums, bass and melody taken from the song with the voice still in it, so it is heard again under them; or a sound
    # that is in the song and in none of its parts.
    def test_the_parts_are_taken_from_the_song_without_its_voice(self):
        import torch
        m = scnet_module()
        song = torch.randn(2, 60000, generator=torch.Generator().manual_seed(1)) * 0.2
        got, _ = self.split_with(m, song, ["drums", "bass", "other", "vocals"])
        self.assertLess(float((got["vocals"][0] - song * 0.5).abs().max()), 1e-5)
        self.assertLess(float((got["drums"][0] - song * 0.5 * self.SHARES[0]).abs().max()), 1e-3)
        self.assertLess(float((sum(x for x, _ in got.values()) - song).abs().max()), 1e-3)

    # The break: minutes spent on drums, bass and melody when only the voice or the instrumental was asked for, or the other way round.
    def test_only_what_was_asked_for_is_worked_on(self):
        import torch
        m, song = scnet_module(), torch.ones(2, 60000) * 0.1
        got, heard = self.split_with(m, song, ["vocals"])
        self.assertEqual((list(got), bool(heard["voice"]), heard["parts"]), (["vocals"], True, []))
        got, heard = self.split_with(m, song, ["drums", "other"])
        self.assertEqual((sorted(got), heard["voice"], bool(heard["parts"])), (["drums", "other"], [], True))

    # The break: a song at a video's rate refused, handed to the network as if it were at the network's own (every note 8% flat), or
    # given back at another rate, a different length, or late against the song.
    def test_a_song_at_another_rate_comes_back_at_its_own(self):
        import math
        import torch
        m = scnet_module()

        def tones(rate, n):                                              # the same three seconds, written down at any rate
            t = torch.arange(n, dtype=torch.float64) / rate
            swell = torch.sin(math.pi * (t / 3).clamp(0, 1)) ** 2
            return torch.stack([sum(0.1 * swell * torch.sin(2 * math.pi * f * t + i) for i, f in enumerate(notes))
                                for notes in ((110, 1000, 9000), (55, 440, 15000))]).float()

        for rate in (44100, 48000, 96000):
            n = rate * 3 + 17
            song = tones(rate, n)
            with self.subTest(rate=rate):
                got, heard = self.split_with(m, song, ["drums", "vocals"], rate)
                self.assertEqual(sorted(got), ["drums", "vocals"])
                whole = heard["voice"][0][0]                                     # its first piece holds the song's start
                its = whole[:, m.VOICE_PIECE // 4:]
                true = tones(44100, its.shape[-1])
                self.assertGreater(float((its * true).sum() / (its.norm() * true.norm())), 0.99999)
                for stem, share in (("drums", 0.5 * self.SHARES[0]), ("vocals", 0.5)):
                    back, at = got[stem]
                    self.assertEqual((at, tuple(back.shape)), (rate, (2, n)))
                    self.assertLess(float((back / share - song).abs().max()), 6e-4)


if __name__ == "__main__":
    unittest.main(verbosity=2)
