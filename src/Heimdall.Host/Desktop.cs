using System.IO.Pipes;
using System.Text.Json;

sealed class Desktop(IConfiguration config, ILogger<Desktop> logger) : BackgroundService
{
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    static readonly DesktopState Offline = new("unavailable");
    readonly SemaphoreSlim serial = new(1, 1);
    volatile DesktopState last = Offline;
    DateTimeOffset? failedSince;
    DateTimeOffset nextRecovery;
    bool reportedFailure;
    public DesktopState Current => last.CollectedAt is { } at && DateTimeOffset.UtcNow - at < TimeSpan.FromSeconds(8)
        ? last : Offline with { Reason = last.Reason ?? "desktop_session_unavailable" };

    public static bool IsAllowed(string category, string? action) => (category, action) switch
    {
        ("media", "previous" or "toggle" or "next") => true,
        ("audio", "down" or "up" or "mute") => true,
        ("hdr", "toggle" or "on" or "off") => true,
        ("audio-set", var value) => int.TryParse(value, out int volume) && volume is >= 0 and <= 100,
        _ => false
    };

    protected override async Task ExecuteAsync(CancellationToken token)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
        do {
            var reply = await Command("state", "read", token);
            if (reply.Status == "failure") await RecoverHelper(token);
        }
        while (await timer.WaitForNextTickAsync(token));
    }

    public async Task<DesktopReply> Command(string category, string action, CancellationToken token, string? profile = null)
    {
        await serial.WaitAsync(token);
        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
            timeout.CancelAfter(TimeSpan.FromSeconds(7));
            var ct = timeout.Token;
            using var pipe = new NamedPipeClientStream(".", config["Desktop:Pipe"] ?? "Heimdall.Session",
                PipeDirection.InOut, PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
            await pipe.ConnectAsync(400, ct);
            using var writer = new StreamWriter(pipe, leaveOpen: true);
            using var reader = new StreamReader(pipe, leaveOpen: true);
            await writer.WriteLineAsync(JsonSerializer.Serialize(new { category, action, profile }, Json).AsMemory(), ct);
            await writer.FlushAsync(ct);
            string? line = await reader.ReadLineAsync(ct);
            var reply = line is null ? null : JsonSerializer.Deserialize<DesktopReply>(line, Json);
            if (reply?.State is { } state) {
                last = state;
                failedSince = null;
                if (reportedFailure) logger.LogInformation("Desktop helper recovered in session {SessionId}, remote={Remote}", state.SessionId, state.RemoteSession);
                reportedFailure = false;
            }
            return reply ?? new("failure", "invalid_desktop_reply", null);
        }
        catch (Exception ex) when (ex is IOException or TimeoutException or UnauthorizedAccessException or JsonException || ex is OperationCanceledException && !token.IsCancellationRequested)
        {
            last = Offline with { Reason = "desktop_session_unreachable_or_timed_out" };
            if (!reportedFailure) logger.LogWarning(ex, "Desktop helper became unreachable; recovery will run if it remains unavailable");
            reportedFailure = true;
            return new(category == "state" ? "failure" : "unknown", "desktop_session_unreachable_or_timed_out", null);
        }
        finally { serial.Release(); }
    }

    async Task RecoverHelper(CancellationToken token)
    {
        if (!config.GetValue("Desktop:AutoRecover", true)) return;
        var now = DateTimeOffset.UtcNow;
        failedSince ??= now;
        if (now - failedSince < TimeSpan.FromSeconds(12) || now < nextRecovery) return;
        nextRecovery = now.AddSeconds(60);
        logger.LogWarning("Restarting Heimdall Session task after sustained desktop-helper failure");
        foreach (string operation in new[] { "/End", "/Run" })
        {
            var start = new System.Diagnostics.ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "schtasks.exe")) {
                UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true
            };
            foreach (string argument in new[] { operation, "/TN", config["Desktop:TaskName"] ?? "Heimdall Session" }) start.ArgumentList.Add(argument);
            try
            {
                using var process = System.Diagnostics.Process.Start(start)!;
                var stdout = process.StandardOutput.ReadToEndAsync(token);
                var stderr = process.StandardError.ReadToEndAsync(token);
                using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
                timeout.CancelAfter(TimeSpan.FromSeconds(5));
                try { await process.WaitForExitAsync(timeout.Token); }
                catch (OperationCanceledException) when (!token.IsCancellationRequested) { process.Kill(true); logger.LogWarning("Helper task command timed out"); continue; }
                await stdout;
                if (process.ExitCode != 0) logger.LogWarning("Helper task {Operation} failed: {Error}", operation, await stderr);
            }
            catch (Exception ex) when (ex is not OperationCanceledException) { logger.LogWarning(ex, "Helper task recovery failed"); }
        }
    }
}
