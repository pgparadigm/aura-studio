"""Test only. Knows the answer: gives back the true parts of the song made for the test, from the folder the test names."""
import os
import shutil
import time

NAME = "truth"
DESCRIPTION = "Test only: the made song's own parts."
LICENCE_NOTE = "Test only."


def folder():
    return os.environ.get("AURA_TEST_PARTS", "")


def missing():
    return None if os.path.isdir(folder()) and not os.path.exists(os.path.join(folder(), "gone")) else "Its model file is not on this Mac yet."


def available():
    return missing() is None


def separate(job, in_path, want):
    for i in range(1, 4):
        job.message = "Splitting, piece %d of 4" % i
        job.progress = i / 4.0
        time.sleep(0.12)
        while os.path.exists(os.path.join(folder(), "wait")):      # a song that takes for ever, for the test that cancels
            time.sleep(0.05)
    shutil.copyfile(in_path, os.path.join(folder(), "heard.wav"))      # for the test that asks what the page sent
    for stem in want:
        shutil.copyfile(os.path.join(folder(), stem + ".wav"), os.path.join(job.dir, stem + ".wav"))
        job.stems[stem] = stem + ".wav"
