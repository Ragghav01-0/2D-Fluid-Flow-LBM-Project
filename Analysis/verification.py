import matplotlib.pyplot as plt
from common import FIGS, load_runs

runs = load_runs()
def first(**kw):
    return next(r for r in runs if r["severity"] < 1e-9
                and all(abs(r[k] - v) < 1e-6 for k, v in kw.items()))

grids = [first(ny=n, tau_s=0.884, ux_target=0.05) for n in (32, 64, 128, 256)]
print(f"{'ny':>4} {'shape err %':>12}")

for r in grids:
    print(f"{r['ny']:4d} {r['shape_l2'] * 100:12.4f}")

visc = [first(ny=128, tau_s=t, ux_target=0.05) for t in (0.7, 0.884, 1.0, 1.268)]
nus = [(r["tau_s"] - 0.5) / 3 for r in visc]
print(f"{'tau_s':>6} {'nu':>7} {'dp/nu':>8}")

for r, nu in zip(visc, nus):
    print(f"{r['tau_s']:6.3f} {nu:7.4f} {r['dp'] / nu:8.5f}")

print(f"max |flux_imbalance| = {max(abs(r['flux_imbalance']) for r in runs) * 100:.4f}%")

fig, (a, b) = plt.subplots(1, 2, figsize=(10, 4))
a.plot([r["ny"] for r in grids], [r["shape_l2"] * 100 for r in grids], "o-")
a.set_xscale("log", base=2); a.set_xlabel("ny"); a.set_ylabel("profile shape error (%)")
b.plot(nus, [r["dp"] / nu for r, nu in zip(visc, nus)], "o-")
b.set_xlabel("nu"); b.set_ylabel("dp / nu")
fig.tight_layout(); fig.savefig(FIGS / "verification.png", dpi=150)
