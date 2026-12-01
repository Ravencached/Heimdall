# Contributing

Bug reports and feature requests: **[Dev@ravencache.dev](mailto:Dev@ravencache.dev)**.

This is an early public beta. Reproducible install reports on another Windows 11
machine are especially useful. Include hardware/client versions, provider status,
expected behavior and steps. Do not attach credentials or runtime directories.

For code changes, use Windows x64, PowerShell 7.5+, .NET 10 SDK and Node 22.
Keep new controls locally configured and standard privilege. Tablets send action
IDs; executable paths and shortcut definitions must stay on the workstation.
Do not add another hardware poller or turn unsupported metrics into zero.

```powershell
npm.cmd --prefix src/Heimdall.Web ci
npm.cmd --prefix src/Heimdall.Web run build
dotnet build src/Heimdall.Host -c Release
dotnet build src/Heimdall.Session -c Release
dotnet run --project tests/Heimdall.FrameChecks
dotnet run --project tests/Heimdall.ButtonChecks
pwsh -File tests/Test-ScriptSyntax.ps1
```

CI also checks browser preferences, clock, responsive layouts, custom button
dispatch and the protocol splash against an isolated preview. Run tests without
changing your real Windows controls or pairing state. Release diagnostics and
source exports must not contain keys, sessions or private media.

Use small changes with a clear problem, resulting behavior and relevant tests.
Update setup/support docs when user-facing behavior changes. Review dependency
notices when introducing libraries. Original contributions use the project's MIT
license; third-party code/artwork needs explicit compatible redistribution terms.
