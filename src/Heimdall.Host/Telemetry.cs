using System.Runtime.InteropServices;
using System.Text.Json;

record Sensor(string Id, string DeviceId, string Device, string HardwareType, string Type, string Name, double? Value);
record SensorFeed(DateTimeOffset CollectedAt, Sensor[] Sensors);
record Metric(double? Value, string Unit, DateTimeOffset? CollectedAt, string Source, string? SensorId, string Status, string? Reason = null);
record Volume(string Name, string Label, Metric Used, Metric Free, Metric Read, Metric Write);
record TelemetrySnapshot(DateTimeOffset CollectedAt, string? Cpu, string? Gpu, Dictionary<string, Metric> Metrics,
    Volume[] Volumes, Dictionary<string, Sample[]> History);

sealed partial class Telemetry(IConfiguration config, ILogger<Telemetry> logger) : BackgroundService
{
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    static readonly Dictionary<string, (string Device, string Type, string Name, string Unit)> Rules = new()
    {
        ["cpu.temperature"] = ("cpu", "Temperature", "Core (Tctl/Tdie)|CPU Package|Core (Tdie)", "°C"),
        ["cpu.clock"] = ("cpu", "Clock", "Cores (Average)|Core Average", "MHz"),
        ["gpu.load"] = ("gpu", "Load", "GPU Core", "%"),
        ["gpu.temperature"] = ("gpu", "Temperature", "GPU Core", "°C"),
        ["gpu.hotspot"] = ("gpu", "Temperature", "GPU Hot Spot|GPU Hotspot", "°C"),
        ["gpu.junction"] = ("gpu", "Temperature", "GPU Memory Junction", "°C"),
        ["gpu.clock"] = ("gpu", "Clock", "GPU Core", "MHz"),
        ["gpu.power"] = ("gpu", "Power", "GPU Package", "W"),
        ["gpu.vram.used"] = ("gpu", "SmallData", "GPU Memory Used", "MiB"),
        ["gpu.vram.total"] = ("gpu", "SmallData", "GPU Memory Total", "MiB")
    };
    readonly Dictionary<string, Queue<Sample>> history = new() {
        ["cpu.load"] = new(), ["gpu.load"] = new(), ["ram.load"] = new()
    };
    (ulong Idle, ulong Kernel, ulong User)? previousCpu;
    Volume[] volumes = [];
    DateTimeOffset nextCapacity;
    volatile TelemetrySnapshot latest = new(DateTimeOffset.MinValue, null, null, new(), [], new());
    volatile SensorFeed? inventory;
    public TelemetrySnapshot Latest
    {
        get
        {
            var snapshot = latest;
            if (DateTimeOffset.UtcNow - snapshot.CollectedAt <= TimeSpan.FromSeconds(15)) return snapshot;
            return snapshot with {
                Metrics = snapshot.Metrics.ToDictionary(pair => pair.Key, pair => Expire(pair.Value)),
                Volumes = snapshot.Volumes.Select(v => v with {
                    Used = Expire(v.Used), Free = Expire(v.Free), Read = Expire(v.Read), Write = Expire(v.Write)
                }).ToArray(),
                History = new()
            };
        }
    }
    static Metric Expire(Metric metric) => metric.Status == "live"
        ? metric with { Value = null, Status = "stale", Reason = "sampler_timestamp_expired" } : metric;
    public SensorFeed? Inventory => inventory;

