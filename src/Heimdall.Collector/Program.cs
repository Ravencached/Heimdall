using System.Text.Json;
using System.Globalization;
using System.Text;
using LibreHardwareMonitor.Hardware;

string? outputDirectory = null;
for (int i = 0; i < args.Length; i++)
    if (args[i] == "--output-directory" && i + 1 < args.Length) outputDirectory = args[++i];
// No arguments retains the existing YggWidgets deployment contract.
var folder = outputDirectory ?? Path.Combine(
    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
    "YggWidgets");
Directory.CreateDirectory(folder);
var output = Path.Combine(folder, "telemetry.txt");
var structured = Path.Combine(folder, "heimdall-sensors.json");
var jsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web);
using var instance = new Mutex(true, "Global\\Heimdall.HardwarePoller", out var firstInstance);
if (!firstInstance) return;
using var legacyInstance = new Mutex(true, "Local\\YggWidgets.Telemetry", out var noLegacyPoller);
if (!noLegacyPoller) return;
var once = args.Contains("--once");

using var cancellation = new CancellationTokenSource();
Console.CancelKeyPress += (_, e) =>
{
    e.Cancel = true;
    cancellation.Cancel();
};

var computer = new Computer
{
    IsCpuEnabled = true,
    IsGpuEnabled = true
};

try
{
    computer.Open();
    Console.WriteLine($"Writing: {output}");
    Console.WriteLine("Press Ctrl+C to stop.");

    while (!cancellation.IsCancellationRequested)
    {
        try
        {
            var sensors = new List<ISensor>();

            foreach (var hardware in computer.Hardware)
                Collect(hardware, sensors);

            string Read(HardwareType[] types, SensorType type, params string[] names)
            {
                var candidates = sensors.Where(s => types.Contains(s.Hardware.HardwareType)
                    && s.SensorType == type && s.Value.HasValue && float.IsFinite(s.Value.Value)
                    && (type != SensorType.Temperature || s.Value.Value > 0)).ToList();
                foreach (var name in names)
                {
                    var sensor = candidates.FirstOrDefault(s => s.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
                    if (sensor != null) return sensor.Value!.Value.ToString("0.0", CultureInfo.InvariantCulture);
                }
                return "N/A";
            }

            var gpuTypes = new[] { HardwareType.GpuAmd, HardwareType.GpuNvidia, HardwareType.GpuIntel };
            var line = string.Join("|",
                DateTimeOffset.UtcNow.ToUnixTimeSeconds(),
                Read(new[] { HardwareType.Cpu }, SensorType.Temperature, "Core (Tctl/Tdie)", "CPU Package", "Core (Tdie)", "Core Average", "Core Max"),
                Read(gpuTypes, SensorType.Load, "GPU Core", "D3D 3D"),
                Read(gpuTypes, SensorType.Temperature, "GPU Core"));

            var temporary = output + ".tmp";
            File.WriteAllText(temporary, line, new UTF8Encoding(false));
            File.Move(temporary, output, overwrite: true);
            var feed = new
            {
                CollectedAt = DateTimeOffset.UtcNow,
                Sensors = sensors.Select(sensor => new
                {
                    Id = sensor.Identifier.ToString(),
                    DeviceId = sensor.Hardware.Identifier.ToString(),
                    Device = sensor.Hardware.Name,
                    HardwareType = sensor.Hardware.HardwareType.ToString(),
                    Type = sensor.SensorType.ToString(),
                    sensor.Name,
                    Value = sensor.Value is float value && float.IsFinite(value) ? (float?)value : null
                })
            };
            var feedTemporary = structured + ".tmp";
            File.WriteAllText(feedTemporary, JsonSerializer.Serialize(feed, jsonOptions), new UTF8Encoding(false));
            File.Move(feedTemporary, structured, overwrite: true);
            if (once || !File.Exists(Path.Combine(folder, "sensors.txt")))
                File.WriteAllLines(Path.Combine(folder, "sensors.txt"), sensors.Select(s =>
                    $"{s.Identifier} | {s.Hardware.Name} | {s.SensorType} | {s.Name} | {s.Value}"));
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine(
                $"{DateTimeOffset.Now:O}: {ex.Message}");
            var log = Path.Combine(folder, "telemetry.log");
            if (File.Exists(log) && new FileInfo(log).Length > 1_000_000) File.Move(log, log + ".old", true);
            File.AppendAllText(log, $"{DateTimeOffset.Now:O}: {ex}\n");
        }

        if (once) break;
        await Task.Delay(2000, cancellation.Token);
    }
}
catch (OperationCanceledException)
{
}
finally
{
    computer.Close();
}

static void Collect(
    IHardware hardware, List<ISensor> sensors)
{
    hardware.Update();

    foreach (var sensor in hardware.Sensors)
        sensors.Add(sensor);

    foreach (var child in hardware.SubHardware)
        Collect(child, sensors);
}
