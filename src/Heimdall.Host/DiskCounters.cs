using System.Runtime.InteropServices;

sealed class DiskCounters : IDisposable
{
    readonly Dictionary<(string, bool), IntPtr> counters = new();
    IntPtr query;
    bool collected;
    public void Collect(IEnumerable<string> drives)
    {
        var active = drives.ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var key in counters.Keys.Where(k => !active.Contains(k.Item1)).ToArray())
        {
            PdhRemoveCounter(counters[key]);
            counters.Remove(key);
        }
        if (query == IntPtr.Zero && PdhOpenQuery(null, IntPtr.Zero, out query) != 0) return;
        foreach (string drive in active)
        foreach (bool write in new[] { false, true })
        {
            if (counters.ContainsKey((drive, write))) continue;
            string path = $@"\LogicalDisk({drive})\Disk {(write ? "Write" : "Read")} Bytes/sec";
            if (PdhAddEnglishCounter(query, path, IntPtr.Zero, out var counter) == 0)
                counters.Add((drive, write), counter);
        }
        collected = PdhCollectQueryData(query) == 0;
    }

    public Metric Read(string drive, bool write, DateTimeOffset now)
    {
        double? result = null;
        if (collected && counters.TryGetValue((drive, write), out var counter)
            && PdhGetFormattedCounterValue(counter, 0x200, IntPtr.Zero, out var value) == 0
            && value.Status is 0 or 1 && double.IsFinite(value.Data) && value.Data >= 0)
            result = value.Data;
        return Telemetry.Windows(result, "B/s", now, "PDH LogicalDisk");
    }

    public void Dispose()
    {
        if (query != IntPtr.Zero) PdhCloseQuery(query);
    }

    [StructLayout(LayoutKind.Explicit)]
    struct CounterValue
    {
        [FieldOffset(0)] public uint Status;
        [FieldOffset(8)] public double Data;
    }
    [DllImport("pdh.dll", CharSet = CharSet.Unicode)] static extern uint PdhOpenQuery(string? source, IntPtr data, out IntPtr query);
    [DllImport("pdh.dll", CharSet = CharSet.Unicode)] static extern uint PdhAddEnglishCounter(IntPtr query, string path, IntPtr data, out IntPtr counter);
    [DllImport("pdh.dll")] static extern uint PdhCollectQueryData(IntPtr query);
    [DllImport("pdh.dll")] static extern uint PdhGetFormattedCounterValue(IntPtr counter, uint format, IntPtr type, out CounterValue value);
    [DllImport("pdh.dll")] static extern uint PdhRemoveCounter(IntPtr counter);
    [DllImport("pdh.dll")] static extern uint PdhCloseQuery(IntPtr query);
}
