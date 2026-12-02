import React, { useEffect, useMemo, useState } from 'react';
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
  stiffness: 420,
  damping: 32,
  mass: 0.85,
};

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const DynamicIsland: React.FC<{ state: IslandStateSnapshot }> = ({
  state,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'agents' | 'integrations' | 'log'>(
    'agents'
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [hookFeedback, setHookFeedback] = useState<string | null>(null);

  const topApproval = state.pendingApprovals[0] ?? null;
  const hasApproval = Boolean(topApproval);

  // Pick the 2 primary agents shown on the compact pill
  const dualAgents = useMemo<[AgentId, AgentId]>(() => {
    const activeList = (Object.values(state.agents) as Array<
      IslandStateSnapshot['agents'][AgentId]
    >)
      .filter((a) => a.active && a.id !== 'custom')
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((a) => a.id);

    const [p1, p2] = state.settings.pinnedAgents;
    const first = activeList[0] ?? p1;
    const second =
      activeList.find((id) => id !== first) ?? (p2 !== first ? p2 : 'agy');
    return [first, second];
  }, [state.agents, state.settings.pinnedAgents]);

  const leftAgent = state.agents[dualAgents[0]];
  const rightAgent = state.agents[dualAgents[1]];
  const leftTheme = AGENT_THEMES[dualAgents[0]];
  const rightTheme = AGENT_THEMES[dualAgents[1]];

  const isAnyWorking =
    leftAgent.status === 'working' ||
    leftAgent.status === 'thinking' ||
    rightAgent.status === 'working' ||
    rightAgent.status === 'thinking';

  // Keyboard shortcuts when an approval is active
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

  const handleMouseEnter = () => {
    window.islandAPI.setIgnoreMouseEvents(false);
  };

  const handleMouseLeave = () => {
    if (!expanded && !hasApproval) {
      window.islandAPI.setIgnoreMouseEvents(true);
    }
  };

  // Ensure mouse events are ignored when collapsing back to compact
  useEffect(() => {
    if (!expanded && !hasApproval) {
      window.islandAPI.setIgnoreMouseEvents(true);
    }
  }, [expanded, hasApproval]);

  const copySnippet = (key: string, text: string) => {
    window.islandAPI.copyToClipboard(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleInstallClaude = async () => {
    const res = await window.islandAPI.installClaudeHook();
    if (res.ok) {
      setHookFeedback('Hooks instalados em ~/.claude/settings.json');
    } else {
      setHookFeedback(`Erro: ${res.error}`);
    }
    setTimeout(() => setHookFeedback(null), 3500);
  };

  const handlePinAgent = (agentId: AgentId) => {
    const [p1, p2] = state.settings.pinnedAgents;
    if (agentId === p1 || agentId === p2) {
      window.islandAPI.toggleAgentActive(agentId);
      return;
    }
    window.islandAPI.setPinnedAgents([agentId, p1]);
  };

  // Dynamic dimensions based on mode
  const mode: 'approval' | 'expanded' | 'compact' = hasApproval
    ? 'approval'
    : expanded
      ? 'expanded'
      : 'compact';

  const pillWidth =
    mode === 'expanded' ? 470 : mode === 'approval' ? 430 : 254;
  const pillRadius = mode === 'compact' ? 999 : 28;

  const activeGlowLeft = hasApproval
    ? AGENT_THEMES[topApproval!.agent].glow
    : leftTheme.glow;
  const activeGlowRight = hasApproval
    ? topApproval!.severity === 'danger'
      ? 'rgba(244, 63, 94, 0.42)'
      : 'rgba(251, 191, 36, 0.38)'
    : rightTheme.glow;

  const hookCmdExample = `node "${state.hookScriptPath.replace(/\\/g, '/')}" --agent agy --event approval --tool Shell --command "npm run build"`;
  const curlExample = `curl -X POST ${state.bridgeUrl}/api/approval?wait=true -H "Content-Type: application/json" -d "{\\"agent\\":\\"grok\\",\\"tool\\":\\"Deploy\\",\\"title\\":\\"Confirmar deploy\\",\\"command\\":\\"vercel --prod\\"}"`;

  return (
    <div className="w-full h-full flex flex-col items-center pt-1.5 pointer-events-none">
      <motion.div
        layout
        transition={SPRING}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{
          width: pillWidth,
          borderRadius: pillRadius,
        }}
        className="liquid-glass pointer-events-auto overflow-hidden select-none"
      >
        {/* Ambient liquid glow blobs inside the glass */}
        <div
          className="pointer-events-none absolute -top-10 -left-10 w-36 h-28 rounded-full blur-2xl opacity-55 transition-colors duration-500"
          style={{ background: activeGlowLeft }}
        />
        <div
          className="pointer-events-none absolute -top-10 -right-10 w-36 h-28 rounded-full blur-2xl opacity-50 transition-colors duration-500"
          style={{ background: activeGlowRight }}
        />

        <AnimatePresence mode="wait" initial={false}>
          {/* MODE 1: COMPACT DUAL-AGENT PILL */}
          {mode === 'compact' && (
            <motion.button
              key="compact"
              type="button"
              onClick={() => setExpanded(true)}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.16 }}
              className="relative z-10 w-full h-[46px] px-3.5 flex items-center justify-between gap-2 cursor-pointer text-left focus:outline-none group"
            >
              {/* Left Active Agent Logo */}
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="relative w-7 h-7 rounded-full flex items-center justify-center liquid-glass-chip shrink-0"
                  style={{
                    boxShadow: `0 0 14px ${leftTheme.glow}`,
                    borderColor: leftTheme.ring,
                  }}
                >
                  <AgentLogo agent={dualAgents[0]} size={16} />
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-black/70"
                    style={{
                      backgroundColor:
                        leftAgent.status === 'idle' ? '#64748b' : '#4ade80',
                    }}
                  />
                </div>
                <span className="text-[11.5px] font-semibold tracking-tight text-white/90 truncate max-w-[54px]">
                  {leftTheme.shortName}
                </span>
              </div>

              {/* Center Live Liquid Wave */}
              <div className="flex flex-col items-center justify-center px-1">
                <div className="flex items-end gap-[2.5px] h-3.5">
                  <span
                    className={`w-[2.5px] rounded-full bg-gradient-to-t from-sky-400 to-white ${
                      isAnyWorking ? 'h-3.5 animate-eq-1' : 'h-1.5 opacity-45'
                    }`}
                  />
                  <span
                    className={`w-[2.5px] rounded-full bg-gradient-to-t from-orange-400 to-white ${
                      isAnyWorking ? 'h-3.5 animate-eq-2' : 'h-2 opacity-45'
                    }`}
                  />
                  <span
                    className={`w-[2.5px] rounded-full bg-gradient-to-t from-violet-400 to-white ${
                      isAnyWorking ? 'h-3.5 animate-eq-3' : 'h-1.5 opacity-45'
                    }`}
                  />
                  <span
                    className={`w-[2.5px] rounded-full bg-gradient-to-t from-emerald-400 to-white ${
                      isAnyWorking ? 'h-3.5 animate-eq-4' : 'h-1 opacity-45'
                    }`}
                  />
                </div>
              </div>

              {/* Right Active Agent Logo */}
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11.5px] font-semibold tracking-tight text-white/90 truncate max-w-[54px]">
                  {rightTheme.shortName}
                </span>
                <div
                  className="relative w-7 h-7 rounded-full flex items-center justify-center liquid-glass-chip shrink-0"
                  style={{
                    boxShadow: `0 0 14px ${rightTheme.glow}`,
                    borderColor: rightTheme.ring,
                  }}
                >
                  <AgentLogo agent={dualAgents[1]} size={16} />
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-black/70"
                    style={{
                      backgroundColor:
                        rightAgent.status === 'idle' ? '#64748b' : '#38bdf8',
                    }}
                  />
                </div>
              </div>
            </motion.button>
          )}

          {/* MODE 2: INTERACTIVE APPROVAL NOTIFICATION */}
          {mode === 'approval' && topApproval && (
            <motion.div
              key={`approval-${topApproval.id}`}
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="relative z-10 p-4 flex flex-col gap-3"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="relative w-9 h-9 rounded-2xl flex items-center justify-center liquid-glass-chip shrink-0"
                    style={{
                      boxShadow: `0 0 20px ${AGENT_THEMES[topApproval.agent].glow}`,
                      borderColor: AGENT_THEMES[topApproval.agent].ring,
                    }}
                  >
                    <AgentLogo agent={topApproval.agent} size={20} />
                    <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-400 animate-ping opacity-75" />
                    <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-400 border border-black/60" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12.5px] font-semibold text-white truncate">
                        {AGENT_THEMES[topApproval.agent].name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-400/20 text-amber-200 border border-amber-300/30 flex items-center gap-1">
                        <ShieldAlert className="w-2.5 h-2.5" />
                        Aprovação
                      </span>
                    </div>
                    <p className="text-[11.5px] text-white/75 truncate">
                      {topApproval.title}
                    </p>
                  </div>
                </div>

                {state.pendingApprovals.length > 1 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 border border-white/15 text-white/85 shrink-0">
                    1/{state.pendingApprovals.length}
                  </span>
                )}
              </div>

              {/* Tool & Command Preview */}
              <div className="liquid-glass-chip rounded-2xl px-3 py-2 flex flex-col gap-1">
                <div className="flex items-center justify-between text-[10px] text-white/55">
                  <span className="flex items-center gap-1 font-medium text-sky-300/90">
                    <Terminal className="w-3 h-3" />
                    {topApproval.tool}
                  </span>
                  {topApproval.project && (
                    <span className="truncate max-w-[160px]">
                      {topApproval.project}
                    </span>
                  )}
                </div>
                <code className="text-[11.5px] font-mono text-white/95 break-all line-clamp-2 leading-snug">
                  {topApproval.command}
                </code>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    window.islandAPI.resolveApproval(topApproval.id, 'deny')
                  }
                  className="liquid-btn-deny h-9 rounded-full flex items-center justify-center gap-1.5 text-[12px] font-semibold text-rose-100 cursor-pointer transition-all active:scale-[0.98]"
                >
                  <X className="w-3.5 h-3.5" />
                  Recusar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    window.islandAPI.resolveApproval(topApproval.id, 'allow')
                  }
                  className="liquid-btn-approve h-9 rounded-full flex items-center justify-center gap-1.5 text-[12px] font-semibold text-emerald-50 cursor-pointer transition-all active:scale-[0.98]"
                >
                  <Check className="w-3.5 h-3.5" />
                  Aprovar
                </button>
              </div>
            </motion.div>
          )}

          {/* MODE 3: EXPANDED LIQUID GLASS CONTROL CENTER */}
          {mode === 'expanded' && (
            <motion.div
              key="expanded"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="relative z-10 p-4 flex flex-col gap-3"
            >
              {/* Top Bar */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex -space-x-1.5">
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center liquid-glass-chip"
                      style={{ borderColor: leftTheme.ring }}
                    >
                      <AgentLogo agent={dualAgents[0]} size={15} />
                    </div>
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center liquid-glass-chip"
                      style={{ borderColor: rightTheme.ring }}
                    >
                      <AgentLogo agent={dualAgents[1]} size={15} />
                    </div>
                  </div>
                  <div>
                    <h1 className="text-[13px] font-semibold tracking-tight text-white leading-none">
                      Dynamic Island
                    </h1>
                    <p className="text-[10.5px] text-white/55 mt-0.5">
                      Liquid Glass • AI Agents Hub
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => window.islandAPI.simulateApproval()}
                    title="Simular notificação de aprovação"
                    className="liquid-glass-chip px-2.5 h-7 rounded-full flex items-center gap-1 text-[10.5px] font-medium text-amber-200 hover:bg-white/10 cursor-pointer transition"
                  >
                    <Bell className="w-3 h-3" />
                    Testar Aprov.
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    title="Minimizar para pílula"
                    className="liquid-glass-chip w-7 h-7 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 cursor-pointer transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Segmented Glass Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/25 border border-white/10">
                {(
                  [
                    { id: 'agents', label: 'Agentes', icon: Sparkles },
                    { id: 'integrations', label: 'Vincular', icon: Link2 },
                    { id: 'log', label: 'Atividade', icon: Activity },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`h-7 rounded-xl flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer transition ${
                        active
                          ? 'bg-white/16 text-white shadow-sm border border-white/15'
                          : 'text-white/60 hover:text-white/85'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: AGENTS */}
              {activeTab === 'agents' && (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-1 gap-1.5 max-h-[210px] overflow-y-auto thin-scroll pr-0.5">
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
                          className={`liquid-glass-chip rounded-2xl px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition hover:bg-white/10 ${
                            isPinned ? 'ring-1 ring-white/25' : 'opacity-80'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-8 h-8 rounded-xl flex items-center justify-center bg-black/30 border shrink-0"
                              style={{
                                borderColor: isPinned
                                  ? theme.ring
                                  : 'rgba(255,255,255,0.1)',
                                boxShadow: isPinned
                                  ? `0 0 14px ${theme.glow}`
                                  : 'none',
                              }}
                            >
                              <AgentLogo agent={id} size={18} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[12px] font-semibold text-white truncate">
                                  {theme.name}
                                </span>
                                {isPinned && (
                                  <span className="px-1.5 py-0.2 rounded-full text-[9.5px] bg-sky-400/20 text-sky-200 border border-sky-300/30">
                                    Na Ilha
                                  </span>
                                )}
                                {agent.detectedByProcess && (
                                  <span className="px-1.5 py-0.2 rounded-full text-[9.5px] bg-emerald-400/20 text-emerald-200 border border-emerald-300/30">
                                    Live
                                  </span>
                                )}
                              </div>
                              <p className="text-[10.5px] text-white/55 truncate">
                                {agent.task}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              window.islandAPI.simulateApproval(id);
                            }}
                            className="px-2 py-1 rounded-lg text-[10px] font-medium bg-white/8 hover:bg-white/16 text-white/80 border border-white/10 shrink-0 cursor-pointer"
                          >
                            Aprov.
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-white/45 text-center">
                    Clique em um agente para fixar a dupla de logos exibida na ilha
                  </p>
                </div>
              )}

              {/* TAB 2: INTEGRATIONS */}
              {activeTab === 'integrations' && (
                <div className="flex flex-col gap-2 max-h-[225px] overflow-y-auto thin-scroll pr-0.5">
                  <div className="liquid-glass-chip rounded-2xl p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <AgentLogo agent="claude" size={16} />
                        <span className="text-[12px] font-semibold">
                          Claude Code (1-Click Hook)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleInstallClaude}
                        className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold bg-orange-400/25 hover:bg-orange-400/35 text-orange-100 border border-orange-300/40 cursor-pointer transition"
                      >
                        Instalar Hook
                      </button>
                    </div>
                    <p className="text-[10.5px] text-white/60 leading-snug">
                      Configura automaticamente <code>PreToolUse</code> e{' '}
                      <code>Notification</code> em <code>~/.claude/settings.json</code>{' '}
                      para aprovar ferramentas direto pela ilha.
                    </p>
                    {hookFeedback && (
                      <p className="text-[10.5px] text-emerald-300 font-medium">
                        {hookFeedback}
                      </p>
                    )}
                  </div>

                  <div className="liquid-glass-chip rounded-2xl p-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <AgentLogo agent="agy" size={15} />
                        <AgentLogo agent="codex" size={15} />
                        <span className="text-[11.5px] font-semibold">
                          AGY / Codex CLI Hook
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copySnippet('hook', hookCmdExample)}
                        className="flex items-center gap-1 text-[10px] text-sky-300 hover:text-sky-200 cursor-pointer"
                      >
                        {copiedKey === 'hook' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedKey === 'hook' ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <code className="text-[10px] font-mono text-white/75 bg-black/30 rounded-xl p-2 break-all">
                      {hookCmdExample}
                    </code>
                  </div>

                  <div className="liquid-glass-chip rounded-2xl p-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <AgentLogo agent="grok" size={15} />
                        <span className="text-[11.5px] font-semibold">
                          Grok / Qualquer Agente (REST API)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copySnippet('curl', curlExample)}
                        className="flex items-center gap-1 text-[10px] text-sky-300 hover:text-sky-200 cursor-pointer"
                      >
                        {copiedKey === 'curl' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedKey === 'curl' ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <code className="text-[10px] font-mono text-white/75 bg-black/30 rounded-xl p-2 break-all">
                      {curlExample}
                    </code>
                  </div>
                </div>
              )}

              {/* TAB 3: ACTIVITY LOG */}
              {activeTab === 'log' && (
                <div className="flex flex-col gap-1.5 max-h-[220px] overflow-y-auto thin-scroll pr-0.5">
                  {state.activityLog.map((item) => (
                    <div
                      key={item.id}
                      className="liquid-glass-chip rounded-xl px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AgentLogo agent={item.agent} size={14} className="shrink-0" />
                        <span className="text-[11px] text-white/85 truncate">
                          {item.message}
                        </span>
                      </div>
                      <span className="text-[9.5px] font-mono text-white/45 shrink-0">
                        {formatTime(item.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Footer */}
              <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[10.5px] text-white/55">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Bridge: {state.bridgeUrl.replace('http://', '')}
                </span>
                <button
                  type="button"
                  onClick={() => window.islandAPI.quitApp()}
                  className="flex items-center gap-1 text-rose-300/80 hover:text-rose-200 cursor-pointer"
                >
                  <Power className="w-3 h-3" />
                  Sair
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
