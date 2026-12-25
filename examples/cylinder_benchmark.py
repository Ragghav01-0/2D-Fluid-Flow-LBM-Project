"""Schafer-Turek (DFG) cylinder benchmark: drag, lift, pressure difference and Strouhal number.

    python examples/cylinder_benchmark.py --re 20  --ny 256 --ux 0.05 --steps 250000     # case 2D-1, steady
    python examples/cylinder_benchmark.py --re 100 --ny 414 --ux 0.0996 --steps 200000   # case 2D-2, vortex shedding

Geometry in cylinder diameters D: channel 22 long and 4.1 high, cylinder centre 2 from the inlet and 2 from the bottom
wall. Uses the solver's own kernels; results go to Results/tests/cylinder/.
"""
import argparse, json, sys, time
from pathlib import Path
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("--re", type=float, default=20)       # mean inlet speed * D / nu
ap.add_argument("--ny", type=int, default=256)
ap.add_argument("--ux", type=float, default=0.05)     # peak inlet speed
ap.add_argument("--steps", type=int, default=250000)
a = ap.parse_args()

ROOT = Path(__file__).resolve().parent.parent
D = (a.ny - 2) / 4.1
u_mean = 2 / 3 * a.ux
tau = 0.5 + 3 * u_mean * D / a.re
sys.argv = [sys.argv[0], "--ny", str(a.ny), "--nx", str(round(22 * D) - 60), "--ux", str(a.ux), "--tau_s", str(tau)]
sys.path.insert(0, str(ROOT / "src"))
from Initialization import *
from Initialize_Object import *
from Macro import macro_update
from Swap import *
from TRT_and_Stream import *
from Zou_he_inlet import *
from Zou_he_outlet import *

xc, yc, R = 2 * D, 0.5 + 2 * D, D / 2                 # the wall lies half a cell below the first fluid row
X, Y = np.meshgrid(np.arange(nx), np.arange(ny), indexing="ij")
solid = (Y == 0) | (Y == ny - 1) | (np.hypot(X - xc, Y - yc) < R)
mask.from_numpy(solid.astype(np.float32))
initial_fluid()
x0, x1, y0, y1 = int(xc - R) - 2, int(xc + R) + 4, int(yc - R) - 2, int(yc + R) + 4
force = ti.Vector.field(2, dtype=ti.f64, shape=())


@ti.kernel
def measure_force():
    """Momentum exchange: a population that bounces back gives the cylinder twice its momentum. Call right after stream()."""
    force[None] = ti.Vector([0.0, 0.0])
    for x, y in ti.ndrange((x0, x1), (y0, y1)):
        if mask[x, y] == 0:
            for k in ti.static(range(1, 9)):
                if mask[x - e_static[k][0], y - e_static[k][1]] == 1:
                    force[None] -= 2.0 * ti.cast(f_pull[x, y][k] * e_static[k], ti.f64)


def pressure_difference():
    """Front minus back of the cylinder, in units of rho * u_mean^2, extrapolated from the two nearest cells to the surface."""
    r, j = rho.to_numpy()[:, int(yc):int(yc) + 2], yc - int(yc)
    r = r[:, 0] * (1 - j) + r[:, 1] * j
    xs, xe = xc - R, xc + R
    i, k = int(np.floor(xs)) - 1, int(np.ceil(xe)) + 1  # one cell clear of the stepped surface
    front = r[i] + (r[i] - r[i - 1]) * (xs - i)
    back = r[k] + (r[k] - r[k + 1]) * (k - xe)
    return (front - back) / 3 / u_mean ** 2


rows, start, every = [], time.perf_counter(), 20
print(f"Re={a.re:g} D={D:.2f} cells, grid {nx}x{ny}, tau={tau:.4f}, u_mean={u_mean:.4f}", flush=True)
for n in range(a.steps + 1):
    step[None] = n
    stream()
    if n % every == 0:
        measure_force()
    zou_he_inlet(); zou_he_outlet(); collide(); swap()
    if n % every == 0:
        cd, cl = 2 * force[None].to_numpy() / (u_mean ** 2 * D)
        dp = np.nan
        if n % 100 == 0:
            macro_update()
            dp = pressure_difference()
        rows.append((n, cd, cl, dp))
        if error_code[None] or not np.isfinite(cd):
            sys.exit(f"unstable at step {n}, code {error_code[None]}")
        if n % 10000 == 0:
            print(f"step {n:7d}  Cd {cd:.5f}  Cl {cl:+.5f}  dp {dp:.5f}  {time.perf_counter() - start:.0f} s", flush=True)

seconds = time.perf_counter() - start
macro_update()
t = np.array(rows)
out = ROOT / "Results" / "tests" / "cylinder"
out.mkdir(parents=True, exist_ok=True)
tag = f"re{a.re:g}_ny{a.ny}"
np.savetxt(out / f"forces_{tag}.csv", t, delimiter=",", header="step,cd,cl,dp", comments="")
np.savez_compressed(out / f"fields_{tag}.npz", rho=rho.to_numpy(), u=u.to_numpy(), mask=mask.to_numpy())

tail = t[t[:, 0] > a.steps * 0.75]                   # last quarter of the run
res = {"re": a.re, "ny": a.ny, "D_cells": D, "tau_s": tau, "ux_peak": a.ux, "steps": a.steps, "seconds": round(seconds, 1),
       "cd_mean": tail[:, 1].mean(), "cd_min": tail[:, 1].min(), "cd_max": tail[:, 1].max(), "cl_mean": tail[:, 2].mean(),
       "cl_min": tail[:, 2].min(), "cl_max": tail[:, 2].max(), "dp_mean": np.nanmean(tail[:, 3])}
cl = tail[:, 2] - tail[:, 2].mean()
up = np.where((cl[:-1] < 0) & (cl[1:] >= 0))[0]
if a.re > 50 and len(up) > 2:                          # mean time between upward zero crossings of the lift
    cross = tail[up, 0] - cl[up] * every / (cl[up + 1] - cl[up])
    res.update(strouhal=D / (u_mean * np.diff(cross).mean()), periods=len(cross) - 1, period_scatter=np.diff(cross).std() / np.diff(cross).mean())
else:                                                  # steady: length of the reversed flow behind the cylinder, in D
    line = u.to_numpy()[int(np.ceil(xc + R)) + 1:, int(round(yc)), 0]
    i = int(np.argmax(line > 0))
    res["recirculation_length"] = (np.ceil(xc + R) + 1 + i - line[i] / (line[i] - line[i - 1]) - xc - R) / D
json.dump({k: float(v) for k, v in res.items()}, open(out / f"summary_{tag}.json", "w"), indent=1)
for k, v in res.items():
    print(f"{k:22s} {v:.5g}")
