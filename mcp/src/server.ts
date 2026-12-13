import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { loadConfig } from './config';
import { ApiClient } from './lib/api-client';
import { registerHealthTools } from './tools/health';
import { registerWebpageTools } from './tools/webpages';
import { registerWebsiteTools } from './tools/websites';
import { registerUserAgentTools } from './tools/userAgents';
import { registerResponseTools } from './tools/responses';
import { registerScreenshotTools } from './tools/screenshots';
import { registerPayloadTools } from './tools/payloads';
import { registerYaraReadTools } from './tools/yaras';
import { registerTaskTools } from './tools/tasks';
import { registerAiTools } from './tools/ai';
import { registerVtSearchTool } from './tools/payloads';
import { registerGsbLookupTool } from './tools/websites';
import { registerScrapeWaitTools } from './tools/scrape';
import { registerOpsTools } from './tools/ops';

export const SERVER_NAME = 'pengovr-mcp';
export const SERVER_VERSION = '0.1.0';

/**
 * ツールレジストリの構築。stdioとHTTPの両トランスポートから使い回す。
 */
export function buildServer(): McpServer {
  const config = loadConfig();
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { capabilities: { tools: {} } },
  );

  const api = new ApiClient({ baseUrl: config.apiBaseUrl });

  registerHealthTools(server, { api });

  registerWebpageTools(server, { api });
  registerWebsiteTools(server, { api });
  registerUserAgentTools(server, { api });

  registerResponseTools(server, { api });
  registerScreenshotTools(server, { api, apiBaseUrl: config.apiBaseUrl });
  registerPayloadTools(server, { api });
  registerYaraReadTools(server, { api });

  registerTaskTools(server, { api });
  registerAiTools(server, { api });
  registerVtSearchTool(server, { api });
  registerGsbLookupTool(server, { api });
  registerScrapeWaitTools(server, { api });
  registerOpsTools(server, { api });

  return server;
}
