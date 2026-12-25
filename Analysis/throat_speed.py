import numpy as np
import matplotlib.pyplot as plt
from common import *

s, hx, meas, exp = [], [], [], []

for r in sweep_runs():
    rho, ux, _, mask = load_fields(r["run_id"])
    fluid = (mask == 0)
    h = fluid.sum(axis=1)
    x = h.argmin()
    col = fluid[x]
    s.append(r["severity"]); hx.append(h[x])
    meas.append((rho[x][col] * ux[x][col]).sum() / rho[x][col].mean() / h[x])
    exp.append(2 / 3 * 0.05 * 254 / h[x])

s, meas, exp = map(np.array, (s, meas, exp))
diff = (meas / exp - 1) * 100

print(f"{'s':>6} {'h':>4} {'measured':>9} {'expected':>9} {'diff%':>7}")

for row in zip(s, hx, meas, exp, diff):
    print(f"{row[0]:6.4f} {row[1]:4d} {row[2]:9.5f} {row[3]:9.5f} {row[4]:+7.2f}")

def pct_axis(ax, ticks=(0, 0.25, 0.5, 0.75)):
    ax.set_xticks(ticks); ax.set_xticklabels([f"{t*100:.0f}" for t in ticks])

# ---------------------------------------------------------------- figure (7.5 in wide)
poster_style()
u_in = 2 / 3 * 0.05                                   # average inlet speed
fig, ax = plt.subplots(figsize=(7.5, 7.6), layout="constrained")
ss = np.linspace(0, s.max(), 200)
ax.plot(ss, 1 / (1 - ss), "-", c=THEORY, label="Prediction: 1/(1 − s)", zorder=3)
ax.plot(s, meas / u_in, label="Simulation", **DOT)
pct_axis(ax); ax.set_xlim(-0.03, 0.78); ax.set_ylim(0.8, 4.4)
ax.set_xlabel("Channel blocked (%)")
ax.set_ylabel("Speed at narrowest point\n(× inlet speed)")
ax.set_title("Speed through the gap")
ax.legend(loc="upper left")
fig.savefig(FIGS / "throat_speed.png")
