"""Test only. Ready once a file turns up beside the jobs, as a real model is once its file has been downloaded."""
import os

NAME = "late"
DESCRIPTION = "Test only: waits for its file."
LICENCE_NOTE = "Test only."


def missing():
    p = os.environ.get("AURA_TEST_LATE", "")
    return None if p and os.path.isfile(p) else "Its file is not here yet."


def available():
    return missing() is None


def separate(job, in_path, want):
    pass
