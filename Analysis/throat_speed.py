import numpy as np
import matplotlib.pyplot as plt
from common import FIGS, sweep_runs, load_fields

s, hx, meas, exp = [], [], [], []
for r in sweep_runs():
    rho, ux, _, mask = load_fields(r["run_id"])
    fluid = (mask == 0)
    h = fluid.sum(axis=1)
    x = h.argmin()
    col = fluid[x]
    s.append(r["severity"]); hx.append(h[x])
    meas.append((rho[x][col] * ux[x][col]).sum() / rho[x][col].mean() / h[x])
    exp.append(2 / 3 * 0.05 * 254 / h[x])  # shortcut: 254 = H for ny=256 only
s, meas, exp = map(np.array, (s, meas, exp))
diff = (meas / exp - 1) * 100

print(f"{'s':>6} {'h':>4} {'measured':>9} {'expected':>9} {'diff%':>7}")
for row in zip(s, hx, meas, exp, diff):
    print(f"{row[0]:6.4f} {row[1]:4d} {row[2]:9.5f} {row[3]:9.5f} {row[4]:+7.2f}")

fig, ax = plt.subplots(figsize=(6, 4))
ax.plot(1 / (1 - s), meas, "o", label="measured")
ax.plot(1 / (1 - s), exp, "-", label="mass conservation")
ax.set_xlabel("1/(1-s)"); ax.set_ylabel("throat mean speed"); ax.legend()
fig.tight_layout(); fig.savefig(FIGS / "throat_speed.png", dpi=150)
