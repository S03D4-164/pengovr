// 検証用のpengovr APIモック。実スタックが利用できない環境でMCPツールの
// 実操作確認(stdio/HTTP)を行うための最小実装。ポート3999で待受ける。
import http from 'node:http';

const state = {
  webpages: [
    {
      _id: 'webpage-1',
      input: 'https://example.com/',
      option: {},
      status: 'completed',
      createdAt: new Date().toISOString(),
    },
  ],
  websites: [
    {
      _id: 'website-1',
      url: 'https://example.com/',
      track: false,
      createdAt: new Date().toISOString(),
    },
  ],
  responses: [
    {
      _id: 'response-1',
      webpageId: 'webpage-1',
      url: 'https://example.com/',
      body: 'x'.repeat(9000),
      yara: [{ ruleId: 'yara-1', name: 'sample_rule' }],
    },
  ],
  screenshots: [{ _id: 'screenshot-1', webpageId: 'webpage-1', url: 'https://example.com/' }],
  payloads: [{ _id: 'payload-1', webpageId: 'webpage-1', name: 'sample.js' }],
  yaras: [
    {
      _id: 'yara-1',
      name: 'sample_rule',
      rule: 'rule sample { condition: true }',
      actions: '',
      valid: true,
    },
  ],
  userAgents: [{ _id: 'ua-1', name: 'Chrome 120', userAgent: 'Mozilla/5.0 (sample)' }],
  aiTasks: new Map(),
  vtSearches: [],
  gsbLookups: [],
};

function page(items, search, reqUrl, shape = 'docs') {
  const url = new URL(reqUrl, 'http://x');
  const limit = parseInt(url.searchParams.get('limit') ?? '10', 10);
  const filtered = search
    ? items.filter((item) => JSON.stringify(item).includes(search))
    : items;
  const sliced = filtered.slice(0, limit);
  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  // 実APIと同じ2系統のレスポンス形状を模倣する:
  // docs系(webpages/responses/websites/payloads/screenshots)とresults系(yaras/user-agents)
  if (shape === 'results') {
    return {
      results: sliced,
      total: filtered.length,
      page: 1,
      limit,
      totalPages,
    };
  }
  return {
    docs: sliced,
    totalDocs: filtered.length,
    limit,
    totalPages,
    page: 1,
    hasPrevPage: false,
    hasNextPage: false,
  };
}

