# Science fair reorganization of web_v3

Status (2026-12-15): Parts 1 (Home) and 3 (Summary) built, with no new factual content (user choice): the Home pin keeps
its existing label, the fact strip keeps its text, Summary has no "simple estimate". Parts 2, 4 and 5 not built.
The Setup answer was "keep the wizard, add presets" if Setup is done later.

Audience: high-school teachers judging the first round. Knowledgeable, not specialists. They walk up, have a few
minutes, and want to see a question, a method, evidence that it works, and a result they can poke at.

Rule for everything below: same look (Apple-style system, blue accent, light/dark) and the running heat map is not
touched (no shader, colour, streak or callout-style changes). Front end only: no edits to `src/`, `web/server.py` or
`web/protocol.py`. Each part leaves the app working, so building can stop after any part.

## Direction (unslop)
- Product: a lab bench where you narrow a vessel, run a real flow simulation on this laptop, and see what changed
- Character: calm, exact, explanatory
- World: a teaching lab and a well-made textbook figure
- Moments: the live flow window (unchanged); a clear-vs-blocked wipe on Summary; the accuracy chart on How it works
- Signature: a pin with a number, only where the number belongs to a place; and "simple estimate vs simulation" pairs

Impeccable modes: Home is the first impression (light Persuade), Setup/Running/Summary are Operate, How it works is Read.

## Part 1. Home: the question, and a vessel you can narrow
- Headline becomes the research question: "What happens to blood flow when an artery narrows?" (needs your OK).
- The hero flow window gets a slider in a bar under it ("Narrowing 50%"). Dragging narrows the illustrated vessel
  instantly (GPU, no solver) and the pin shows the simple estimate, e.g. "2.0x faster through the gap".
  The gentle breathing stays until someone touches the slider. Still labelled "Illustration only".
- Primary button follows the slider: "Simulate 50% for real" (opens Setup with that value). Secondary: "How it works".
- The fact strip is rewritten for teachers, plain first and the term in small grey under it:
  262,144 grid points (1,024 x 256) / 9 directions at every point (D2Q9 lattice Boltzmann) /
  about 3% from the exact answer for a straight pipe (Poiseuille check) / N cores on this laptop, no cloud.
- Recent runs list stays. The three duplicate start cards go. The disclaimer stays.

## Part 2. Running: one title, and a number to watch
- The heat map, its bar and the view toggle stay exactly as they are.
- The title shows the phase ("Squeezing through") instead of "Running"; the duplicate phase label under the window goes.
- New pair of figures, the hook while it runs: "Simple estimate 2.0x" next to "Simulation so far 1.6x".
  Teachers watch the real number climb toward (or past) the estimate.
- Steps / times across / solver speed become one quiet line ("214 million points per second (MLUPS)").
- The step track, progress bar, sparklines, pause/stop, warnings and failure report are unchanged.

## Part 3. Summary: see the difference, not just read it
- Title includes the setting: "What a 50% blockage did" (the 50% leaves the result row).
- The flow window becomes a wipe: blocked vessel (simulated) on the left, clear vessel on the right, same colour
  scale; a slider in the bar under the window moves the split. The clear vessel is the exact straight-pipe flow the
  "faster" figure is measured against, calculated in the browser and labelled "Clear vessel, calculated".
- Results: two big figures, "2.0x faster" (with "simple estimate 2.0x" beside it) and "6.1x more pressure".
  Labels "approximate" / "rough estimate" stay.
- The pressure pin inside the flow goes (pressure has no single place). Speed and blockage pins stay.
- "Compare runs" opens a direct comparison with your previous run when there is one.
- Run details, download, Run another, Expert numbers and the disclaimer stay.

## Part 4. Setup: one screen with quick presets
- The 3-step wizard becomes one screen: the vessel preview full width on top (fixes the empty column), then two
  columns: blockage (presets Mild 25% / Moderate 50% / Severe 70%, the big % and slider, shape, position) and run
  (run length list, estimated time, Expert settings, Run simulation).
- All limits, warnings, cooldown gating and Expert fields keep working exactly as now.

## Part 5. How it works: one page a teacher can read in two minutes
Replaces the six pop-up lessons (Guide) with one scrolling page, nav label "How it works". Sections:
1. The question (non-clinical framing)
2. Reading the picture (existing text, colour scale)
3. Why the flow speeds up (existing text + continuity in one line: speed x open width stays the same)
4. How the simulation works (new): the grid, 9 directions per point, stream then collide, walls bounce back,
   repeat until steady. A small drawn diagram of the 9 directions. Grey line: D2Q9, TRT collision, Zou-He inlet,
   zero-gradient outlet, half-way bounce-back, viscosity = (tau - 0.5) / 3. All from README section 4.
5. Is it accurate? (new): a chart of your Poiseuille run from Results/ (simulated profile vs exact parabola),
   "L2 error 2.79%, 34,000 steps, 1,024 x 256". Data copied into the page, so it works offline.
6. The results (existing text), 7. Why a run takes a while (existing), 8. What this can't tell you (existing +
   README limits: 2D, rigid walls, Newtonian, weakly compressible).

## Safety and checks
- Before building: copy today's UI to `web_v3_backup/`, so `.venv/bin/python -m web --static web_v3_backup`
  brings it back in one command if anything feels wrong tomorrow. Delete it after the fair.
- Checks: screenshots at desktop and phone, light and dark, Demo mode; one real solver run (default settings) to see
  the wipe with real output; `test_physics.py` and `test_server_contract.py`; the Impeccable detector on changed files.
- Docs: DESIGN.md and the surface brief updated to match. Nothing committed.

## Not doing
Heat-map colours or shader; the protocol or server (History now keeps the last 7 runs: KEEP_RUNS in web/server.py); the blue accent and
buttons; the app name; a phone-specific redesign (phones keep working).

## Tips for the day (no code)
- Tonight, run Mild, Moderate and Severe once so History and Compare are ready (judges' runs will replace them, oldest first).
- A default run is about 1.5 minutes on this laptop, then about 45 s of rest. Start a run, then explain while it goes.
- Full-screen the browser (Ctrl+Cmd+F); light mode reads best in a bright hall.
