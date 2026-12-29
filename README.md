# ENSKOG: a 2D lattice-Boltzmann flow solver

ENSKOG simulates how a fluid moves through a channel and around obstacles. It runs from the terminal or from a web interface, and records the velocity field, pressure drop and wall shear stress of every run.

**Author:** Ragghav Karunagaran, high school student <!-- add your email here: | **Contact:** name@example.com -->

**Live demo:** [enskoglbm.vercel.app](https://enskoglbm.vercel.app/) (the full solver runs on your own computer, see [Running it](#running-it))

![Vortices shed behind a cylinder in a channel at Reynolds number 100](Analysis/figures/vortex_street.png)

*Flow past a cylinder at Reynolds number 100, left to right, simulated with ENSKOG. Colour shows how fast the fluid spins: orange is anticlockwise, blue is clockwise. Vortices peel off the two sides in turn and drift downstream.*

## Main results

| Check | Result |
|---|---|
| Velocity profile in a clear channel, against the exact solution | 0.25% error (0.03% in the shape of the profile) |
| Pressure drop in a clear channel, against the exact formula | within 0.6% |
| Cylinder at Re = 20, against a published benchmark | drag within 1.3%, pressure difference within 1.2% |
| Cylinder at Re = 100, against a published benchmark | shedding frequency (Strouhal number) 0.303, published 0.302 |
| Mass flow in against mass flow out, all 26 runs of the channel study | within 0.03% |
| Average speed through a constriction, against mass conservation | within 1% up to 50% blockage, 4.8% at 75% |
| Speed on an Apple M4 laptop (CPU) | 184 million cell updates per second |

The first two rows are for the default 1024 × 256 grid. The channel results come from saved runs that met the stopping rule described [below](#knowing-when-to-stop). The cylinder runs used a fixed number of steps.

### How accurate is it?

For slow, smooth (laminar) flow in two dimensions, the main quantities are within about 1 to 3% of exact or published values. The speed profile and pressure drop in a clear channel are within 1%.

Some results are not reliable yet:

| Quantity | Why |
|---|---|
| Very small lift forces | About a third too low in the Re = 20 cylinder test |
| Peak forces during vortex shedding | They had not settled by the end of the run |
| Stress measured directly on a curved wall | Roughly twice too high, by my estimate, because curves become small steps on the grid. I do not report it here |
| Pressure drop at 70% blockage and above | The reversed flow reaches the end of the measured channel, so the value may depend on the channel length |

The solver has not been tested on turbulent or three-dimensional flow.

## The idea in plain English

The usual way to simulate a fluid is to solve the Navier-Stokes equations directly. The lattice-Boltzmann method takes another route. It divides the fluid into a grid and tracks small groups of particles that can move in only nine directions, including staying still. Each time step has two parts:

1. **Stream:** each group moves to the neighbouring cell in its direction.
2. **Collide:** the groups that meet in a cell exchange momentum and relax towards equilibrium.

Adding up the groups in a cell gives the local density and velocity. For slow flows, these simple rules reproduce the Navier-Stokes equations. Each cell needs only its neighbours, so many cells can be updated at the same time.

## Numerical method

| Part | Choice | Code |
|---|---|---|
| Lattice | D2Q9 (two dimensions, nine velocities), $c_s^2 = 1/3$ | `Fields.py` |
| Collision | Two-relaxation-time (TRT), magic parameter $\Lambda = 3/16$ | `TRT_and_Stream.py` |
| Streaming | Pull scheme | `TRT_and_Stream.py` |
| Walls and obstacles | Half-way bounce-back (no slip) | `TRT_and_Stream.py` |
| Inlet | Zou-He, parabolic velocity profile, ramped up smoothly over 1,500 steps | `Zou_he_inlet.py` |
| Outlet | Zou-He, fixed density | `Zou_he_outlet.py` |
| Parallel execution | [Taichi](https://www.taichi-lang.org/) kernels, single precision | all of `src/` |

**Why TRT?** The simplest collision model (BGK) uses one relaxation time, which makes the effective position of a bounce-back wall depend on viscosity. TRT uses two. With $\Lambda = 3/16$, the wall of a straight channel sits exactly half-way between the solid and fluid cells at any viscosity. The solver started with BGK and later moved to TRT.

### Main equations

All quantities are in lattice units: one cell, one time step, and a reference density of 1.

**What the solver approximates.** For slow flow, the method recovers the Navier-Stokes equations for a nearly incompressible fluid:

$$
\nabla \cdot \mathbf{u} = 0, \qquad \frac{\partial \mathbf{u}}{\partial t} + (\mathbf{u} \cdot \nabla)\mathbf{u} = -\frac{1}{\rho}\nabla p + \nu \nabla^2 \mathbf{u}
$$

**From particles to fluid.** Each cell stores nine populations $f_k$, one for each direction $\mathbf{e}_k$. Their sums give the density, velocity and pressure:

$$
\rho = \sum_{k=0}^{8} f_k, \qquad \rho \mathbf{u} = \sum_{k=0}^{8} f_k \mathbf{e}_k, \qquad p = \frac{\rho}{3}
$$

**Equilibrium.** Collisions push the populations towards the values below. The weights are $w_0 = 4/9$ at rest, $w_{1-4} = 1/9$ along the axes and $w_{5-8} = 1/36$ along the diagonals:

$$
f_k^{eq} = w_k  \rho \left[ 1 + 3 (\mathbf{e}_k \cdot \mathbf{u}) + \frac{9}{2} (\mathbf{e}_k \cdot \mathbf{u})^2 - \frac{3}{2} |\mathbf{u}|^2 \right]
$$

**Collision (TRT).** Each population is paired with the one in the opposite direction, $\bar{k}$. The symmetric and antisymmetric parts of the pair relax at different rates:

$$
f_k^{\pm} = \frac{f_k \pm f_{\bar{k}}}{2}, \qquad f_k^{\star} = f_k - \frac{1}{\tau_s}\left(f_k^{+} - f_k^{eq+}\right) - \frac{1}{\tau_a}\left(f_k^{-} - f_k^{eq-}\right)
$$

The symmetric rate sets the viscosity. The antisymmetric rate then follows from the magic parameter $\Lambda = 3/16$:

$$
\nu = \frac{1}{3}\left(\tau_s - \frac{1}{2}\right), \qquad \Lambda = \left(\tau_s - \frac{1}{2}\right)\left(\tau_a - \frac{1}{2}\right)
$$

**Streaming.** Each cell pulls in the populations that its neighbours sent towards it:

$$
f_k(\mathbf{x}, t+1) = f_k^{\star}(\mathbf{x} - \mathbf{e}_k, t)
$$

**Walls and obstacles (half-way bounce-back).** If that neighbour is solid, the cell gets its own outgoing population back, reversed. This makes the fluid stick to the wall:

$$
f_k(\mathbf{x}, t+1) = f_{\bar{k}}^{\star}(\mathbf{x}, t)
$$

**Inlet (Zou-He).** The velocity $u_x$ is given by a parabola. The density and the three unknown populations follow from it. Directions 1 to 4 point right, up, left and down, and 5 to 8 point up-right, up-left, down-left and down-right:

$$
\rho = \frac{f_0 + f_2 + f_4 + 2(f_3 + f_6 + f_7)}{1 - u_x}, \qquad f_1 = f_3 + \frac{2}{3}\rho u_x
$$

$$
f_5 = f_7 - \frac{1}{2}(f_2 - f_4) + \frac{1}{6}\rho u_x, \qquad f_8 = f_6 + \frac{1}{2}(f_2 - f_4) + \frac{1}{6}\rho u_x
$$

The outlet works the same way in reverse: the density is fixed at 1, and the velocity and the populations $f_3$, $f_6$ and $f_7$ follow from it.

**What is measured.** The Reynolds number uses the mean inlet speed $\bar{u}$ (two thirds of the peak) and the channel height $H$. The pressure drop is taken between the average densities near the two ends of the channel. The wall shear stress $\sigma_w$ uses the first two fluid cells, which lie 1/2 and 3/2 of a cell from the wall:

$$
Re = \frac{\bar{u} H}{\nu}, \qquad \Delta p = \frac{\bar{\rho}_{in} - \bar{\rho}_{out}}{3}, \qquad \sigma_w = \rho \nu \left|\frac{\partial u_x}{\partial y}\right|_{wall} \approx \rho \nu  \frac{\left|9 u_1 - u_2\right|}{3}
$$

## Features

- **Different geometries.** An obstacle is a mask of solid cells, so the flow kernels do not depend on its shape. The terminal solver has a clear channel and an adjustable constriction. The web version adds a cylinder, a step and a wing section.
- **Automatic stopping.** A run ends when the measured quantities settle, not after a guessed number of steps.
- **Instability detection.** Every step checks for invalid numbers, negative populations, and speed or density out of range. The solver stops on the first two and reports where the problem started. The last two are warnings, and a terminal run with one is never marked as converged.
- **Traceable runs.** Each run saves its settings, results, full flow field and the Git commit that produced it.
- **Web interface.** Choose a shape, run the solver on your own computer, and watch the flow develop in the browser.

### Knowing when to stop

Every 1,000 steps the solver measures the pressure drop and the wall shear stress. It stops when both have varied by less than 0.1% over the last ten checks. A run that reaches the step limit first is marked `NOT_CONVERGED_CAP`, and I do not use it as data.

## Validation

### Flow in a clear channel

Steady flow between two flat plates (Poiseuille flow) has an exact solution, a parabola:

$$
u(y) = 4u_{\max}\frac{y}{H}\left(1 - \frac{y}{H}\right)
$$

![Simulated and exact velocity profiles in a clear channel](Analysis/figures/poiseuille_validation.png)

*Default run: 1024 × 256 cells, Re = 66, 323,000 steps. The two curves almost overlap.*

**Where does the remaining 0.25% come from?** I compared four grids at the same viscosity and inlet speed:

| Cells across the channel | 32 | 64 | 128 | 256 |
|---|---|---|---|---|
| Error in the velocity profile (L2) | 1.79% | 0.93% | 0.48% | 0.25% |
| Drop in density along the channel | 1.80% | 0.94% | 0.48% | 0.24% |
| Error in the profile's shape only | 0.030% | 0.030% | 0.029% | 0.033% |

The first two rows match closely. In this method pressure is proportional to density, so the pressure drop that drives the flow also makes the fluid slightly less dense downstream. To carry the same mass, it must move slightly faster. The error is therefore almost entirely this compressibility effect, and the parabola itself is accurate to about 0.03% on every grid.

**How fast does the error shrink?** In the runs above, the Reynolds number changes with grid size. A second set keeps it fixed at 32 by lowering the inlet speed as the grid gets finer:

| Cells across the channel | 64 | 128 | 256 |
|---|---|---|---|
| Error in the velocity profile (L2) | 1.88% | 0.47% | 0.35% |
| Drop in density along the channel | 1.92% | 0.47% | 0.12% |

From 64 to 128 cells the error falls by a factor of four, which is the second-order accuracy expected of this method. The finest grid breaks the trend. A small disturbance near the outlet, where the profile is measured, adds to its error, and the 0.1% stopping tolerance is too loose to resolve an error this small. I have not yet found the cause of the disturbance.

**Viscosity.** In this flow, the pressure drop should be proportional to viscosity. Over a 3.8-fold range of viscosity, their ratio stayed constant to within 0.9%.

### Flow past a cylinder

This is a standard test for flow solvers, defined by Schäfer and Turek [4]. A cylinder sits slightly below the middle of a channel. The Reynolds number here uses the cylinder diameter $D$. I compared the results with the reference values published by the [FEATFLOW group](https://wwwold.mathematik.tu-dortmund.de/~featflow/en/benchmarks/cfdbenchmarking/flow/dfg_benchmark1_re20.html).

**Steady flow, Re = 20.** The force on the cylinder is found by adding up the momentum of every population that bounces off it. All values are dimensionless:

| | 31 cells per diameter | 62 cells per diameter | Published |
|---|---|---|---|
| Drag coefficient | 5.84 (+4.7%) | 5.65 (+1.3%) | 5.580 |
| Pressure difference, front to back | 2.99 (+1.9%) | 2.97 (+1.2%) | 2.938 |
| Lift coefficient | −0.006 | 0.007 (−32%) | 0.0106 |

Drag and pressure move towards the published values as the grid is refined. Lift does not agree yet. It is about 500 times smaller than the drag, so small errors, such as those from the cylinder's stepped edge, matter much more.

**Vortex shedding, Re = 100.** The flow no longer settles. Vortices leave the cylinder at a regular rate, measured by the Strouhal number $St = fD/\bar{u}$, where $f$ is the shedding frequency:

| | ENSKOG, 100 cells per diameter | [Published](https://wwwold.mathematik.tu-dortmund.de/~featflow/en/benchmarks/cfdbenchmarking/flow/dfg_benchmark2_re100.html) |
|---|---|---|
| Strouhal number | 0.303 | 0.302 |
| Mean drag coefficient | 3.29 (+3%) | 3.19 |

The Strouhal number is an average over nine shedding cycles, whose lengths varied by about 2%. I do not compare the highest and lowest forces, because they had not settled by the end of the run. A slow oscillation remained in the drag, with a period close to that of a sound wave travelling back and forth along the channel. A longer run should let it die away.

## Example study: flow through a constriction

![Flow through a channel that is half blocked by a smooth bump](Analysis/figures/flow_field.png)

*Steady flow, left to right, through a channel half blocked by a smooth bump. Darker blue is faster. The fluid speeds up through the gap, then leaves a slow pocket behind the bump where it turns back on itself.*

This study asks how much extra pressure is needed as a channel narrows. A smooth bump on one wall blocks between 0 and 75% of the height, with viscosity and inlet speed held fixed (Re = 66). Problems like this appear in pipes and valves, microfluidic devices and blood vessels.

I compared the results with lubrication theory, which treats each slice of the channel as a straight channel of the local height $h(x)$. It assumes that the channel narrows gradually and that inertia can be ignored:

$$
\frac{\Delta p}{\Delta p_0} = \left\langle \left(\frac{H}{h(x)}\right)^{3} \right\rangle_x
$$

![Pressure drop against blockage, compared with lubrication theory](Analysis/figures/dp_vs_theory.png)

| Channel blocked | 10% | 20% | 30% | 40% | 50% | 60% | 70% | 75% |
|---|---|---|---|---|---|---|---|---|
| Simulated pressure drop (× clear channel) | 1.10 | 1.28 | 1.60 | 2.20 | 3.36 | 5.82 | 11.8 | 18.5 |
| Lubrication theory (× clear channel) | 1.08 | 1.18 | 1.35 | 1.60 | 2.03 | 2.88 | 4.85 | 7.00 |
| Simulation ÷ theory | 1.02 | 1.08 | 1.19 | 1.38 | 1.65 | 2.02 | 2.43 | 2.64 |

- **The theory works for small blockages.** At 10% the two agree to 2%.
- **It fails as the gap narrows.** At 75% the simulated pressure drop is 2.6 times the prediction.
- **Inertia is a main reason.** Without inertia, four times the speed would need four times the pressure. In a separate test at 50% blockage on a 512 × 128 grid, it needed 5.8 times.
- **The flow also separates.** From 30% blockage, a region of reversed flow appears behind the bump and grows with blockage. Lubrication theory cannot describe it.

## Early test: reaching steady flow faster

Normally the solver reaches steady flow by stepping forward until nothing changes. Anderson acceleration uses the last few saved flows to jump closer to the final steady flow. In my test, it combines the last 11 saved flows every 51 steps.

![Error against solver steps for the normal solver and Anderson acceleration, on two grids](Analysis/figures/anderson_convergence.png)

*Error against solver steps on two grids. Each dot marks where the error drops below 0.1% and stays there. I stopped the Anderson runs at about 8,000 steps.*

| Grid | Normal | Anderson | Fewer steps | Faster in time |
|---|---|---|---|---|
| 188 × 32 | 7,600 steps, 1.26 s | 1,326 steps, 0.33 s | 5.7× | 3.8× |
| 316 × 64 | 23,900 steps, 5.44 s | 4,335 steps, 2.10 s | 5.5× | 2.6× |

The grid lengths include a 60-cell buffer at the outlet. The times leave out the error checks.

**What counts as settled?** I compared the velocity with a reference run of 60,000 steps. The flow is settled when the error drops below 0.1% and stays there.

**Does the target matter?** Yes. Anderson acceleration needed about 4 to 6 times fewer steps, depending on the target:

| Error target | 1% | 0.1% | 0.07% |
|---|---|---|---|
| Fewer steps, 188 × 32 | 4.2× | 5.7× | 5.1× |
| Fewer steps, 316 × 64 | 3.9× | 5.5× | 3.8× |

**Limits.** I have only tested one straight channel on two small grids, using 64-bit numbers on an Apple M4 CPU. Part of the cost of each jump comes from copying data between Taichi and NumPy. The time gain is smaller on the larger grid because the jumps cost more there.

To repeat the test, activate the environment and run:

```bash
python examples/Anderson.py --ny 32
python examples/Anderson.py --ny 64
python Analysis/anderson_plot.py      # draws the figure from the two runs
```

The first run on each grid also makes the 60,000-step reference.

## Performance

| Grid (length × height) | Million cell updates per second |
|---|---|
| 256 × 64 | 73 |
| 512 × 128 | 144 |
| 1024 × 256 | 184 |

These are averages over whole clear-channel runs, including the time spent on measurements, on a MacBook Air (Apple M4, 16 GB) using the CPU. The default run takes about 8 minutes.

Taichi can run the same code on the laptop's built-in GPU. I compared the two over 6,000 steps:

| Grid (length × height) | CPU | GPU (Metal) |
|---|---|---|
| 1024 × 256 | 172 | 97 |
| 2048 × 512 | 165 | 190 |

The GPU is slower on the default grid and slightly faster on one four times larger. All other results on this page used the CPU. An earlier GPU run gave the same velocity profile as the CPU to within 0.002%.

## Limitations

- **Simple physics:** the model is two-dimensional, with a Newtonian, weakly compressible fluid. All runs are laminar, at Reynolds numbers up to 100.
- **Accuracy:** the results that are not reliable yet are listed under [How accurate is it?](#how-accurate-is-it)

**Next steps:** a longer run at Re = 100, finding the source of the outlet disturbance, and a wall treatment that follows curved surfaces instead of stepping around them.

## Running it

You need conda, or Python 3.11 or 3.12.

```bash
# macOS / Linux
./install.sh
./run.sh solver                                # clear channel, default settings (about 8 minutes on an M4)
./run.sh solver --ny 64                        # small grid (about 10 seconds)
./run.sh solver --ny 128 --severity 0.5        # half-blocked channel (about 1 minute)
./run.sh web                                   # web interface
./run.sh stop                                  # stop the web interface
```

On Windows, use `install.bat`, then `run.bat solver` or `run.bat web`.

| Option | Meaning | Default | Range |
|---|---|---|---|
| `--ny` | Cells across the channel | 256 | |
| `--nx` | Length of the channel in cells | 4 × `ny` | |
| `--tau_s` | Relaxation time, which sets the viscosity | 0.884 | 0.7 to 1.5 |
| `--ux` | Peak inlet speed, in lattice units | 0.05 | 0.01 to 0.1 |
| `--severity` | Fraction of the height blocked | 0 | 0 to 0.75 |
| `--max_steps` | Step limit | 600,000 | |
| `--gui` | Show a live window (slows the run) | off | |

The flow can become unstable if it moves too fast through the gap. Keep `ux / (1 - severity)` below about 0.22.

**Output**, in `Results/`: one line per run in `runs.csv`, plus the convergence history, a velocity profile and the full flow field in `history/`, `profile/` and `fields/`. To plot the newest clear-channel run against the exact solution, activate the environment and run `cd src && python Graph.py`.

**To repeat the cylinder benchmark**, activate the environment and run:

```bash
python examples/cylinder_benchmark.py --re 20 --ny 256 --ux 0.05 --steps 250000      # about 8 minutes
python examples/cylinder_benchmark.py --re 100 --ny 414 --ux 0.0996 --steps 200000   # about 20 minutes
```

**To use a GPU**, change `ti.cpu` to `ti.gpu` in `src/Fields.py` and `src/Simulator.py`.

**To add a shape**, set its cells to 1 in `mask`, in `src/Initialize_Object.py`.

<details>
<summary><b>Error codes and troubleshooting</b></summary>

The terminal solver stops on codes 2 and 4 and prints the location. Codes 1 and 3 are warnings: the run continues without a message, but it is never marked `CONVERGED`.

| Code | Meaning | What to try |
|---|---|---|
| 1 | Speed above 0.4 lattice units, too close to the speed of sound (checked after step 3,000) | Lower `--ux` |
| 2 | A particle population became negative | Lower `--ux` or `--severity` |
| 3 | Density outside 0.6 to 1.8 (checked after step 3,000) | Lower `--ux` |
| 4 | Invalid number (NaN) | Lower `--ux` or raise `--tau_s` |

If `taichi` cannot be found, run `./install.sh` and start the solver with `./run.sh`, which finds the environment itself. If `taichi` will not install, check that your Python version is 3.11 or 3.12.

</details>

## Repository layout

```
src/        the solver: collision, streaming, boundaries, measurements
Analysis/   scripts that turn saved runs into the figures on this page
web/        web interface and the local server that runs the solver
examples/   the cylinder benchmark, the Anderson acceleration test (Anderson.py), and early test geometries kept for reference
```

## My role and use of AI

I wrote the solver in `src/`: the streaming and boundary kernels, the instability detection, the main loop, and the final version of the collision kernel. A collaborator, credited in the commit history, wrote the first BGK and TRT versions of the collision kernel. I used AI tools to help find logic and physics errors while building the solver.

I wrote the Anderson acceleration loop with step-by-step guidance from AI. AI wrote its timing code and the graph script.

The code that saves results to CSV files (`src/Record.py`), the analysis scripts in `Analysis/`, the cylinder benchmark script and the web interface in `web/` were built with AI.

## Acknowledgments

Thank you to Dr. Mathias J. Krause of [OpenLB](https://www.openlb.net/), an open-source lattice-Boltzmann project, and Dr. Cyrus Aidun of the Georgia Institute of Technology for their help.

## References

1. T. Krüger et al., *The Lattice Boltzmann Method: Principles and Practice*, Springer, 2017.
2. I. Ginzburg, F. Verhaeghe and D. d'Humières, "Two-relaxation-time lattice Boltzmann scheme: about parametrization, velocity, pressure and mixed boundary conditions", *Communications in Computational Physics* 3, 427-478, 2008.
3. Q. Zou and X. He, "On pressure and velocity boundary conditions for the lattice Boltzmann BGK model", *Physics of Fluids* 9, 1591-1598, 1997.
4. M. Schäfer and S. Turek, "Benchmark computations of laminar flow around a cylinder", in *Flow Simulation with High-Performance Computers II*, Vieweg, 1996, pp. 547-566.

## License

[MIT](LICENSE), except for these third-party files, which keep their own licenses:

- GSAP (`web/ui/js/vendor/gsap.mjs`): [GreenSock's standard license](https://gsap.com/standard-license)
- Inter font (`web/ui/fonts/inter-latin.woff2`): [SIL Open Font License 1.1](web/ui/fonts/OFL.txt)
