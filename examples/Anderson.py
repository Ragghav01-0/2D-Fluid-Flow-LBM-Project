import sys
import numpy as np
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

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

restart()
advance(60000)

ref = get_velocity()
np.save("ref", ref)

restart()
count = 0
last_bad = 0
Gs = []
Rs = []
x = get_state()

while count < 5000:
    advance(51)
    count += 51
    g = get_state()
    r = g - x
    v = get_velocity()
    error = np.linalg.norm(v - ref) / np.linalg.norm(ref)

    if error >= 0.001:
        last_bad = count

    Gs.append(g)
    Rs.append(r)
    Gs = Gs[-11:]
    Rs = Rs[-11:]

    x = anderson(Gs, Rs)
    set_state(x)
    print(f"count: {count} and error: {error}")

print(last_bad + 51)