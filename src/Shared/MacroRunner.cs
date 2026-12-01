sealed class MacroRunner
{
    readonly object gate = new();
    MacroRun? current;
    CancellationTokenSource? cancellation;
    public MacroRun? Current { get { lock (gate) return current; } }
    public bool Running => Current?.Status is "running" or "cancelling";
    public bool Start(SystemButton button, string? profile, Func<MacroStep, CancellationToken, Task<DesktopReply>> execute, Func<bool> stillConfigured)
    {
        CancellationTokenSource cancel;
        string id;
        lock (gate) {
            if (current?.Status is "running" or "cancelling") return false;
            cancel = new(TimeSpan.FromSeconds(90)); cancellation = cancel; id = Guid.NewGuid().ToString("N");
            current = new(id, button.Id, profile, "running", 0, button.Steps!.Length, null, DateTimeOffset.UtcNow);
        }
        _ = Task.Run(async () => {
            bool unverified = false;
            var deadline = DateTimeOffset.UtcNow.AddSeconds(90);
            try {
                for (int i = 0; i < button.Steps!.Length; i++) {
                    cancel.Token.ThrowIfCancellationRequested();
                    if (DateTimeOffset.UtcNow >= deadline) throw new OperationCanceledException();
                    if (!stillConfigured()) { Update(id, "failed", i, "configuration_changed"); return; }
                    Update(id, "running", i + 1, null);
                    var step = button.Steps[i];
                    if (step.Kind == "delay") { await Task.Delay(step.Value!.Value, cancel.Token); continue; }
                    var reply = await execute(step, cancel.Token);
                    if (reply.Status == "failure") { Update(id, "failed", i + 1, reply.Reason ?? "step_failed"); return; }
                    if (reply.Status != "success") {
                        unverified = true;
                        if (!step.ContinueOnUnknown) { Update(id, "unknown", i + 1, reply.Reason ?? "step_result_unverified"); return; }
                    }
                }
                cancel.Token.ThrowIfCancellationRequested();
                if (DateTimeOffset.UtcNow >= deadline) throw new OperationCanceledException();
                Update(id, unverified ? "unknown" : "completed", button.Steps.Length, unverified ? "one_or_more_results_unverified" : null);
            } catch (OperationCanceledException) { Update(id, "cancelled", Current?.Step ?? 0, "cancelled_or_time_limit"); }
            catch { Update(id, "failed", Current?.Step ?? 0, "macro_execution_failed"); }
            finally { lock (gate) { if (current?.Id == id) cancellation = null; } cancel.Dispose(); }
        });
        return true;
    }
    public bool Cancel(string id)
    {
        lock (gate) {
            if (current?.Id != id || current.Status is not ("running" or "cancelling") || cancellation is null) return false;
            current = current with { Status = "cancelling", UpdatedAt = DateTimeOffset.UtcNow };
            cancellation.Cancel(); return true;
        }
    }
    void Update(string id, string status, int step, string? reason)
    {
        lock (gate) if (current?.Id == id) current = current with { Status = status, Step = step, Reason = reason, UpdatedAt = DateTimeOffset.UtcNow };
    }
}
