using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace DynamicIsland.Models;

public enum AgentId
{
    Claude,
    Agy,
    Codex,
    Grok,
    Gemini,
    Custom
}

public static class AgentCatalog
{
    public record AgentMeta(
        AgentId Id,
        string Key,
        string Name,
        string ShortName,
        string AccentHex,
        string GlowHex);

    public static readonly Dictionary<AgentId, AgentMeta> Meta = new()
    {
        [AgentId.Claude] = new(AgentId.Claude, "claude", "Claude Code", "Claude", "#E8845C", "#D96B43"),
        [AgentId.Agy]    = new(AgentId.Agy,    "agy",    "Antigravity", "AGY",    "#60A5FA", "#818CF8"),
        [AgentId.Codex]  = new(AgentId.Codex,  "codex",  "OpenAI Codex","Codex",  "#34D399", "#10B981"),
        [AgentId.Grok]   = new(AgentId.Grok,   "grok",   "Grok",        "Grok",   "#F1F5F9", "#94A3B8"),
        [AgentId.Gemini] = new(AgentId.Gemini, "gemini", "Gemini CLI",  "Gemini", "#C084FC", "#60A5FA"),
        [AgentId.Custom] = new(AgentId.Custom, "custom", "Custom Agent","Agent",  "#FBBF24", "#F59E0B"),
    };

    public static AgentId Parse(string? raw)
    {
        var s = (raw ?? "").Trim().ToLowerInvariant();
        if (s.Contains("claude")) return AgentId.Claude;
        if (s.Contains("agy") || s.Contains("antigravity")) return AgentId.Agy;
        if (s.Contains("codex") || s.Contains("openai")) return AgentId.Codex;
        if (s.Contains("grok") || s.Contains("xai")) return AgentId.Grok;
        if (s.Contains("gemini")) return AgentId.Gemini;
        return AgentId.Custom;
    }
}

public class AgentStatusInfo
{
    public AgentId Id { get; set; }
    public string Status { get; set; } = "idle";
    public string Task { get; set; } = "Pronto";
    public string? Project { get; set; }
    public bool Active { get; set; }
    public bool DetectedByProcess { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.Now;
}

public class ApprovalRequest
{
    public string Id { get; set; } = Guid.NewGuid().ToString();
    public AgentId Agent { get; set; } = AgentId.Claude;
    public string Title { get; set; } = "Aprovação necessária";
    public string Tool { get; set; } = "Tool";
    public string Command { get; set; } = "";
    public string? Project { get; set; }
    public string Severity { get; set; } = "normal";
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

public class ActivityEntry
{
    public AgentId Agent { get; set; }
    public string Message { get; set; } = "";
    public DateTime Timestamp { get; set; } = DateTime.Now;
}

public class StatusPayload
{
    [JsonPropertyName("agent")] public string? Agent { get; set; }
    [JsonPropertyName("status")] public string? Status { get; set; }
    [JsonPropertyName("task")] public string? Task { get; set; }
    [JsonPropertyName("project")] public string? Project { get; set; }
    [JsonPropertyName("active")] public bool? Active { get; set; }
}

public class ApprovalPayload
{
    [JsonPropertyName("id")] public string? Id { get; set; }
    [JsonPropertyName("agent")] public string? Agent { get; set; }
    [JsonPropertyName("title")] public string? Title { get; set; }
    [JsonPropertyName("tool")] public string? Tool { get; set; }
    [JsonPropertyName("command")] public string? Command { get; set; }
    [JsonPropertyName("project")] public string? Project { get; set; }
    [JsonPropertyName("severity")] public string? Severity { get; set; }
    [JsonPropertyName("wait")] public bool? Wait { get; set; }
    [JsonPropertyName("timeoutMs")] public int? TimeoutMs { get; set; }
}
