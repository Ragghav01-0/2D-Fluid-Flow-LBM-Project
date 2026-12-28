import numpy as np

def anderson_jump(Gs, Rs):
    if len(Rs) == 1:
        return Gs[-1]

    dR = np.diff(np.array(Rs), axis=0).T
    dG = np.diff(np.array(Gs), axis=0).T

    gamma = np.linalg.lstsq(dR, Rs[-1], rcond=None)[0]

    return Gs[-1] - (dG @ gamma)

x = np.array([1.0])
Gs = []
Rs = []

for i in range(5):
    g = np.cos(x)
    r = g - x
    Gs.append(g)
    Rs.append(r)
    Gs = Gs[-2:]
    Rs = Rs[-2:]
    x = anderson_jump(Gs, Rs)
    print(f"i + 1: {i + 1} and x: {x}")