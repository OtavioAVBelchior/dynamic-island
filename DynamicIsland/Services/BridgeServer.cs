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
