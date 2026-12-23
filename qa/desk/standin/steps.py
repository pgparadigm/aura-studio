"""Test only. Works in four steps and says so."""
import shutil
import time

NAME = "steps"
DESCRIPTION = "Test only: reports its progress."
LICENCE_NOTE = "Test only."


def available():
    return True


def separate(job, in_path, want):
    for i in range(1, 5):
        time.sleep(0.25)
        job.message = "Step %d of 4" % i
        job.progress = i / 4.0
    for stem in want:
        shutil.copyfile(in_path, job.dir + "/" + stem + ".wav")
        job.stems[stem] = stem + ".wav"
