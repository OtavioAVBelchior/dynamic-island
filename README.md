# Dynamic Island for Windows 11 — Native C# / .NET 8 (WPF)

Uma **Dynamic Island** nativa, ultraleve e fluida para **Windows 11**, construída em **C# / .NET 8 (WPF com aceleração DirectX)**, estética **Liquid Glass**, auto-hide inteligente e integração direta com agentes de IA (**Claude Code**, **Antigravity / AGY**, **OpenAI Codex**, **Grok** e **Gemini CLI**).

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Platform: Windows 11](https://img.shields.io/badge/Platform-Windows%2011-0078D6.svg)
![Engine: C# / .NET 8 WPF](https://img.shields.io/badge/Engine-C%23%20%2F%20.NET%208%20WPF-512BD4.svg)

---

## Preview

| Pílula Slim (Dual-Agent) | Notificação de Aprovação Real | Painel de Controle |
| :---: | :---: | :---: |
| ![Compact Pill](./docs/screenshots/compact-pill.png) | ![Approval Notification](./docs/screenshots/approval-notification.png) | ![Expanded Panel](./docs/screenshots/expanded-panel.png) |

---

## Por que Nativo (.NET 8 WPF)?

- **Ultraleve:** sem Chromium/Electron — consome apenas uma fração de RAM (~30–45 MB), processo único, e gera um executável `.exe` de ~430 KB.
- **Fluidez nível macOS:** animações elásticas com aceleração DirectX nativa (60/120fps) e zero travadas.
- **Auto-Hide Inteligente:** quando ociosa, recolhe-se para uma barra mínima quase invisível na borda superior da tela e desliza suavemente ao aproximar o mouse ou ao receber uma notificação real.
- **Somente Aprovações Reais no Claude Code:** usa o hook `PermissionRequest` + `Notification` filtrado (`permission_prompt|elicitation_dialog`) — **ignora ferramentas auto-approved** e só aparece quando o Claude realmente precisa de você.
- **Multi-Monitor Nativo:** abre no monitor onde está o cursor e permite trocar de monitor pelo ícone na bandeja do sistema (System Tray).
- **Modo Dual-Agent:** exibe as 2 logos vetoriais dos agentes ativos na pílula com ondas animadas ao vivo.

---

## Como Compilar o `.exe`

Pré-requisito: [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) no Windows 11.

```powershell
# Compila o executável único em release-native/DynamicIsland.exe
dotnet publish DynamicIsland/DynamicIsland.csproj -c Release -r win-x64 -o release-native
```

Para executar em desenvolvimento:
```powershell
dotnet run --project DynamicIsland/DynamicIsland.csproj
```

---

## Vinculando seus Agentes de IA

A Dynamic Island roda uma bridge HTTP nativa (`HttpListener`) em `http://127.0.0.1:47891`.

### 1. Claude Code (1-Click, sem auto-approve)
Clique na ilha → aba **Vincular** → **Instalar** (ou pelo menu da bandeja do Windows).
Isso configura automaticamente `PermissionRequest`, `Notification` (filtrado) e `Stop` em `~/.claude/settings.json` — removendo qualquer `PreToolUse` barulhento.

### 2. Antigravity (AGY) / Codex / Scripts CLI
Use o helper [`integrations/island-hook.mjs`](./integrations/island-hook.mjs):

```bash
# Atualizar status
node integrations/island-hook.mjs --agent agy --event status --task "Refatorando API"

# Pedir aprovação interativa (aguarda clique em Aprovar / Recusar na ilha)
node integrations/island-hook.mjs --agent codex --event approval --tool Shell --command "npm run deploy"
```

### 3. Grok ou Qualquer Agente via REST API

```bash
curl -X POST "http://127.0.0.1:47891/api/approval?wait=true" \
  -H "Content-Type: application/json" \
  -d '{"agent":"grok","tool":"Deploy","title":"Confirmar deploy","command":"vercel --prod"}'
```

---

## Estrutura do Projeto

```text
├── DynamicIsland/
│   ├── DynamicIsland.csproj       # Projeto .NET 8 WPF (single-file .exe)
│   ├── MainWindow.xaml(.cs)       # Liquid Glass slim, animações elásticas, auto-hide e tray
│   ├── UI/AgentLogos.cs           # Logos vetoriais XAML (Claude, AGY, Codex, Grok, Gemini)
│   ├── Services/
│   │   ├── BridgeServer.cs        # Servidor HTTP nativo com long-polling (?wait=true)
│   │   ├── ClaudeHookInstaller.cs # Instalador 1-click (PermissionRequest sem auto-approve)
│   │   └── ProcessWatcher.cs      # Scanner nativo de processos (~2ms, zero stutter)
│   └── Models/AgentModels.cs      # Modelos e catálogo de agentes
├── integrations/
│   └── island-hook.mjs            # CLI universal para hooks (Claude, AGY, Codex, Grok)
├── build/icon.ico                 # Ícone Liquid Glass do app
└── LICENSE                        # MIT
```

## Licença

Distribuído sob a licença **MIT**. Veja [`LICENSE`](./LICENSE).
