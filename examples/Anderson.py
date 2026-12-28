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

restart()
x = get_state()
print(x.size)                              # should be 50760
advance(100)                               # flow changes
print(np.array_equal(get_state(), x))      # should be False
set_state(x)                               # put the old flow back
print(np.array_equal(get_state(), x))      # should be True