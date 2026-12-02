using System;
using System.Collections.Generic;
using System.Diagnostics;
using DynamicIsland.Models;

namespace DynamicIsland.Services;

/// <summary>
/// Ultra-fast native Windows process scan (~2ms, zero shell spawning, zero stutters).
/// </summary>
public static class ProcessWatcher
{
    public static HashSet<AgentId> ScanRunningAgents()
    {
        var found = new HashSet<AgentId>();
        try
        {
            foreach (var proc in Process.GetProcesses())
            {
                try
                {
                    var name = proc.ProcessName.ToLowerInvariant();
                    if (name == "claude") found.Add(AgentId.Claude);
                    else if (name == "agy" || name.Contains("antigravity")) found.Add(AgentId.Agy);
                    else if (name == "codex") found.Add(AgentId.Codex);
                    else if (name == "grok") found.Add(AgentId.Grok);
                    else if (name == "gemini") found.Add(AgentId.Gemini);
                }
                catch { }
                finally
                {
                    proc.Dispose();
                }
            }
        }
        catch { }

        return found;
    }
}
