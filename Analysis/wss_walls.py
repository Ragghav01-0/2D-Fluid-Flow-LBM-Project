import numpy as np
import matplotlib.pyplot as plt
from common import *
from Measurements import WSS

nu = (0.884 - 0.5) / 3

def walls(run_id):
    rho, ux, _, mask = load_fields(run_id)
    return WSS(rho, mask, ux, nu)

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

def pct_axis(ax, ticks=(0, 0.25, 0.5, 0.75)):
    ax.set_xticks(ticks); ax.set_xticklabels([f"{t*100:.0f}" for t in ticks])

# ---------------------------------------------------------------- figure 1: flat-wall stress vs theory (7.5 in wide)
poster_style()
fig, ax = plt.subplots(figsize=(7.5, 8.4), layout="constrained")
ax.axvspan(0.07, 0.3, color=SIM_LIGHT, alpha=.55, lw=0, zorder=0)
ax.text(0.185, 15, "within\n3%", ha="center", va="center", fontsize=24, color=SIM, linespacing=1.1)
ax.fill_between(s, theory, ratio, color=GAP, lw=0, zorder=1)
ax.plot(s, theory, "-", c=THEORY, label="Theory: 1/(1 − s)²", zorder=3)
ax.plot(s, ratio, label="Simulation", **DOT)
ax.set_yscale("log"); plain_log_ticks(ax, [1, 2, 5, 10, 20]); ax.set_ylim(1, 27)
pct_axis(ax, (0.1, 0.3, 0.5, 0.7)); ax.set_xlim(0.07, 0.78)
ax.set_xlabel("Channel blocked (%)")
ax.set_ylabel("Wall shear stress\n(× clear channel)")
ax.set_title("Wall shear stress, flat wall")
fig.legend(loc="outside lower left")
fig.savefig(FIGS / "wss_top_vs_theory.png")

# ---------------------------------------------------------------- figure 2: stress along each wall, 50% blocked, three grids (10 in wide)
all_runs = load_runs()

def first(ny, sev):
    return next(r for r in all_runs if r["ny"] == ny and abs(r["tau_s"] - 0.884) < 1e-6
                and abs(r["ux_target"] - 0.05) < 1e-6 and abs(r["severity"] - sev) < 1e-9)

fig, (a, b) = plt.subplots(1, 2, figsize=(10, 6.6), layout="constrained", gridspec_kw={"wspace": 0.1})
print(f"{'ny':>4} {'bottom peak':>12}")
for ny in (256, 128, 64):                      # finest first, so the coarse grids stay visible on top
    b0, t0 = walls(first(ny, 0.0)["run_id"])
    n = len(b0)
    w0g = np.mean(np.r_[b0[5:n-6], t0[5:n-6]])
    bb, tt = walls(first(ny, 0.5)["run_id"])
    x = np.arange(n) / n
    print(f"{ny:4d} {(bb[5:n-6] / w0g).max():12.1f}")
    kw = dict(c=GRID_COLORS[ny], ls=GRID_DASHES[ny], lw=1.6 if ny == 256 else 2.6)
    a.plot(x, bb / w0g, label=f"{ny}", **kw)
    b.plot(x, tt / w0g, **kw)

a.set_title("Plaque wall"); b.set_title("Flat wall")
a.set_ylim(0, 19.5); b.set_ylim(0, 5.2)
for ax in (a, b):
    ax.set_xlim(0.08, 0.5); ax.set_xticks([0.1, 0.3, 0.5])
fig.supxlabel("Position along channel (fraction of length)", fontsize=28, color=INK)
fig.supylabel("Wall shear stress\n(× clear channel)", fontsize=28, color=INK)
h, l = a.get_legend_handles_labels()
fig.legend(h[::-1], l[::-1], loc="outside upper center", fontsize=24, ncols=3, handlelength=1.6,
           columnspacing=1.4, title="Grid height (cells), 50% blocked", title_fontsize=24)
fig.savefig(FIGS / "wss_along_x.png")
