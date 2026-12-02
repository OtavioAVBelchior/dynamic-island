import {
  app,
  BrowserWindow,
  clipboard,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  Tray,
} from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import { AgentBridgeServer } from './bridgeServer';
import { scanRunningAgentProcesses } from './processScanner';
import type {
  ActivityLogItem,
  AgentId,
  AgentState,
  ApprovalDecision,
  ApprovalRequest,
  IslandSettings,
  IslandStateSnapshot,
} from '../shared/types';

const DEFAULT_PORT = 47891;
const WINDOW_WIDTH = 380;
const WINDOW_HEIGHT = 360;

const AGENT_META: Record<AgentId, { name: string; shortName: string }> = {
  claude: { name: 'Claude Code', shortName: 'Claude' },
  agy: { name: 'Antigravity', shortName: 'AGY' },
  codex: { name: 'OpenAI Codex', shortName: 'Codex' },
  grok: { name: 'Grok', shortName: 'Grok' },
  gemini: { name: 'Gemini CLI', shortName: 'Gemini' },
  custom: { name: 'Custom Agent', shortName: 'Agent' },
};

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let bridgeServer: AgentBridgeServer | null = null;
let processScanTimer: NodeJS.Timeout | null = null;
let activeBridgePort = DEFAULT_PORT;

const settingsPath = path.join(app.getPath('userData'), 'island-settings.json');

let settings: IslandSettings = {
  bridgePort: DEFAULT_PORT,
  pinnedAgents: ['claude', 'agy'],
  autoDetectProcesses: true,
  soundEnabled: true,
  launchAtStartup: false,
  glassOpacity: 0.78,
};

function loadSettings() {
  try {
    if (fs.existsSync(settingsPath)) {
      const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      settings = { ...settings, ...parsed };
    }
  } catch {
    // ignore corrupted settings
  }
}

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

const agents: Record<AgentId, AgentState> = {
  claude: {
    id: 'claude',
    name: AGENT_META.claude.name,
    shortName: AGENT_META.claude.shortName,
    status: 'working',
    task: 'Pronto para vincular',
    active: true,
    updatedAt: Date.now(),
  },
  agy: {
    id: 'agy',
    name: AGENT_META.agy.name,
    shortName: AGENT_META.agy.shortName,
    status: 'working',
    task: 'Pronto para vincular',
    active: true,
    updatedAt: Date.now(),
  },
  codex: {
    id: 'codex',
    name: AGENT_META.codex.name,
    shortName: AGENT_META.codex.shortName,
    status: 'idle',
    task: 'Aguardando conexão',
    active: false,
    updatedAt: Date.now(),
  },
  grok: {
    id: 'grok',
    name: AGENT_META.grok.name,
    shortName: AGENT_META.grok.shortName,
    status: 'idle',
    task: 'Aguardando conexão',
    active: false,
    updatedAt: Date.now(),
  },
  gemini: {
    id: 'gemini',
    name: AGENT_META.gemini.name,
    shortName: AGENT_META.gemini.shortName,
    status: 'idle',
    task: 'Aguardando conexão',
    active: false,
    updatedAt: Date.now(),
  },
  custom: {
    id: 'custom',
    name: AGENT_META.custom.name,
    shortName: AGENT_META.custom.shortName,
    status: 'idle',
    task: 'Webhook disponível',
    active: false,
    updatedAt: Date.now(),
  },
};

let pendingApprovals: ApprovalRequest[] = [];
let activityLog: ActivityLogItem[] = [
  {
    id: crypto.randomUUID(),
    agent: 'claude',
    message: 'Dynamic Island iniciada • Bridge HTTP ativa',
    kind: 'info',
    timestamp: Date.now(),
  },
];

function getHookScriptPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'integrations', 'island-hook.mjs');
  }
  return path.join(app.getAppPath(), 'integrations', 'island-hook.mjs');
}

