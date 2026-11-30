record FrameProcess(int Pid, long Started, string Image);

sealed class FrameSelection
{
    static readonly TimeSpan IdleLimit = TimeSpan.FromSeconds(2);
    static readonly TimeSpan DeliveryLimit = TimeSpan.FromSeconds(4);
    static readonly TimeSpan CurrentWindow = TimeSpan.FromSeconds(1);
    static readonly TimeSpan HistoryWindow = TimeSpan.FromSeconds(60);
    Target? foreground;
    Target? active;
    DateTimeOffset foregroundSince;
    public FrameProcess? ActiveProcess => active?.Process;

    public void SetForeground(FrameProcess? process, DateTimeOffset now)
    {
        if (foreground?.Process == process) return;
        if (process?.Pid == active?.Process.Pid && process is not null && active!.Process != process)
            active = null;
        foreground = process is null ? null : active?.Process == process ? active : new(process);
        foregroundSince = now;
    }

    public void Add(int pid, string image, string swap, DateTimeOffset at, double milliseconds)
    {
        var target = Matches(foreground) ? foreground : Matches(active) ? active : null;
        if (target is null) return;
        target.Add(swap, at, milliseconds);

        bool Matches(Target? candidate) => candidate is not null && pid == candidate.Process.Pid
            && at.UtcTicks >= candidate.Process.Started
            && string.Equals(image, candidate.Process.Image, StringComparison.OrdinalIgnoreCase);
    }

    public (FrameProcess Process, Sample[] Frames)? Read(DateTimeOffset now)
    {
        var current = active?.Select(now);
        var candidate = foreground == active ? current : foreground?.Select(now);
        if (candidate is not null && (current is null || now - foregroundSince >= CurrentWindow))
        {
            active = foreground;
            current = candidate;
        }
        if (current is not null && active is not null)
            return (active.Process, current);
        active = null;
        return null;
    }

    public void Clear() => active = foreground = null;

    public void Forget(FrameProcess process)
    {
        if (active?.Process == process) active = null;
        if (foreground?.Process == process) foreground = null;
    }

    sealed class Target(FrameProcess process)
    {
        readonly Dictionary<string, Chain> chains = new(StringComparer.Ordinal);
        string? selected;
        string? challenger;
        DateTimeOffset challengerSince;
        DateTimeOffset selectedSince;
        public FrameProcess Process { get; } = process;

        public void Add(string swap, DateTimeOffset at, double milliseconds)
        {
            if (!chains.TryGetValue(swap, out var chain))
            {
                if (chains.Count >= 32)
                {
                    foreach (string expired in chains.Where(pair => at - pair.Value.LastAt > DeliveryLimit)
                        .Select(pair => pair.Key).ToArray())
                        chains.Remove(expired);
                    if (chains.Count >= 32) return;
                }
                chains.Add(swap, chain = new());
            }
            if (at < chain.LastAt) return;
            if (milliseconds >= IdleLimit.TotalMilliseconds || at - chain.LastAt >= IdleLimit)
            {
                chain.Frames.Clear();
                if (selected == swap) selected = null;
                if (milliseconds >= IdleLimit.TotalMilliseconds) return;
            }
            chain.LastAt = at;
            chain.Frames.Enqueue(new(at, milliseconds));
            while (chain.Frames.TryPeek(out var point) && (at - point.At > HistoryWindow || chain.Frames.Count > 60_000))
                chain.Frames.Dequeue();
        }

        public Sample[]? Select(DateTimeOffset now)
        {
            bool currentIsLive = selected is not null && chains.TryGetValue(selected, out var currentChain)
                && currentChain.Frames.Count > 0 && now - currentChain.LastAt < DeliveryLimit
                && !chains.Values.Any(chain => chain.LastAt - currentChain.LastAt >= IdleLimit);
            if (!currentIsLive) selected = null;
            // A game may keep a low-cadence launcher/UI chain alive while moving
            // rendering to another chain. Require a sustained cadence advantage
            // before switching, then begin a fresh chart/statistics interval.
            if (selected is not null) {
                int Count(Chain chain) => chain.Frames.Count(frame => now - frame.At <= CurrentWindow);
                int currentCount = Count(chains[selected]);
                var faster = chains.Where(pair => pair.Key != selected && now - pair.Value.LastAt < CurrentWindow)
                    .Select(pair => (pair.Key, Count: Count(pair.Value)))
                    .Where(pair => pair.Count >= 2 && pair.Count > currentCount * 1.25)
                    .OrderByDescending(pair => pair.Count).ThenBy(pair => pair.Key, StringComparer.Ordinal).FirstOrDefault();
                if (faster.Key is null) challenger = null;
                else if (challenger != faster.Key) { challenger = faster.Key; challengerSince = now; }
                else if (now - challengerSince >= CurrentWindow) {
                    selected = challenger; selectedSince = now; challenger = null;
                }
            }
            if (selected is null)
            {
                challenger = null;
                var newest = chains.Values.Select(chain => chain.LastAt).DefaultIfEmpty().Max();
                var winner = chains.Where(pair => now - pair.Value.LastAt < DeliveryLimit && newest - pair.Value.LastAt < IdleLimit)
                    .Select(pair => (pair.Key, Count: pair.Value.Frames.Count(frame => pair.Value.LastAt - frame.At <= CurrentWindow)))
                    .Where(pair => pair.Count >= 2)
                    .OrderByDescending(pair => pair.Count)
                    .ThenBy(pair => pair.Key, StringComparer.Ordinal)
                    .FirstOrDefault();
                if (winner.Key is null) return null;
                selected = winner.Key;
                selectedSince = chains[selected].LastAt - CurrentWindow;
            }
            return chains[selected].Frames.Where(frame => frame.At >= selectedSince && now - frame.At <= HistoryWindow).ToArray();
        }
    }

    sealed class Chain
    {
        public DateTimeOffset LastAt { get; set; }
        public Queue<Sample> Frames { get; } = new();
    }
}
