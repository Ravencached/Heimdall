using System.Diagnostics;
using System.Globalization;
using System.IO.Pipes;
using System.Text.Json;
using Windows.Media.Control;

if (Process.GetCurrentProcess().SessionId == 0 || !Environment.UserInteractive) return;
string pipeName = Environment.GetEnvironmentVariable("Desktop__Pipe") ?? "Heimdall.Session";
int step = int.TryParse(Environment.GetEnvironmentVariable("Desktop__VolumeStep"), NumberStyles.Integer,
    CultureInfo.InvariantCulture, out int configured) ? Math.Clamp(configured, 1, 25) : 5;
using var instance = new Mutex(true, @"Local\" + pipeName, out bool first);
if (!first) return;
var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
string buttonsFile = args.FirstOrDefault(a => a.StartsWith("--buttons-file=", StringComparison.Ordinal))?[15..]
    ?? Environment.GetEnvironmentVariable("Desktop__ButtonsFile")
    ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Heimdall", "buttons.json");
var controls = new Controls(step, buttonsFile);
while (true)
{
    using var server = new NamedPipeServerStream(pipeName, PipeDirection.InOut, 1,
        PipeTransmissionMode.Byte, PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
    try
    {
        await server.WaitForConnectionAsync();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(6));
        using var reader = new StreamReader(server, leaveOpen: true);
        using var writer = new StreamWriter(server, leaveOpen: true);
        string? line = await reader.ReadLineAsync(timeout.Token);
        if (line is null || line.Length > 1024) continue;
        var request = JsonSerializer.Deserialize<DesktopRequest>(line, json);
        var reply = request is null ? new("failure", "bad_request", null) : await controls.Handle(request, timeout.Token);
        await writer.WriteLineAsync(JsonSerializer.Serialize(reply, json).AsMemory(), timeout.Token);
        await writer.FlushAsync(timeout.Token);
    }
    catch (Exception ex) when (ex is IOException or OperationCanceledException or JsonException) { }
    catch (Exception ex) {
        try {
            string folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Heimdall", "logs");
            Directory.CreateDirectory(folder);
            string log = Path.Combine(folder, "session.log");
            if (File.Exists(log) && new FileInfo(log).Length > 1_000_000) File.Move(log, log + ".previous", true);
            File.AppendAllText(log, $"{DateTimeOffset.Now:O} Session helper recovered from {ex}{Environment.NewLine}");
        } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
        controls.StopMacro();
        controls = new Controls(step, buttonsFile);
    }
}

sealed class Controls(int step, string buttonsFile)
{
    readonly MacroRunner macros = new();
    public void StopMacro() { if (macros.Current is { } run) macros.Cancel(run.Id); }
    GlobalSystemMediaTransportControlsSessionManager? manager;
    DateTimeOffset nextMediaRequest;
    string? track, artist, metadataApp;
    DateTimeOffset nextMetadata;

    async Task<GlobalSystemMediaTransportControlsSession?> Media(CancellationToken token)
    {
        try
        {
            if (manager is null && DateTimeOffset.UtcNow >= nextMediaRequest)
            {
                nextMediaRequest = DateTimeOffset.UtcNow.AddSeconds(5);
                manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask(token)
                    .WaitAsync(TimeSpan.FromMilliseconds(600), token);
            }
            return manager?.GetCurrentSession();
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        { manager = null; return null; }
    }

    async Task<DesktopState> State(CancellationToken token)
    {
        var media = await Media(token);
        string? app = null;
        string? playback = null;
        GlobalSystemMediaTransportControlsSessionPlaybackControls? available = null;
        try
        {
            app = media?.SourceAppUserModelId;
            var info = media?.GetPlaybackInfo();
            playback = info?.PlaybackStatus.ToString();
            available = info?.Controls;
            if (app != metadataApp || DateTimeOffset.UtcNow >= nextMetadata)
            {
                metadataApp = app;
                nextMetadata = DateTimeOffset.UtcNow.AddSeconds(2);
                track = artist = null;
                if (media is not null)
                {
                    var infoResult = await media.TryGetMediaPropertiesAsync().AsTask(token)
                        .WaitAsync(TimeSpan.FromMilliseconds(500), token);
                    track = infoResult?.Title;
                    artist = infoResult?.Artist;
                }
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException) { }
        var audio = Audio.TryRead();
        var displays = Displays.Query();
        var foreground = Input.Foreground();
        return new("live", DateTimeOffset.UtcNow, track, artist, app, playback, audio?.Volume, audio?.Muted, displays,
            foreground?.Pid, foreground?.Image, foreground?.Started, available?.IsPreviousEnabled == true,
            available?.IsPlayPauseToggleEnabled == true, available?.IsNextEnabled == true,
            Process.GetCurrentProcess().SessionId, Input.IsRemote, Displays.LastError, macros.Current, 2);
    }

    public async Task<DesktopReply> Handle(DesktopRequest request, CancellationToken token, bool macroStep = false, SystemButton? virtualButton = null)
    {
        if (request is ("state", "read")) return new("success", null, await State(token));
        if (request.Category == "macro" && request.Action is { Length: 32 }) return new(macros.Cancel(request.Action) ? "success" : "failure", "macro_cancel_requested_or_not_running", null);
        if (macros.Running && !macroStep) return new("failure", "macro_already_running", null);
        if (request.Category == "button") {
            var catalog = ButtonCatalog.Load(buttonsFile);
            var button = virtualButton ?? catalog.Find(request.Profile, request.Action);
            if (button is null) return new("failure", catalog.Error ?? "button_not_configured", await State(token));
            if (button.Kind == "macro") {
                var fingerprint = JsonSerializer.Serialize(button);
                bool started = macros.Start(button, request.Profile, (s, ct) => Handle(new("button", "step"), ct, true,
                    new("step", "Step", "keyboard", s.Kind, s.Builtin, s.Shortcut, s.Executable, s.Arguments, Value: s.Value)),
                    () => JsonSerializer.Serialize(ButtonCatalog.Load(buttonsFile).Find(request.Profile, button.Id)) == fingerprint);
                return new(started ? "success" : "failure", started ? "macro_started" : "macro_already_running", await State(token));
            }
            if (button.Kind == "builtin") {
                request = button.Builtin switch {
                    "hdr" => new("hdr", "toggle"), "volume-up" => new("audio", "up"), "volume-down" => new("audio", "down"),
                    "hdr-on" => new("hdr", "on"), "hdr-off" => new("hdr", "off"), "volume-set" => new("audio-set", button.Value!.Value.ToString(CultureInfo.InvariantCulture)),
                    "mute" => new("audio", "mute"), "previous" => new("media", "previous"), "next" => new("media", "next"),
                    "play-pause" => new("media", "toggle"), _ => new("invalid", "invalid")
                };
            } else {
                string customStatus = "failure", customReason = "button_action_failed";
                try {
                    if (button.Kind == "shortcut") {
                        string sent = Input.Shortcut(ShortcutKeys.Parse(button.Shortcut!)!);
                        customStatus = sent is "sent" or "partially_sent" ? "unknown" : "failure";
                        customReason = sent == "sent" ? "shortcut_sent_result_unverified" : "shortcut_" + sent;
                    } else if (button.Kind == "application") {
                        if (!File.Exists(button.Executable)) customReason = "application_not_found";
                        else {
                            var start = new ProcessStartInfo(button.Executable!) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(button.Executable)! };
                            foreach (var argument in button.Arguments ?? []) start.ArgumentList.Add(argument);
                            using var process = Process.Start(start);
                            customStatus = process is null ? "failure" : "success";
                            customReason = process is null ? "application_did_not_start" : "application_started";
                        }
                    }
                } catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or IOException or InvalidOperationException) { }
                return new(customStatus, customReason, await State(token));
            }
        }
        string status = "failure", reason = "invalid_action";
        try
        {
            switch (request)
            {
                case ("media", "previous" or "toggle" or "next"):
                    var media = await Media(token);
                    if (media is null) { reason = "media_session_unavailable"; break; }
                    bool accepted = await (request.Action switch
                    {
                        "previous" => media.TrySkipPreviousAsync(),
                        "next" => media.TrySkipNextAsync(),
                        _ => media.TryTogglePlayPauseAsync()
                    }).AsTask(token).WaitAsync(TimeSpan.FromSeconds(1), token);
                    nextMetadata = DateTimeOffset.MinValue;
                    (status, reason) = accepted ? ("success", "") : ("failure", "media_application_rejected_action");
                    break;
                case ("audio", "down" or "up" or "mute"):
                    (status, reason) = Audio.Change(request.Action, step)
                        ? ("success", "") : ("unknown", "audio_state_could_not_be_verified");
                    break;
                case ("audio-set", var value) when int.TryParse(value, out int volume) && volume is >= 0 and <= 100:
                    (status, reason) = Audio.SetVolume(volume) ? ("success", "") : ("unknown", "volume_not_verified");
                    break;
                case ("hdr", "toggle" or "on" or "off"):
                    var before = Displays.Query();
                    if (before is null) { reason = Displays.LastError ?? "hdr_state_unknown"; break; }
                    if (before is { Length: > 0 } && before.All(d => d.HdrSupported == false))
                    { reason = "no_hdr_capable_display"; break; }
                    var change = Displays.SetHdr(before, request.Action == "toggle" ? null : request.Action == "on");
                    if (!change.Accepted) { reason = change.Reason; break; }
                    (status, reason) = await ObserveHdr(before, change.Enabled, token);
                    break;
            }
        }
        catch (TimeoutException) { (status, reason) = ("unknown", "command_timed_out"); }
        catch (Exception ex) when (ex is not OperationCanceledException) { reason = "windows_action_failed"; }
        return new(status, reason.Length == 0 ? null : reason, await State(token));
    }

    static async Task<(string Status, string Reason)> ObserveHdr(DisplayState[]? before, bool enabled, CancellationToken token)
    {
        var capable = before?.Where(display => display.HdrSupported == true).ToArray();
        if (capable is not { Length: > 0 } || capable.Any(display => !display.HdrEnabled.HasValue))
            return ("unknown", "hdr_state_unknown");

        var original = capable.Select(display => display.HdrEnabled).ToArray();
        bool?[]? previous = null;
        int repeats = 0;
        for (int sample = 0; sample < 10; sample++)
        {
            await Task.Delay(400, token);
            var displays = Displays.Query();
            var current = capable.Select(initial =>
                displays?.FirstOrDefault(display => display.Id == initial.Id && display.HdrSupported == true)?.HdrEnabled).ToArray();
            if (current.Any(value => !value.HasValue))
            {
                previous = null;
                repeats = 0;
                continue;
            }
            repeats = previous is not null && current.SequenceEqual(previous) ? repeats + 1 : 1;
            previous = current;
            // Display paths can briefly disappear or report an intermediate mode during the transition.
            if (repeats >= 3 && current.All(value => value == enabled))
                return ("success", "");
        }
        return repeats >= 3 && previous is not null && previous.SequenceEqual(original)
            ? ("failure", "hdr_state_unchanged") : ("unknown", "hdr_state_unknown");
    }
}
