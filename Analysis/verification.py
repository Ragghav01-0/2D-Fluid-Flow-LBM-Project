import numpy as np
import matplotlib.pyplot as plt
from common import *

runs = load_runs()
def first(**kw):
    return next(r for r in runs if r["severity"] < 1e-9
                and all(abs(r[k] - v) < 1e-6 for k, v in kw.items()))

grids = [first(ny=n, tau_s=0.884, ux_target=0.05) for n in (32, 64, 128, 256)]
print(f"{'ny':>4} {'shape err %':>12}")

for r in grids:
    print(f"{r['ny']:4d} {r['shape_l2'] * 100:12.4f}")

visc = [first(ny=128, tau_s=t, ux_target=0.05) for t in (0.7, 0.884, 1.0, 1.268)]
nus = np.array([(r["tau_s"] - 0.5) / 3 for r in visc])
dpnu = np.array([r["dp"] for r in visc]) / nus
print(f"{'tau_s':>6} {'nu':>7} {'dp/nu':>8}")

for r, nu, v in zip(visc, nus, dpnu):
    print(f"{r['tau_s']:6.3f} {nu:7.4f} {v:8.5f}")

print(f"max |flux_imbalance| = {max(abs(r['flux_imbalance']) for r in runs) * 100:.4f}%")

# ---------------------------------------------------------------- figure (10 in wide, two panels side by side: letter, landscape)
# Axes start at 0 (left) and span ±5% (right) on purpose: zoomed-in axes would make
# differences of 0.004 percentage points and 0.9% look like trends.
poster_style()
fig, (a, b) = plt.subplots(1, 2, figsize=(9.3, 5.4), layout="constrained", gridspec_kw={"wspace": 0.12})

ny = [r["ny"] for r in grids]
err = [r["shape_l2"] * 100 for r in grids]
a.plot(ny, err, "-", c=SIM, lw=3, zorder=3)
a.plot(ny, err, **DOT)
a.set_xscale("log", base=2)
a.set_xticks(ny); a.set_xticklabels([str(n) for n in ny]); a.minorticks_off()
a.set_xlim(24, 340)
a.set_ylim(0, 0.1); a.set_yticks([0, 0.05, 0.1]); a.set_yticklabels(["0", "0.05", "0.1"])
a.set_title("Profile error")
a.set_xlabel("Grid height (cells)")
a.set_ylabel("Error (%)")

norm = dpnu / dpnu.mean()
b.axhspan(0.99, 1.01, color=SIM_LIGHT, lw=0, zorder=0)
b.text(0.06, 1.013, "±1%", ha="left", va="bottom", fontsize=24, color=SIM)
b.plot(nus, norm, "-", c=SIM, lw=3, zorder=3)
b.plot(nus, norm, **DOT)
b.set_ylim(0.95, 1.05); b.set_yticks([0.95, 1.0, 1.05])
b.set_xticks([0.1, 0.2]); b.margins(x=0.08)
b.set_title("Viscosity scaling")
b.set_xlabel("Viscosity (lattice units)")
b.set_ylabel("Pressure ÷ viscosity")
fig.savefig(FIGS / "verification.png")
