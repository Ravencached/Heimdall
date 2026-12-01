record DisplayState(string Id, string Name, bool? HdrSupported, bool? HdrEnabled);
record DesktopState(string Status, DateTimeOffset? CollectedAt = null, string? Track = null, string? Artist = null,
    string? App = null, string? Playback = null, int? Volume = null, bool? Muted = null,
    DisplayState[]? Displays = null, int? ForegroundPid = null, string? ForegroundImage = null,
    long? ForegroundStarted = null, bool CanPrevious = false, bool CanToggle = false, bool CanNext = false,
    int? SessionId = null, bool RemoteSession = false, string? Reason = null, MacroRun? Macro = null, int ButtonProtocol = 1);
record DesktopReply(string Status, string? Reason, DesktopState? State);
record DesktopRequest(string Category, string Action, string? Profile = null)
{
    public void Deconstruct(out string category, out string action) { category = Category; action = Action; }
}
record MacroRun(string Id, string Button, string? Profile, string Status, int Step, int Total, string? Reason, DateTimeOffset UpdatedAt);
