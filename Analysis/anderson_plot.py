"""Error against solver steps, normal solver vs Anderson acceleration, from the runs saved by examples/Anderson.py."""
import csv
import matplotlib.pyplot as plt
from matplotlib.ticker import StrMethodFormatter
from common import RESULTS, FIGS, SIM, INK, MUTED, _font

TARGET = 0.001
STYLES = {"normal": ("Normal", "#8a9099"), "anderson": ("Anderson", SIM)}

def load(ny, method):
    with open(RESULTS / f"anderson_ny{ny}.csv", newline="") as file:
        rows = [r for r in csv.DictReader(file) if r["method"] == method]
    return [int(r["count"]) for r in rows], [float(r["error"]) for r in rows]

def settled(errors):
    """Index of the first check after the last one at or above the target."""
    i = max(i for i, e in enumerate(errors) if e >= TARGET) + 1
    assert i < len(errors), "error never drops below the target for good"
    return i

plt.rcParams.update({"font.family": _font(), "font.size": 9, "axes.titlesize": 10, "axes.labelsize": 9.5,
                     "text.color": INK, "axes.labelcolor": INK, "axes.edgecolor": MUTED,
                     "xtick.color": INK, "ytick.color": INK, "axes.spines.top": False, "axes.spines.right": False})
fig, axes = plt.subplots(1, 2, figsize=(7, 3.2), sharey=True, layout="constrained", facecolor="white")

for ax, ny, x_max in zip(axes, (32, 64), (10000, 30000)):
    ax.axhline(TARGET, color=MUTED, lw=0.9, ls=(0, (6, 4)), zorder=1)
    ax.annotate("0.1% target", (0.4 * x_max, TARGET), xytext=(0, -4), textcoords="offset points", ha="center", va="top")
    for method, (name, color) in STYLES.items():
        steps, errors = load(ny, method)
        ax.plot(steps, errors, color=color, lw=1.6, label=name, zorder=2)
        i = settled(errors)
        ax.plot(steps[i], errors[i], "o", color=color, ms=7, mec="white", mew=1.2, zorder=3)
        ax.annotate(f"{steps[i]:,}", (steps[i], errors[i]), xytext=(5, 6), textcoords="offset points")
    ax.set_title(f"Grid height {ny}")
    ax.set_xlim(0, x_max)
    ax.set_xticks(range(0, x_max + 1, x_max // 2))
    ax.xaxis.set_major_formatter(StrMethodFormatter("{x:,.0f}"))
    ax.set_xlabel("Solver steps")

axes[0].set_yscale("log")
axes[0].set_ylim(1e-6, 1)
ticks = ["1", "0.1", "0.01", "0.001", "0.0001", "0.00001", "0.000001"]
axes[0].set_yticks([float(t) for t in ticks], ticks)
axes[0].minorticks_off()
axes[0].set_ylabel("Error vs settled flow")
fig.get_layout_engine().set(wspace=0.08)
axes[1].legend(frameon=False, loc="upper right")
fig.savefig(FIGS / "anderson_convergence.png", dpi=300)
