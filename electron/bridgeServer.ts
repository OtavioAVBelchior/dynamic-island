import http from 'node:http';
import crypto from 'node:crypto';
import type {
  AgentId,
  AgentStatus,
  ApprovalDecision,
  ApprovalRequest,
} from '../shared/types';

export interface BridgeHandlers {
  onAgentStatus: (payload: {
    agent: AgentId;
    status: AgentStatus;
    task?: string;
    project?: string;
    model?: string;
    active?: boolean;
  }) => void;
  onApprovalRequest: (req: ApprovalRequest) => void;
  onApprovalResolved: (id: string, decision: ApprovalDecision) => void;
  getPublicState: () => unknown;
}

const VALID_AGENTS = new Set<AgentId>([
  'claude',
  'agy',
  'codex',
  'grok',
  'gemini',
  'custom',
]);

function normalizeAgent(raw: unknown): AgentId {
  const s = String(raw || 'custom').toLowerCase().trim();
  if (s.includes('claude')) return 'claude';
  if (s.includes('agy') || s.includes('antigravity')) return 'agy';
  if (s.includes('codex') || s.includes('openai')) return 'codex';
  if (s.includes('grok') || s.includes('xai')) return 'grok';
  if (s.includes('gemini')) return 'gemini';
  return VALID_AGENTS.has(s as AgentId) ? (s as AgentId) : 'custom';
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > 512 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(data);
}

export class AgentBridgeServer {
  private server: http.Server | null = null;
  private waiters = new Map<
    string,
    {
      resolve: (decision: ApprovalDecision) => void;
      timer: NodeJS.Timeout;
    }
  >();

  constructor(private port: number, private handlers: BridgeHandlers) {}

  start(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server = http.createServer(async (req, res) => {
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
          });
          res.end();
          return;
        }

        const url = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);

        try {
          if (req.method === 'GET' && url.pathname === '/api/health') {
            sendJson(res, 200, {
              ok: true,
              app: 'dynamic-island-windows',
              port: this.port,
              timestamp: Date.now(),
            });
            return;
          }

          if (req.method === 'GET' && url.pathname === '/api/state') {
            sendJson(res, 200, this.handlers.getPublicState());
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/agent/status') {
            const body = await readJsonBody(req);
            const agent = normalizeAgent(body.agent);
            const status = (body.status as AgentStatus) || 'working';
            this.handlers.onAgentStatus({
              agent,
              status,
              task: typeof body.task === 'string' ? body.task : undefined,
              project: typeof body.project === 'string' ? body.project : undefined,
              model: typeof body.model === 'string' ? body.model : undefined,
              active: typeof body.active === 'boolean' ? body.active : true,
            });
            sendJson(res, 200, { ok: true, agent, status });
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/approval') {
            const body = await readJsonBody(req);
            const agent = normalizeAgent(body.agent);
            const id =
              typeof body.id === 'string' && body.id.trim()
                ? body.id.trim()
                : crypto.randomUUID();
            const timeoutMs = Math.min(
              Math.max(Number(body.timeoutMs || 180000), 5000),
              300000
            );
            const wait =
              url.searchParams.get('wait') === 'true' || body.wait === true;

            const request: ApprovalRequest = {
              id,
              agent,
              agentName:
                typeof body.agentName === 'string'
                  ? body.agentName
                  : agent.toUpperCase(),
              title:
                typeof body.title === 'string'
                  ? body.title
                  : 'Aprovação necessária',
              tool: typeof body.tool === 'string' ? body.tool : 'Command',
              command:
                typeof body.command === 'string'
                  ? body.command
                  : JSON.stringify(body.input || body.details || ''),
              project:
                typeof body.project === 'string' ? body.project : undefined,
              severity:
                body.severity === 'danger' || body.severity === 'warning'
                  ? body.severity
                  : 'normal',
              createdAt: Date.now(),
              expiresAt: Date.now() + timeoutMs,
            };

            this.handlers.onApprovalRequest(request);

            if (!wait) {
              sendJson(res, 202, { ok: true, id, status: 'pending' });
              return;
            }

            const decision = await new Promise<ApprovalDecision>((resolveWait) => {
              const timer = setTimeout(() => {
                this.waiters.delete(id);
                this.handlers.onApprovalResolved(id, 'deny');
                resolveWait('deny');
              }, timeoutMs);

              this.waiters.set(id, {
                resolve: (d) => {
                  clearTimeout(timer);
                  this.waiters.delete(id);
                  resolveWait(d);
                },
                timer,
              });
            });

            sendJson(res, 200, {
              ok: true,
              id,
              decision,
              decidedAt: Date.now(),
            });
            return;
          }

          const resolveMatch = url.pathname.match(
            /^\/api\/approval\/([^/]+)\/resolve$/
          );
          if (req.method === 'POST' && resolveMatch) {
            const id = decodeURIComponent(resolveMatch[1]);
            const body = await readJsonBody(req);
            const decision: ApprovalDecision =
              body.decision === 'allow' ? 'allow' : 'deny';
            this.resolveWaiter(id, decision);
            this.handlers.onApprovalResolved(id, decision);
            sendJson(res, 200, { ok: true, id, decision });
            return;
          }

          sendJson(res, 404, { ok: false, error: 'Not found' });
        } catch (err) {
          sendJson(res, 400, {
            ok: false,
            error: err instanceof Error ? err.message : 'Bad request',
          });
        }
      });

      this.server.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE') {
          this.port += 1;
          this.server?.listen(this.port, '127.0.0.1');
        } else {
          reject(err);
        }
      });

      this.server.listen(this.port, '127.0.0.1', () => {
        resolve(this.port);
      });
    });
  }

  resolveWaiter(id: string, decision: ApprovalDecision) {
    const waiter = this.waiters.get(id);
    if (waiter) {
      waiter.resolve(decision);
    }
  }

  stop() {
    for (const [, waiter] of this.waiters) {
      clearTimeout(waiter.timer);
      waiter.resolve('deny');
    }
    this.waiters.clear();
    this.server?.close();
    this.server = null;
  }
}
