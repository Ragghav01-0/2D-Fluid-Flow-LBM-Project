import csv, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RESULTS = ROOT / "Results"
FIGS = ROOT / "Analysis" / "figures"
FIGS.mkdir(exist_ok=True)

sys.path.insert(0, str(ROOT / "src"))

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
