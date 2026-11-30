using Microsoft.Extensions.Logging;

sealed class DiagnosticLog : ILoggerProvider
{
    readonly object gate = new();
    readonly string path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Heimdall", "logs", "host.log");
    public ILogger CreateLogger(string categoryName) => new Sink(this, categoryName);
    public void Dispose() { }
    void Write(string category, LogLevel level, string message, Exception? error)
    {
        lock (gate)
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                if (File.Exists(path) && new FileInfo(path).Length >= 2_000_000)
                {
                    for (int i = 2; i >= 1; i--)
                        if (File.Exists(path + "." + i)) File.Move(path + "." + i, path + "." + (i + 1), true);
                    File.Move(path, path + ".1", true);
                }
                string detail = error is null ? message : message + Environment.NewLine + error;
                if (detail.Length > 16_000) detail = detail[..16_000];
                File.AppendAllText(path, $"{DateTimeOffset.Now:O} [{level}] {category}: {detail}{Environment.NewLine}");
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        }
    }
    sealed class Sink(DiagnosticLog owner, string category) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel level) => level >= LogLevel.Warning ||
            (level >= LogLevel.Information && !category.StartsWith("Microsoft.", StringComparison.Ordinal));
        public void Log<TState>(LogLevel level, EventId id, TState state, Exception? error, Func<TState, Exception?, string> formatter)
        { if (IsEnabled(level)) owner.Write(category, level, formatter(state, error), error); }
    }
}
