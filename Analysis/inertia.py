import numpy as np
import matplotlib.pyplot as plt
from common import *

rows = sorted((r for r in load_runs() if r["ny"] == 128 and abs(r["tau_s"] - 0.884) < 1e-6
               and abs(r["severity"] - 0.5) < 1e-9), key=lambda r: r["ux_target"])
ux = np.array([r["ux_target"] for r in rows])
q = np.array([r["dp"] for r in rows]) / ux
print("runs:", [r["run_id"] for r in rows])

fits = {"line": np.polyfit(ux, q, 1), "quadratic": np.polyfit(ux, q, 2)}
print(f"{'ux':>6} {'q':>8} {'share line':>11} {'share quad':>11}")

for u, qq in zip(ux, q):
    print(f"{u:6.3f} {qq:8.4f} {1 - fits['line'][-1] / qq:11.0%} {1 - fits['quadratic'][-1] / qq:11.0%}")

for k, c in fits.items():
    print(f"intercept ({k}) = {c[-1]:.4f}")

# ---------------------------------------------------------------- figure (7.5 in wide)
poster_style()
fig, ax = plt.subplots(figsize=(7.5, 8.4), layout="constrained")
lo, hi = sorted(c[-1] for c in fits.values())          # friction-only part: value of the two fits at zero speed
xs = np.linspace(0, ux.max(), 100)
ax.axhspan(lo, hi, color=SIM_LIGHT, lw=0, zorder=0)
ax.text(0.1, (lo + hi) / 2, "friction only", ha="right", va="center", fontsize=24, color=SIM)
ax.fill_between(ux, hi, q, color=GAP, lw=0, zorder=1)
ax.text(0.084, 0.090, "inertia", ha="center", va="center", fontsize=26, color=THEORY, fontweight="semibold")
ax.plot(xs, np.polyval(fits["quadratic"], xs), ls=(0, (1.5, 2.5)), c=THEORY, lw=3.5, label="Fitted curve", zorder=2)
ax.plot(ux, q, label="Simulation (50% blocked)", **DOT)
ax.set_xlim(-0.004, 0.106); ax.set_ylim(0.06, 0.122)
ax.set_xticks([0, 0.025, 0.05, 0.075, 0.1]); ax.set_xticklabels(["0", "0.025", "0.05", "0.075", "0.1"])
ax.set_xlabel("Inlet speed (lattice units)")
ax.set_ylabel("Pressure drop ÷ inlet speed")
ax.set_title("Faster flow, more pressure")
fig.legend(loc="outside lower left")
fig.savefig(FIGS / "inertia.png")
