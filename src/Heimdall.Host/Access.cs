using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

sealed class Access
{
    const string Cookie = "__Host-heimdall";
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    readonly object gate = new();
    readonly string folder;
    readonly bool loopbackPreview;
    readonly Uri origin;
    readonly Dictionary<string, Device> devices;
    public string Origin => origin.GetLeftPart(UriPartial.Authority);

    public Access(IConfiguration config)
    {
        origin = new Uri(config["Hud:Origin"] ?? "http://127.0.0.1:5177");
        bool local = IPAddress.TryParse(origin.Host, out var ip) && IPAddress.IsLoopback(ip);
        loopbackPreview = local && origin.Scheme == "http" && config.GetValue("Hud:LoopbackPreview", false);
        if ((!loopbackPreview && origin.Scheme != "https") || origin.AbsolutePath != "/" || origin.UserInfo.Length != 0
            || origin.Query.Length != 0 || origin.Fragment.Length != 0)
            throw new InvalidOperationException("Hud:Origin must be a canonical HTTPS origin, or explicit loopback preview.");
        folder = config["Hud:StateDirectory"] ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Heimdall");
        Directory.CreateDirectory(folder);
        devices = File.Exists(DeviceFile)
            ? JsonSerializer.Deserialize<Dictionary<string, Device>>(File.ReadAllText(DeviceFile), Json) ?? new()
            : new();
    }
    string DeviceFile => Path.Combine(folder, "devices.json");
    bool LocalPreview(HttpContext ctx) => loopbackPreview && ctx.Connection.RemoteIpAddress is { } ip && IPAddress.IsLoopback(ip);
    public bool IsHost(HttpContext ctx) => string.Equals(ctx.Request.Host.Value, origin.Authority, StringComparison.OrdinalIgnoreCase)
        && ctx.Request.Scheme == origin.Scheme;
    public bool IsOrigin(HttpContext ctx) => ctx.Request.Headers.Origin.Count == 1
        && string.Equals(ctx.Request.Headers.Origin[0], Origin, StringComparison.Ordinal);
    public bool CanRead(HttpContext ctx) => LocalPreview(ctx) || GetDevice(ctx) is not null;
    public bool CanControl(HttpContext ctx) => GetDevice(ctx)?.Control == true;
    public bool HasCsrf(HttpContext ctx) => GetDevice(ctx) is { } device && Matches(device.Csrf, ctx.Request.Headers["X-Heimdall-CSRF"].ToString());

    public IResult Pair(string? code, bool? requestedControl, HttpContext ctx)
    {
        if (!ctx.Request.IsHttps || code?.Length != 10 || !code.All(char.IsAsciiDigit))
            return Results.BadRequest(new { status = "failure", reason = "invalid_pairing" });
        lock (gate)
        {
            string path = Path.Combine(folder, "pairing.json");
            Pairing? pairing;
            try { pairing = JsonSerializer.Deserialize<Pairing>(File.ReadAllText(path), Json); }
            catch (Exception ex) when (ex is IOException or JsonException) { return Results.Unauthorized(); }
            if (pairing is null || pairing.Expires <= DateTimeOffset.UtcNow || !Matches(pairing.Hash, Hash(code)))
                return Results.Unauthorized();

            File.Delete(path);
            foreach (var key in devices.Where(p => p.Value.Expires <= DateTimeOffset.UtcNow).Select(p => p.Key).ToArray())
                devices.Remove(key);
            var token = RandomToken();
            // The PC's grant is an upper bound. A QR requesting read-only can
            // never accidentally create a control session, even if its hint changed.
            var device = new Device(RandomToken(), pairing.Control && requestedControl is not false, DateTimeOffset.UtcNow.AddDays(60));
            devices.Add(Hash(token), device);
            try { Save(); }
            catch { devices.Remove(Hash(token)); throw; }
            ctx.Response.Cookies.Append(Cookie, token, new CookieOptions
            {
                Secure = true, HttpOnly = true, SameSite = SameSiteMode.Strict, Path = "/", Expires = device.Expires
            });
            return Results.Ok(new { device.Control, device.Csrf });
        }
    }

    public IResult Read(HttpContext ctx) => GetDevice(ctx) is { } device
        ? Results.Ok(new { paired = true, device.Control, device.Csrf })
        : Results.Ok(new { paired = LocalPreview(ctx), control = false, csrf = (string?)null });

    public IResult Revoke(HttpContext ctx)
    {
        lock (gate)
        {
            if (!HasCsrf(ctx) || !ctx.Request.Cookies.TryGetValue(Cookie, out var token))
                return Results.StatusCode(403);
            var key = Hash(token);
            var device = devices[key];
            devices.Remove(key);
            try { Save(); }
            catch { devices.Add(key, device); throw; }
            ctx.Response.Cookies.Delete(Cookie, new CookieOptions { Secure = true, Path = "/", SameSite = SameSiteMode.Strict });
            return Results.NoContent();
        }
    }

    Device? GetDevice(HttpContext ctx)
    {
        if (!ctx.Request.IsHttps || !ctx.Request.Cookies.TryGetValue(Cookie, out var token) || token.Length != 64)
            return null;
        lock (gate) return devices.TryGetValue(Hash(token), out var device) && device.Expires > DateTimeOffset.UtcNow ? device : null;
    }
    void Save()
    {
        var temporary = DeviceFile + ".tmp";
        File.WriteAllText(temporary, JsonSerializer.Serialize(devices, Json));
        File.Move(temporary, DeviceFile, overwrite: true);
    }
    static bool Matches(string expected, string supplied) => CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(supplied));
    static string Hash(string input) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(input)));
    static string RandomToken() => Convert.ToHexString(RandomNumberGenerator.GetBytes(32));

    record Device(string Csrf, bool Control, DateTimeOffset Expires);
    record Pairing(string Hash, bool Control, DateTimeOffset Expires);
}
