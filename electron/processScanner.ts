import { execFile } from 'node:child_process';
import type { AgentId } from '../shared/types';

const IMAGE_SIGNATURES: Array<{ agent: AgentId; pattern: RegExp }> = [
  { agent: 'claude', pattern: /^"?claude(\.exe)?"?$/i },
  { agent: 'agy', pattern: /^"?(agy|antigravity)(\.exe)?"?$/i },
  { agent: 'codex', pattern: /^"?codex(\.exe)?"?$/i },
  { agent: 'grok', pattern: /^"?grok(\.exe)?"?$/i },
  { agent: 'gemini', pattern: /^"?gemini(\.exe)?"?$/i },
];

// Ultra-lightweight native tasklist (~10ms, zero PowerShell overhead, zero stutters)
export function scanRunningAgentProcesses(): Promise<Set<AgentId>> {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve(new Set());
      return;
    }

    execFile(
      'tasklist.exe',
      ['/FO', 'CSV', '/NH'],
      { timeout: 2000, maxBuffer: 1024 * 1024, windowsHide: true },
      (err, stdout) => {
        const found = new Set<AgentId>();
        if (err || !stdout) {
          resolve(found);
          return;
        }
        const lines = stdout.split(/\r?\n/);
        for (const line of lines) {
          const commaIdx = line.indexOf(',');
          if (commaIdx <= 0) continue;
          const imageName = line.slice(0, commaIdx);
          for (const sig of IMAGE_SIGNATURES) {
            if (sig.pattern.test(imageName)) {
              found.add(sig.agent);
            }
          }
        }
        resolve(found);
      }
    );
  });
}
