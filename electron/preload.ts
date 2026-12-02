import { contextBridge, ipcRenderer } from 'electron';
import type {
  AgentId,
  ApprovalDecision,
  IslandAPI,
  IslandSettings,
  IslandStateSnapshot,
} from '../shared/types';

const api: IslandAPI = {
  getState: () => ipcRenderer.invoke('island:get-state'),
  onStateChange: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: IslandStateSnapshot) => {
      callback(state);
    };
    ipcRenderer.on('island:state-updated', listener);
    return () => {
      ipcRenderer.removeListener('island:state-updated', listener);
    };
  },
  setIgnoreMouseEvents: (ignore: boolean) => {
    ipcRenderer.send('island:set-ignore-mouse', ignore);
  },
  resolveApproval: (id: string, decision: ApprovalDecision) =>
    ipcRenderer.invoke('island:resolve-approval', { id, decision }),
  simulateApproval: (agent?: AgentId) =>
    ipcRenderer.invoke('island:simulate-approval', agent),
  simulateDualActivity: () => ipcRenderer.invoke('island:simulate-dual'),
  toggleAgentActive: (agent: AgentId) =>
    ipcRenderer.invoke('island:toggle-agent', agent),
  setPinnedAgents: (pair: [AgentId, AgentId]) =>
    ipcRenderer.invoke('island:set-pinned', pair),
  updateSettings: (partial: Partial<IslandSettings>) =>
    ipcRenderer.invoke('island:update-settings', partial),
  installClaudeHook: () => ipcRenderer.invoke('island:install-claude-hook'),
  copyToClipboard: (text: string) => ipcRenderer.send('island:copy', text),
  quitApp: () => ipcRenderer.send('island:quit'),
};

contextBridge.exposeInMainWorld('islandAPI', api);
