using System.Runtime.InteropServices;

static class Displays
{
    public static string? LastError { get; private set; }
    public static DisplayState[]? Query()
    {
        LastError = null;
        const uint onlyActive = 2;
        for (int retry = 0; retry < 3; retry++)
        {
            int sizes = GetDisplayConfigBufferSizes(onlyActive, out uint count, out uint modes);
            if (sizes != 0) { LastError = Error(sizes); return null; }
            var paths = new DisplayPath[count];
            // DISPLAYCONFIG_MODE_INFO is 64 bytes. Only the path records are used.
            var modeBuffer = new byte[checked(modes * 64)];
            int result = QueryDisplayConfig(onlyActive, ref count, paths, ref modes, modeBuffer, IntPtr.Zero);
            if (result == 122) continue;
            if (result != 0) { LastError = Error(result); return null; }
            return paths.Take((int)count).Select(Read).DistinctBy(d => d.Id).ToArray();
        }
        LastError = "display_configuration_changing";
        return null;
    }

    static string Error(int code) => code == 5 ? "console_display_access_unavailable" : "display_query_error_" + code;

    public static (bool Accepted, bool Enabled, string Reason) SetHdr(DisplayState[] before, bool? requested = null)
    {
        var capable = before.Where(d => d.HdrSupported == true).ToArray();
        if (capable.Length == 0) return (false, false, "no_hdr_capable_display");
        if (capable.Any(d => d.HdrEnabled is null)) return (false, false, "hdr_state_unknown");
        bool enabled = requested ?? !capable.Any(d => d.HdrEnabled == true);
        if (capable.All(d => d.HdrEnabled == enabled)) return (true, enabled, "");
        int sizes = GetDisplayConfigBufferSizes(2, out uint count, out uint modes);
        if (sizes != 0) return (false, enabled, Error(sizes));
        var paths = new DisplayPath[count];
        var buffer = new byte[checked(modes * 64)];
        int query = QueryDisplayConfig(2, ref count, paths, ref modes, buffer, IntPtr.Zero);
        if (query != 0) return (false, enabled, Error(query));
        var targets = paths.Take((int)count).Where(p => capable.Any(d => d.Id == Id(p))).DistinctBy(Id).ToArray();
        if (targets.Length != capable.Length) return (false, enabled, "display_configuration_changing");
        foreach (var target in targets)
        {
            var change = new HdrState { Header = Header.For<HdrState>(16, target), Flags = enabled ? 1u : 0u };
            int result = SetHdrState(ref change);
            if (result != 0) return (false, enabled, "hdr_set_error_" + result);
        }
        return (true, enabled, "");
    }

    static string Id(DisplayPath path) => $"{path.TargetAdapter.High:X8}:{path.TargetAdapter.Low:X8}:{path.TargetId}";

    static DisplayState Read(DisplayPath path)
    {
        string id = Id(path);
        var target = new TargetName { Header = Header.For<TargetName>(2, path) };
        string name = GetTarget(ref target) == 0 && !string.IsNullOrWhiteSpace(target.FriendlyName)
            ? target.FriendlyName : $"Display {path.TargetId}";
        var color = new ColorInfo { Header = Header.For<ColorInfo>(15, path) };
        if (GetColor(ref color) != 0) return new(id, name, null, null);
        return new(id, name, (color.Flags & (1u << 4)) != 0, color.ActiveMode == 2);
    }

    [StructLayout(LayoutKind.Sequential)] struct Luid { public uint Low; public int High; }
    [StructLayout(LayoutKind.Explicit, Size = 72)] struct DisplayPath
    {
        [FieldOffset(20)] public Luid TargetAdapter;
        [FieldOffset(28)] public uint TargetId;
    }
    [StructLayout(LayoutKind.Sequential)] struct Header
    {
        public uint Type, Size;
        public Luid Adapter;
        public uint Id;
        public static Header For<T>(uint type, DisplayPath path) => new()
        { Type = type, Size = (uint)Marshal.SizeOf<T>(), Adapter = path.TargetAdapter, Id = path.TargetId };
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct TargetName
    {
        public Header Header;
        public uint Flags, Technology;
        public ushort EdidManufacturer, EdidProduct;
        public uint Connector;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string FriendlyName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DevicePath;
    }
    [StructLayout(LayoutKind.Sequential)] struct ColorInfo
    {
        public Header Header;
        public uint Flags, Encoding, BitsPerChannel, ActiveMode;
    }
    [StructLayout(LayoutKind.Sequential)] struct HdrState { public Header Header; public uint Flags; }
    [DllImport("user32.dll", EntryPoint = "DisplayConfigSetDeviceInfo")] static extern int SetHdrState(ref HdrState data);

    [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags, out uint paths, out uint modes);
    [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags, ref uint pathCount,
        [Out] DisplayPath[] paths, ref uint modeCount, [Out] byte[] modes, IntPtr topology);
    [DllImport("user32.dll", EntryPoint = "DisplayConfigGetDeviceInfo")] static extern int GetTarget(ref TargetName data);
    [DllImport("user32.dll", EntryPoint = "DisplayConfigGetDeviceInfo")] static extern int GetColor(ref ColorInfo data);
}
