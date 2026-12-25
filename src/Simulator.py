import taichi as ti
from colorama import Fore, Style
import time as timePy
import numpy as np

ti.init(arch=ti.cpu) # Defines whether cpu or gpu is being used

# Imports kernels from the different files
from Initialization import initial_fluid
from Macro import macro_update
from Initialize_Object import *
from Swap import *
from Pixels import updating_pixels
from Zou_he_inlet import *
from TRT_and_Stream import *
from CLI_header import *
from Zou_he_outlet import *
from Measurements import *
from Record import *

# Simulation Metric Variables Initialization
start = timePy.perf_counter()
prev_time = start

# Sets the initial fluid state and obstacle
initialize_object()
initial_fluid()

# initialize CLI header
CLI_header()
if args.gui:
    gui = ti.GUI("LBM Simulation", res=(nx, ny))

sysreport = False

# Measurement setup (mask is static, so severity is fixed for the run)
severity, throat = severity_from_mask(mask.to_numpy()[:nx_preBuffer])
use_peak = severity > 0
history = []     # (step, dp, wss)
status = "RUNNING"

print(f"The severity is {severity}")

while True:
    try:
    # EDS loop
        if error_code[None] in (2, 4):      # codes 1 and 3 are warnings (README): they are reported, the run goes on
            print("\n" + Fore.RED + Style.BRIGHT + "="*50)
            print(Fore.RED + Style.BRIGHT + "!! SIMULATION INSTABILITY DETECTED - STOPPING SIMULATION")
            print("\n" + Fore.RED + Style.BRIGHT + "="*50)
            print(f" {Fore.YELLOW}Error Code: {error_code[None]}")
            print(f" {Fore.YELLOW}Time: {step[None]}")
            print(f" {Fore.YELLOW}Location:  (x={err_x[None]}, y={err_y[None]})")
            print(f" {Fore.YELLOW}Density: {err_rho[None]:.6f}")
            print(f" {Fore.YELLOW}Speed (u2): {err_u2[None]:.6f}")
            print(f" {Fore.YELLOW}Speed (ux): {err_ux[None]:.6f}")
            print(f" {Fore.YELLOW}Speed (uy): {err_uy[None]:.6f}")
            print(f" {Fore.YELLOW}Discrete Distribution Function Populations (f): {err_f_pop}")
            print("\n" + Fore.RED + Style.BRIGHT + "="*50)
            running = False
            status = "UNSTABLE"
            break

        stream()

        zou_he_inlet()
        zou_he_outlet()

        collide()

        swap()
        macro_update()

        # GUI pixel update loop
        if args.gui and step[None] % 5 == 0:
           if not gui.running:  # window closed: stop and save, like Ctrl+C
               status = "STOPPED"
               break
           updating_pixels()
           gui.set_image(pixels)
           gui.show()

        if step[None] > 0 and step[None] % interval == 0:
            elapsed = timePy.perf_counter() - prev_time
            run_time = timePy.perf_counter() - start

            MLUPS = (nodes * interval) / (elapsed * 1e6)
            avg_mlups += MLUPS
            print(f"Step: {step[None]} | elapsed: {run_time:.2f} | Simulation Speed/MLUPS: {MLUPS:.2f}")
            prev_time = timePy.perf_counter()
            log_count += 1

        # dp and WSS plateau stopping check or criterion
        if step[None] > ramp_steps and step[None] % check_interval == 0:
            dp_now, wss_now = measure(use_peak)
            history.append((step[None], dp_now, wss_now))
            print(f"[Check] step {step[None]} | dp: {dp_now:.6e} | WSS({'peak' if use_peak else 'mean'}): {wss_now:.6e}")
            if has_plateaued(history, plateau_window, plateau_tol, min_steps) and error_code[None] == 0:
                status = "CONVERGED"
                print(f"Simulation Converged (dp and WSS plateau) at step: {step[None]}")
                break

        if step[None] >= max_steps:
            status = "NOT_CONVERGED_CAP"
            print("\n" + Fore.RED + Style.BRIGHT + "=" * 50)
            print(Fore.RED + Style.BRIGHT + f"!! NOT converged, cap reached ({max_steps} steps) - do not use as data")
            print(Fore.RED + Style.BRIGHT + "=" * 50)
            break

        step[None] += 1
    except KeyboardInterrupt:
        status = "STOPPED"      # saved once, below
        break


total_run_time = timePy.perf_counter() - start

if status=="CONVERGED" and log_count:
    # Simulation Summary Reporter
    avg_mlups /= log_count
    print("=" * 40 + " Simulation Finished Successfully " + "=" * 40)
    print("")
    print("=" * 90)
    print(f"[Timer] Simulation Summary")
    print(f"[Timer] Average MLUPS: {avg_mlups:.3f}")
    print(f"[Timer] Simulation Time: {total_run_time:.2f}")
    print("=" * 90)

save_record(status, history, use_peak, severity, total_run_time)