function send(res, status, body) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(text);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  const method = req.method ?? 'GET';
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    const json = body ? JSON.parse(body) : {};
    const search = url.searchParams.get('search') ?? '';

    if (path === '/api/health') return send(res, 200, { status: 'OK', timestamp: new Date().toISOString() });

    if (path === '/api/tasks' && method === 'POST') {
      const webpage = {
        _id: `webpage-${state.webpages.length + 1}`,
        input: json.url,
        option: json.options ?? {},
        status: 'completed',
        createdAt: new Date().toISOString(),
      };
      state.webpages.push(webpage);
      if (!state.websites.some((w) => w.url === json.url)) {
        state.websites.push({
          _id: `website-${state.websites.length + 1}`,
          url: json.url,
          track: false,
          createdAt: new Date().toISOString(),
        });
      }
      return send(res, 201, { message: 'Task created successfully', webpageId: webpage._id });
    }

    if (path === '/api/webpages' && method === 'GET') {
      return send(res, 200, page(state.webpages, search, req.url));
    }
    let m = path.match(/^\/api\/webpages\/([^/]+)$/);
    if (m && method === 'GET') {
      const found = state.webpages.find((w) => w._id === m[1]);
      return found ? send(res, 200, found) : send(res, 404, { error: 'Not found' });
    }
    m = path.match(/^\/api\/webpages\/([^/]+)\/harfile$/);
    if (m && method === 'GET') {
      return send(res, 200, JSON.stringify({ log: { entries: ['e'.repeat(20000)] } }));
    }
    m = path.match(/^\/api\/webpages\/([^/]+)\/requests-responses$/);
    if (m && method === 'GET') {
      const owned = state.responses.filter((r) => r.webpageId === m[1]);
      const responses = owned.length > 0 ? owned : [{ ...state.responses[0], webpageId: m[1] }];
      return send(res, 200, {
        requests: [{ _id: 'req-1', url: 'https://example.com/' }],
        responses,
      });
    }

    if (path === '/api/websites' && method === 'GET') {
      const onlyTracking = url.searchParams.get('onlyTracking') === 'true';
      const items = onlyTracking ? state.websites.filter((w) => w.track) : state.websites;
      return send(res, 200, page(items, search, req.url));
    }
    m = path.match(/^\/api\/websites\/([^/]+)$/);
    if (m && method === 'GET') {
      const found = state.websites.find((w) => w._id === m[1]);
      return found ? send(res, 200, found) : send(res, 404, { error: 'Not found' });
    }
    if (m && method === 'PATCH') {
      const found = state.websites.find((w) => w._id === m[1]);
      if (!found) return send(res, 404, { error: 'Not found' });
      const before = { ...found };
      Object.assign(found, json);
      return send(res, 200, { before, after: found });
    }
    m = path.match(/^\/api\/websites\/by-url\/(.+)$/);
    if (m && method === 'GET') {
      const decoded = Buffer.from(decodeURIComponent(m[1]), 'base64').toString('utf-8');
      const found = state.websites.find((w) => w.url === decoded);
      return found ? send(res, 200, found) : send(res, 404, { error: 'Not found' });
    }
    m = path.match(/^\/api\/websites\/([^/]+)\/gsb-lookup(-v5)?$/);
    if (m && method === 'POST') {
      state.gsbLookups.push({ websiteId: m[1], version: m[2] ? 'v5' : 'v4' });
      return send(res, 202, { message: 'GSB lookup queued', queued: state.gsbLookups.length });
    }

    if (path === '/api/responses' && method === 'GET') {
      return send(res, 200, page(state.responses, search, req.url));
    }
    m = path.match(/^\/api\/responses\/([^/]+)$/);
    if (m && method === 'GET') {
      const found = state.responses.find((r) => r._id === m[1]);
      return found ? send(res, 200, found) : send(res, 404, { error: 'Not found' });
    }

    if (path === '/api/screenshots' && method === 'GET') {
      return send(res, 200, page(state.screenshots, search, req.url));
    }
    m = path.match(/^\/api\/screenshots\/([^/]+)$/);
    if (m && method === 'GET') {
      const found = state.screenshots.find((s) => s._id === m[1]);
      return found ? send(res, 200, found) : send(res, 404, { error: 'Not found' });
    }

    if (path === '/api/payloads' && method === 'GET') {
      return send(res, 200, page(state.payloads, search, req.url));
    }
    m = path.match(/^\/api\/payloads\/([^/]+)$/);
    if (m && method === 'GET') {
      const found = state.payloads.find((p) => p._id === m[1]);
      return found ? send(res, 200, found) : send(res, 404, { error: 'Not found' });
    }
    m = path.match(/^\/api\/payloads\/([^/]+)\/vt-search$/);
    if (m && method === 'POST') {
      state.vtSearches.push(m[1]);
      return send(res, 202, { message: 'VT search queued', payloadId: m[1] });
    }

    if (path === '/api/yaras' && method === 'GET') {
      return send(res, 200, page(state.yaras, search, req.url, 'results'));
    }
    if (path === '/api/yaras' && method === 'POST') {
      const created = { _id: `yara-${state.yaras.length + 1}`, ...json };
      state.yaras.push(created);
      return send(res, 201, created);
    }
    if (path === '/api/yaras/json' && method === 'GET') {
      return send(res, 200, state.yaras);
    }
    m = path.match(/^\/api\/yaras\/([^/]+)$/);
    if (m && method === 'GET') {
      const found = state.yaras.find((y) => y._id === m[1]);
      return found ? send(res, 200, found) : send(res, 404, { error: 'Not found' });
    }
    if (m && method === 'PUT') {
      const found = state.yaras.find((y) => y._id === m[1]);
      if (!found) return send(res, 404, { error: 'Not found' });
      const before = { ...found };
      Object.assign(found, json);
      return send(res, 200, { before, after: found });
    }

    if (path === '/api/user-agents' && method === 'GET') {
      return send(res, 200, page(state.userAgents, '', req.url, 'results'));
    }
    if (path === '/api/user-agents/all' && method === 'GET') {
      return send(res, 200, { results: state.userAgents });
    }
    if (path === '/api/user-agents' && method === 'POST') {
      const created = { _id: `ua-${state.userAgents.length + 1}`, ...json };
      state.userAgents.push(created);
      return send(res, 201, created);
    }
    m = path.match(/^\/api\/user-agents\/([^/]+)$/);
    if (m && method === 'GET') {
      const found = state.userAgents.find((u) => u._id === m[1]);
      return found ? send(res, 200, found) : send(res, 404, { error: 'Not found' });
    }
    if (m && method === 'PUT') {
      const found = state.userAgents.find((u) => u._id === m[1]);
      if (!found) return send(res, 404, { error: 'Not found' });
      const before = { ...found };
      Object.assign(found, json);
      return send(res, 200, { before, after: found });
    }

    if (path === '/api/ai/explain' && method === 'POST') {
      const taskId = `ai-${state.aiTasks.size + 1}`;
      state.aiTasks.set(taskId, { status: 'pending' });
      return send(res, 202, { message: 'AI explanation queued', taskId });
    }
    if (path === '/api/ai/explain-content' && method === 'POST') {
      const taskId = `ai-${state.aiTasks.size + 1}`;
      state.aiTasks.set(taskId, { status: 'done', explanation: 'This page looks like a phishing kit.' });
      return send(res, 202, { message: 'AI explanation queued', taskId });
    }
    m = path.match(/^\/api\/ai\/result\/([^/]+)$/);
    if (m && method === 'GET') {
      const task = state.aiTasks.get(m[1]);
      if (!task) return send(res, 404, { error: 'Not found' });
      if (task.status === 'pending') task.status = 'done';
      task.explanation ??= 'Explained content summary';
      return send(res, 200, { status: task.status, explanation: task.explanation });
    }

    return send(res, 404, { error: 'Resource not found' });
  });
});

server.listen(3999, '127.0.0.1', () => {
  console.log('mock pengovr API listening on http://127.0.0.1:3999');
});
