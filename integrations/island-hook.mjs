#!/usr/bin/env node
/**
 * Dynamic Island Universal AI Agent Hook
 * Fires ONLY when an agent genuinely needs human approval or attention (ignores auto-approved tools).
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
  let payload = {};
  if (rawStdin.trim()) {
    try {
      payload = JSON.parse(rawStdin);
    } catch {
      payload = { message: rawStdin.trim() };
    }
  }

  const project =
    args.project ||
    (payload.cwd ? String(payload.cwd).split(/[\\/]/).pop() : undefined) ||
    process.cwd().split(/[\\/]/).pop();

  try {
    // Claude Code PermissionRequest hook: ONLY fires when human approval is genuinely required
    if (event === 'permission' || event === 'approval') {
      const tool = args.tool || payload.tool_name || payload.tool || 'Tool';
      const input = payload.tool_input || payload.input || {};
      const command =
        args.command ||
        input.command ||
        input.file_path ||
        input.path ||
        (typeof input === 'string' ? input : JSON.stringify(input).slice(0, 200)) ||
        'Ação solicitada pelo agente';
      const title = args.title || `Permitir ${tool}?`;

      const res = await fetch(`${baseUrl}/api/approval?wait=true`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent,
          tool,
          title,
          command,
          project,
          severity: /rm\s+-rf|drop\s+table|--force|prod/i.test(String(command))
            ? 'danger'
            : 'normal',
        }),
      });

      if (!res.ok) process.exit(0);
      const data = await res.json();

      // Return structured Claude Code PermissionRequest decision JSON
      if (event === 'permission') {
        const behavior = data.decision === 'allow' ? 'allow' : 'deny';
        process.stdout.write(
          JSON.stringify({
            hookSpecificOutput: {
              hookEventName: 'PermissionRequest',
              decision: {
                behavior,
                ...(behavior === 'deny'
                  ? { message: 'Recusado pelo usuário na Dynamic Island.' }
                  : {}),
              },
            },
          })
        );
        process.exit(0);
      }

      if (data.decision === 'deny') {
        console.error('Recusado pelo usuário na Dynamic Island.');
        process.exit(2);
      }
      process.exit(0);
    }

    // Claude Code Notification hook: ignore non-interactive notifications
    if (event === 'notification') {
      const nType = String(payload.notification_type || '');
      if (nType && !/permission_prompt|elicitation_dialog/i.test(nType)) {
        process.exit(0);
      }
      await fetch(`${baseUrl}/api/approval`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent,
          tool: nType === 'elicitation_dialog' ? 'Pergunta' : 'Permissão',
          title: payload.title || 'Claude precisa da sua atenção',
          command: payload.message || 'Confirme no terminal para continuar',
          project,
          severity: 'normal',
        }),
      });
      process.exit(0);
    }

    if (event === 'stop') {
      await fetch(`${baseUrl}/api/agent/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent,
          status: 'done',
          task: args.task || 'Concluído',
          project,
          active: true,
        }),
      });
      process.exit(0);
    }

    await fetch(`${baseUrl}/api/agent/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent,
        status: args.status || 'working',
        task: args.task || payload.message || 'Trabalhando...',
        project,
        active: true,
      }),
    });
  } catch {
    process.exit(0);
  }
}

main();
