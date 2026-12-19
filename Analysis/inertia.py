import numpy as np
import matplotlib.pyplot as plt
from common import FIGS, load_runs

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

fig, ax = plt.subplots(figsize=(6, 4))
ax.plot(ux, q, "o", label="LBM  dp/ux")
xs = np.linspace(0, ux.max(), 100)

for k, c in fits.items():
    ax.plot(xs, np.polyval(c, xs), label=f"{k} fit")

ax.set_xlabel("ux_target"); ax.set_ylabel("dp / ux"); ax.legend()
fig.tight_layout(); fig.savefig(FIGS / "inertia.png", dpi=150)
