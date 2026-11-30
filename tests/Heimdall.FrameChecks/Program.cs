var measured = Enumerable.Repeat(10d, 999).Append(50d).ToArray();
var samples = measured.Select((time, i) => new Sample(DateTimeOffset.UnixEpoch.AddMilliseconds(i * 10), time)).ToArray();
var ranked = measured.OrderDescending().ToArray();

Expect(FrameStatistics.Rate(samples), 1000d / 10.04);
Expect(FrameStatistics.Rate([]), null);
Expect(FrameStatistics.CurrentRate([]), null);
var lateBatch = new[] { new Sample(DateTimeOffset.UnixEpoch, 40),
    new Sample(DateTimeOffset.UnixEpoch.AddSeconds(2), 10), new Sample(DateTimeOffset.UnixEpoch.AddMilliseconds(2010), 10) };
Expect(FrameStatistics.CurrentRate(lateBatch), 100);
Expect(FrameStatistics.Low(ranked, 100), 1000d / 14);
Expect(FrameStatistics.Low(ranked, 1000), 20);
Expect(FrameStatistics.Low(ranked[..99], 100), null);
Expect(FrameStatistics.Low(ranked[..999], 1000), null);
Console.WriteLine("Present interval averages and percentile lows passed.");

var capture = new FrameSelection();
var start = DateTimeOffset.UnixEpoch.AddHours(1);
var first = new FrameProcess(10, start.UtcTicks, "FirstGame");
var second = new FrameProcess(20, start.UtcTicks, "SecondGame");
capture.SetForeground(first, start);
AddFrames(first, "main", 100, 130);
Require(capture.Read(start.AddMilliseconds(150))?.Process == first, "Acquired the first game");

capture.SetForeground(null, start.AddMilliseconds(250));
AddFrames(first, "main", 350, 380);
var background = capture.Read(start.AddMilliseconds(410));
Require(background?.Process == first && background?.Frames.Length == 4, "Retained live presents and history after loss of focus");

capture.SetForeground(second, start.AddMilliseconds(500));
AddFrames(second, "main", 600, 630);
Require(capture.Read(start.AddMilliseconds(650))?.Process == first, "Ignored a short foreground change");
AddFrames(second, "main", 1550, 1580);
Require(capture.Read(start.AddMilliseconds(1600))?.Process == second, "Switched to sustained foreground capture");

AddFrames(second, "replacement", 3650, 3670);
Require(capture.Read(start.AddMilliseconds(3750))?.Frames.Length == 2, "A replacement swap chain has isolated history");
capture.Forget(second);
Require(capture.Read(start.AddMilliseconds(5500)) is null, "Closed games are cleared immediately");

capture.SetForeground(first, start.AddMilliseconds(5600));
AddFrames(first, "main", 5700, 5730);
Require(capture.Read(start.AddMilliseconds(5750))?.Process == first, "Reacquired a presenting game");
var recycled = new FrameProcess(first.Pid, start.AddMilliseconds(5800).UtcTicks, first.Image);
capture.SetForeground(recycled, start.AddMilliseconds(5800));
AddFrames(first, "main", 5780, 5790);
Require(capture.Read(start.AddMilliseconds(5810)) is null, "Rejected frames from a reused process ID's earlier lifetime");
AddFrames(recycled, "main", 5830, 5860);
Require(capture.Read(start.AddMilliseconds(5880))?.Process == recycled, "Acquired new frames after PID reuse");
var lateCapture = new FrameSelection();
lateCapture.SetForeground(first, start);
lateCapture.Add(first.Pid, first.Image, "main", start.AddMilliseconds(100), 10);
lateCapture.Add(first.Pid, first.Image, "main", start.AddMilliseconds(110), 10);
var delayed = lateCapture.Read(start.AddMilliseconds(1350));
Require(delayed?.Frames.Length == 2 && FrameStatistics.CurrentRate(delayed.Value.Frames) == 100, "Acquired and reported a recent delayed batch");
Require(lateCapture.Read(start.AddMilliseconds(3000))?.Frames.Length == 2, "Tolerated a delayed provider batch beyond two seconds");
Require(lateCapture.Read(start.AddMilliseconds(4200)) is null, "Delayed data still expires");
Console.WriteLine("Foreground changes, swap-chain replacement, frame expiry, and PID reuse passed.");
var cadence = new FrameSelection();
cadence.SetForeground(first, start);
for (int t = 0; t <= 2500; t += 10) {
    if (t % 100 == 0) cadence.Add(first.Pid, first.Image, "slow", start.AddMilliseconds(t), 100);
    if (t >= 200) cadence.Add(first.Pid, first.Image, "fast", start.AddMilliseconds(t), 10);
    if (t % 100 == 0) cadence.Read(start.AddMilliseconds(t));
}
var switched = cadence.Read(start.AddMilliseconds(2500));
Require(switched is not null && switched.Value.Frames.All(frame => frame.Value == 10), "Selected sustained highest-cadence swap chain");
Require(switched!.Value.Frames[0].At > start.AddMilliseconds(1000), "Reset statistics on live swap-chain change");
Console.WriteLine("Sustained swap-chain cadence changes reset statistics without dropping capture.");

void AddFrames(FrameProcess target, string swap, int firstAt, int lastAt)
{
    capture.Add(target.Pid, target.Image, swap, start.AddMilliseconds(firstAt), 16);
    capture.Add(target.Pid, target.Image, swap, start.AddMilliseconds(lastAt), 16);
}

static void Require(bool condition, string scenario)
{
    if (!condition) throw new InvalidOperationException(scenario);
}

static void Expect(double? actual, double? expected)
{
    if (actual is null && expected is null) return;
    if (actual is null || expected is null || Math.Abs(actual.Value - expected.Value) > 0.00000001)
        throw new InvalidOperationException($"Expected {expected}, got {actual}");
}
