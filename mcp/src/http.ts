import http from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { loadConfig } from './config';
import { buildServer } from './server';
import { isAuthorized, validateStartup } from './lib/http-auth';

const MCP_PATH = '/mcp';

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function main(): Promise<void> {
  const config = loadConfig();
  const startupError = validateStartup(config);
  if (startupError) {
    console.error(`[pengovr-mcp] ${startupError}`);
    process.exit(1);
  }
  const token = config.httpToken as string;

  const httpServer = http.createServer(async (req, res) => {
    const urlPath = (req.url ?? '').split('?')[0];
    if (urlPath !== MCP_PATH) {
      sendJson(res, 404, { error: 'not found' });
      return;
    }
    if (req.method !== 'POST') {
      res.writeHead(405, { Allow: 'POST' });
      res.end();
      return;
    }
    if (!isAuthorized(req.headers.authorization, token)) {
      res.writeHead(401, {
        'Content-Type': 'application/json',
        'WWW-Authenticate': 'Bearer',
      });
      res.end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }

    try {
      // ステートレス構成: リクエストごとに新しいサーバー/トランスポートを生成する
      const server = buildServer();
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      res.on('close', () => {
        transport.close().catch(() => undefined);
        server.close().catch(() => undefined);
      });
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch (err) {
      console.error('[pengovr-mcp] request error:', err);
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'internal error' });
      }
    }
  });

  httpServer.listen(config.httpPort, '0.0.0.0', () => {
    console.error(`[pengovr-mcp] http server listening on :${config.httpPort}${MCP_PATH}`);
  });
}

main().catch((err) => {
  console.error('[pengovr-mcp] fatal:', err);
  process.exit(1);
});
