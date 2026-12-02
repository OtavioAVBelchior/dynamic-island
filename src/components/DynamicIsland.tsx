import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Bell,
  Check,
  Copy,
  Link2,
  Power,
  ShieldAlert,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import type { AgentId, IslandStateSnapshot } from '../../shared/types';
import { AGENT_THEMES, AgentLogo } from './AgentLogos';

const ALL_AGENTS: AgentId[] = ['claude', 'agy', 'codex', 'grok', 'gemini'];

const SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.75,
};

const IDLE_HIDE_MS = 3800;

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

  // Wake briefly whenever state updates (new activity/status), then auto-hide when idle
  const latestUpdate = Math.max(
    leftAgent.updatedAt,
    rightAgent.updatedAt,
    state.activityLog[0]?.timestamp ?? 0
  );

  useEffect(() => {
    setAwake(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setAwake(false);
    }, IDLE_HIDE_MS);
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [latestUpdate]);

  // Keyboard shortcuts when approval is active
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
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleInstallClaude = async () => {
    const res = await window.islandAPI.installClaudeHook();
    setHookFeedback(
      res.ok ? 'Hooks instalados em ~/.claude/settings.json' : `Erro: ${res.error}`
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
      ? 336
      : mode === 'approval'
        ? 326
        : mode === 'compact'
          ? 144
          : 64;

  const pillRadius =
    mode === 'hidden' ? 999 : mode === 'compact' ? 999 : 22;

  const activeGlowLeft = hasApproval
    ? AGENT_THEMES[topApproval!.agent].glow
    : leftTheme.glow;
  const activeGlowRight = hasApproval
    ? topApproval!.severity === 'danger'
      ? 'rgba(244, 63, 94, 0.36)'
      : 'rgba(251, 191, 36, 0.32)'
    : rightTheme.glow;

  const hookCmdExample = `node "${state.hookScriptPath.replace(/\\/g, '/')}" --agent agy --event approval --tool Shell --command "npm run build"`;
  const curlExample = `curl -X POST ${state.bridgeUrl}/api/approval?wait=true -H "Content-Type: application/json" -d "{\\"agent\\":\\"grok\\",\\"tool\\":\\"Deploy\\",\\"title\\":\\"Confirmar deploy\\",\\"command\\":\\"vercel --prod\\"}"`;

  return (
    <div className="w-full h-full flex flex-col items-center pointer-events-none">
      {/* Invisible top-edge hover hotzone so you can reveal the hidden island effortlessly */}
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="pointer-events-auto flex flex-col items-center pt-1 px-6 pb-2"
      >
        <motion.div
          layout
          transition={SPRING}
          style={{
            width: pillWidth,
            borderRadius: pillRadius,
          }}
          animate={{
            y: mode === 'hidden' ? -2 : 2,
            opacity: mode === 'hidden' ? 0.35 : 1,
          }}
          className="liquid-glass overflow-hidden select-none"
        >
          {/* Subtle liquid aura */}
          {mode !== 'hidden' && (
            <>
              <div
                className="pointer-events-none absolute -top-8 -left-8 w-24 h-20 rounded-full blur-2xl opacity-45 transition-colors duration-500"
                style={{ background: activeGlowLeft }}
              />
              <div
                className="pointer-events-none absolute -top-8 -right-8 w-24 h-20 rounded-full blur-2xl opacity-40 transition-colors duration-500"
                style={{ background: activeGlowRight }}
              />
            </>
          )}

          <AnimatePresence mode="wait" initial={false}>
            {/* MODE 0: HIDDEN / IDLE HAIRLINE HANDLE */}
            {mode === 'hidden' && (
              <motion.div
                key="hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="w-full h-[5px] flex items-center justify-center cursor-pointer"
                title="Passe o mouse para abrir a Dynamic Island"
              >
                <div className="w-7 h-[2px] rounded-full bg-white/40" />
              </motion.div>
            )}

            {/* MODE 1: SLEEK COMPACT DUAL-AGENT PILL (144x32) */}
            {mode === 'compact' && (
              <motion.button
                key="compact"
                type="button"
                onClick={() => setExpanded(true)}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.14 }}
                className="relative z-10 w-full h-[32px] px-2.5 flex items-center justify-between cursor-pointer focus:outline-none"
              >
                {/* Left Logo */}
                <div
                  className="relative w-5 h-5 rounded-full flex items-center justify-center"
                  style={{
                    filter: `drop-shadow(0 0 6px ${leftTheme.glow})`,
                  }}
                >
                  <AgentLogo agent={dualAgents[0]} size={15} />
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full border border-black/80"
                    style={{
                      backgroundColor:
                        leftAgent.status === 'idle' ? '#64748b' : '#4ade80',
                    }}
                  />
                </div>

                {/* Micro Center Wave */}
                <div className="flex items-end gap-[2px] h-2.5">
                  <span className="w-[2px] h-2.5 rounded-full bg-sky-300/85 animate-eq-1" />
                  <span className="w-[2px] h-2.5 rounded-full bg-orange-300/85 animate-eq-2" />
                  <span className="w-[2px] h-2.5 rounded-full bg-violet-300/85 animate-eq-3" />
                </div>

                {/* Right Logo */}
                <div
                  className="relative w-5 h-5 rounded-full flex items-center justify-center"
                  style={{
                    filter: `drop-shadow(0 0 6px ${rightTheme.glow})`,
                  }}
                >
                  <AgentLogo agent={dualAgents[1]} size={15} />
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full border border-black/80"
                    style={{
                      backgroundColor:
                        rightAgent.status === 'idle' ? '#64748b' : '#38bdf8',
                    }}
                  />
                </div>
              </motion.button>
            )}

            {/* MODE 2: COMPACT APPROVAL NOTIFICATION */}
            {mode === 'approval' && topApproval && (
              <motion.div
                key={`approval-${topApproval.id}`}
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className="relative z-10 p-3 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="relative w-7 h-7 rounded-xl flex items-center justify-center liquid-glass-chip shrink-0"
                      style={{
                        boxShadow: `0 0 14px ${AGENT_THEMES[topApproval.agent].glow}`,
                        borderColor: AGENT_THEMES[topApproval.agent].ring,
                      }}
                    >
                      <AgentLogo agent={topApproval.agent} size={16} />
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11.5px] font-semibold text-white truncate">
                          {AGENT_THEMES[topApproval.agent].shortName}
                        </span>
                        <span className="px-1.5 py-0.2 rounded-full text-[9px] font-medium bg-amber-400/20 text-amber-200 border border-amber-300/30 flex items-center gap-0.5">
                          <ShieldAlert className="w-2.5 h-2.5" />
                          Aprovar
                        </span>
                      </div>
                      <p className="text-[10.5px] text-white/70 truncate">
                        {topApproval.title}
                      </p>
                    </div>
                  </div>
                  {state.pendingApprovals.length > 1 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold bg-white/10 text-white/80 shrink-0">
                      1/{state.pendingApprovals.length}
                    </span>
                  )}
                </div>

                <div className="liquid-glass-chip rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                  <Terminal className="w-3 h-3 text-sky-300 shrink-0" />
                  <code className="text-[10.5px] font-mono text-white/90 truncate">
                    {topApproval.command}
                  </code>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      window.islandAPI.resolveApproval(topApproval.id, 'deny')
                    }
                    className="liquid-btn-deny h-7 rounded-full flex items-center justify-center gap-1 text-[11px] font-semibold text-rose-100 cursor-pointer transition active:scale-[0.98]"
                  >
                    <X className="w-3 h-3" />
                    Recusar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      window.islandAPI.resolveApproval(topApproval.id, 'allow')
                    }
                    className="liquid-btn-approve h-7 rounded-full flex items-center justify-center gap-1 text-[11px] font-semibold text-emerald-50 cursor-pointer transition active:scale-[0.98]"
                  >
                    <Check className="w-3 h-3" />
                    Aprovar
                  </button>
                </div>
              </motion.div>
            )}

            {/* MODE 3: COMPACT EXPANDED PANEL */}
            {mode === 'expanded' && (
              <motion.div
                key="expanded"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="relative z-10 p-3 flex flex-col gap-2.5"
              >
                {/* Compact Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex -space-x-1">
                      <div className="w-5 h-5 rounded-full flex items-center justify-center liquid-glass-chip">
                        <AgentLogo agent={dualAgents[0]} size={12} />
                      </div>
                      <div className="w-5 h-5 rounded-full flex items-center justify-center liquid-glass-chip">
                        <AgentLogo agent={dualAgents[1]} size={12} />
                      </div>
                    </div>
                    <span className="text-[11.5px] font-semibold text-white/95">
                      Dynamic Island
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setExpanded(false);
                        window.islandAPI.simulateApproval();
                      }}
                      className="liquid-glass-chip px-2 h-6 rounded-full flex items-center gap-1 text-[10px] font-medium text-amber-200 hover:bg-white/10 cursor-pointer"
                    >
                      <Bell className="w-2.5 h-2.5" />
                      Testar
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpanded(false)}
                      className="liquid-glass-chip w-6 h-6 rounded-full flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Compact Tabs */}
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-black/25 border border-white/10">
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
                        className={`h-6 rounded-lg flex items-center justify-center gap-1 text-[10px] font-medium cursor-pointer transition ${
                          active
                            ? 'bg-white/16 text-white border border-white/15'
                            : 'text-white/55 hover:text-white/85'
                        }`}
                      >
                        <Icon className="w-2.5 h-2.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* TAB 1: AGENTS */}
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
                          className={`liquid-glass-chip rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition hover:bg-white/10 ${
                            isPinned ? 'ring-1 ring-white/25' : 'opacity-75'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <AgentLogo agent={id} size={15} className="shrink-0" />
                            <span className="text-[11px] font-medium text-white truncate">
                              {theme.shortName}
                            </span>
                            {isPinned && (
                              <span className="px-1.5 rounded-full text-[8.5px] bg-sky-400/20 text-sky-200 border border-sky-300/30">
                                Na Ilha
                              </span>
                            )}
                            {agent.detectedByProcess && (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" title="Rodando localmente" />
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpanded(false);
                              window.islandAPI.simulateApproval(id);
                            }}
                            className="px-1.5 py-0.5 rounded-md text-[9.5px] bg-white/8 hover:bg-white/16 text-white/75 cursor-pointer"
                          >
                            Aprov.
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* TAB 2: INTEGRATIONS */}
                {activeTab === 'integrations' && (
                  <div className="flex flex-col gap-1.5 max-h-[175px] overflow-y-auto thin-scroll">
                    <div className="liquid-glass-chip rounded-xl p-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <AgentLogo agent="claude" size={14} />
                        <span className="text-[10.5px] font-medium">
                          Claude Code Hook
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleInstallClaude}
                        className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-orange-400/25 hover:bg-orange-400/35 text-orange-100 border border-orange-300/40 cursor-pointer"
                      >
                        Instalar
                      </button>
                    </div>
                    {hookFeedback && (
                      <p className="text-[9.5px] text-emerald-300 px-1">
                        {hookFeedback}
                      </p>
                    )}

                    <div className="liquid-glass-chip rounded-xl p-2 flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-medium text-white/85">
                          AGY / Codex CLI
                        </span>
                        <button
                          type="button"
                          onClick={() => copySnippet('hook', hookCmdExample)}
                          className="flex items-center gap-1 text-[9.5px] text-sky-300 cursor-pointer"
                        >
                          {copiedKey === 'hook' ? (
                            <Check className="w-2.5 h-2.5" />
                          ) : (
                            <Copy className="w-2.5 h-2.5" />
                          )}
                          {copiedKey === 'hook' ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                      <code className="text-[9px] font-mono text-white/65 truncate">
                        {hookCmdExample}
                      </code>
                    </div>

                    <div className="liquid-glass-chip rounded-xl p-2 flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-medium text-white/85">
                          Grok / REST API
                        </span>
                        <button
                          type="button"
                          onClick={() => copySnippet('curl', curlExample)}
                          className="flex items-center gap-1 text-[9.5px] text-sky-300 cursor-pointer"
                        >
                          {copiedKey === 'curl' ? (
                            <Check className="w-2.5 h-2.5" />
                          ) : (
                            <Copy className="w-2.5 h-2.5" />
                          )}
                          {copiedKey === 'curl' ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                      <code className="text-[9px] font-mono text-white/65 truncate">
                        {curlExample}
                      </code>
                    </div>
                  </div>
                )}

                {/* TAB 3: LOG */}
                {activeTab === 'log' && (
                  <div className="flex flex-col gap-1 max-h-[165px] overflow-y-auto thin-scroll">
                    {state.activityLog.slice(0, 8).map((item) => (
                      <div
                        key={item.id}
                        className="liquid-glass-chip rounded-lg px-2 py-1 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <AgentLogo agent={item.agent} size={12} className="shrink-0" />
                          <span className="text-[10px] text-white/80 truncate">
                            {item.message}
                          </span>
                        </div>
                        <span className="text-[9px] font-mono text-white/40 shrink-0">
                          {formatTime(item.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Compact Footer */}
                <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[9.5px] text-white/50">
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
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
};
