using System.Diagnostics;
using System.Globalization;

record GameState(string Status, string? Reason = null, string? Process = null, double? Fps = null,
    double? Average = null, double? Low1 = null, double? Low01 = null, double? FrameTime = null,
    Sample[]? History = null, DateTimeOffset? CollectedAt = null, string Source = "PresentMon 2.5.1",
    int Attempts = 0, DateTimeOffset? FailureAt = null, string? Detail = null);

sealed class GameCapture(IConfiguration config, Desktop desktop, ILogger<GameCapture> logger) : BackgroundService
{
    readonly object gate = new();
    readonly FrameSelection selection = new();
    readonly HashSet<string> excluded = new(new[] { "dwm", "explorer", "shellexperiencehost", "searchhost", "gamebar",
        "gamebarftserver", "steamwebhelper", "msedge", "chrome", "firefox", "obs64", "rainmeter", "wallpaper32", "wallpaper64", "chatgpt", "codex" }
        .Concat(config.GetSection("PresentMon:Excluded").Get<string[]>() ?? []), StringComparer.OrdinalIgnoreCase);
    bool ready;
    string reason = "capture_starting";
    FrameProcess? lastVerified;
    FrameProcess? exited;
    DateTimeOffset nextVerification;
    int attempts;
    DateTimeOffset? failureAt;
    string? detail;

    public GameState Current
    {
        get
        {
            lock (gate)
            {
                if (!ready) return new("unavailable", reason, Attempts: attempts, FailureAt: failureAt, Detail: detail);
                var now = DateTimeOffset.UtcNow;
                var foreground = UpdateForeground(now);
                ForgetExitedGame(now);
                if (selection.Read(now) is not { } capture)
                    return foreground.ForegroundPid is null ? new("unavailable", foreground.Reason ?? "foreground_session_unavailable") : new("inactive");
                var (process, frames) = capture;
                var sorted = frames.Select(p => p.Value).OrderDescending().ToArray();
                var graph = frames.GroupBy(p => p.At.ToUnixTimeMilliseconds() / 250)
                    .Select(bucket => new Sample(bucket.Last().At, bucket.Max(p => p.Value))).ToArray();
                return new("live", Process: process.Image, Fps: FrameStatistics.CurrentRate(frames), Average: FrameStatistics.Rate(frames),
                    Low1: FrameStatistics.Low(sorted, 100), Low01: FrameStatistics.Low(sorted, 1000), FrameTime: frames[^1].Value,
                    History: graph, CollectedAt: frames[^1].At);
            }
        }
    }

    DesktopState UpdateForeground(DateTimeOffset now)
    {
        var foreground = desktop.Current;
        FrameProcess? process = foreground.ForegroundPid is int pid && foreground.ForegroundStarted is long started
            && foreground.ForegroundImage is { Length: > 0 } name && !excluded.Contains(name)
            ? new(pid, started, name) : null;
        selection.SetForeground(process == exited ? null : process, now);
        return foreground;
    }

