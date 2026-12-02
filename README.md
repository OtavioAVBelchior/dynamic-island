# Dynamic Island for Windows 11 — Liquid Glass AI Agents Hub

Uma **Dynamic Island** nativa para **Windows 11** com estética **Apple Liquid Glass**, física de mola (spring animations) e integração direta com agentes de IA como **Claude Code**, **Antigravity (AGY)**, **OpenAI Codex**, **Grok** e **Gemini CLI**.

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Platform: Windows 11](https://img.shields.io/badge/Platform-Windows%2011-0078D6.svg)
![Stack: Electron + React + TypeScript](https://img.shields.io/badge/Stack-Electron%20%2B%20React%20%2B%20TS-61DAFB.svg)

---

## Principais Recursos

- **Estética Apple Liquid Glass**: vidro translúcido em camadas com `backdrop-filter`, brilho especular superior, aura dinâmica nas cores dos agentes ativos e animações suaves com Framer Motion.
- **Modo Dual-Agent na Pílula**: exibe simultaneamente as **2 logos** dos agentes ativos (ex.: **Claude + AGY**, **Claude + Codex**, **AGY + Grok**) com indicador de status em tempo real e ondas de atividade.
- **Notificações Interativas de Aprovação**: quando um agente precisa de aprovação (executar comando no terminal, editar arquivo, deploy, etc.), a ilha expande automaticamente no topo da tela com os detalhes e botões **Aprovar** (`Enter`) / **Recusar** (`Esc`).
- **Bridge HTTP Local (`127.0.0.1:47891`)**: qualquer CLI, hook ou script pode enviar status e aguardar aprovações via REST API com long-polling (`?wait=true`).
- **Instalador 1-Click para Claude Code**: configura automaticamente os hooks `PreToolUse`, `Notification` e `Stop` em `~/.claude/settings.json`.
- **Detector Automático de Processos**: identifica processos locais de `claude`, `agy`, `codex`, `grok` e `gemini` no Windows.
- **Click-Through Inteligente + System Tray**: a área transparente ao redor da ilha não bloqueia cliques na sua tela.
- **App `.exe` para Windows**: gera tanto executável **Portable `.exe`** quanto instalador **NSIS `.exe`**.

---

## Como Rodar em Desenvolvimento

```bash
npm install
npm run dev
```

## Como Gerar o `.exe` (Windows)

```bash
# Gera Portable .exe e Instalador NSIS .exe na pasta release/
npm run dist:win

# Ou apenas o Portable .exe
npm run dist:portable
```

Os executáveis serão gerados em `release/`:
- `Dynamic-Island-1.0.0-portable.exe` (clique e use, sem instalar)
- `Dynamic-Island-1.0.0-x64-nsis.exe` (instalador completo com atalho)

---

## Vinculando seus Agentes de IA

A Dynamic Island roda uma bridge local em `http://127.0.0.1:47891`.

### 1. Claude Code (Automático)
Clique na ilha → aba **Vincular** → **Instalar Hook**.
Ou use o exemplo em [`integrations/claude-settings.example.json`](./integrations/claude-settings.example.json).

### 2. Antigravity (AGY) / Codex / Scripts CLI
Use o helper universal [`integrations/island-hook.mjs`](./integrations/island-hook.mjs):

```bash
# Enviar status de atividade
node integrations/island-hook.mjs --agent agy --event status --task "Refatorando API"

# Pedir aprovação interativa (bloqueia até o usuário clicar Aprovar/Recusar na ilha)
node integrations/island-hook.mjs --agent codex --event approval --tool Shell --command "npm run deploy"
```

### 3. Grok ou Qualquer Agente via REST API

**Atualizar status do agente:**
```bash
curl -X POST http://127.0.0.1:47891/api/agent/status \
  -H "Content-Type: application/json" \
  -d '{"agent":"grok","status":"working","task":"Analisando logs de produção"}'
```

**Solicitar aprovação interativa (long-polling com `?wait=true`):**
```bash
curl -X POST "http://127.0.0.1:47891/api/approval?wait=true" \
  -H "Content-Type: application/json" \
  -d '{"agent":"claude","tool":"Bash","title":"Executar migration","command":"npx prisma migrate deploy","severity":"warning"}'
```

Resposta quando o usuário clica na ilha:
```json
{
  "ok": true,
  "id": "...",
  "decision": "allow",
  "decidedAt": 1764699999000
}
```

---

## Arquitetura do Projeto

```text
├── electron/
│   ├── main.ts            # Janela overlay transparente, System Tray e IPC
│   ├── preload.ts         # Bridge segura contextIsolation
│   ├── bridgeServer.ts    # Servidor HTTP local (status & approval long-polling)
│   └── processScanner.ts  # Detecção automática de agentes no Windows
├── src/
│   ├── components/
│   │   ├── DynamicIsland.tsx  # Pílula Liquid Glass, notificações e painel
│   │   └── AgentLogos.tsx     # Logos SVG vetoriais (Claude, AGY, Codex, Grok, Gemini)
│   └── styles/index.css       # Design system Apple Liquid Glass
├── integrations/
│   ├── island-hook.mjs                # CLI universal para hooks de agentes
│   └── claude-settings.example.json   # Exemplo de hooks do Claude Code
├── shared/types.ts        # Contratos TypeScript compartilhados
└── scripts/               # Build Electron (esbuild) e gerador de ícones (.ico/.png)
```

---

## Contribuindo

Contribuições são muito bem-vindas! Veja [`CONTRIBUTING.md`](./CONTRIBUTING.md) para detalhes de como abrir issues, sugerir integrações de novos agentes ou enviar Pull Requests.

## Licença

Distribuído sob a licença **MIT**. Veja [`LICENSE`](./LICENSE) para mais informações.
