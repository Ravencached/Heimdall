using System.Text.Json;
void Require(bool condition, string text) { if (!condition) throw new Exception(text); }
async Task<MacroRun> Finished(MacroRunner runner) {
    var stop = DateTime.UtcNow.AddSeconds(4);
    while (runner.Running && DateTime.UtcNow < stop) await Task.Delay(10);
    Require(!runner.Running, "Macro did not finish"); return runner.Current!;
}
var app = new MacroStep("application", Executable: Path.Combine(Environment.SystemDirectory, "notepad.exe"), Arguments: ["literal argument"]);
var macro = new SystemButton("test", "Test", "keyboard", "macro", Steps: [new("delay", Value: 50), app]);
ButtonCatalog.Validate([macro]);
foreach (var bad in new[] {
    macro with { Steps = [] }, macro with { Steps = [new("macro")] }, macro with { Steps = [new("builtin", "clock")] },
    macro with { Steps = [new("delay", Value: 0)] }, macro with { Steps = [new("delay", Value: 10001)] },
    macro with { Steps = Enumerable.Repeat(new MacroStep("delay", Value: 10000), 4).ToArray() },
    macro with { Steps = [app with { ContinueOnUnknown = true }] }, macro with { Steps = [new("builtin", "volume-set", Value: 101)] },
    macro with { Steps = [app with { Executable = @"\\server\app.exe" }] }, macro with { Color = "url(evil)" }
}) {
    bool rejected = false;try { ButtonCatalog.Validate([bad]); }catch(ArgumentException) { rejected = true; }
    Require(rejected, "Invalid macro accepted");
}
var folder = Path.Combine(Path.GetTempPath(), "Heimdall-Macros-" + Guid.NewGuid().ToString("N"));Directory.CreateDirectory(folder);
var file = Path.Combine(folder, "buttons.json");
var twelve = Enumerable.Range(0,12).Select(i => macro with { Id = "button-" + i, Quick = i < 4 }).ToArray();
var doc = new ButtonDocument(2,"gaming",[new("gaming","Gaming",twelve),new("work","Work",[macro])]);
File.WriteAllText(file,JsonSerializer.Serialize(doc));var loaded=ButtonCatalog.Load(file);
Require(loaded.Error is null && loaded.Buttons.Length==12 && loaded.Find("work","test") is not null && loaded.Find("missing","test") is null,"Profile selection invalid");
var metadata=JsonSerializer.Serialize(loaded.PublicProfiles);Require(!metadata.Contains("notepad.exe")&&!metadata.Contains("literal argument")&&!metadata.Contains("steps",StringComparison.OrdinalIgnoreCase),"Metadata leaked macro instructions");
File.WriteAllText(file,JsonSerializer.Serialize(doc with { Profiles=[new("gaming","Gaming",twelve.Select(b=>b with {Quick=true}).ToArray())] }));Require(ButtonCatalog.Load(file).Error is not null,"More than four quick actions accepted");
var runner=new MacroRunner();int calls=0;
Task<DesktopReply> Success(MacroStep step,CancellationToken token){Interlocked.Increment(ref calls);return Task.FromResult(new DesktopReply("success",null,null));}
Require(runner.Start(macro,"gaming",Success,()=>true),"Could not start");Require(!runner.Start(macro,"work",Success,()=>true),"Duplicate run accepted");Require((await Finished(runner)).Status=="completed"&&calls==1,"Sequence failed");
var two=macro with {Steps=[app,app]};calls=0;runner.Start(two,null,(s,t)=>{calls++;return Task.FromResult(new DesktopReply("failure","test_failure",null));},()=>true);Require((await Finished(runner)).Status=="failed"&&calls==1,"Failure did not stop sequence");
calls=0;runner.Start(two,null,(s,t)=>{calls++;return Task.FromResult(new DesktopReply("unknown","unverified",null));},()=>true);Require((await Finished(runner)).Status=="unknown"&&calls==1,"Unknown did not stop sequence");
calls=0;var shortcut=new MacroStep("shortcut",Shortcut:"F13",ContinueOnUnknown:true);runner.Start(macro with {Steps=[shortcut,app]},null,(s,t)=>{calls++;return Task.FromResult(new DesktopReply(s.Kind=="shortcut"?"unknown":"success",null,null));},()=>true);Require((await Finished(runner)).Status=="unknown"&&calls==2,"Opted-in unknown continuation lost honest result");
calls=0;runner.Start(macro with {Steps=[new("delay",Value:1000),app]},null,Success,()=>true);var run=runner.Current!;Require(!runner.Cancel(new string('0',32)),"Wrong run cancelled");Require(runner.Cancel(run.Id),"Cancel rejected");Require((await Finished(runner)).Status=="cancelled"&&calls==0,"Cancellation executed a later step");
calls=0;runner.Start(two,null,Success,()=>false);Require((await Finished(runner)).Reason=="configuration_changed"&&calls==0,"Removed configuration still executed");
Console.WriteLine("Macro policy/profiles/redaction, sequencing, duplicate prevention, failure/unknown handling, cancellation and configuration removal passed.");