    void ForgetExitedGame(DateTimeOffset now)
    {
        if (selection.ActiveProcess is not { } active || (active == lastVerified && now < nextVerification)) return;
        lastVerified = active;
        nextVerification = now.AddSeconds(1);
        try
        {
            using var process = Process.GetProcessById(active.Pid);
            if (process.HasExited || process.StartTime.ToUniversalTime().Ticks != active.Started)
                Forget(active);
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
        { Forget(active); }
        catch (System.ComponentModel.Win32Exception)
        { /* An inaccessible process still expires when its measured presents stop. */ }

        void Forget(FrameProcess process)
        {
            exited = process;
            selection.Forget(process);
        }
    }

    protected override async Task ExecuteAsync(CancellationToken token)
    {
        string? executable = config["PresentMon:Path"];
        if (string.IsNullOrWhiteSpace(executable) || !Path.IsPathFullyQualified(executable) || !File.Exists(executable))
        {
            SetFailure("presentmon_binary_not_configured");
            return;
        }
        while (!token.IsCancellationRequested)
        {
            lock (gate) attempts++;
            try { await Capture(executable, token); }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "PresentMon capture stopped");
                lock (gate) { failureAt = DateTimeOffset.UtcNow; detail = ex.Message; }
                SetFailure("presentmon_capture_failed");
            }
            await Task.Delay(TimeSpan.FromSeconds(5), token);
        }
    }

    void SetFailure(string failure)
    {
        lock (gate)
        {
            ready = false;
            reason = failure;
            selection.Clear();
        }
    }

    async Task Capture(string executable, CancellationToken token)
    {
        var info = new ProcessStartInfo(executable)
        {
            UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true
        };
        foreach (string argument in new[] { "--session_name", "Heimdall.PresentMon", "--stop_existing_session", "--output_stdout", "--v1_metrics",
            "--no_track_gpu", "--no_track_input", "--no_track_display", "--qpc_time" })
            info.ArgumentList.Add(argument);
        using var job = new CaptureJob();
        using var process = Process.Start(info) ?? throw new InvalidOperationException("PresentMon could not start");
        int errorLines = 0;
        process.ErrorDataReceived += (_, e) => { if (!string.IsNullOrEmpty(e.Data) && Interlocked.Increment(ref errorLines) <= 5) logger.LogWarning("PresentMon: {Message}", e.Data); };
        process.BeginErrorReadLine();
        try
        {
            job.Add(process);
            using var start = CancellationTokenSource.CreateLinkedTokenSource(token);
            start.CancelAfter(TimeSpan.FromSeconds(10));
            string? header;
            try { header = await process.StandardOutput.ReadLineAsync(start.Token); }
            catch (OperationCanceledException) when (!token.IsCancellationRequested)
            { throw new InvalidDataException("PresentMon did not publish a CSV header"); }
            var headings = ParseCsv(header ?? "");
            int pid = Array.IndexOf(headings, "ProcessID");
            int swap = Array.IndexOf(headings, "SwapChainAddress");
            int app = Array.IndexOf(headings, "Application");
            int interval = Array.IndexOf(headings, "msBetweenPresents");
            int time = Array.IndexOf(headings, "QPCTime");
            if (new[] { pid, swap, app, interval, time }.Min() < 0)
                throw new InvalidDataException("PresentMon CSV headers do not match the pinned configuration: " + header);
            lock (gate) { ready = true; detail = null; }
            logger.LogInformation("PresentMon capture started, PID {Pid}, attempt {Attempt}", process.Id, attempts);
            Task<string?>? pending = null;
            int? previousGamePid = null;
            while (!token.IsCancellationRequested)
            {
                pending ??= process.StandardOutput.ReadLineAsync(token).AsTask();
                string? line;
                try { line = await pending.WaitAsync(TimeSpan.FromSeconds(15), token); }
                catch (TimeoutException) {
                    if (previousGamePid is int expected && desktop.Current.ForegroundPid == expected)
                        throw new InvalidDataException("PresentMon stopped publishing while the measured game remains foreground");
                    continue;
                }
                pending = null;
                if (line is null) break;
                var row = ParseCsv(line);
                if (row.Length != headings.Length
                    || !int.TryParse(row[pid], NumberStyles.None, CultureInfo.InvariantCulture, out int processId)
                    || !double.TryParse(row[interval], NumberStyles.Float, CultureInfo.InvariantCulture, out double ms)
                    || !double.IsFinite(ms) || ms <= 0
                    || !long.TryParse(row[time], NumberStyles.None, CultureInfo.InvariantCulture, out long qpc)) continue;
                var now = DateTimeOffset.UtcNow;
                var age = Stopwatch.GetElapsedTime(qpc);
                if (age < TimeSpan.Zero || age > TimeSpan.FromSeconds(4)) continue;
                var at = now - age;
                lock (gate)
                {
                    UpdateForeground(now);
                    selection.Add(processId, Path.GetFileNameWithoutExtension(row[app]), row[swap], at, ms);
                    if (desktop.Current.ForegroundPid == processId && !excluded.Contains(Path.GetFileNameWithoutExtension(row[app])))
                        previousGamePid = processId;
                }
            }
            await process.WaitForExitAsync(token);
            throw new InvalidOperationException($"PresentMon exited with code {process.ExitCode}");
        }
        finally
        {
            if (!process.HasExited) process.Kill(entireProcessTree: true);
        }
    }

    internal static string[] ParseCsv(string row)
    {
        // The PresentMon header and identity fields normally contain no quotes. Handle quoted names as well.
        if (!row.Contains('"')) return row.TrimStart('\uFEFF').Split(',');
        var fields = new List<string>();
        var field = new System.Text.StringBuilder();
        bool quoted = false;
        for (int i = 0; i < row.Length; i++)
        {
            char c = row[i];
            if (c == '"')
            {
                if (quoted && i + 1 < row.Length && row[i + 1] == '"') { field.Append('"'); i++; }
                else quoted = !quoted;
            }
            else if (c == ',' && !quoted) { fields.Add(field.ToString()); field.Clear(); }
            else field.Append(c);
        }
        fields.Add(field.ToString());
        return fields.ToArray();
    }
}
