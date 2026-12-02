#!/usr/bin/env node
/**
 * Dynamic Island Universal AI Agent Hook
 * Works with Claude Code, Antigravity (AGY), OpenAI Codex, Grok, Gemini CLI, or custom scripts.
 *
 * Usage:
 *   node island-hook.mjs --agent claude --event approval --tool Bash --command "npm test"
 *   node island-hook.mjs --agent agy --event status --task "Building UI"
 */

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

async function readStdin() {
  if (process.stdin.isTTY) return '';
  return new Promise((resolve) => {
    let data = '';
    const timer = setTimeout(() => resolve(data), 250);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => {
      clearTimeout(timer);
      resolve(data);
    });
    process.stdin.on('error', () => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const agent = String(args.agent || 'claude');
  const event = String(args.event || 'status');
  const port = Number(args.port || process.env.DYNAMIC_ISLAND_PORT || 47891);
  const baseUrl = `http://127.0.0.1:${port}`;

  const rawStdin = await readStdin();
  let stdinPayload = {};
  if (rawStdin.trim()) {
    try {
      stdinPayload = JSON.parse(rawStdin);
    } catch {
      stdinPayload = { message: rawStdin.trim() };
    }
  }

  const project =
    args.project ||
    (stdinPayload.cwd ? String(stdinPayload.cwd).split(/[\\/]/).pop() : undefined) ||
    process.cwd().split(/[\\/]/).pop();

  try {
    if (event === 'approval') {
      const tool =
        args.tool ||
        stdinPayload.tool_name ||
        stdinPayload.tool ||
        'Tool';
      const input = stdinPayload.tool_input || stdinPayload.input || {};
      const command =
        args.command ||
        input.command ||
        input.file_path ||
        input.path ||
        (typeof input === 'string' ? input : JSON.stringify(input).slice(0, 220)) ||
        'Ação solicitada pelo agente';
      const title =
        args.title ||
        `Permitir ${tool}?`;

      const res = await fetch(`${baseUrl}/api/approval?wait=true`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent,
          tool,
          title,
          command,
          project,
          severity: /rm\s+-rf|drop\s+table|force|prod/i.test(String(command))
            ? 'danger'
            : 'normal',
        }),
      });

      if (!res.ok) process.exit(0);
      const data = await res.json();
      if (data.decision === 'deny') {
        console.error('Ação recusada pelo usuário na Dynamic Island.');
        process.exit(2);
      }
      process.exit(0);
    }

    if (event === 'stop') {
      await fetch(`${baseUrl}/api/agent/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent,
          status: 'done',
          task: args.task || 'Tarefa concluída',
          project,
          active: true,
        }),
      });
      process.exit(0);
    }

    // Default: status update
    await fetch(`${baseUrl}/api/agent/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent,
        status: args.status || 'working',
        task:
          args.task ||
          stdinPayload.message ||
          stdinPayload.title ||
          'Trabalhando...',
        project,
        active: true,
      }),
    });
  } catch {
    // Fail open if Dynamic Island is not currently running
    process.exit(0);
  }
}

main();
