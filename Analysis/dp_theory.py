import numpy as np
import matplotlib.pyplot as plt
from common import *

runs = sweep_runs()
dp0 = runs[0]["dp"]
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

def pct_axis(ax, ticks=(0, 0.25, 0.5, 0.75)):
    ax.set_xticks(ticks); ax.set_xticklabels([f"{t*100:.0f}" for t in ticks])

# ---------------------------------------------------------------- figure (14 in wide, two panels side by side: 11 x 17 sheet, landscape)
poster_style()
fig, (a, b) = plt.subplots(1, 2, figsize=(14, 6.8), layout="constrained", gridspec_kw={"wspace": 0.1})

a.fill_between(s, R, M, color=GAP, lw=0, zorder=1)
a.plot(s, R, "-", c=THEORY, label="Lubrication theory", zorder=3)
a.plot(s, M, label="Simulation", **DOT)
a.set_yscale("log"); plain_log_ticks(a, [1, 2, 5, 10, 20]); a.set_ylim(0.85, 26)
a.set_title("Pressure drop vs theory")
a.set_ylabel("Pressure drop (× clear channel)")
a.legend(loc="upper left")

b.axhline(1, ls=(0, (6, 4)), c=MUTED, lw=2)
b.fill_between(s, 1, M / R, color=GAP, lw=0, zorder=1)
b.plot(s, M / R, "-", c=SIM, lw=3, zorder=3)
b.plot(s, M / R, **DOT)
b.annotate(f"{(M / R)[-1]:.1f}×", (s[-1], (M / R)[-1]), xytext=(-26, 0), textcoords="offset points",
           ha="right", va="center", fontsize=30, color=SIM, fontweight="bold")
b.set_ylim(0.8, 2.95)
b.set_title("How far theory falls short")
b.set_ylabel("Simulation ÷ theory")
for ax in (a, b):
    pct_axis(ax); ax.set_xlim(-0.03, 0.78); ax.set_xlabel("Channel blocked (%)")
fig.savefig(FIGS / "dp_vs_theory.png")
