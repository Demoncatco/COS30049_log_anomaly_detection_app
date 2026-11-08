# Note for the backend team: live processor and memory use

The Monitor page shows **Processor use** and **Memory use** as plain words (Low / Moderate / High).
It reads them from the existing `GET /api/hardware/specs` endpoint, but that endpoint only sends
totals (cores, RAM), so the page shows **"Unknown"** for now. Nothing in `api.ts` needs to change.

Adding two fields to the response in `backend/main.py` (`get_hardware_specs`) is all that's needed:

```python
return {
    "cores": physical_cores,
    "ram_gb": total_system_ram_gb,
    "cpu_percent": psutil.cpu_percent(interval=None),     # NEW: processor use right now (0-100)
    "memory_percent": psutil.virtual_memory().percent,     # NEW: memory use right now (0-100)
    # ... existing "defaults" and "ceilings" unchanged ...
}
```

`psutil.cpu_percent(interval=None)` returns 0.0 the very first time it is called, so call it once
when the server starts (for example in the `lifespan` function) to get a real reading from then on.

The frontend turns the numbers into words: under 35 = Low, 35 to 69 = Moderate, 70 and over = High.

---

**Also worth knowing:** `startAgent()` and `stopAgent()` in `api.ts` are still placeholders. The
Start/Stop Agent button currently pauses the app's own automatic checks of new files. A real pause
on the backend would need its own endpoint.
