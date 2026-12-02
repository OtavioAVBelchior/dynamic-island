import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  Check,
  Copy,
  Link2,
  Power,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import type { AgentId, IslandStateSnapshot } from '../../shared/types';
import { AGENT_THEMES, AgentLogo } from './AgentLogos';

const ALL_AGENTS: AgentId[] = ['claude', 'agy', 'codex', 'grok', 'gemini'];
const IDLE_HIDE_MS = 3200;

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DynamicIsland: React.FC<{ state: IslandStateSnapshot }> = ({
  state,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [awake, setAwake] = useState(true);
  const [activeTab, setActiveTab] = useState<'agents' | 'integrations' | 'log'>(
    'agents'
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [hookFeedback, setHookFeedback] = useState<string | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const topApproval = state.pendingApprovals[0] ?? null;
  const hasApproval = Boolean(topApproval);

  const dualAgents = useMemo<[AgentId, AgentId]>(() => {
    const [p1, p2] = state.settings.pinnedAgents;
    return [p1, p2 === p1 ? 'agy' : p2];
  }, [state.settings.pinnedAgents]);

  const leftAgent = state.agents[dualAgents[0]];
  const rightAgent = state.agents[dualAgents[1]];
  const leftTheme = AGENT_THEMES[dualAgents[0]];
  const rightTheme = AGENT_THEMES[dualAgents[1]];

  const latestUpdate = Math.max(
    leftAgent.updatedAt,
    rightAgent.updatedAt,
    state.activityLog[0]?.timestamp ?? 0
  );

  // Brief peek when state changes, then auto-hide cleanly when idle
  useEffect(() => {
    setAwake(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setAwake(false), IDLE_HIDE_MS);
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [latestUpdate]);

  useEffect(() => {
    if (!topApproval) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        window.islandAPI.resolveApproval(topApproval.id, 'allow');
      } else if (e.key === 'Escape') {
        window.islandAPI.resolveApproval(topApproval.id, 'deny');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [topApproval]);

  const mode: 'hidden' | 'compact' | 'approval' | 'expanded' = hasApproval
    ? 'approval'
    : expanded
      ? 'expanded'
      : hovered || awake
        ? 'compact'
        : 'hidden';

  const handleMouseEnter = () => {
    setHovered(true);
    window.islandAPI.setIgnoreMouseEvents(false);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    if (!expanded && !hasApproval) {
      window.islandAPI.setIgnoreMouseEvents(true);
    }
  };

  useEffect(() => {
    if (!expanded && !hasApproval && !hovered) {
      window.islandAPI.setIgnoreMouseEvents(true);
    }
  }, [expanded, hasApproval, hovered]);

  const copySnippet = (key: string, text: string) => {
    window.islandAPI.copyToClipboard(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleInstallClaude = async () => {
    const res = await window.islandAPI.installClaudeHook();
    setHookFeedback(
      res.ok ? 'Instalado! Só notifica aprovação real.' : `Erro: ${res.error}`
    );
    setTimeout(() => setHookFeedback(null), 3200);
  };

  const handlePinAgent = (agentId: AgentId) => {
    const [p1, p2] = state.settings.pinnedAgents;
    if (agentId === p1 || agentId === p2) return;
    window.islandAPI.setPinnedAgents([agentId, p1]);
  };

  const pillWidth =
    mode === 'expanded'
      ? 296
      : mode === 'approval'
        ? 296
        : mode === 'compact'
          ? 116
          : 44;

  const pillRadius =
    mode === 'hidden' ? 999 : mode === 'compact' ? 999 : 20;

  const hookCmdExample = `node "${state.hookScriptPath.replace(/\\/g, '/')}" --agent agy --event approval --tool Shell --command "npm run build"`;
  const curlExample = `curl -X POST ${state.bridgeUrl}/api/approval?wait=true -H "Content-Type: application/json" -d "{\\"agent\\":\\"grok\\",\\"tool\\":\\"Deploy\\",\\"title\\":\\"Confirmar deploy\\",\\"command\\":\\"vercel --prod\\"}"`;

  return (
    <div className="w-full h-full flex flex-col items-center pointer-events-none">
      {/* Slim top-edge hotzone so hovering the top edge glides the island out smoothly */}
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="pointer-events-auto flex flex-col items-center pt-[3px] px-8 pb-3"
      >
        <div
          style={{
            width: pillWidth,
            borderRadius: pillRadius,
            transform: mode === 'hidden' ? 'translateY(-1px)' : 'translateY(3px)',
            opacity: mode === 'hidden' ? 0.28 : 1,
          }}
          className="island-shell overflow-hidden"
        >
          {/* MODE 0: IDLE HAIRLINE (nearly invisible until hover or real approval) */}
          {mode === 'hidden' && (
            <div
              className="w-full h-[4px] flex items-center justify-center cursor-pointer"
              title="Dynamic Island"
            >
              <span className="w-5 h-[1.5px] rounded-full bg-white/50" />
            </div>
          )}

          {/* MODE 1: ULTRA-SLIM DUAL-AGENT PILL (116x26) */}
          {mode === 'compact' && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="island-content relative z-10 w-full h-[26px] px-2.5 flex items-center justify-between cursor-pointer focus:outline-none"
            >
              <div
                className="relative flex items-center justify-center"
                style={{ filter: `drop-shadow(0 0 5px ${leftTheme.glow})` }}
              >
                <AgentLogo agent={dualAgents[0]} size={13} />
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full border border-black"
                  style={{
                    backgroundColor:
                      leftAgent.status === 'idle' ? '#64748b' : '#4ade80',
                  }}
                />
              </div>

              <div className="flex items-end gap-[2px] h-2">
                <span className="w-[1.5px] h-2 rounded-full bg-white/75 wave-1" />
                <span className="w-[1.5px] h-2 rounded-full bg-sky-300/90 wave-2" />
                <span className="w-[1.5px] h-2 rounded-full bg-orange-300/90 wave-3" />
              </div>

              <div
                className="relative flex items-center justify-center"
                style={{ filter: `drop-shadow(0 0 5px ${rightTheme.glow})` }}
              >
                <AgentLogo agent={dualAgents[1]} size={13} />
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full border border-black"
                  style={{
                    backgroundColor:
                      rightAgent.status === 'idle' ? '#64748b' : '#38bdf8',
                  }}
                />
              </div>
            </button>
          )}

          {/* MODE 2: SLIM APPROVAL NOTIFICATION */}
          {mode === 'approval' && topApproval && (
            <div className="island-content relative z-10 p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="relative w-6 h-6 rounded-full flex items-center justify-center glass-chip shrink-0"
                    style={{ borderColor: AGENT_THEMES[topApproval.agent].ring }}
                  >
                    <AgentLogo agent={topApproval.agent} size={13} />
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-white truncate">
                        {AGENT_THEMES[topApproval.agent].shortName}
                      </span>
                      <span className="text-[9.5px] text-amber-300/90 font-medium">
                        • precisa de você
                      </span>
                    </div>
                    <p className="text-[10px] text-white/65 truncate leading-tight">
                      {topApproval.title}
                    </p>
                  </div>
                </div>
                {state.pendingApprovals.length > 1 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] bg-white/10 text-white/80 shrink-0">
                    1/{state.pendingApprovals.length}
                  </span>
                )}
              </div>

              <div className="glass-chip rounded-lg px-2 py-1 flex items-center gap-1.5">
                <Terminal className="w-2.5 h-2.5 text-sky-300 shrink-0" />
                <code className="text-[10px] font-mono text-white/90 truncate">
                  {topApproval.command}
                </code>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    window.islandAPI.resolveApproval(topApproval.id, 'deny')
                  }
                  className="btn-deny h-[26px] rounded-full flex items-center justify-center gap-1 text-[10.5px] font-medium text-rose-100 cursor-pointer active:scale-[0.98]"
                >
                  <X className="w-3 h-3" />
                  Recusar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    window.islandAPI.resolveApproval(topApproval.id, 'allow')
                  }
                  className="btn-approve h-[26px] rounded-full flex items-center justify-center gap-1 text-[10.5px] font-medium text-emerald-50 cursor-pointer active:scale-[0.98]"
                >
                  <Check className="w-3 h-3" />
                  Aprovar
                </button>
              </div>
            </div>
          )}

          {/* MODE 3: SLIM CONTROL DRAWER */}
          {mode === 'expanded' && (
            <div className="island-content relative z-10 p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <AgentLogo agent={dualAgents[0]} size={13} />
                  <AgentLogo agent={dualAgents[1]} size={13} />
                  <span className="text-[11px] font-semibold text-white/90 ml-0.5">
                    Dynamic Island
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      window.islandAPI.simulateApproval('claude');
                    }}
                    className="glass-chip px-2 h-5 rounded-full flex items-center gap-1 text-[9.5px] text-amber-200 hover:bg-white/10 cursor-pointer"
                  >
                    <Bell className="w-2.5 h-2.5" />
                    Testar
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    className="glass-chip w-5 h-5 rounded-full flex items-center justify-center text-white/65 hover:text-white cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>

              {/* Segmented Slim Tabs */}
              <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-black/30 border border-white/8">
                {(
                  [
                    { id: 'agents', label: 'Agentes', icon: Sparkles },
                    { id: 'integrations', label: 'Vincular', icon: Link2 },
                    { id: 'log', label: 'Log', icon: Activity },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`h-[22px] rounded-md flex items-center justify-center gap-1 text-[9.5px] font-medium cursor-pointer transition ${
                        active
                          ? 'bg-white/15 text-white'
                          : 'text-white/50 hover:text-white/80'
                      }`}
                    >
                      <Icon className="w-2.5 h-2.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {activeTab === 'agents' && (
                <div className="flex flex-col gap-1">
                  {ALL_AGENTS.map((id) => {
                    const agent = state.agents[id];
                    const theme = AGENT_THEMES[id];
                    const isPinned =
                      state.settings.pinnedAgents[0] === id ||
                      state.settings.pinnedAgents[1] === id;

                    return (
                      <div
                        key={id}
                        onClick={() => handlePinAgent(id)}
                        className={`glass-chip rounded-lg px-2 py-1 flex items-center justify-between cursor-pointer hover:bg-white/10 transition ${
                          isPinned ? 'border-white/25' : 'opacity-70'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <AgentLogo agent={id} size={13} className="shrink-0" />
                          <span className="text-[10.5px] font-medium text-white truncate">
                            {theme.shortName}
                          </span>
                          {isPinned && (
                            <span className="text-[8.5px] text-sky-300/90">
                              • ativo
                            </span>
                          )}
                          {agent.detectedByProcess && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpanded(false);
                            window.islandAPI.simulateApproval(id);
                          }}
                          className="text-[9px] text-white/60 hover:text-white px-1.5 py-0.5 rounded bg-white/5 cursor-pointer"
                        >
                          Testar
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {activeTab === 'integrations' && (
                <div className="flex flex-col gap-1.5">
                  <div className="glass-chip rounded-lg p-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <AgentLogo agent="claude" size={13} />
                      <div className="leading-tight">
                        <div className="text-[10px] font-medium">Claude Code</div>
                        <div className="text-[8.5px] text-white/50">
                          Só aprovação real (sem auto-approve)
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleInstallClaude}
                      className="px-2 py-0.5 rounded-full text-[9px] font-semibold bg-orange-400/25 hover:bg-orange-400/35 text-orange-100 border border-orange-300/35 cursor-pointer"
                    >
                      Instalar
                    </button>
                  </div>
                  {hookFeedback && (
                    <p className="text-[9px] text-emerald-300 px-0.5">
                      {hookFeedback}
                    </p>
                  )}

                  <div className="glass-chip rounded-lg p-2 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[9.5px] text-white/80">
                        AGY / Codex CLI
                      </span>
                      <button
                        type="button"
                        onClick={() => copySnippet('hook', hookCmdExample)}
                        className="flex items-center gap-1 text-[9px] text-sky-300 cursor-pointer"
                      >
                        {copiedKey === 'hook' ? (
                          <Check className="w-2.5 h-2.5" />
                        ) : (
                          <Copy className="w-2.5 h-2.5" />
                        )}
                        {copiedKey === 'hook' ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <code className="text-[8.5px] font-mono text-white/60 truncate">
                      {hookCmdExample}
                    </code>
                  </div>

                  <div className="glass-chip rounded-lg p-2 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[9.5px] text-white/80">
                        Grok / REST API
                      </span>
                      <button
                        type="button"
                        onClick={() => copySnippet('curl', curlExample)}
                        className="flex items-center gap-1 text-[9px] text-sky-300 cursor-pointer"
                      >
                        {copiedKey === 'curl' ? (
                          <Check className="w-2.5 h-2.5" />
                        ) : (
                          <Copy className="w-2.5 h-2.5" />
                        )}
                        {copiedKey === 'curl' ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <code className="text-[8.5px] font-mono text-white/60 truncate">
                      {curlExample}
                    </code>
                  </div>
                </div>
              )}

              {activeTab === 'log' && (
                <div className="flex flex-col gap-1 max-h-[140px] overflow-y-auto thin-scroll">
                  {state.activityLog.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      className="glass-chip rounded-md px-2 py-1 flex items-center justify-between gap-1.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <AgentLogo agent={item.agent} size={11} className="shrink-0" />
                        <span className="text-[9.5px] text-white/80 truncate">
                          {item.message}
                        </span>
                      </div>
                      <span className="text-[8.5px] font-mono text-white/40 shrink-0">
                        {formatTime(item.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-1 border-t border-white/8 text-[9px] text-white/45">
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  {state.bridgeUrl.replace('http://', '')}
                </span>
                <button
                  type="button"
                  onClick={() => window.islandAPI.quitApp()}
                  className="flex items-center gap-1 text-rose-300/80 hover:text-rose-200 cursor-pointer"
                >
                  <Power className="w-2.5 h-2.5" />
                  Sair
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