function getIconPath(): string {
  const candidates = [
    path.join(process.resourcesPath || '', 'build', 'icon.ico'),
    path.join(process.resourcesPath || '', 'build', 'icon.png'),
    path.join(app.getAppPath(), 'build', 'icon.ico'),
    path.join(app.getAppPath(), 'build', 'icon.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

function pushLog(agent: AgentId, message: string, kind: ActivityLogItem['kind']) {
  activityLog = [
    {
      id: crypto.randomUUID(),
      agent,
      message,
      kind,
      timestamp: Date.now(),
    },
    ...activityLog,
  ].slice(0, 25);
}

function getSnapshot(): IslandStateSnapshot {
  return {
    agents: structuredClone(agents),
    pendingApprovals: [...pendingApprovals],
    activityLog: [...activityLog],
    settings: { ...settings },
    bridgeUrl: `http://127.0.0.1:${activeBridgePort}`,
    hookScriptPath: getHookScriptPath(),
  };
}

function broadcastState() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('island:state-updated', getSnapshot());
  }
}

let selectedDisplayId: number | null = null;

function getTargetDisplay() {
  const all = screen.getAllDisplays();
  if (selectedDisplayId !== null) {
    const found = all.find((d) => d.id === selectedDisplayId);
    if (found) return found;
  }
  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
}

function positionWindowTopCenter(win: BrowserWindow) {
  const target = getTargetDisplay();
  selectedDisplayId = target.id;
  const { x, y, width } = target.bounds;
  const targetX = Math.round(x + (width - WINDOW_WIDTH) / 2);
  const targetY = y;
  win.setBounds({
    x: targetX,
    y: targetY,
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    focusable: true,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setIgnoreMouseEvents(true, { forward: true });
  positionWindowTopCenter(mainWindow);

  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error('[DynamicIsland] did-fail-load:', code, desc, url);
  });

  mainWindow.webContents.on('console-message', (_e, level, message) => {
    if (level >= 2) {
      console.error('[DynamicIsland Renderer]', message);
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    positionWindowTopCenter(mainWindow);
    mainWindow.showInactive();
    mainWindow.moveTop();
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
  if (!app.isPackaged && process.env.NODE_ENV !== 'production') {
    mainWindow.loadURL(devUrl).catch(() => {
      mainWindow?.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
    });
  } else {
    mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
  }

  screen.on('display-metrics-changed', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      positionWindowTopCenter(mainWindow);
    }
  });
}

function createTray() {
  const iconPath = getIconPath();
  const icon = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();

  tray = new Tray(icon);
  tray.setToolTip('Dynamic Island — AI Agents Hub');

  const rebuildMenu = () => {
    const isVisible = mainWindow?.isVisible() ?? true;
    const displays = screen.getAllDisplays();
    const monitorItems = displays.map((d, idx) => ({
      label: `Monitor ${idx + 1} (${d.bounds.width}x${d.bounds.height})${
        d.id === selectedDisplayId ? ' ✓' : ''
      }`,
      click: () => {
        selectedDisplayId = d.id;
        if (mainWindow && !mainWindow.isDestroyed()) {
          positionWindowTopCenter(mainWindow);
          mainWindow.showInactive();
          mainWindow.moveTop();
        }
        rebuildMenu();
      },
    }));

    const contextMenu = Menu.buildFromTemplate([
      {
        label: isVisible ? 'Ocultar Dynamic Island' : 'Mostrar Dynamic Island',
        click: () => {
          if (!mainWindow) return;
          if (mainWindow.isVisible()) mainWindow.hide();
          else {
            positionWindowTopCenter(mainWindow);
            mainWindow.showInactive();
          }
          rebuildMenu();
        },
      },
      {
        label: 'Escolher Monitor',
        submenu: monitorItems,
      },
      { type: 'separator' },
      {
        label: 'Testar Notificação de Aprovação (Claude)',
        click: () => triggerSimulatedApproval('claude'),
      },
      {
        label: 'Testar Notificação de Aprovação (AGY)',
        click: () => triggerSimulatedApproval('agy'),
      },
      {
        label: 'Testar Notificação de Aprovação (Codex)',
        click: () => triggerSimulatedApproval('codex'),
      },
      {
        label: 'Simular Dual-Agent Ativo',
        click: () => triggerDualSimulation(),
      },
      { type: 'separator' },
      {
        label: `Bridge Local: 127.0.0.1:${activeBridgePort}`,
        enabled: false,
      },
      {
        label: 'Copiar URL da Bridge',
        click: () => clipboard.writeText(`http://127.0.0.1:${activeBridgePort}`),
      },
      { type: 'separator' },
      {
        label: 'Sair',
        click: () => app.quit(),
      },
    ]);
    tray?.setContextMenu(contextMenu);
  };

  rebuildMenu();
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      positionWindowTopCenter(mainWindow);
      mainWindow.showInactive();
    } else {
      mainWindow.showInactive();
    }
  });
}

