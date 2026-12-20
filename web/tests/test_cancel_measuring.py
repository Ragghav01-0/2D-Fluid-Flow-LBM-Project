"""Starting a run while the server measures a clear channel stops the measurement and runs at once (two very short real runs).

    python web/tests/test_cancel_measuring.py
"""
from __future__ import annotations

import asyncio
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from web import server  # noqa: E402


async def until(cond, seconds=60):
    for _ in range(seconds * 20):
        if cond():
            return
        await asyncio.sleep(0.05)
    raise AssertionError("timed out")


async def main() -> None:
    server.RUNS = Path(tempfile.mkdtemp(prefix="lbmruns_"))
    server.BASELINES = server.RUNS / "baselines.json"
    app, told = server.App(), []
    app.tell = told.append
    app.cooldown.update = lambda *a, **k: {"active": False, "remaining": 0}
    short = {"severity": 0.3, "shape": "step", "tau_s": 0.9, "stop": {"mode": "steps", "steps": 500}}
    await app.start_run(short)
    first = app.run
    await until(lambda: first.state == "measuring" and first.proc.returncode is None)
    measuring = first.proc
    await app.start_run({**short, "severity": 0.2})
    second = app.run
    assert second is not first and measuring.returncode is not None, "the measurement must stop"
    await until(lambda: second.state in ("finished", "measuring", "failed"))
    assert second.state != "failed" and first.state == "measuring" and len(app.history()) == 2
    assert not server.BASELINES.exists(), "a half-done measurement must not be saved"
    assert not [m for m in told if m["type"] in ("failed", "rejected")]
    second.cancelled = True
    await until(lambda: second.proc.returncode is None)
    second.proc.terminate()
    await second.proc.wait()
    await asyncio.sleep(0.2)
    print("cancel measuring OK")


asyncio.run(main())
