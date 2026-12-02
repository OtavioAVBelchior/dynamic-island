import { execFile } from 'node:child_process';
import type { AgentId } from '../shared/types';

interface ProcessSignature {
  agent: AgentId;
  patterns: RegExp[];
}

const SIGNATURES: ProcessSignature[] = [
  {
    agent: 'claude',
    patterns: [/\bclaude(\.exe|\.cmd)?\b/i, /@anthropic-ai[\\/]+claude-code/i],
  },
  {
    agent: 'agy',
    patterns: [/\bagy(\.exe|\.cmd)?\b/i, /antigravity/i],
  },
  {
    agent: 'codex',
    patterns: [/\bcodex(\.exe|\.cmd)?\b/i, /@openai[\\/]+codex/i],
  },
  {
    agent: 'grok',
    patterns: [/\bgrok(\.exe|\.cmd)?\b/i, /xai-grok/i],
  },
  {
    agent: 'gemini',
    patterns: [/\bgemini(\.exe|\.cmd)?\b/i, /@google[\\/]+gemini-cli/i],
  },
];

export function scanRunningAgentProcesses(): Promise<Set<AgentId>> {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve(new Set());
      return;
    }

    const psScript =
      'Get-CimInstance Win32_Process | Select-Object Name, CommandLine | ForEach-Object { "$($_.Name) $($_.CommandLine)" }';

    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 4000, maxBuffer: 2 * 1024 * 1024, windowsHide: true },
      (err, stdout) => {
        const found = new Set<AgentId>();
        if (err || !stdout) {
          resolve(found);
          return;
        }
        const lines = stdout.split(/\r?\n/);
        for (const line of lines) {
          // Avoid matching our own Dynamic Island process
          if (/dynamic-island/i.test(line)) continue;
          for (const sig of SIGNATURES) {
            if (sig.patterns.some((re) => re.test(line))) {
              found.add(sig.agent);
            }
          }
        }
        resolve(found);
      }
    );
  });
}
