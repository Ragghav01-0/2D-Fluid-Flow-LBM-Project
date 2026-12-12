import numpy as np
import matplotlib.pyplot as plt
from common import FIGS, sweep_runs, load_fields

runs = sweep_runs()
dp0 = runs[0]["dp"]  # sweep_runs sorts by severity, so [0] is the clear run
s, M, R = [], [], []
for r in runs:
    _, _, _, mask = load_fields(r["run_id"])
    nx, ny = mask.shape
    h = (mask == 0).sum(axis=1)
    s.append(r["severity"])
    M.append(r["dp"] / dp0)
    R.append(np.mean(((ny - 2) / h[5:nx-6]) ** 3))
s, M, R = map(np.array, (s, M, R))

print(f"{'s':>6} {'M':>8} {'R':>8} {'M/R':>6}")
for row in zip(s, M, R, M / R):
    print(f"{row[0]:6.4f} {row[1]:8.3f} {row[2]:8.3f} {row[3]:6.2f}")

fig, (a, b) = plt.subplots(2, 1, sharex=True, figsize=(6, 6))
a.semilogy(s, M, "o", label="LBM  dp/dp0")
a.semilogy(s, R, "-", label="lubrication  mean((H0/h)^3)")
a.set_ylabel("pressure drop ratio"); a.legend()
b.plot(s, M / R, "o-"); b.axhline(1, ls="--", c="k")
b.set_xlabel("severity s"); b.set_ylabel("M / R")
fig.tight_layout(); fig.savefig(FIGS / "dp_vs_theory.png", dpi=150)