    protected override async Task ExecuteAsync(CancellationToken token)
    {
        using var disks = new DiskCounters();
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(Math.Clamp(config.GetValue("Telemetry:Seconds", 2), 1, 10)));
        do
        {
            try { Collect(disks); }
            catch (Exception ex) when (ex is not OperationCanceledException)
            { logger.LogWarning(ex, "Telemetry sampling failed"); }
        } while (await timer.WaitForNextTickAsync(token));
    }

    void Collect(DiskCounters disks)
    {
        DateTimeOffset now = DateTimeOffset.UtcNow;
        inventory = ReadFeed(out string? feedError);
        var cpu = SelectDevice("cpu");
        var gpu = SelectDevice("gpu");
        var metrics = new Dictionary<string, Metric> { ["cpu.load"] = CpuLoad(now) };
        var memory = new MemoryStatus { Length = (uint)Marshal.SizeOf<MemoryStatus>() };
        bool memoryOk = GlobalMemoryStatusEx(ref memory);
        ulong used = memoryOk ? memory.TotalPhysical - memory.AvailablePhysical : 0;
        metrics["ram.used"] = Windows(memoryOk ? used : null, "B", now, "GlobalMemoryStatusEx");
        metrics["ram.total"] = Windows(memoryOk ? memory.TotalPhysical : null, "B", now, "GlobalMemoryStatusEx");
        metrics["ram.load"] = Windows(memoryOk && memory.TotalPhysical > 0 ? 100d * used / memory.TotalPhysical : null, "%", now, "GlobalMemoryStatusEx");

        foreach (var (id, rule) in Rules)
        {
            Sensor? hardware = rule.Device == "cpu" ? cpu : gpu;
            Sensor[] candidates = inventory?.Sensors.Where(s => s.Type == rule.Type && s.DeviceId == hardware?.DeviceId).ToArray() ?? [];
            string names = id == "gpu.junction" && hardware?.HardwareType == "GpuAmd" ? "GPU Memory" : rule.Name;
            string? configured = config[$"Telemetry:Mappings:{id}"];
            Sensor? sensor = configured is null
                ? names.Split('|').Select(name => candidates.SingleOrDefaultOrNull(s => s.Name == name)).FirstOrDefault(s => s is not null)
                : candidates.SingleOrDefaultOrNull(s => s.Id == configured);
            bool stale = inventory is not null && (now - inventory.CollectedAt > TimeSpan.FromSeconds(8) || inventory.CollectedAt > now.AddSeconds(2));
            bool live = !stale && sensor?.Value is double value && double.IsFinite(value);
            string status = live ? "live" : stale ? "stale" : feedError == "feed_unreadable" ? "error" : sensor is null && inventory is not null ? "unsupported" : "unavailable";
            metrics[id] = new(live ? sensor!.Value : null, rule.Unit, inventory?.CollectedAt, "librehardwaremonitor",
                sensor?.Id, status, live ? null : stale ? "feed_timestamp_expired" : feedError ?? (sensor is null ? "sensor_not_mapped" : "sensor_has_no_value"));
        }

        if (now >= nextCapacity)
        {
            volumes = DriveInfo.GetDrives().Where(d => d.DriveType is DriveType.Fixed or DriveType.Removable)
                .OrderBy(d => d.Name.StartsWith("C:", StringComparison.OrdinalIgnoreCase) ? 0
                    : d.Name.StartsWith("S:", StringComparison.OrdinalIgnoreCase) ? 1 : 2)
                .ThenBy(d => d.Name).Select(d => Capacity(d, now)).ToArray();
            nextCapacity = now.AddSeconds(Math.Clamp(config.GetValue("Telemetry:CapacitySeconds", 15), 5, 120));
        }
        disks.Collect(volumes.Select(v => v.Name));
        Volume[] withThroughput = volumes.Select(v => v with {
            Read = disks.Read(v.Name, false, now), Write = disks.Read(v.Name, true, now)
        }).ToArray();
        foreach (var (id, points) in history)
        {
            if (metrics[id].Value is double current) points.Enqueue(new(now, current));
            while (points.TryPeek(out var point) && now - point.At > TimeSpan.FromSeconds(60)) points.Dequeue();
        }
        latest = new(now, cpu?.Device ?? ProcessorName(), gpu?.Device, metrics, withThroughput,
            history.ToDictionary(p => p.Key, p => p.Value.ToArray()));
    }

    SensorFeed? ReadFeed(out string? error)
    {
        if (config["Telemetry:Mode"] == "WindowsOnly") { error = "hardware_collection_disabled"; return null; }
        string path = config["Telemetry:Feed"] ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "YggWidgets", "heimdall-sensors.json");
        try
        {
            using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            var feed = JsonSerializer.Deserialize<SensorFeed>(file, Json) ?? throw new JsonException("Empty feed");
            if (feed.Sensors is null || Array.Exists(feed.Sensors, s => s is null || string.IsNullOrEmpty(s.HardwareType) || string.IsNullOrEmpty(s.Id)))
                throw new JsonException("Invalid sensor inventory");
            error = null;
            return feed;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            error = ex is FileNotFoundException or DirectoryNotFoundException ? "feed_missing" : "feed_unreadable";
            return null;
        }
    }

    Sensor? SelectDevice(string kind)
    {
        var devices = inventory?.Sensors.Where(s => s.HardwareType.StartsWith(kind, StringComparison.OrdinalIgnoreCase))
            .DistinctBy(s => s.DeviceId).ToArray() ?? [];
        string? selected = config[$"Telemetry:Devices:{kind}"];
        if (selected is not null) return devices.SingleOrDefaultOrNull(s => s.DeviceId == selected);
        if (devices.Length == 1) return devices[0];
        // Capacity ranks adapters from the actual inventory. An override resolves ties.
        if (kind != "gpu" || inventory is null) return null;
        var ranked = inventory.Sensors.Where(s => s.Type == "SmallData" && s.Name == "GPU Memory Total" && s.Value > 0)
            .Where(s => devices.Any(d => d.DeviceId == s.DeviceId))
            .GroupBy(s => s.DeviceId).Select(g => (Id: g.Key, Capacity: g.Max(s => s.Value)))
            .OrderByDescending(g => g.Capacity).ToArray();
        return ranked.Length > 0 && (ranked.Length == 1 || ranked[0].Capacity > ranked[1].Capacity)
            ? devices.First(d => d.DeviceId == ranked[0].Id) : null;
    }

    static string? ProcessorName()
    {
        try { return Microsoft.Win32.Registry.GetValue(@"HKEY_LOCAL_MACHINE\HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString", null) as string; }
        catch (UnauthorizedAccessException) { return null; }
    }

    Metric CpuLoad(DateTimeOffset now)
    {
        if (!GetSystemTimes(out ulong idle, out ulong kernel, out ulong user))
        {
            previousCpu = null;
            return Windows(null, "%", now, "GetSystemTimes");
        }
        var previous = previousCpu;
        previousCpu = (idle, kernel, user);
        if (previous is not { } old || idle < old.Idle || kernel < old.Kernel || user < old.User)
            return Windows(null, "%", now, "GetSystemTimes", "waiting_for_interval");
        ulong total = kernel - old.Kernel + user - old.User;
        ulong idleDelta = idle - old.Idle;
        return Windows(total > 0 && idleDelta <= total ? 100d * (total - idleDelta) / total : null, "%", now, "GetSystemTimes");
    }

    static Volume Capacity(DriveInfo drive, DateTimeOffset at)
    {
        string name = drive.Name.TrimEnd('\\');
        var unavailable = Windows(null, "B/s", at, "PDH");
        try
        {
            long total = drive.TotalSize;
            long free = drive.TotalFreeSpace;
            return new(name, drive.VolumeLabel, Windows(total > 0 ? 100d * (total - free) / total : null, "%", at, "GetDiskFreeSpaceEx"),
                Windows(free, "B", at, "GetDiskFreeSpaceEx"), unavailable, unavailable);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return new(name, "", Windows(null, "%", at, "GetDiskFreeSpaceEx"), Windows(null, "B", at, "GetDiskFreeSpaceEx"), unavailable, unavailable);
        }
    }

    internal static Metric Windows(double? value, string unit, DateTimeOffset at, string source, string reason = "source_unavailable") =>
        new(value, unit, value is null ? null : at, source, null, value is null ? "unavailable" : "live", value is null ? reason : null);

    [StructLayout(LayoutKind.Sequential)]
    struct MemoryStatus
    {
        public uint Length, Load;
        public ulong TotalPhysical, AvailablePhysical, TotalPageFile, AvailablePageFile, TotalVirtual, AvailableVirtual, AvailableExtended;
    }
    [DllImport("kernel32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GlobalMemoryStatusEx(ref MemoryStatus buffer);
    [DllImport("kernel32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetSystemTimes(out ulong idle, out ulong kernel, out ulong user);
}

static class SensorSelection
{
    public static T? SingleOrDefaultOrNull<T>(this IEnumerable<T> source, Func<T, bool> match) where T : class
    {
        var matches = source.Where(match).Take(2).ToArray();
        return matches.Length == 1 ? matches[0] : null;
    }
}
