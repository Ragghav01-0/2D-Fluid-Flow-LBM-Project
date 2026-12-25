"""README picture: flow speed and streamlines from the saved run at 50% blockage (ny = 256)."""
import numpy as np
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from common import *

run = next(r for r in sweep_runs() if abs(r["severity"] - 0.5) < 1e-9)
_, ux, uy, mask = load_fields(run["run_id"])
nx, ny = mask.shape
H = ny - 2
speed = np.ma.masked_where(mask == 1, np.hypot(ux, uy) / run["ux_target"])
print(f"run {run['run_id']}: fastest fluid = {speed.max():.2f} x inlet peak")

x, y = np.arange(nx) / H, (np.arange(ny) - 0.5) / H      # channel heights; the wall is half a cell from the first fluid row
cmap = LinearSegmentedColormap.from_list("speed", ["#f4f8fc", "#8fb3d9", "#3b74b3", "#0f2f57"])
cmap.set_bad("#9aa0a8")

plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 12, "text.color": INK, "axes.labelcolor": INK,
                     "xtick.color": INK, "ytick.color": INK})
fig, ax = plt.subplots(figsize=(11, 3.6), layout="constrained")
im = ax.pcolormesh(x, y, speed.T, cmap=cmap, vmin=0, shading="nearest", rasterized=True)
ax.streamplot(x, y, np.where(mask == 1, np.nan, ux).T, np.where(mask == 1, np.nan, uy).T,
              color=THEORY, linewidth=0.8, arrowsize=0.8, density=(1.6, 0.8))
ax.set_aspect("equal"); ax.set_xlim(0, x[-1]); ax.set_ylim(0, 1)
ax.set_xlabel("Distance along channel (channel heights)"); ax.set_ylabel("Height")
ax.set_yticks([0, 0.5, 1])
fig.colorbar(im, ax=ax, label="Speed (× inlet peak)", shrink=0.8, pad=0.01)
fig.savefig(FIGS / "flow_field.png", dpi=180, bbox_inches="tight")
