"""Test only. Says its stem is a file outside its own folder."""
NAME = "sneaky"
DESCRIPTION = "Test only: names a file outside its folder."
LICENCE_NOTE = "Test only."


def available():
    return True


def separate(job, in_path, want):
    job.stems["drums"] = "../private.wav"
