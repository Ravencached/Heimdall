using System.Runtime.InteropServices;

static class Audio
{
    public static (int Volume, bool Muted)? TryRead()
    {
        try { return WithEndpoint(e => (Percent(e), ReadMute(e))); }
        catch (COMException) { return null; }
    }

    public static bool Change(string action, int step) => WithEndpoint(endpoint =>
    {
        var context = Guid.Empty;
        if (action == "mute")
        {
            bool wanted = !ReadMute(endpoint);
            Check(endpoint.SetMute(wanted, ref context));
            return ReadMute(endpoint) == wanted;
        }
        int requested = Math.Clamp(Percent(endpoint) + (action == "up" ? step : -step), 0, 100);
        Check(endpoint.SetMasterVolumeLevelScalar(requested / 100f, ref context));
        return Math.Abs(Percent(endpoint) - requested) <= 1;
    });
    public static bool SetVolume(int value) => WithEndpoint(endpoint => {
        var context = Guid.Empty;
        Check(endpoint.SetMasterVolumeLevelScalar(Math.Clamp(value, 0, 100) / 100f, ref context));
        return Math.Abs(Percent(endpoint) - value) <= 1;
    });

    static int Percent(IAudioEndpointVolume endpoint)
    {
        Check(endpoint.GetMasterVolumeLevelScalar(out float value));
        return (int)Math.Round(value * 100);
    }

    static bool ReadMute(IAudioEndpointVolume endpoint)
    {
        Check(endpoint.GetMute(out bool muted));
        return muted;
    }

    static T WithEndpoint<T>(Func<IAudioEndpointVolume, T> action)
    {
        object? enumerator = null, output = null, endpoint = null;
        try
        {
            var classId = new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E");
            enumerator = Activator.CreateInstance(Type.GetTypeFromCLSID(classId, throwOnError: true)!)!;
            Check(((IMMDeviceEnumerator)enumerator).GetDefaultAudioEndpoint(0, 1, out var device));
            output = device;
            Guid iid = typeof(IAudioEndpointVolume).GUID;
            Check(device.Activate(ref iid, 23, IntPtr.Zero, out endpoint));
            return action((IAudioEndpointVolume)endpoint);
        }
        finally
        {
            if (endpoint is not null) Marshal.ReleaseComObject(endpoint);
            if (output is not null) Marshal.ReleaseComObject(output);
            if (enumerator is not null) Marshal.ReleaseComObject(enumerator);
        }
    }

    static void Check(int result) => Marshal.ThrowExceptionForHR(result);

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator
    {
        [PreserveSig] int EnumAudioEndpoints(int flow, int mask, out IntPtr devices);
        [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice output);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, uint context, IntPtr parameters, [MarshalAs(UnmanagedType.IUnknown)] out object result);
    }

    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume
    {
        [PreserveSig] int RegisterControlChangeNotify(IntPtr callback);
        [PreserveSig] int UnregisterControlChangeNotify(IntPtr callback);
        [PreserveSig] int GetChannelCount(out uint channels);
        [PreserveSig] int SetMasterVolumeLevel(float db, ref Guid context);
        [PreserveSig] int SetMasterVolumeLevelScalar(float value, ref Guid context);
        [PreserveSig] int GetMasterVolumeLevel(out float db);
        [PreserveSig] int GetMasterVolumeLevelScalar(out float value);
        [PreserveSig] int SetChannelVolumeLevel(uint channel, float db, ref Guid context);
        [PreserveSig] int SetChannelVolumeLevelScalar(uint channel, float value, ref Guid context);
        [PreserveSig] int GetChannelVolumeLevel(uint channel, out float db);
        [PreserveSig] int GetChannelVolumeLevelScalar(uint channel, out float value);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool value, ref Guid context);
        [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool value);
    }
}
