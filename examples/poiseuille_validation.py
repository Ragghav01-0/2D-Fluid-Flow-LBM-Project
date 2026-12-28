"""Poiseuille validation: clear channel, run to steady state, compare the developed profile with the exact parabola.

    python examples/poiseuille_validation.py [x_probe] [--ny 256 --tau_s 0.884 --ux 0.05 --max_steps 600000]

x_probe is the column to compare (default: 25 cells before the outlet buffer, as in src/Record.py). Uses the solver's own
kernels, stop rule and error measures; the CSV, plot and metrics go to Results/tests/poiseuille/.
"""
import json, sys, time
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
# Take x_probe out first: Fields.py parses the remaining flags and rejects anything it does not know
X = int(sys.argv.pop(1)) if len(sys.argv) > 1 and sys.argv[1].isdigit() else None
from Fields import *
from Initialization import initial_fluid
from Macro import macro_update
from Measurements import has_plateaued, poiseuille_error, poiseuille_shape_error
from Record import measure
from Swap import swap
from TRT_and_Stream import stream, collide
from Zou_he_inlet import zou_he_inlet
from Zou_he_outlet import zou_he_outlet

if X is None:
    X = nx_preBuffer - 25
assert 0 <= X < nx_preBuffer, f"x_probe is {X}, but the channel only has columns 0 to {nx_preBuffer - 1}"

@ti.kernel
def poiseuille_mask():                     # walls only, so --severity has no effect here
    for x, y in ti.ndrange(nx, ny):
        mask[x, y] = 1.0 if (y == 0 or y == ny - 1) else 0.0

poiseuille_mask(); initial_fluid()

history, converged, t0 = [], False, time.perf_counter()     # history: (step, dp, wss)
print(f"grid {nx}x{ny}, tau_s={tau_s}, ux_target={ux_target}, Re={Re:.1f}, x_probe={X}", flush=True)
for n in range(max_steps + 1):
    step[None] = n                         # the inlet ramp reads it
    stream(); zou_he_inlet(); zou_he_outlet(); collide(); swap()
    if n > ramp_steps and n % check_interval == 0:
        if error_code[None] in (2, 4): sys.exit(f"unstable at step {n}, error code {error_code[None]}")
        macro_update()
        history.append((n, *measure(False)))
        if n % 10000 == 0: print(f"step {n}  dp {history[-1][1]:.6e}  WSS {history[-1][2]:.6e}  {time.perf_counter()-t0:.0f}s", flush=True)
        if has_plateaued(history, plateau_window, plateau_tol, min_steps) and error_code[None] == 0:
            converged = True
            break
macro_update()
seconds = time.perf_counter() - t0
print(f"{'converged' if converged else 'NOT converged, do not use as data'} at step {n}", flush=True)

v = u.to_numpy()[X, :, 0]
l2, linf, cl_pct = poiseuille_error(v, ux_target)
shape_l2, fit_peak = poiseuille_shape_error(v)
print(f"L2 relative error {l2:.5f} ({l2*100:.2f}%)  Linf {linf:.5f}  centerline {cl_pct:.2f}%")
print(f"shape only {shape_l2:.5f} ({shape_l2*100:.3f}%)  fitted peak {fit_peak:.5f}")

# ux_target is the peak speed; the walls sit half a cell outside the first and last fluid rows (as in Measurements.py)
y = np.arange(ny)
ana = ux_target * (1.0 - ((y - (ny - 1) / 2) / ((ny - 2) / 2)) ** 2)

out = ROOT / "Results" / "tests" / "poiseuille"
out.mkdir(parents=True, exist_ok=True)
tag = f"{nx_preBuffer}x{ny}"
np.savetxt(out / f"profile_{tag}.csv", np.column_stack([y, v, ana])[1:-1],     # fluid rows only
           delimiter=",", header="y,u_lbm,u_analytical", comments="", fmt="%.6f")
with open(out / f"metrics_{tag}.json", "w") as file:
    json.dump(dict(grid=[nx, ny], x_probe=X, tau_s=tau_s, ux_target=ux_target, Re=Re, steps=n, converged=converged,
                   l2_relative_error=l2, linf_abs_error=linf, centerline_error_pct=cl_pct,
                   shape_l2=shape_l2, fit_peak=fit_peak, runtime_s=round(seconds, 1)), file, indent=2)

import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
fig, ax = plt.subplots(figsize=(6, 5))
ax.plot(v[1:-1], y[1:-1], "k-", label="LBM")
ax.plot(ana[1:-1], y[1:-1], "g-.", label="Analytical")
ax.set_xlabel("Velocity (lattice units)"); ax.set_ylabel("Height (lattice units)")
ax.set_title(f"Poiseuille flow, {tag}, x={X}")
ax.text(0.03, 0.5, f"L2 relative error = {l2*100:.2f}%\nshape only = {shape_l2*100:.3f}%\nL∞ = {linf:.5f}\nsteps = {n}",
        transform=ax.transAxes, va="center", fontsize=9, bbox=dict(fc="white", ec="0.7"))
ax.legend(loc="upper right"); fig.tight_layout()
fig.savefig(out / f"plot_{tag}.png", dpi=200)
print(f"saved to {out}")
