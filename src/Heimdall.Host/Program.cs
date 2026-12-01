using System.Text.Json;
using Microsoft.AspNetCore.RateLimiting;
using System.Security.Cryptography;
using System.Security.Principal;
using QRCoder;

if (args.Length == 3 && args[0] == "--render-link-qr") {
    try {
        string payload = File.ReadAllText(args[1]);
        if (payload.Length > 512 || !Uri.TryCreate(payload, UriKind.Absolute, out var link) || link.Scheme != "https"
            || link.UserInfo.Length != 0 || link.AbsolutePath != "/" || link.Query.Length != 0 || !link.Fragment.StartsWith("#heimdall=1&code="))
            throw new InvalidOperationException();
        using var data = QRCodeGenerator.GenerateQrCode(payload, QRCodeGenerator.ECCLevel.Q);
        using var png = new PngByteQRCode(data);
        File.WriteAllBytes(args[2], png.GetGraphic(8));
    } catch { Console.Error.WriteLine("Could not render a valid Heimdall linking QR."); Environment.ExitCode = 1; }
    return;
}

if (args.Length == 2 && args[0] == "--validate-buttons") {
    var result = File.Exists(args[1]) ? ButtonCatalog.Load(args[1]) : new ButtonCatalog([], "file_missing");
    if (result.Error is not null) { Console.Error.WriteLine(result.Error); Environment.ExitCode = 1; }
    return;
}
var builder = WebApplication.CreateBuilder(args);
if (builder.Configuration["HeimdallConfig"] is { } configFile)
    builder.Configuration.AddJsonFile(configFile, optional: false, reloadOnChange: false);
