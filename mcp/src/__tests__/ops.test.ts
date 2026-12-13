import { registerOpsTools } from '../tools/ops';
import { captureTools, recordingFetch } from './helpers';

describe('ops tools', () => {
  it('create_yara_ruleはルール本文をPOSTする', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response(JSON.stringify({ _id: 'yara-9', name: 'new_rule' }), { status: 201 }),
    );
    const tools = captureTools(registerOpsTools, fetchImpl);
    const result = await tools['create_yara_rule']({
      name: 'new_rule',
      rule: 'rule new_rule { condition: true }',
      valid: true,
    });
    expect(calls[0].init?.method).toBe('POST');
    expect(calls[0].url).toBe('http://localhost:3000/api/yaras');
    expect(calls[0].init?.body).toBe(
      JSON.stringify({ name: 'new_rule', rule: 'rule new_rule { condition: true }', actions: undefined, valid: true }),
    );
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.created).toBe(true);
    expect(parsed.yaraRule._id).toBe('yara-9');
  });

  it('update_yara_ruleは更新前後の値を応答に含める', async () => {
    const { fetchImpl, calls } = recordingFetch((call) => {
      if (call.init?.method === 'GET') {
        return new Response(JSON.stringify({ _id: 'yara-1', name: 'old' }), { status: 200 });
      }
      return new Response(JSON.stringify({ _id: 'yara-1', name: 'new' }), { status: 200 });
    });
    const tools = captureTools(registerOpsTools, fetchImpl);
    const result = await tools['update_yara_rule']({
      id: 'yara-1',
      name: 'new',
      rule: 'rule new {}',
    });
    expect(calls[0].url).toBe('http://localhost:3000/api/yaras/yara-1');
    expect(calls[1].init?.method).toBe('PUT');
    expect(calls[1].init?.body).toContain('"name":"new"');
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.before.name).toBe('old');
    expect(parsed.after.name).toBe('new');
  });

  it('create_user_agent / update_user_agentはボディを組み立てる', async () => {
    const { fetchImpl, calls } = recordingFetch((call) => {
      if (call.init?.method === 'GET') {
        return new Response(JSON.stringify({ _id: 'ua-1', name: 'old' }), { status: 200 });
      }
      return new Response(JSON.stringify({ _id: 'ua-1', name: 'new' }), { status: 200 });
    });
    const tools = captureTools(registerOpsTools, fetchImpl);
    const created = await tools['create_user_agent']({
      name: 'Firefox',
      userAgent: 'Mozilla/5.0 Firefox',
    });
    expect(JSON.parse(created.content[0].text).userAgent._id).toBe('ua-1');
    const updated = await tools['update_user_agent']({
      id: 'ua-1',
      name: 'new',
      userAgent: 'Mozilla/5.0 Firefox/2',
    });
    const parsed = JSON.parse(updated.content[0].text);
    expect(parsed.before.name).toBe('old');
    expect(parsed.after.name).toBe('new');
    expect(calls.some((call) => call.init?.method === 'PUT' && call.url.endsWith('/api/user-agents/ua-1'))).toBe(true);
  });

  it('set_website_trackはPATCHでtrackを送り前後の値を返す', async () => {
    const { fetchImpl, calls } = recordingFetch((call) => {
      if (call.init?.method === 'GET') {
        return new Response(JSON.stringify({ _id: 'website-1', track: false, tag: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ _id: 'website-1', track: true, tag: [] }), { status: 200 });
    });
    const tools = captureTools(registerOpsTools, fetchImpl);
    const result = await tools['set_website_track']({ websiteId: 'website-1', track: true });
    const patch = calls.find((call) => call.init?.method === 'PATCH');
    expect(patch?.url).toBe('http://localhost:3000/api/websites/website-1');
    expect(patch?.init?.body).toBe(JSON.stringify({ track: true }));
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.track).toBe(true);
    expect(parsed.before.track).toBe(false);
    expect(parsed.after.track).toBe(true);
  });

  it('set_website_tagはtagsをPATCHで送り前後のtag配列を返す', async () => {
    const { fetchImpl, calls } = recordingFetch((call) => {
      if (call.init?.method === 'GET') {
        return new Response(JSON.stringify({ _id: 'website-1', tag: [] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ _id: 'website-1', tag: [{ key: 'category', value: 'phishing' }] }),
        { status: 200 },
      );
    });
    const tools = captureTools(registerOpsTools, fetchImpl);
    const result = await tools['set_website_tag']({
      websiteId: 'website-1',
      tags: [{ key: 'category', value: 'phishing' }],
    });
    const patch = calls.find((call) => call.init?.method === 'PATCH');
    expect(patch?.url).toBe('http://localhost:3000/api/websites/website-1');
    expect(JSON.parse(patch?.init?.body ?? '{}')).toEqual({
      tag: [{ key: 'category', value: 'phishing' }],
    });
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.tagsBefore).toEqual([]);
    expect(parsed.tagsAfter).toEqual([{ key: 'category', value: 'phishing' }]);
  });

  it('set_website_tagは空配列でタグをクリアできる', async () => {
    const { fetchImpl, calls } = recordingFetch((call) => {
      if (call.init?.method === 'GET') {
        return new Response(
          JSON.stringify({ _id: 'website-1', tag: [{ key: 'category', value: 'phishing' }] }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ _id: 'website-1', tag: [] }), { status: 200 });
    });
    const tools = captureTools(registerOpsTools, fetchImpl);
    const result = await tools['set_website_tag']({ websiteId: 'website-1', tags: [] });
    const patch = calls.find((call) => call.init?.method === 'PATCH');
    expect(JSON.parse(patch?.init?.body ?? '{}')).toEqual({ tag: [] });
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.tagsBefore).toHaveLength(1);
    expect(parsed.tagsAfter).toHaveLength(0);
  });

  it('存在しないIDの更新はisErrorとして伝播する', async () => {
    const { fetchImpl } = recordingFetch(() => new Response('gone', { status: 404 }));
    const tools = captureTools(registerOpsTools, fetchImpl);
    const result = await tools['update_yara_rule']({ id: 'missing', name: 'x', rule: 'r' });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text).status).toBe(404);
  });
});
