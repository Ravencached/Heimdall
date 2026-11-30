record Sample(DateTimeOffset At, double Value);

static class FrameStatistics
{
    public static double? Rate(Sample[] frames) => frames.Length == 0 ? null : 1000d / frames.Average(p => p.Value);

    public static double? CurrentRate(Sample[] frames) => frames.Length == 0
        ? null : Rate(frames.Where(frame => frames[^1].At - frame.At <= TimeSpan.FromSeconds(1)).ToArray());

    public static double? Low(double[] descending, int divisor) => descending.Length < divisor
        ? null : 1000d / descending.Take((descending.Length + divisor - 1) / divisor).Average();
}
