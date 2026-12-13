import { registerResponseTools } from '../tools/responses';
import { captureTools, recordingFetch } from './helpers';

describe('response tools', () => {
  it('list_responsesは全フィルタをクエリへ展開する', async () => {
    const { fetchImpl, calls } = recordingFetch(() =>
      new Response(JSON.stringify({ results: [], total: 0 }), { status: 200 }),
    );
    const tools = captureTools(registerResponseTools, fetchImpl);
    await tools['list_responses']({
      search: 'phish',
      urlRegex: 'login$',
      yaraRegex: 'rule.',
      payloadId: 'payload-1',
      startDate: '',
    });
    expect(calls[0].url).toBe(
      'http://localhost:3000/api/responses?search=phish&urlRegex=login%24&yaraRegex=rule.&payloadId=payload-1',
    );
  });

  it('get_responseはIDをパスへ埋め込み本文を切り詰める', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () =>
        new Response(JSON.stringify({ _id: 'response-1', body: 'y'.repeat(12000) }), {
          status: 200,
        }),
    );
    const tools = captureTools(registerResponseTools, fetchImpl);
    const result = await tools['get_response']({ id: 'response-1' });
    expect(calls[0].url).toBe('http://localhost:3000/api/responses/response-1');
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.body).toContain('[truncated ');
  });
});
