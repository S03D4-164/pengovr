import { registerScrapeWaitTools, runScrapeAndWait } from '../tools/scrape';
import type { ToolContext } from '../tools/health';
import { ApiClient, type FetchLike } from '../lib/api-client';
import { captureTools, recordingFetch } from './helpers';

function buildContext(fetchImpl: FetchLike): ToolContext {
  return { api: new ApiClient({ baseUrl: 'http://localhost:3000', fetchImpl }) };
}

describe('runScrapeAndWait', () => {
  it('workerがHTTPステータス(数値200)を設定した時点で完了と判定する', async () => {
    const polls: number[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      if (init?.method === 'POST') {
        return new Response(JSON.stringify({ webpageId: 'w-2' }), { status: 201 });
      }
      if (url.endsWith('/api/webpages/w-2')) {
        polls.push(polls.length);
        const status = polls.length >= 2 ? 200 : undefined;
        return new Response(JSON.stringify({ _id: 'w-2', status }), { status: 200 });
      }
      return new Response(JSON.stringify({ requests: [], responses: [] }), { status: 200 });
    };
    const summary = await runScrapeAndWait(
      buildContext(fetchImpl),
      { url: 'https://realshape.example/' },
      async () => undefined,
    );
    expect(summary.status).toBe('completed');
    expect(summary.webpageId).toBe('w-2');
  });

  it('投入→ポーリング(指数バックオフ)→完了時にサマリを返す', async () => {
    const polls: number[] = [];
    const delays: number[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      if (init?.method === 'POST') {
        return new Response(JSON.stringify({ webpageId: 'w-1' }), { status: 201 });
      }
      if (url.endsWith('/api/webpages/w-1')) {
        polls.push(polls.length);
        const status = polls.length >= 2 ? 'completed' : 'pending';
        return new Response(JSON.stringify({ _id: 'w-1', status }), { status: 200 });
      }
      if (url.endsWith('/api/webpages/w-1/requests-responses')) {
        return new Response(
          JSON.stringify({
            requests: [{ _id: 'req-1' }, { _id: 'req-2' }],
            responses: [
              { _id: 'res-1', yara: [{ ruleId: 'yara-1' }] },
              { _id: 'res-2' },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    };
    const summary = await runScrapeAndWait(
      buildContext(fetchImpl),
      { url: 'https://target.example/' },
      async (ms) => {
        delays.push(ms);
      },
    );
    expect(summary.status).toBe('completed');
    expect(summary.webpageId).toBe('w-1');
    expect(summary.requestsCount).toBe(2);
    expect(summary.responsesCount).toBe(2);
    expect(summary.yaraHitCount).toBe(1);
    expect(delays[0]).toBe(1000);
    expect(delays[1]).toBe(2000);
  });

  it('タイムアウト時は継続中ステータスとwebpageIdを返す', async () => {
    const fetchImpl: FetchLike = async (url, init) => {
      if (init?.method === 'POST') {
        return new Response(JSON.stringify({ webpageId: 'w-1' }), { status: 201 });
      }
      return new Response(JSON.stringify({ _id: 'w-1', status: 'pending' }), {
        status: 200,
      });
    };
    const summary = await runScrapeAndWait(
      buildContext(fetchImpl),
      { url: 'https://slow.example/', timeoutSeconds: 0 },
      async () => undefined,
    );
    expect(summary.status).toBe('in_progress');
    expect(summary.webpageId).toBe('w-1');
  });

  it('APIがwebpageIdを返さない場合はエラーとなる', async () => {
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify({ message: 'created' }), { status: 201 });
    await expect(
      runScrapeAndWait(buildContext(fetchImpl), { url: 'https://x.example/' }, async () => undefined),
    ).rejects.toThrow('webpageId');
  });
});

describe('scrape tool wrappers', () => {
  it('scrape_and_waitは無効URLを投入前に弾く', async () => {
    const { fetchImpl, calls } = recordingFetch(() => new Response('{}', { status: 200 }));
    const tools = captureTools(registerScrapeWaitTools, fetchImpl);
    const result = await tools['scrape_and_wait']({ url: 'bad' });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text).error).toBe('invalid_url');
    expect(calls).toHaveLength(0);
  });

  it('scrape_and_waitはAPIエラーをisErrorとして返す', async () => {
    const { fetchImpl } = recordingFetch(() => new Response('oops', { status: 500 }));
    const tools = captureTools(registerScrapeWaitTools, fetchImpl);
    const result = await tools['scrape_and_wait']({ url: 'https://x.example/' });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text).error).toBe('api_error');
  });

  it('get_webpage_requests_responsesは件数と切り詰め配列を返す', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () =>
        new Response(
          JSON.stringify({
            requests: [{ _id: 'r1' }],
            responses: [{ _id: 's1', body: 'b'.repeat(9000) }],
          }),
          { status: 200 },
        ),
    );
    const tools = captureTools(registerScrapeWaitTools, fetchImpl);
    const result = await tools['get_webpage_requests_responses']({ id: 'w-1' });
    expect(calls[0].url).toBe('http://localhost:3000/api/webpages/w-1/requests-responses');
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.requestsCount).toBe(1);
    expect(parsed.responsesCount).toBe(1);
    expect(parsed.responses[0].body).toContain('[truncated ');
  });

  it('get_webpage_harfileは長大HARを切り詰めて返す', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response('H'.repeat(50000), { status: 200 }),
    );
    const tools = captureTools(registerScrapeWaitTools, fetchImpl);
    const result = await tools['get_webpage_harfile']({ id: 'w-1', maxChars: 1000 });
    expect(calls[0].url).toBe('http://localhost:3000/api/webpages/w-1/harfile');
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.harLength).toBe(50000);
    expect(parsed.truncated).toBe(true);
    expect(parsed.har.startsWith('HHHH')).toBe(true);
    expect(parsed.har).toContain('[truncated ');
  });
});
