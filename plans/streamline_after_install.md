# Streamline after install (done)
`./run.sh web|demo|solver|stop` and `run.bat web|demo|solver` find the environment (`.venv_lbm` venv, conda env `.venv_lbm`, or `.venv`), check taichi imports, and install `websockets` + `psutil` once for the web UI (the installers do not list them). No `src/` or install-script edits.
Not tested: `run.bat` (Windows). Dropped: CPU/GPU switch, grid-size change.
