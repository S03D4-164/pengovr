import { registerVtSearchTool } from '../tools/payloads';
import { registerGsbLookupTool } from '../tools/websites';
import { captureTools, recordingFetch } from './helpers';

describe('investigation trigger tools', () => {
  it('search_payload_on_virustotalはpayloadIdのvt-searchへPOSTする', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response(JSON.stringify({ message: 'VT search queued' }), { status: 202 }),
    );
    const tools = captureTools(registerVtSearchTool, fetchImpl);
    const result = await tools['search_payload_on_virustotal']({ payloadId: 'payload-1' });
    expect(calls[0].init?.method).toBe('POST');
    expect(calls[0].url).toBe('http://localhost:3000/api/payloads/payload-1/vt-search');
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.queued).toBe(true);
  });

  it('trigger_gsb_lookupはv4でgsb-lookup、v5でgsb-lookup-v5を呼ぶ', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response(JSON.stringify({ message: 'GSB lookup queued' }), { status: 202 }),
    );
    const tools = captureTools(registerGsbLookupTool, fetchImpl);
    await tools['trigger_gsb_lookup']({ websiteId: 'website-1', version: 'v4' });
    await tools['trigger_gsb_lookup']({ websiteId: 'website-1', version: 'v5' });
    expect(calls[0].url).toBe('http://localhost:3000/api/websites/website-1/gsb-lookup');
    expect(calls[1].url).toBe('http://localhost:3000/api/websites/website-1/gsb-lookup-v5');
  });
});
