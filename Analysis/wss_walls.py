import numpy as np
import matplotlib.pyplot as plt
from common import FIGS, sweep_runs, load_runs, load_fields
from Measurements import WSS  # src/ is on sys.path via common

nu = (0.884 - 0.5) / 3

def walls(run_id):
    rho, ux, _, mask = load_fields(run_id)
    return WSS(rho, mask, ux, nu)

# Part A: top wall vs 1/(1-s)^2
runs = sweep_runs()
bot, top = walls(runs[0]["run_id"])
nx = len(top)
w0 = np.mean(np.r_[bot[5:nx-6], top[5:nx-6]])
print(f"clear w0 = {w0:.4e}  (runs.csv wss = {runs[0]['wss']:.4e})")

s, ratio = [], []
for r in runs[1:]:
    _, top = walls(r["run_id"])
    s.append(r["severity"]); ratio.append(top[5:nx-6].max() / w0)
s, ratio = np.array(s), np.array(ratio)
theory = 1 / (1 - s) ** 2
slope = np.polyfit(np.log(1 / (1 - s)), np.log(ratio), 1)[0]

print(f"{'s':>6} {'ratio':>7} {'theory':>7}")
for row in zip(s, ratio, theory):
    print(f"{row[0]:6.4f} {row[1]:7.2f} {row[2]:7.2f}")
print(f"log-log slope = {slope:.2f}  (theory 2)")

fig, ax = plt.subplots(figsize=(6, 4))
ax.plot(s, ratio, "o", label="LBM top-wall peak / w0")
ax.plot(s, theory, "-", label="1/(1-s)^2")
ax.set_yscale("log"); ax.set_xlabel("severity s"); ax.set_ylabel("WSS ratio"); ax.legend()
fig.tight_layout(); fig.savefig(FIGS / "wss_top_vs_theory.png", dpi=150)

# Part B: WSS along x at 50%, three grids
all_runs = load_runs()
def first(ny, sev):
    return next(r for r in all_runs if r["ny"] == ny and abs(r["tau_s"] - 0.884) < 1e-6
                and abs(r["ux_target"] - 0.05) < 1e-6 and abs(r["severity"] - sev) < 1e-9)

fig, ax = plt.subplots(figsize=(8, 4))
print(f"{'ny':>4} {'bottom peak':>12}")
for ny, c in zip((64, 128, 256), ("C0", "C1", "C2")):
    b0, t0 = walls(first(ny, 0.0)["run_id"])
    n = len(b0)
    w0 = np.mean(np.r_[b0[5:n-6], t0[5:n-6]])
    b, t = walls(first(ny, 0.5)["run_id"])
    x = np.arange(n) / n
    ax.plot(x, b / w0, "-", c=c, label=f"ny={ny} bottom")
    ax.plot(x, t / w0, "--", c=c, label=f"ny={ny} top")
    print(f"{ny:4d} {(b[5:n-6] / w0).max():12.1f}")
ax.set_xlabel("x / nx"); ax.set_ylabel("WSS / clear WSS"); ax.legend(fontsize=8)
fig.tight_layout(); fig.savefig(FIGS / "wss_along_x.png", dpi=150)
