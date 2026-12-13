// HTTPトランスポートのスモーク: 認証拒否・initialize・tools/list・tools/call、
// およびstdio版とのツール一覧一致(パリティ)を検証する。
import { spawn } from 'node:child_process';
import readline from 'node:readline';

const TOKEN = 'smoke-token';
const HTTP_PORT = 3123;
const API_BASE = process.env.PENGOVR_API_BASE_URL ?? 'http://127.0.0.1:3999';

function spawnChild(args, env) {
  return spawn('pnpm', args, {
    cwd: new URL('..', import.meta.url).pathname,
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'inherit'],
  });
}

function collectToolNames(child) {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: child.stdout });
    let id = 0;
    const send = (payload) => child.stdin.write(`${JSON.stringify(payload)}\n`);
    rl.on('line', (line) => {
      try {
        const message = JSON.parse(line);
        if (message.id === 1) {
          send({ jsonrpc: '2.0', method: 'notifications/initialized' });
          send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
        } else if (message.id === 2) {
          resolve(message.result.tools.map((tool) => tool.name));
          child.kill('SIGTERM');
        }
      } catch {
        // ignore non-JSON lines
      }
    });
    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'smoke', version: '0.0.1' },
      },
    });
    setTimeout(() => reject(new Error('stdio tool list timeout')), 60000);
  });
}

async function post(body, headers) {
  const response = await fetch(`http://127.0.0.1:${HTTP_PORT}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, text };
}

async function main() {
  const stdioChild = spawnChild(['exec', 'tsx', 'src/index.ts'], {
    PENGOVR_API_BASE_URL: API_BASE,
  });
  const stdioNames = await collectToolNames(stdioChild);
  console.log(`[http-smoke] stdio tools: ${stdioNames.length}`);

  const httpChild = spawnChild(['exec', 'tsx', 'src/http.ts'], {
    PENGOVR_API_BASE_URL: API_BASE,
    PENGOVR_MCP_TOKEN: TOKEN,
    PENGOVR_MCP_PORT: String(HTTP_PORT),
  });

  const waitReady = new Promise((resolve) => {
    const timer = setInterval(async () => {
      try {
        const probe = await fetch(`http://127.0.0.1:${HTTP_PORT}/mcp`, { method: 'POST' });
        clearInterval(timer);
        probe.body?.cancel?.();
        resolve(undefined);
      } catch {
        // 起動待ち
      }
    }, 200);
  });
  await Promise.race([waitReady, new Promise((r) => setTimeout(r, 20000))]);

  let failed = false;
  function check(label, ok, extra = '') {
    console.log(`[http-smoke] ${label}: ${ok ? 'OK' : 'NG'} ${extra}`);
    if (!ok) failed = true;
  }

  const unauthorized = await post(
    { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    {},
  );
  check('unauthorized rejected', unauthorized.status === 401, `status=${unauthorized.status}`);

  const wrongToken = await post(
    { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    { Authorization: 'Bearer wrong-token' },
  );
  check('wrong token rejected', wrongToken.status === 401, `status=${wrongToken.status}`);

  const auth = { Authorization: `Bearer ${TOKEN}` };
  const init = await post(
    {
      jsonrpc: '2.0',
      id: 10,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'http-smoke', version: '0.0.1' },
      },
    },
    auth,
  );
  const initBody = JSON.parse(init.text);
  check(
    'initialize',
    init.status === 200 && initBody.result?.serverInfo?.name === 'pengovr-mcp',
    `status=${init.status}`,
  );

  const tools = await post({ jsonrpc: '2.0', id: 11, method: 'tools/list' }, auth);
  const toolNames = JSON.parse(tools.text).result.tools.map((tool) => tool.name);
  const parity = stdioNames.length === toolNames.length && stdioNames.every((n) => toolNames.includes(n));
  check('tool list parity with stdio', parity, `http=${toolNames.length}`);

  const health = await post(
    {
      jsonrpc: '2.0',
      id: 12,
      method: 'tools/call',
      params: { name: 'check_health', arguments: {} },
    },
    auth,
  );
  const healthBody = JSON.parse(health.text);
  check(
    'tools/call check_health',
    health.status === 200 && healthBody.result?.isError !== true,
    health.text.slice(0, 120),
  );

  httpChild.kill('SIGTERM');
  if (failed) {
    process.exit(1);
  }
  console.log('[http-smoke] all checks passed');
}

main().catch((err) => {
  console.error('[http-smoke] failed:', err);
  process.exit(1);
});
