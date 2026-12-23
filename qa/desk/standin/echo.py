"""Test only. Gives back the song itself for every stem asked for, so a test can see what was asked."""
import os
import shutil

NAME = "echo"
DESCRIPTION = "Test only: copies the song to every stem."
LICENCE_NOTE = "Test only."


def available():
    return True


def separate(job, in_path, want):
    for stem in want:
        shutil.copyfile(in_path, os.path.join(job.dir, stem + ".wav"))
        job.stems[stem] = stem + ".wav"