string originKey = Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(builder.Configuration["Hud:Origin"] ?? "http://127.0.0.1:5177")))[..16];
using var instance = new Mutex(false, @"Global\Heimdall.Host." + WindowsIdentity.GetCurrent().User!.Value + "." + originKey);
bool ownsInstance;
try { ownsInstance = instance.WaitOne(0); }
catch (AbandonedMutexException) { ownsInstance = true; }
if (!ownsInstance) return;
builder.Logging.AddProvider(new DiagnosticLog());
builder.WebHost.UseKestrel(options =>
{
    options.AddServerHeader = false;
    options.Limits.MaxRequestBodySize = 8192;
});
builder.Services.AddSingleton<Telemetry>();
builder.Services.AddHostedService(s => s.GetRequiredService<Telemetry>());
builder.Services.AddSingleton<Desktop>();
builder.Services.AddHostedService(s => s.GetRequiredService<Desktop>());
builder.Services.AddSingleton<GameCapture>();
builder.Services.AddHostedService(s => s.GetRequiredService<GameCapture>());
builder.Services.AddSingleton<Access>();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = 429;
    options.AddFixedWindowLimiter("pair", o => { o.PermitLimit = 8; o.Window = TimeSpan.FromMinutes(1); });
    options.AddFixedWindowLimiter("actions", o => { o.PermitLimit = 12; o.Window = TimeSpan.FromSeconds(10); });
});
var app = builder.Build();
var access = app.Services.GetRequiredService<Access>();
string buttonsFile = builder.Configuration["Desktop:ButtonsFile"] ?? Path.Combine(builder.Configuration["Hud:StateDirectory"]
    ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Heimdall"), "buttons.json");
app.Urls.Clear();
app.Urls.Add(access.Origin);
app.Use(async (ctx, next) =>
{
    ctx.Response.Headers.XContentTypeOptions = "nosniff";
    ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
    ctx.Response.Headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
    if (!access.IsHost(ctx)) { ctx.Response.StatusCode = 421; return; }
    if (ctx.Request.Path.StartsWithSegments("/api") || ctx.Request.Path == "/health")
    {
        ctx.Response.Headers.CacheControl = "no-store";
        if (HttpMethods.IsPost(ctx.Request.Method) && !access.IsOrigin(ctx))
        { ctx.Response.StatusCode = 403; return; }
    }
    await next();
});
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseRateLimiter();
var api = app.MapGroup("/api/v1");
api.MapPost("/pair", (PairRequest request, HttpContext context) => access.Pair(request.Code, request.RequestedControl, context))
    .RequireRateLimiting("pair");
api.MapGet("/session", (HttpContext context) => access.Read(context));
api.MapPost("/session/revoke", (HttpContext context) => access.Revoke(context));
var read = api.MapGroup("").AddEndpointFilter(async (context, next) =>
    access.CanRead(context.HttpContext) ? await next(context) : Results.Unauthorized());
app.MapGet("/health", (Telemetry telemetry) =>
    DateTimeOffset.UtcNow - telemetry.Latest.CollectedAt <= TimeSpan.FromSeconds(15)
        ? Results.Ok(new { status = "ok" }) : Results.StatusCode(503));
read.MapGet("/capabilities", (Telemetry t, GameCapture game, Desktop desktop, HttpContext ctx) => new
{
    title = builder.Configuration["Hud:Title"] ?? "HEIMDALL // COMMAND HUD",
    node = builder.Configuration["Hud:Node"] ?? Environment.MachineName,
    version = System.Reflection.CustomAttributeExtensions.GetCustomAttribute<System.Reflection.AssemblyInformationalVersionAttribute>(typeof(Telemetry).Assembly)?.InformationalVersion,
    sampler = t.Latest.CollectedAt,
    game = game.Current.Status,
    desktop = desktop.Current.Status,
    control = access.CanControl(ctx),
    buttons = ButtonCatalog.Load(buttonsFile).Public,
    profiles = ButtonCatalog.Load(buttonsFile).PublicProfiles,
    defaultProfile = ButtonCatalog.Load(buttonsFile).DefaultProfile
});
read.MapGet("/buttons", () => { var catalog = ButtonCatalog.Load(buttonsFile); return new { buttons = catalog.Public, profiles = catalog.PublicProfiles, defaultProfile = catalog.DefaultProfile, error = catalog.Error }; });
read.MapGet("/sensors", (Telemetry t) => new { inventory = t.Inventory, mappings = t.Latest.Metrics });
read.MapGet("/telemetry", (Telemetry t) => t.Latest);
read.MapGet("/game", (GameCapture g) => g.Current);
read.MapGet("/media", (Desktop d) => d.Current);
read.MapGet("/displays", (Desktop d) => new { d.Current.Status, d.Current.Displays });
read.MapGet("/diagnostics", (Telemetry t, GameCapture g, Desktop d) => new {
    at = DateTimeOffset.UtcNow, processId = Environment.ProcessId,
    sessionId = System.Diagnostics.Process.GetCurrentProcess().SessionId,
    telemetryAt = t.Latest.CollectedAt, capture = g.Current, desktop = d.Current
});
read.MapGet("/telemetry/stream", async (HttpContext ctx, Telemetry t, GameCapture g, Desktop d) =>
{
    var cancel = ctx.RequestAborted;
    ctx.Response.ContentType = "text/event-stream";
    var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
    using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
    do
    {
        if (!access.CanRead(ctx)) break;
        var catalog = ButtonCatalog.Load(buttonsFile);
        string data = JsonSerializer.Serialize(new { sentAt = DateTimeOffset.UtcNow, telemetry = t.Latest, game = g.Current, desktop = d.Current, buttons = catalog.Public, profiles = catalog.PublicProfiles, defaultProfile = catalog.DefaultProfile, buttonsError = catalog.Error }, json);
        await ctx.Response.WriteAsync($"data: {data}\n\n", cancel);
        await ctx.Response.Body.FlushAsync(cancel);
    } while (await timer.WaitForNextTickAsync(cancel));
});
api.MapPost("/actions/{category}", async (string category, ActionRequest payload, Desktop desktop, HttpContext context) =>
{
    if (!access.CanControl(context) || !access.HasCsrf(context)) return Results.StatusCode(403);
    if (category == "button") {
        var configured = ButtonCatalog.Load(buttonsFile).Find(payload.Profile, payload.Action);
        if (configured is null || configured.Builtin == "clock") return Results.BadRequest(new { status = "failure", reason = "invalid_button" });
        if ((payload.Profile is not null || configured.Kind == "macro" || configured.Builtin is "hdr-on" or "hdr-off" or "volume-set") && desktop.Current.ButtonProtocol < 2)
            return Results.Conflict(new { status = "failure", reason = "desktop_helper_update_required" });
    } else if (category == "macro") {
        if (payload.Action is null || !System.Text.RegularExpressions.Regex.IsMatch(payload.Action, "^[a-f0-9]{32}$")) return Results.BadRequest();
    } else if (!Desktop.IsAllowed(category, payload.Action)) return Results.BadRequest(new { status = "failure", reason = "invalid_action" });
    return Results.Ok(await desktop.Command(category, payload.Action!, context.RequestAborted, payload.Profile));
}).RequireRateLimiting("actions");
app.Run();

record PairRequest(string? Code, bool? RequestedControl = null);
record ActionRequest(string? Action, string? Profile = null);