function triggerSimulatedApproval(preferredAgent?: AgentId) {
  const samples: Array<Omit<ApprovalRequest, 'id' | 'createdAt'>> = [
    {
      agent: 'claude',
      agentName: 'Claude Code',
      title: 'Executar comando no terminal',
      tool: 'Bash',
      command: 'npm run build && git push origin main',
      project: 'Dynamic-island',
      severity: 'warning',
    },
    {
      agent: 'agy',
      agentName: 'Antigravity',
      title: 'Aplicar alterações de arquivo',
      tool: 'EditFile',
      command: 'src/components/DynamicIsland.tsx (+48 -12)',
      project: 'Dynamic-island',
      severity: 'normal',
    },
    {
      agent: 'codex',
      agentName: 'OpenAI Codex',
      title: 'Instalar pacote externo',
      tool: 'Shell',
      command: 'npm install framer-motion lucide-react',
      project: 'api-gateway',
      severity: 'normal',
    },
    {
      agent: 'grok',
      agentName: 'Grok Agent',
      title: 'Deploy em produção',
      tool: 'Deploy',
      command: 'vercel deploy --prod --yes',
      project: 'landing-v2',
      severity: 'danger',
    },
  ];

  const chosen = preferredAgent
    ? samples.find((s) => s.agent === preferredAgent) || samples[0]
    : samples[Math.floor(Math.random() * samples.length)];

  const req: ApprovalRequest = {
    ...chosen,
    id: crypto.randomUUID(),
    createdAt: Date.now(),
  };

  handleIncomingApproval(req);
}

function triggerDualSimulation() {
  const [first, second] = settings.pinnedAgents;
  agents[first] = {
    ...agents[first],
    active: true,
    status: 'working',
    task: 'Refatorando arquitetura Liquid Glass',
    project: 'Dynamic-island',
    updatedAt: Date.now(),
  };
  agents[second] = {
    ...agents[second],
    active: true,
    status: 'thinking',
    task: 'Revisando PR e rodando testes',
    project: 'Dynamic-island',
    updatedAt: Date.now(),
  };
  pushLog(first, 'Modo dual-agent ativado', 'status');
  broadcastState();
}

function handleIncomingApproval(req: ApprovalRequest) {
  pendingApprovals = [req, ...pendingApprovals.filter((a) => a.id !== req.id)];
  agents[req.agent] = {
    ...agents[req.agent],
    active: true,
    status: 'waiting_approval',
    task: `${req.tool}: ${req.title}`,
    project: req.project || agents[req.agent].project,
    updatedAt: Date.now(),
  };
  pushLog(req.agent, `Aguardando aprovação: ${req.tool}`, 'status');
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (!mainWindow.isVisible()) mainWindow.showInactive();
  }
  broadcastState();
}

function resolveApprovalInternal(id: string, decision: ApprovalDecision) {
  const existing = pendingApprovals.find((a) => a.id === id);
  pendingApprovals = pendingApprovals.filter((a) => a.id !== id);
  bridgeServer?.resolveWaiter(id, decision);

  if (existing) {
    const stillHasPending = pendingApprovals.some(
      (a) => a.agent === existing.agent
    );
    agents[existing.agent] = {
      ...agents[existing.agent],
      status: stillHasPending ? 'waiting_approval' : 'working',
      task:
        decision === 'allow'
          ? `Aprovado: ${existing.tool}`
          : `Recusado: ${existing.tool}`,
      updatedAt: Date.now(),
    };
    pushLog(
      existing.agent,
      `${decision === 'allow' ? 'Aprovado' : 'Recusado'} (${existing.tool})`,
      decision === 'allow' ? 'approval_allowed' : 'approval_denied'
    );
  }
  broadcastState();
}

async function startBridge() {
  bridgeServer = new AgentBridgeServer(settings.bridgePort, {
    onAgentStatus: ({ agent, status, task, project, model, active }) => {
      agents[agent] = {
        ...agents[agent],
        status,
        task: task ?? agents[agent].task,
        project: project ?? agents[agent].project,
        model: model ?? agents[agent].model,
        active: active ?? true,
        updatedAt: Date.now(),
      };
      if (task) {
        pushLog(agent, task, 'status');
      }
      broadcastState();
    },
    onApprovalRequest: (req) => {
      handleIncomingApproval(req);
    },
    onApprovalResolved: (id, decision) => {
      resolveApprovalInternal(id, decision);
    },
    getPublicState: () => getSnapshot(),
  });

  activeBridgePort = await bridgeServer.start();
}

function startProcessScanner() {
  const runScan = async () => {
    if (!settings.autoDetectProcesses) return;
    const detected = await scanRunningAgentProcesses();
    let changed = false;

    for (const id of Object.keys(agents) as AgentId[]) {
      const isRunning = detected.has(id);
      if (agents[id].detectedByProcess !== isRunning) {
        agents[id].detectedByProcess = isRunning;
        if (isRunning) {
          agents[id].active = true;
          if (agents[id].status === 'idle') {
            agents[id].status = 'working';
            agents[id].task = 'Processo local detectado';
          }
        }
        changed = true;
      }
    }

    if (changed) {
      broadcastState();
    }
  };

  runScan();
  processScanTimer = setInterval(runScan, 30000);
}

