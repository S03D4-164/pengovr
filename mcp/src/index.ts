import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { buildServer } from './server';

async function main(): Promise<void> {
  const server = buildServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // stdioトランスポートでは stdout を汚してはならないため、ログは stderr のみに出す
  console.error('[pengovr-mcp] stdio server started');
}

main().catch((err) => {
  console.error('[pengovr-mcp] fatal:', err);
  process.exit(1);
});
