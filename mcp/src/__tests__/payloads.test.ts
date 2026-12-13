import { registerPayloadTools } from '../tools/payloads';
import { captureTools, recordingFetch } from './helpers';

describe('payload tools', () => {
  it('list_payloadsはsearchとページングをクエリへ変換する', async () => {
    const { fetchImpl, calls } = recordingFetch(() =>
      new Response(JSON.stringify({ results: [], total: 0 }), { status: 200 }),
    );
    const tools = captureTools(registerPayloadTools, fetchImpl);
    await tools['list_payloads']({ search: 'js', page: 1 });
    expect(calls[0].url).toBe('http://localhost:3000/api/payloads?page=1&search=js');
  });

  it('get_payloadはIDをパスへ埋め込む', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response(JSON.stringify({ _id: 'payload-1', name: 'sample.js' }), { status: 200 }),
    );
    const tools = captureTools(registerPayloadTools, fetchImpl);
    const result = await tools['get_payload']({ id: 'payload-1' });
    expect(calls[0].url).toBe('http://localhost:3000/api/payloads/payload-1');
    expect(JSON.parse(result.content[0].text)._id).toBe('payload-1');
  });
});
