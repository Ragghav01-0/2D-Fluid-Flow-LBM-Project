"""README picture: vortices behind a cylinder at Re = 100, from the run saved by examples/cylinder_benchmark.py."""
import numpy as np
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from common import *

d = np.load(RESULTS / "tests" / "cylinder" / "fields_re100_ny414.npz")
u, solid = d["u"].astype(float), d["mask"] == 1
nx, ny = solid.shape
D = (ny - 2) / 4.1
u_mean = 2 / 3 * 0.0996

w = (np.gradient(u[..., 1], axis=0) - np.gradient(u[..., 0], axis=1)) * D / u_mean     # vorticity in units of u_mean / D
near = solid.copy()                                    # the gradient is meaningless next to a solid cell
for axis, shift in ((0, 1), (0, -1), (1, 1), (1, -1)):
    near |= np.roll(solid, shift, axis)
w = np.ma.masked_where(near, w)

cmap = LinearSegmentedColormap.from_list("spin", [SIM, "#8fb3d9", "#f7f7f7", "#efb58a", THEORY])
cmap.set_bad("#9aa0a8")
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 12, "text.color": INK, "axes.labelcolor": INK,
                     "xtick.color": INK, "ytick.color": INK})
fig, ax = plt.subplots(figsize=(11, 3), layout="constrained")
im = ax.pcolormesh(np.arange(nx) / D, (np.arange(ny) - 0.5) / D, w.T, cmap=cmap, vmin=-6, vmax=6, shading="nearest", rasterized=True)
ax.set_aspect("equal"); ax.set_xlim(0, 22); ax.set_ylim(0, 4.1); ax.set_yticks([0, 2, 4])
ax.set_xlabel("Distance along channel (cylinder diameters)"); ax.set_ylabel("Height")
fig.colorbar(im, ax=ax, label="Vorticity (ū/D)", ticks=[-6, 0, 6], extend="both", shrink=0.8, pad=0.01)
fig.savefig(FIGS / "vortex_street.png", dpi=180, bbox_inches="tight")