function installClaudeCodeHook(): { ok: boolean; path?: string; error?: string } {
  try {
    const claudeDir = path.join(os.homedir(), '.claude');
    const claudeSettingsFile = path.join(claudeDir, 'settings.json');
    fs.mkdirSync(claudeDir, { recursive: true });

    let existing: Record<string, unknown> = {};
    if (fs.existsSync(claudeSettingsFile)) {
      existing = JSON.parse(fs.readFileSync(claudeSettingsFile, 'utf8'));
    }

    const hookScript = getHookScriptPath().replace(/\\/g, '/');
    const hookCmd = `node "${hookScript}" --agent claude --port ${activeBridgePort}`;

    const hooks = (existing.hooks as Record<string, unknown>) || {};

    // Remove noisy PreToolUse hook if previously installed (it fires on auto-approved tools!)
    if (Array.isArray(hooks.PreToolUse)) {
      hooks.PreToolUse = hooks.PreToolUse.filter(
        (entry: unknown) => !JSON.stringify(entry).includes('island-hook.mjs')
      );
      if ((hooks.PreToolUse as unknown[]).length === 0) {
        delete hooks.PreToolUse;
      }
    }

    // PermissionRequest ONLY fires when Claude Code genuinely needs human approval (skips auto-approved tools)
    hooks.PermissionRequest = [
      {
        hooks: [
          {
            type: 'command',
            command: `${hookCmd} --event permission`,
          },
        ],
      },
    ];

    // Notification fires only when Claude explicitly prompts for user attention
    hooks.Notification = [
      {
        matcher: 'permission_prompt|elicitation_dialog',
        hooks: [
          {
            type: 'command',
            command: `${hookCmd} --event notification`,
          },
        ],
      },
    ];

    hooks.Stop = [
      {
        hooks: [
          {
            type: 'command',
            command: `${hookCmd} --event stop`,
          },
        ],
      },
    ];

    existing.hooks = hooks;
    fs.writeFileSync(
      claudeSettingsFile,
      JSON.stringify(existing, null, 2),
      'utf8'
    );
    pushLog('claude', 'Hooks do Claude instalados (somente aprovação real)', 'info');
    broadcastState();
    return { ok: true, path: claudeSettingsFile };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Falha ao instalar hook',
    };
  }
}

function registerIpc() {
  ipcMain.handle('island:get-state', () => getSnapshot());

  ipcMain.on('island:set-ignore-mouse', (_event, ignore: boolean) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (ignore) {
      mainWindow.setIgnoreMouseEvents(true, { forward: true });
    } else {
      mainWindow.setIgnoreMouseEvents(false);
    }
  });

  ipcMain.handle(
    'island:resolve-approval',
    (_event, { id, decision }: { id: string; decision: ApprovalDecision }) => {
      resolveApprovalInternal(id, decision);
    }
  );

  ipcMain.handle('island:simulate-approval', (_event, agent?: AgentId) => {
    triggerSimulatedApproval(agent);
  });

  ipcMain.handle('island:simulate-dual', () => {
    triggerDualSimulation();
  });

  ipcMain.handle('island:toggle-agent', (_event, agent: AgentId) => {
    agents[agent].active = !agents[agent].active;
    agents[agent].status = agents[agent].active ? 'working' : 'idle';
    agents[agent].task = agents[agent].active
      ? 'Ativo na ilha'
      : 'Desconectado';
    agents[agent].updatedAt = Date.now();
    broadcastState();
  });

  ipcMain.handle('island:set-pinned', (_event, pair: [AgentId, AgentId]) => {
    settings.pinnedAgents = pair;
    agents[pair[0]].active = true;
    agents[pair[1]].active = true;
    saveSettings();
    broadcastState();
  });

  ipcMain.handle(
    'island:update-settings',
    (_event, partial: Partial<IslandSettings>) => {
      settings = { ...settings, ...partial };
      if (typeof partial.launchAtStartup === 'boolean' && app.isPackaged) {
        app.setLoginItemSettings({ openAtLogin: partial.launchAtStartup });
      }
      saveSettings();
      broadcastState();
    }
  );

  ipcMain.handle('island:install-claude-hook', () => installClaudeCodeHook());

  ipcMain.on('island:copy', (_event, text: string) => {
    clipboard.writeText(text);
  });

  ipcMain.on('island:quit', () => {
    app.quit();
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      positionWindowTopCenter(mainWindow);
      mainWindow.showInactive();
    }
  });

  app.whenReady().then(async () => {
    loadSettings();
    registerIpc();
    await startBridge();
    createWindow();
    createTray();
    startProcessScanner();
  });

  app.on('before-quit', () => {
    if (processScanTimer) clearInterval(processScanTimer);
    bridgeServer?.stop();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
