#!/bin/zsh
# Double-click to start the splitter on this Mac and open Aura. Keep the window open while you work; close it to stop.
cd "${0:A:h}" || exit 1
PY="$HOME/.local/share/aura-engine/venv/bin/python"
if [[ ! -x "$PY" ]]; then
  print "The splitter's own Python is not set up on this Mac, so it cannot start."
  print "Aura still works without it. Press any key to close."
  read -sk 1
  exit 1
fi
exec "$PY" server.py --open
