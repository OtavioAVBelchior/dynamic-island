using System;
using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using DynamicIsland.Models;

namespace DynamicIsland.Services;

public sealed class BridgeServer : IDisposable
{
    private readonly HttpListener _listener = new();
    private readonly CancellationTokenSource _cts = new();
    private readonly ConcurrentDictionary<string, TaskCompletionSource<string>> _waiters = new();

    public int Port { get; private set; }
    public string BaseUrl => $"http://127.0.0.1:{Port}";

    public event Action<StatusPayload>? AgentStatusReceived;
    public event Action<ApprovalRequest>? ApprovalRequested;
    public event Action<string, string>? ApprovalResolvedExternally;
    public event Action? ShowRequested;

    public BridgeServer(int startPort = 47891)
    {
        Port = startPort;
    }

    public void Start()
    {
        for (int attempt = 0; attempt < 10; attempt++)
        {
            try
            {
                _listener.Prefixes.Clear();
                _listener.Prefixes.Add($"http://127.0.0.1:{Port}/");
                _listener.Start();
                break;
            }
            catch
            {
                Port++;
            }
        }

        _ = Task.Run(() => ListenLoopAsync(_cts.Token));
    }

    public void ResolveWaiter(string id, string decision)
    {
        if (_waiters.TryRemove(id, out var tcs))
        {
            tcs.TrySetResult(decision);
        }
    }

