"""Test only. Never looks at cancel, as a model deep in one long calculation does not. Leaves its process id behind."""
import os
import time

NAME = "stubborn"
DESCRIPTION = "Test only: ignores cancel."
LICENCE_NOTE = "Test only."


def available():
    return True


def separate(job, in_path, want):
    with open(os.path.join(job.dir, "pid.tmp"), "w") as f:
        f.write(str(os.getpid()))
    os.rename(os.path.join(job.dir, "pid.tmp"), os.path.join(job.dir, "pid"))
    while True:
        time.sleep(0.05)
