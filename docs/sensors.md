# Sensor mapping and provider status

CPU load, physical RAM and volume capacity use Windows APIs. Throughput uses
Windows PDH where supported. Hardware temperatures/clocks/load/power use one
LibreHardwareMonitor structured feed. The feed is atomically replaced every two
seconds. Hardware readings expire after eight seconds and are never replaced with
zero. Collection timestamps in the future are rejected. Windows sampling continues
when the hardware provider fails.

After pairing, `GET /api/v1/sensors` returns sensor inventory and resolved metric
mappings. Each metric has `value` (nullable), `unit`, `collectedAt`, `source`,
`sensorId`, `status` and a reason when unavailable. `live`, `stale`, `unsupported`,
`unavailable` and `error` are distinct. Check Settings > Check providers first.

Stop Heimdall before editing `%LOCALAPPDATA%\Heimdall\host.json`. Preserve all
other fields, especially certificate configuration and state directory. For
example, merge these fields into the existing Telemetry object:

```json
{
  "Devices": { "gpu": "/gpu-nvidia/0" },
  "Mappings": { "gpu.load": "/gpu-nvidia/0/load/0" }
}
```

Copy the actual identifiers from your inventory; the example is illustrative.
Mappings are constrained to the selected device and required sensor type. An
incorrect/ambiguous ID is unsupported rather than silently using another device.
Supported mapping keys: cpu.temperature, cpu.clock, gpu.load, gpu.temperature,
gpu.hotspot, gpu.junction, gpu.clock, gpu.power, gpu.vram.used and gpu.vram.total.
Device keys are cpu and gpu. A single matching device is selected automatically;
multiple GPUs are ranked by reported VRAM capacity, with ties left unresolved.

GPU memory values use SmallData in MiB. A device exposing a different sensor type
may need a code mapping extension, not an ID-only override. Average CPU clock is
only shown when the provider explicitly reports an average. Unsupported sensors
are expected on some hardware, especially with a standard-privilege collector.

An External feed must follow the same schema:

```json
{
  "collectedAt": "2026-11-29T12:00:00Z",
  "sensors": [{
    "id": "/device/load/0", "deviceId": "/device",
    "device": "Actual GPU model", "hardwareType": "GpuAmd",
    "type": "Load", "name": "GPU Core", "value": 42.0
  }]
}
```

Provider errors do not imply that the entire dashboard is offline. PresentMon
inactive means capture is running without an eligible game; unavailable means
capture could not start or failed. A supported Windows media session is required
for playback buttons. Volume uses the current Windows default output. HDR reads
back each active display and distinguishes unsupported, unknown, mixed and on/off.
