#!/usr/bin/env python3
"""Runs one splitter for one job, in a process of its own.

A model deep in a long calculation cannot hear a request to stop, and a big one holds gigabytes of memory. In its own
process it can be stopped at any moment, and everything it held goes back to the Mac when it ends.

    worker.py BACKENDS_FOLDER BACKEND_FILE JOB_FOLDER STEM[,STEM...]

One JSON object per line, for the engine:
    {"p": 0.42, "m": "Splitting"}            progress
    {"stems": {"drums": "drums.wav"}}        finished
    {"error": "a plain sentence or null"}    failed
Whatever the splitter itself prints goes to stderr, the engine's own window, so it can never be taken for a message.
"""
import importlib.util
import json
import os
import sys
import threading
import time
import traceback


class Job:
    """What a backend sees: the job's folder, and somewhere to put its progress, its words and its stems."""

    def __init__(self, folder, send):
        self.dir = folder
        self.stems = {}
        self.cancel = threading.Event()      # part of the contract. The engine stops this whole process instead.
        self._send, self._p, self._m, self._sent = send, 0.0, "", 0.0

    def _tell(self, now=False):
        if now or time.time() - self._sent > 0.1:
            self._sent = time.time()
            self._send({"p": round(self._p, 4), "m": self._m})

    @property
    def progress(self):
        return self._p

    @progress.setter
    def progress(self, v):
        self._p = max(0.0, min(1.0, float(v)))
        self._tell()

    @property
    def message(self):
        return self._m

    @message.setter
    def message(self, v):
        self._m = str(v)
        self._tell(now=True)


def stop_with_the_engine():
    """The engine holds the other end of stdin. When it closes, however the engine ended, this process goes too."""
    try:
        while os.read(0, 1024):
            pass
    finally:
        os._exit(1)


def main():
    folder, name, job_dir, want = sys.argv[1:5]
    out = os.fdopen(os.dup(1), "w", encoding="utf-8")
    os.dup2(2, 1)

    def send(d):
        out.write(json.dumps(d) + "\n")
        out.flush()

    threading.Thread(target=stop_with_the_engine, daemon=True).start()
    try:
        spec = importlib.util.spec_from_file_location("aura_backend_" + name, os.path.join(folder, name + ".py"))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        job = Job(job_dir, send)
        mod.separate(job, os.path.join(job_dir, "input"), want.split(","))
        send({"stems": job.stems})
        code = 0
    except BaseException as e:
        traceback.print_exc()
        send({"error": getattr(e, "plain", None)})
        code = 1
    out.flush()
    sys.stderr.flush()
    os._exit(code)          # at once: a model library's own tidying up can take seconds, and there is nothing left to tidy


if __name__ == "__main__":
    main()
