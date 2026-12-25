import csv, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RESULTS = ROOT / "Results"
FIGS = ROOT / "Analysis" / "figures"
FIGS.mkdir(exist_ok=True)

sys.path.insert(0, str(ROOT / "src"))

# ---------------------------------------------------------------- poster style
# Same colours in every figure: dots = simulation (blue), lines = theory (orange).
SIM = "#1d4e89"          # deep blue: simulation
SIM_LIGHT = "#d7e4f2"
THEORY = "#d1600f"       # warm orange: theory
GAP = "#f6d9c2"          # pale orange: the gap between simulation and theory
INK = "#1f2430"          # text and axes
MUTED = "#5f6673"        # secondary text
GRID_COLORS = {64: "#8fb3d9", 128: "#3b74b3", 256: "#0f2f57"}   # light -> dark = coarse -> fine
GRID_DASHES = {64: ":", 128: "--", 256: "-"}
DOT = dict(ls="none", marker="o", ms=15, mfc=SIM, mec="white", mew=2.2, zorder=4)   # simulation marker

def _font():
    """First of these fonts that is installed (DejaVu Sans always is, as it ships with matplotlib)."""
    from matplotlib import font_manager
    have = {f.name for f in font_manager.fontManager.ttflist}
    return next(f for f in ("Inter", "Helvetica Neue", "Helvetica", "Arial", "DejaVu Sans") if f in have or f == "DejaVu Sans")

def poster_style():
    """Large text for a printed poster: smallest text 24 pt at the figure's own width."""
    import matplotlib.pyplot as plt
    plt.rcParams.update({
        "font.family": _font(),
        "font.size": 26, "axes.labelsize": 28, "axes.titlesize": 30, "axes.titleweight": "semibold",
        "axes.titlelocation": "left", "axes.titlepad": 18, "axes.titlecolor": INK,
        "xtick.labelsize": 24, "ytick.labelsize": 24, "legend.fontsize": 24, "legend.frameon": False,
        "text.color": INK, "axes.labelcolor": INK, "axes.edgecolor": INK, "xtick.color": INK, "ytick.color": INK,
        "axes.spines.top": False, "axes.spines.right": False, "axes.linewidth": 1.4,
        "axes.grid": True, "axes.grid.axis": "y", "grid.color": "#e3e6ea", "grid.linewidth": 1.2, "axes.axisbelow": True,
        "xtick.major.width": 1.4, "ytick.major.width": 1.4, "xtick.major.size": 6, "ytick.major.size": 6,
        "xtick.major.pad": 8, "ytick.major.pad": 8, "axes.labelpad": 12,
        "lines.linewidth": 3.5, "lines.solid_capstyle": "round", "legend.handlelength": 1.6,
        "savefig.dpi": 300, "savefig.bbox": "tight", "savefig.pad_inches": 0.15,
    })

def plain_log_ticks(ax, ticks, axis="y"):
    """Log axis with ordinary numbers (1, 2, 5, 10, 20) instead of 10^0 style labels."""
    from matplotlib.ticker import FixedLocator, FixedFormatter, NullLocator
    a = ax.yaxis if axis == "y" else ax.xaxis
    a.set_major_locator(FixedLocator(ticks))
    a.set_major_formatter(FixedFormatter([f"{t:g}" for t in ticks]))
    a.set_minor_locator(NullLocator())

def load_runs():
    rows = []
    with open(RESULTS / "runs.csv", newline="") as f:
        for row in csv.DictReader(f):
            if row["status"] != "CONVERGED":
                continue
            for k in ("ny", "steps"):
                row[k] = int(row[k])
            for k in ("tau_s", "ux_target", "severity", "dp", "wss",
                      "flux_imbalance", "shape_l2", "peak_ux"):
                row[k] = float(row[k])
            rows.append(row)
    return rows

def sweep_runs():
    rows = [r for r in load_runs()
            if r["ny"] == 256
            and abs(r["tau_s"] - 0.884) < 1e-6
            and abs(r["ux_target"] - 0.05) < 1e-6
            and r["run_id"] >= "20261127_132926"]
    
    rows = [r for r in rows if r["severity"] >= 1e-9 or r["run_id"] == "20261127_135352"]
    return sorted(rows, key=lambda r: r["severity"])

def load_fields(run_id):
    d = np.load(RESULTS / "fields" / f"fields_{run_id}.npz")
    uy = d["uy"] if "uy" in d.files else None
    return d["rho"], d["ux"], uy, d["mask"]

if __name__ == "__main__":
    runs = sweep_runs()
    print(len(runs))
    for r in runs: print(r["run_id"], r["severity"])
    rho, ux, uy, mask = load_fields(runs[0]["run_id"])
    print(rho.shape, mask.shape)