    private async Task ListenLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested && _listener.IsListening)
        {
            try
            {
                var ctx = await _listener.GetContextAsync().ConfigureAwait(false);
                _ = Task.Run(() => HandleRequestAsync(ctx), ct);
            }
            catch
            {
                if (ct.IsCancellationRequested) break;
            }
        }
    }

    private async Task HandleRequestAsync(HttpListenerContext ctx)
    {
        var req = ctx.Request;
        var res = ctx.Response;
        res.Headers.Add("Access-Control-Allow-Origin", "*");
        res.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.Headers.Add("Access-Control-Allow-Headers", "Content-Type");

        if (req.HttpMethod == "OPTIONS")
        {
            res.StatusCode = 204;
            res.Close();
            return;
        }

        var path = req.Url?.AbsolutePath ?? "/";

        try
        {
            if (req.HttpMethod == "GET" && (path == "/" || path == "/index.html"))
            {
                await WriteHtmlAsync(res, 200, BuildDashboardHtml());
                return;
            }

            if (req.HttpMethod == "GET" && path == "/api/health")
            {
                await WriteJsonAsync(res, 200, new
                {
                    ok = true,
                    app = "dynamic-island-windows-native",
                    engine = "wpf-net8",
                    port = Port,
                    timestamp = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                });
                return;
            }

            if (req.HttpMethod == "POST" && path == "/api/show")
            {
                ShowRequested?.Invoke();
                await WriteJsonAsync(res, 200, new { ok = true });
                return;
            }

            if (req.HttpMethod == "POST" && path == "/api/agent/status")
            {
                using var reader = new StreamReader(req.InputStream, Encoding.UTF8);
                var body = await reader.ReadToEndAsync();
                var payload = JsonSerializer.Deserialize<StatusPayload>(body) ?? new StatusPayload();
                AgentStatusReceived?.Invoke(payload);
                await WriteJsonAsync(res, 200, new { ok = true });
                return;
            }

            if (req.HttpMethod == "POST" && path == "/api/approval")
            {
                using var reader = new StreamReader(req.InputStream, Encoding.UTF8);
                var body = await reader.ReadToEndAsync();
                var payload = JsonSerializer.Deserialize<ApprovalPayload>(body) ?? new ApprovalPayload();

                var approval = new ApprovalRequest
                {
                    Id = string.IsNullOrWhiteSpace(payload.Id) ? Guid.NewGuid().ToString() : payload.Id!,
                    Agent = AgentCatalog.Parse(payload.Agent),
                    Title = string.IsNullOrWhiteSpace(payload.Title) ? "Aprovação necessária" : payload.Title!,
                    Tool = string.IsNullOrWhiteSpace(payload.Tool) ? "Tool" : payload.Tool!,
                    Command = payload.Command ?? "",
                    Project = payload.Project,
                    Severity = payload.Severity ?? "normal",
                    CreatedAt = DateTime.Now
                };

                bool wait = req.QueryString["wait"] == "true" || payload.Wait == true;
                int timeoutMs = Math.Clamp(payload.TimeoutMs ?? 180000, 5000, 300000);

                if (!wait)
                {
                    ApprovalRequested?.Invoke(approval);
                    await WriteJsonAsync(res, 202, new { ok = true, id = approval.Id, status = "pending" });
                    return;
                }

                var tcs = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
                _waiters[approval.Id] = tcs;
                ApprovalRequested?.Invoke(approval);

                using var timeoutCts = new CancellationTokenSource(timeoutMs);
                var completed = await Task.WhenAny(tcs.Task, Task.Delay(timeoutMs, timeoutCts.Token));
                string decision = completed == tcs.Task ? await tcs.Task : "deny";

                if (completed != tcs.Task)
                {
                    _waiters.TryRemove(approval.Id, out _);
                    ApprovalResolvedExternally?.Invoke(approval.Id, "deny");
                }

                await WriteJsonAsync(res, 200, new
                {
                    ok = true,
                    id = approval.Id,
                    decision,
                    decidedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                });
                return;
            }

            await WriteJsonAsync(res, 404, new { ok = false, error = "Not found" });
        }
        catch (Exception ex)
        {
            await WriteJsonAsync(res, 400, new { ok = false, error = ex.Message });
        }
    }

    private static async Task WriteJsonAsync(HttpListenerResponse res, int statusCode, object data)
    {
        var json = JsonSerializer.Serialize(data);
        var bytes = Encoding.UTF8.GetBytes(json);
        res.StatusCode = statusCode;
        res.ContentType = "application/json; charset=utf-8";
        res.ContentLength64 = bytes.Length;
        await res.OutputStream.WriteAsync(bytes);
        res.Close();
    }

    private static async Task WriteHtmlAsync(HttpListenerResponse res, int statusCode, string html)
    {
        var bytes = Encoding.UTF8.GetBytes(html);
        res.StatusCode = statusCode;
        res.ContentType = "text/html; charset=utf-8";
        res.ContentLength64 = bytes.Length;
        await res.OutputStream.WriteAsync(bytes);
        res.Close();
    }

    private string BuildDashboardHtml()
    {
        var hookPath = ClaudeHookInstaller.GetHookScriptPath().Replace("\\", "/");
        return $@"<!doctype html>
<html lang=""pt-BR"">
<head>
<meta charset=""utf-8""/>
<meta name=""viewport"" content=""width=device-width,initial-scale=1""/>
<title>Dynamic Island Bridge — {BaseUrl}</title>
<style>
  body {{ margin:0; font-family:-apple-system,Segoe UI,system-ui,sans-serif; background:radial-gradient(circle at 20% 20%,#16203a,#090b12 65%); color:#f8fafc; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; }}
  .card {{ max-width:680px; width:100%; background:rgba(16,19,29,.82); border:1px solid rgba(255,255,255,.14); border-radius:24px; padding:26px; box-shadow:0 24px 60px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.2); }}
  h1 {{ margin:0 0 6px; font-size:20px; display:flex; align-items:center; gap:10px; }}
  .badge {{ font-size:11px; padding:3px 10px; border-radius:999px; background:rgba(34,197,94,.2); border:1px solid rgba(74,222,128,.4); color:#86efac; }}
  p {{ margin:0 0 18px; color:#94a3b8; font-size:13.5px; line-height:1.5; }}
  .sec {{ background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.09); border-radius:14px; padding:14px; margin-bottom:12px; }}
  .sec h2 {{ margin:0 0 8px; font-size:13px; color:#e2e8f0; }}
  pre {{ margin:0; background:#07090f; border:1px solid rgba(255,255,255,.08); padding:10px 12px; border-radius:10px; font-size:12px; color:#7dd3fc; overflow-x:auto; }}
  .btns {{ display:flex; gap:8px; flex-wrap:wrap; margin-top:14px; }}
  button {{ cursor:pointer; border:1px solid rgba(255,255,255,.18); background:rgba(255,255,255,.08); color:#fff; padding:8px 14px; border-radius:999px; font-size:12.5px; font-weight:600; }}
  button:hover {{ background:rgba(255,255,255,.16); }}
  .ok {{ color:#6ee7b7; font-size:12px; margin-top:8px; min-height:18px; }}
</style>
</head>
<body>
  <div class=""card"">
    <h1>Dynamic Island Bridge <span class=""badge"">Online • .NET 8</span></h1>
    <p>Esta é a API local da sua Dynamic Island (<code>{BaseUrl}</code>). O <b>Claude Code</b> já conecta em 1 clique pelo botão <b>Instalar</b> na ilha. Para outros agentes (AGY, Codex, Grok ou scripts), use os comandos abaixo:</p>

    <div class=""sec"">
      <h2>1. Testar notificação agora na Dynamic Island</h2>
      <div class=""btns"">
        <button onclick=""testApproval('claude','Bash','git push origin main')"">Testar Claude</button>
        <button onclick=""testApproval('agy','EditFile','MainWindow.xaml')"">Testar AGY</button>
        <button onclick=""testApproval('codex','Shell','dotnet publish')"">Testar Codex</button>
        <button onclick=""testApproval('grok','Deploy','vercel --prod')"">Testar Grok</button>
      </div>
      <div id=""status"" class=""ok""></div>
    </div>

    <div class=""sec"">
      <h2>2. Via CLI Hook (AGY / Codex / Scripts)</h2>
      <pre>node ""{hookPath}"" --agent agy --event approval --tool Shell --command ""npm run build""</pre>
    </div>

    <div class=""sec"">
      <h2>3. Via REST API (Grok / qualquer linguagem)</h2>
      <pre>curl -X POST ""{BaseUrl}/api/approval?wait=true"" -H ""Content-Type: application/json"" -d '{{""agent"":""grok"",""tool"":""Deploy"",""title"":""Confirmar deploy?"",""command"":""vercel --prod""}}'</pre>
    </div>
  </div>
<script>
async function testApproval(agent, tool, command) {{
  document.getElementById('status').textContent = 'Enviando notificação para a Dynamic Island...';
  const r = await fetch('/api/approval?wait=true', {{
    method: 'POST',
    headers: {{ 'Content-Type': 'application/json' }},
    body: JSON.stringify({{ agent, tool, title: 'Permitir ' + tool + '?', command }})
  }});
  const d = await r.json();
  document.getElementById('status').textContent = 'Resposta recebida da ilha: ' + (d.decision === 'allow' ? '✅ Aprovado' : '❌ Recusado');
}}
</script>
</body>
</html>";
    }

    public void Dispose()
    {
        _cts.Cancel();
        foreach (var kv in _waiters)
        {
            kv.Value.TrySetResult("deny");
        }
        _waiters.Clear();
        try { _listener.Stop(); } catch { }
        try { _listener.Close(); } catch { }
        _cts.Dispose();
    }
}
