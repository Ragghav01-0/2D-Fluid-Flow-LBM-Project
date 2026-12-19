"""Poiseuille validation at the engine's grid (1024x256): clear channel, run to steady state, compare the
developed profile with the analytic parabola, save CSV + plot + metrics in Results/. Leaves src/ untouched.
Usage: python examples/poiseuille_validation.py [x_probe]   (default x=1000, as in src/Graph.py)"""
import sys, time, json
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
from Fields import *                       # ti.init(cpu), nx=1024, ny=256
from Initialization import initial_fluid
from Macro import macro_update
from Swap import swap
from Zou_he_inlet import zou_he_inlet, ux_target
from Zero_Gradient_Outlet import zero_gradient_outlet
from TRT_and_Stream import trt_and_stream
from Convergence_Checker import Convergence_Checker

@ti.kernel
def poiseuille_mask():                     # same walls as examples/Poiseuille.py, plus fluid fill
    for x, y in ti.ndrange(nx, ny):
        mask[x, y] = 1.0 if (y == 0 or y == ny - 1) else 0.0

X = int(sys.argv[1]) if len(sys.argv) > 1 else 1000
INTERVAL, TOL, MAX_STEPS = 250, 1e-5, 2_000_000
poiseuille_mask(); initial_fluid()

t0 = time.perf_counter(); n = 0; rel = 1.0
while n < MAX_STEPS:
    trt_and_stream(); zou_he_inlet(); zero_gradient_outlet(); swap(); macro_update(); step[None] += 1; n += 1
    if n % INTERVAL == 0:
        Convergence_Checker(); rel = max_diff[None] / (max_vel[None] + 1e-14)
        if n % 10000 == 0: print(f"step {n}  rel_change {rel:.2e}  {time.perf_counter()-t0:.0f}s", flush=True)
        if error_code[None] in (2, 4): sys.exit(f"unstable, error code {error_code[None]}")
        if n > 2 * INTERVAL and rel < TOL: break
converged = rel < TOL
print(f"{'converged' if converged else 'NOT converged'} at step {n}, rel_change {rel:.2e}", flush=True)

# profile (wall nodes y=0 and y=ny-1 are solid; walls sit half a cell outside the first/last fluid node)
v = u.to_numpy()[X, :, 0]
y = np.arange(ny) + 0.5
c, R = ny / 2.0, ny / 2.0
ana = 1.5 * ux_target * (1.0 - ((y - c) / R) ** 2)
un, ua = v[1:-1], ana[1:-1]
l2 = np.linalg.norm(un - ua) / np.linalg.norm(ua)
linf = np.max(np.abs(un - ua))
cl = len(un) // 2
cl_pct = abs(un[cl] - ua[cl]) / ua[cl] * 100
# mean-velocity check: the inlet imposes ux_target, the analytic mean of the parabola is (2/3)*umax
print(f"L2 relative error {l2:.5f} ({l2*100:.2f}%)  Linf {linf:.5f}  centerline {cl_pct:.2f}%")

out = ROOT / "Results"
np.savetxt(out / "poiseuille_1024x256_profile.csv", np.column_stack([np.arange(ny), v, ana]),
           delimiter=",", header="y,u_lbm,u_analytical", comments="", fmt="%.6f")
json.dump(dict(grid=[nx, ny], x_probe=X, tau_s=tau_s, ux_target=ux_target, steps=n, converged=bool(converged),
               rel_change=float(rel), l2_relative_error=float(l2), linf_abs_error=float(linf),
               centerline_error_pct=float(cl_pct), runtime_s=round(time.perf_counter() - t0, 1)),
          open(out / "poiseuille_1024x256_metrics.json", "w"), indent=2)

import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
fig, ax = plt.subplots(figsize=(6, 5))
ax.plot(ana, y, "g-.", label="Analytical")
ax.plot(v, y, "k-", label="LBM")
ax.set_xlabel("Velocity (lattice units)"); ax.set_ylabel("Height (lattice units)")
ax.set_title(f"Poiseuille flow, {nx}x{ny}, x={X}")
ax.text(0.03, 0.05, f"L2 relative error = {l2:.5f} ({l2*100:.2f}%)\nL∞ = {linf:.5f}\nsteps = {n}",
        transform=ax.transAxes, fontsize=9, bbox=dict(fc="white", ec="0.7"))
ax.legend(loc="upper right"); fig.tight_layout()
fig.savefig(out / "poiseuille_1024x256.png", dpi=200)
