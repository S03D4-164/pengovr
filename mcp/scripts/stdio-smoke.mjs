// MCPサーバー(stdio)を起動し、JSON-RPCリクエストを「応答を待って順番に」送る
// スモークドライバ。tools/call間の順序依存(AI結果の取得など)を確実にするため、
// 1リクエストごとにid一致の応答を待つ。
import { spawn } from 'node:child_process';
import readline from 'node:readline';

const PROTOCOL_VERSION = '2025-06-18';

async function main() {
  const child = spawn('pnpm', ['exec', 'tsx', 'src/index.ts'], {
    cwd: new URL('..', import.meta.url).pathname,
    stdio: ['pipe', 'pipe', 'inherit'],
  });

  const rl = readline.createInterface({ input: child.stdout });
  const pending = new Map();
  let nextId = 1;

  rl.on('line', (line) => {
    try {
      const message = JSON.parse(line);
      if (message.id !== undefined && pending.has(message.id)) {
        pending.get(message.id)(message);
      }
    } catch {
      // stdoutの非JSON行は無視する
    }
  });

  function send(payload) {
    child.stdin.write(`${JSON.stringify(payload)}\n`);
  }

  function request(method, params) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`timeout waiting for id=${id} (${method})`)),
        60000,
      );
      pending.set(id, (message) => {
        clearTimeout(timer);
        resolve(message);
      });
      send({ jsonrpc: '2.0', id, method, params });
    });
  }

  async function callTool(name, args = {}) {
    const response = await request('tools/call', { name, arguments: args });
    const result = response.result ?? {};
    const text = result.content?.[0]?.text ?? '';
    console.log(
      `[smoke] ${name} isError=${result.isError === true} :: ${text.replace(/\s+/g, ' ').slice(0, 160)}`,
    );
    return result;
  }

  try {
    const init = await request('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'smoke', version: '0.0.1' },
    });
    console.log(`[smoke] initialized: ${init.result?.serverInfo?.name}`);
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });

    const tools = await request('tools/list', {});
    const names = tools.result.tools.map((tool) => tool.name);
    console.log(`[smoke] tools(${names.length}): ${names.join(', ')}`);

    await callTool('check_health');
    await callTool('list_webpages', { limit: 10 });
    await callTool('get_webpage', { id: 'webpage-1' });
    await callTool('get_website', { id: 'website-1' });
    await callTool('find_website_by_url', { url: 'https://example.com/' });
    await callTool('list_user_agents');
    await callTool('list_responses', { yaraRuleId: 'yara-1' });
    await callTool('get_response', { id: 'response-1' });
    await callTool('list_screenshots');
    await callTool('get_screenshot', { id: 'screenshot-1' });
    await callTool('list_payloads');
    await callTool('get_payload', { id: 'payload-1' });
    await callTool('list_yara_rules');
    await callTool('get_yara_rule', { id: 'yara-1' });
    await callTool('get_yara_rules_json');

    const created = await callTool('create_scraping_task', {
      url: `https://smoke-${Date.now()}.example/`,
      options: { noenrich: true },
    });
    const newWebpageId = JSON.parse(created.content?.[0]?.text ?? '{}').webpageId;

    await callTool('create_scraping_tasks', {
      urls: [`https://batch-a-${Date.now()}.example/`, 'invalid-url'],
    });
    await callTool('search_payload_on_virustotal', { payloadId: 'payload-1' });
    const aiQueued = await callTool('explain_with_ai', {
      content: 'suspicious page content',
      ai: 'gemini',
      webpageId: newWebpageId ?? 'webpage-1',
    });
    const aiTaskId = JSON.parse(aiQueued.content?.[0]?.text ?? '{}').taskId;
    await callTool('get_ai_explanation_result', { taskId: aiTaskId });
    await callTool('trigger_gsb_lookup', { websiteId: 'website-1', version: 'v4' });
    await callTool('trigger_gsb_lookup', { websiteId: 'website-1', version: 'v5' });

    // 追加ツール(後続タスク)が登録されていれば呼び出す
    if (names.includes('get_webpage_requests_responses')) {
      await callTool('get_webpage_requests_responses', { id: 'webpage-1' });
      await callTool('get_webpage_harfile', { id: 'webpage-1' });
      const waited = await callTool('scrape_and_wait', {
        url: `https://wait-${Date.now()}.example/`,
        timeoutSeconds: 30,
      });
      console.log(
        `[smoke] scrape_and_wait full: ${(waited.content?.[0]?.text ?? '').replace(/\s+/g, ' ').slice(0, 300)}`,
      );
    }
    if (names.includes('create_yara_rule')) {
      const ruleName = `smoke_rule_${Date.now()}`;
      const createdRule = await callTool('create_yara_rule', {
        name: ruleName,
        rule: `rule ${ruleName} { condition: true }`,
        actions: '',
        valid: true,
      });
      const createdId = JSON.parse(createdRule.content?.[0]?.text ?? '{}').yaraRule?._id;
      if (createdId) {
        await callTool('update_yara_rule', {
          id: createdId,
          name: ruleName,
          rule: `rule ${ruleName} { condition: filesize > 0 }`,
          valid: true,
        });
      }
      const uaCreated = await callTool('create_user_agent', {
        name: `smoke-ua-${Date.now()}`,
        userAgent: 'Mozilla/5.0 (smoke)',
      });
      const uaId = JSON.parse(uaCreated.content?.[0]?.text ?? '{}').userAgent?._id;
      if (uaId) {
        await callTool('update_user_agent', {
          id: uaId,
          name: 'smoke-ua-updated',
          userAgent: 'Mozilla/5.0 (smoke-v2)',
        });
      }
      await callTool('set_website_track', { websiteId: 'website-1', track: true });
      await callTool('list_websites', { onlyTracking: true });
    }

    console.log('[smoke] all sequential tool calls completed');
  } finally {
    child.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[smoke] failed:', err);
  process.exit(1);
});
