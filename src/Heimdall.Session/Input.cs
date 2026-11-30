using System.Diagnostics;
using System.Runtime.InteropServices;

static class Input
{
    public static string Shortcut(ushort[] keys)
    {
        if (keys.Concat(new ushort[] { 0x10, 0x11, 0x12, 0x5B, 0x5C }).Any(key => (GetAsyncKeyState(key) & 0x8000) != 0)) return "keyboard_busy";
        var events = keys.Select(key => Key(key, false)).Concat(keys.Reverse().Select(key => Key(key, true))).ToArray();
        uint sent = SendInput((uint)events.Length, events, Marshal.SizeOf<KeyInput>());
        if (sent == events.Length) return "sent";
        var release = keys.Reverse().Select(key => Key(key, true)).ToArray();
        SendInput((uint)release.Length, release, Marshal.SizeOf<KeyInput>());
        return sent == 0 ? "delivery_failed" : "partially_sent";
    }
    static KeyInput Key(ushort key, bool up) => new() { Type = 1, Data = new InputUnion { Keyboard = new KeyboardInput {
        VirtualKey = key, Flags = (up ? 2u : 0u) | (key is >= 0x21 and <= 0x2E or 0x5B ? 1u : 0u)
    } } };
    [StructLayout(LayoutKind.Sequential)] struct KeyInput { public uint Type; public InputUnion Data; }
    [StructLayout(LayoutKind.Explicit)] struct InputUnion {
        [FieldOffset(0)] public KeyboardInput Keyboard;
        [FieldOffset(0)] public MouseInput Mouse;
    }
    [StructLayout(LayoutKind.Sequential)] struct KeyboardInput { public ushort VirtualKey, Scan; public uint Flags, Time; public UIntPtr Extra; }
    [StructLayout(LayoutKind.Sequential)] struct MouseInput { public int X, Y; public uint Data, Flags, Time; public UIntPtr Extra; }
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, KeyInput[] inputs, int size);
    public static bool IsRemote => GetSystemMetrics(0x1000) != 0;
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
    public static (int Pid, string Image, long Started)? Foreground()
    {
        var window = GetForegroundWindow();
        if (window == IntPtr.Zero || GetWindowThreadProcessId(window, out uint pid) == 0) return null;
        try
        {
            using var process = Process.GetProcessById((int)pid);
            return (process.Id, process.ProcessName, process.StartTime.ToUniversalTime().Ticks);
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException or System.ComponentModel.Win32Exception) { return null; }
    }

    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
}
