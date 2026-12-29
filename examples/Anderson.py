import csv
import os
import sys
import numpy as np
from pathlib import Path
import time

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
os.environ["LBM_F64"] = "1"      # must be set before Fields.py is imported

from Initialization import initial_fluid
from Initialize_Object import initialize_object
from Zou_he_inlet import zou_he_inlet
from Zou_he_outlet import zou_he_outlet
from TRT_and_Stream import collide, stream
from Macro import macro_update
from Swap import swap
from Fields import *

initialize_object()
fluid = mask.to_numpy() == 0

def restart():
    initial_fluid()
    step[None] = ramp_steps

def advance(n):
    for i in range(n):
        stream()
        zou_he_inlet()
        zou_he_outlet()
        collide()
        swap()
        step[None] += 1

def get_velocity():
    macro_update()
    a = u.to_numpy()

    advance(1)

    macro_update()
    b = u.to_numpy()

    return (a + b) / 2

def get_state():
    return f.to_numpy()[fluid].ravel()

def set_state(x):
    full = f.to_numpy()
    full[fluid] = x.reshape(-1, 9)
    f.from_numpy(full)

def anderson(Gs, Rs):
    if len(Rs) == 1:
        return Gs[-1]

    dR = np.diff(np.array(Rs), axis=0).T
    dG = np.diff(np.array(Gs), axis=0).T

    gamma = np.linalg.lstsq(dR, Rs[-1], rcond=None)[0]

    return Gs[-1] - (dG @ gamma)

# ---------- reference: made once per grid size, then loaded ----------
ref_file = ROOT / f"ref_{ny}.npy"
if ref_file.exists():
    ref = np.load(ref_file)
else:
    print("making reference...", flush=True)
    restart()
    advance(60000)
    ref = get_velocity()
    np.save(ref_file, ref)

history = []

# ---------- normal solver ----------
restart()
solve_time = 0
count = 0
last_bad = 0

while count < 30000:
    t = time.perf_counter()
    advance(99)
    ti.sync()
    solve_time += time.perf_counter() - t

    v = get_velocity()
    count += 100
    error = np.linalg.norm(v - ref) / np.linalg.norm(ref)
    if error >= 0.001:
        last_bad = count
    history.append(("normal", count, error))

normal_steps = last_bad + 100
normal_time = solve_time * normal_steps / count

# ---------- Anderson ----------
restart()
solve_time = 0
count = 0
last_bad = 0
Gs = []
Rs = []
x = get_state()

while count < 8000:
    t = time.perf_counter()
    advance(51)
    g = get_state()
    r = g - x
    solve_time += time.perf_counter() - t

    count += 51
    v = get_velocity()
    error = np.linalg.norm(v - ref) / np.linalg.norm(ref)
    if error >= 0.001:
        last_bad = count
    history.append(("anderson", count, error))

    t = time.perf_counter()
    Gs.append(g)
    Rs.append(r)
    Gs = Gs[-11:]
    Rs = Rs[-11:]
    x = anderson(Gs, Rs)
    set_state(x)
    ti.sync()
    solve_time += time.perf_counter() - t

anderson_steps = last_bad + 51
anderson_time = solve_time * anderson_steps / count

# ---------- results ----------
print("grid height:", ny)
print("normal:  ", normal_steps, "steps,", round(normal_time, 2), "seconds")
print("Anderson:", anderson_steps, "steps,", round(anderson_time, 2), "seconds")
print("times faster:", round(normal_time / anderson_time, 2))

results = ROOT / "Results"
results.mkdir(exist_ok=True)
with open(results / f"anderson_ny{ny}.csv", "w", newline="") as file:
    writer = csv.writer(file)
    writer.writerow(["method", "count", "error"])
    writer.writerows(history)
