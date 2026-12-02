export type AgentId = 'claude' | 'agy' | 'codex' | 'grok' | 'gemini' | 'custom';

export type AgentStatus = 'idle' | 'working' | 'thinking' | 'waiting_approval' | 'done' | 'error';

export interface AgentState {
  id: AgentId;
  name: string;
  shortName: string;
  status: AgentStatus;
  task: string;
  project?: string;
  model?: string;
  active: boolean;
  detectedByProcess?: boolean;
  updatedAt: number;
}

export type ApprovalDecision = 'allow' | 'deny';

export interface ApprovalRequest {
  id: string;
  agent: AgentId;
  agentName: string;
  title: string;
  tool: string;
  command: string;
  project?: string;
  severity?: 'normal' | 'warning' | 'danger';
  createdAt: number;
  expiresAt?: number;
}

export interface ActivityLogItem {
  id: string;
  agent: AgentId;
  message: string;
  kind: 'info' | 'approval_allowed' | 'approval_denied' | 'status';
  timestamp: number;
}

export interface IslandSettings {
  bridgePort: number;
  pinnedAgents: [AgentId, AgentId];
  autoDetectProcesses: boolean;
  soundEnabled: boolean;
  launchAtStartup: boolean;
  glassOpacity: number;
}

export interface IslandStateSnapshot {
  agents: Record<AgentId, AgentState>;
  pendingApprovals: ApprovalRequest[];
  activityLog: ActivityLogItem[];
  settings: IslandSettings;
  bridgeUrl: string;
  hookScriptPath: string;
}

export interface IslandAPI {
  getState: () => Promise<IslandStateSnapshot>;
  onStateChange: (callback: (state: IslandStateSnapshot) => void) => () => void;
  setIgnoreMouseEvents: (ignore: boolean) => void;
  resolveApproval: (id: string, decision: ApprovalDecision) => Promise<void>;
  simulateApproval: (agent?: AgentId) => Promise<void>;
  simulateDualActivity: () => Promise<void>;
  toggleAgentActive: (agent: AgentId) => Promise<void>;
  setPinnedAgents: (pair: [AgentId, AgentId]) => Promise<void>;
  updateSettings: (partial: Partial<IslandSettings>) => Promise<void>;
  installClaudeHook: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  copyToClipboard: (text: string) => void;
  quitApp: () => void;
}

declare global {
  interface Window {
    islandAPI: IslandAPI;
  }
}
