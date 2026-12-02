using System;
using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace DynamicIsland.Services;

public static class ClaudeHookInstaller
{
    public static string GetHookScriptPath()
    {
        var baseDir = AppContext.BaseDirectory;
        var candidate = Path.Combine(baseDir, "integrations", "island-hook.mjs");
        if (File.Exists(candidate)) return candidate;
        return Path.GetFullPath(Path.Combine(baseDir, "..", "..", "..", "..", "integrations", "island-hook.mjs"));
    }

    /// <summary>
    /// Installs ONLY PermissionRequest + filtered Notification hooks (removes noisy PreToolUse auto-approve hooks).
    /// </summary>
    public static (bool ok, string message) Install(int port)
    {
        try
        {
            var claudeDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
                ".claude");
            Directory.CreateDirectory(claudeDir);
            var settingsFile = Path.Combine(claudeDir, "settings.json");

            JsonObject root;
            if (File.Exists(settingsFile))
            {
                root = JsonNode.Parse(File.ReadAllText(settingsFile))?.AsObject() ?? new JsonObject();
            }
            else
            {
                root = new JsonObject();
            }

            var hooks = root["hooks"]?.AsObject() ?? new JsonObject();
            root["hooks"] = hooks;

            // Remove any old PreToolUse hook pointing to island-hook.mjs (avoids auto-approved tool spam!)
            if (hooks["PreToolUse"] is JsonArray preArr)
            {
                var cleaned = new JsonArray();
                foreach (var item in preArr)
                {
                    if (item != null && !item.ToJsonString().Contains("island-hook.mjs", StringComparison.OrdinalIgnoreCase))
                    {
                        cleaned.Add(item.DeepClone());
                    }
                }
                if (cleaned.Count > 0) hooks["PreToolUse"] = cleaned;
                else hooks.Remove("PreToolUse");
            }

            var hookScript = GetHookScriptPath().Replace("\\", "/");
            var baseCmd = $"node \"{hookScript}\" --agent claude --port {port}";

            // PermissionRequest ONLY fires when Claude genuinely pauses for human approval
            hooks["PermissionRequest"] = new JsonArray(
                new JsonObject
                {
                    ["hooks"] = new JsonArray(
                        new JsonObject
                        {
                            ["type"] = "command",
                            ["command"] = $"{baseCmd} --event permission"
                        })
                });

            // Notification ONLY for permission prompts or elicitation dialogs
            hooks["Notification"] = new JsonArray(
                new JsonObject
                {
                    ["matcher"] = "permission_prompt|elicitation_dialog",
                    ["hooks"] = new JsonArray(
                        new JsonObject
                        {
                            ["type"] = "command",
                            ["command"] = $"{baseCmd} --event notification"
                        })
                });

            hooks["Stop"] = new JsonArray(
                new JsonObject
                {
                    ["hooks"] = new JsonArray(
                        new JsonObject
                        {
                            ["type"] = "command",
                            ["command"] = $"{baseCmd} --event stop"
                        })
                });

            var options = new JsonSerializerOptions { WriteIndented = true };
            File.WriteAllText(settingsFile, root.ToJsonString(options));
            return (true, "Hooks instalados (só aprovação real, sem auto-approve).");
        }
        catch (Exception ex)
        {
            return (false, $"Erro: {ex.Message}");
        }
    }
}
