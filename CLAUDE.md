# FluidFlow LBM (GPU acceleration project)

A 2D lattice-Boltzmann (D2Q9, TRT collision, Zou-He inlet) blood-vessel flow solver written in Taichi, plus a browser UI for non-experts. Purpose: show how plaque (stenosis) changes blood flow. Educational, never clinical.

## Hard rules
- **Do not edit the solver engine in `src/`** unless the user explicitly asks (v2 of the project may refactor it). All web code wraps it from outside. `src/Initialize_Object.py` and `src/Simulator.py` already show as modified in git from the user's own earlier work: leave them alone.
- **Do not commit** unless asked.
- **Streaming must not slow the solver**: budget is 2% of headless MLUPS (`web/tests/bench_stream.py`).
- **The WebSocket/HTTP protocol is fixed** (`web/protocol.py`, `web/server.py`); front ends must not change it.
- Never present results as clinical or medical. Keep "approximate" / "rough estimate" labels.

## Layout
- `src/` : the solver, 1024x256 vessel plus a 60-node outlet buffer (`nx = nx_preBuffer + 60`); the web side crops to the vessel (script-style modules; `Fields.py` holds globals and calls `ti.init(arch=ti.cpu)`; `Simulator.py` is the original run loop with the `ti.GUI` window).
- `web/` : Python backend and the first front end.
  - `worker.py` one run = one fresh process. Sets `Fields` globals BEFORE importing the kernels (Taichi bakes Python globals in at compile time), writes the clot into `mask` from numpy, runs the engine's step order, streams frames.
  - `server.py` one port, 127.0.0.1 only, WebSocket + static files + zip downloads. `--static <dir>` chooses the front end. Keeps the last 7 runs in `web/runs/` (git-ignored).
  - `physics.py` clot geometry (raised-cosine bump, same as the engine), allowed ranges, metrics. `system.py` memory/CPU/thermal warnings and the smart cooldown. `protocol.py` pipe framing and binary frame format.
  - `tests/` see below.
- `web/ui/` **current UI** (served by `web/server.py`, deployed to Vercel as the Demo; the old `web_v2`/`web_v3_backup` are gone, see git history), HybriDock-Pep design language (see `DESIGN.md`, `PRODUCT.md`). No build step: ES modules + WebGL2 + CSS. `js/adapter.mjs` is the only file that talks to the server (live adapter plus a Demo adapter for no-solver use).
- `scripts/` : `open_website.sh` (called by `run.sh`), installer/splash animations. `run.sh`/`run.bat`/`install.*` stay at the root.
- `PRODUCT.md`, `DESIGN.md`, `.impeccable/` : Impeccable design context (the contract for web/ui is in `.impeccable/surfaces/`).
- `web_ui_plan.txt` (the plan), `summary_today.txt` (what was done), `code_review_notes.txt` (review of `src/`).

## Run
```bash
.venv/bin/python -m web                        # current UI (web/ui), opens the browser, http://127.0.0.1:8765
.venv/bin/python -m web --gui                  # the engine's own ti.GUI window (src/Simulator.py)
```
Open with `?demo` (or without a solver) for the Demo mode (analytic stand-in, labelled "Demo").
Python env: `.venv` (git-ignored) with taichi 1.7.4, numpy, websockets, psutil. Packaging/install scripts are the user's to handle later.

## Tests
```bash
.venv/bin/python web/tests/test_physics.py            # geometry, limits, metrics, cooldown, protocol, JS/Python parity
.venv/bin/python web/tests/test_server_contract.py    # real server + worker over a WebSocket (short run)
.venv/bin/python web/tests/test_baseline.py           # clear-vessel baseline measurement (~3 min)
.venv/bin/python web/tests/bench_stream.py            # streaming overhead vs 2% budget (~4 min)
.venv/bin/python web/tests/sweep_safe_range.py --check  # worst corners of the allowed ranges stay stable (~6 min)
```
Browser checks used Playwright in a scratchpad (not in the repo). Run real-solver tests one at a time: they use all cores and heat the laptop.

## Safe ranges (measured, `web/physics.py`)
tau_s 0.70-1.50 (default 0.884), inlet speed 0.01-0.10 (default 0.05), severity <= 75%, clot length 100-600, and the throat-speed rule `ux / (1 - severity) <= 0.22` (stable at 0.25, failed at 0.30). tau 0.6 failed at the speed corner, hence the 0.70 floor.

## Behaviour to preserve
- Changing physics settings starts a fresh run (compile-time globals). Only pause/resume, steps per frame, turbo are live.
- Run length: until it settles (the engine's rule: dp and wall shear change < 0.1% over the last 10 checks, one check per 1000 steps, at least 20000 steps; clear vessel at defaults took ~323k steps), Quick/Medium/Long (1 / 2.5 / 5 flow-throughs), or until stopped.
- After a run: cooldown = half the run time (30 s to 5 min), then until the machine reports it is cool. Warnings only while running; never auto-stop.
- Pressure comparison uses a measured clear-vessel baseline (stored for default settings; others are measured automatically after the run and cached in `web/runs/baselines.json`). With the Zou-He outlet the straight-channel formula (mean speed = 2/3 of the inlet speed, which is the centreline speed) agrees to ~1%; the fallback is still labelled "rough estimate".
- Failed runs are not saved; the UI explains in plain words and the Expert panel shows the engine's report.

## Gotchas learned
- macOS `sed -i` needs a backup suffix argument (`sed -i ''`); a bare `sed -i "s/..."` silently misreads the script. Prefer Python for edits.
- zsh does not word-split unquoted variables and errors when a glob matches nothing (`rm web/runs/2026*`): use `find ... -exec rm` or a bash script.
- Run IDs are timestamps: two servers sharing `web/runs/` (or two runs in the same second) collide; the server now suffixes `-2`, `-3`.
- `h()` DOM helper filters null children, but native `el.append(null)` / `replaceChildren(null)` writes the text "null": filter arrays first.
- Headless Chromium draws WebGL on the CPU, so it competes with the solver; timing numbers from it are pessimistic.
- A full-page screenshot resizes the viewport, which re-lays-out charts and can restart animations: let animations settle before judging captures; the fixed phone tab bar appears mid-image in full-page shots (artefact).
- Taichi prints a banner to stdout; the worker redirects stdout to stderr and uses a private fd for its message pipe.

## Conventions
- Match the surrounding code's comment density and naming. Plain-language UI copy, sentence case, no uppercase labels.
- Stay inside the pinned design language for `web/ui` (HybriDock-Pep): system font + bundled Inter fallback, one accent, pill buttons, grouped lists, exponential ease-out motion (no bounce), controls in a bar below the flow window, never over it.
- Verify UI changes by looking at rendered screenshots at desktop and phone widths, light and dark, with real solver output where it matters.
