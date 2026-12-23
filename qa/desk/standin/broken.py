"""Test only. Fails the way a real model does: with a folder path in the words."""
NAME = "broken"
DESCRIPTION = "Test only: always fails."
LICENCE_NOTE = "Test only."


def available():
    return True


def separate(job, in_path, want):
    raise RuntimeError("could not read /Users/someone/private folder/model.ckpt: bad magic number")
