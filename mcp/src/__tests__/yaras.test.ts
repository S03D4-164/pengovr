import { registerYaraReadTools } from '../tools/yaras';
import { captureTools, recordingFetch } from './helpers';

describe('yara read tools', () => {
  it('list_yara_rulesはsearchとページングをクエリへ変換する', async () => {
    const { fetchImpl, calls } = recordingFetch(() =>
      new Response(
        JSON.stringify({
          results: [{ _id: 'yara-1', name: 'sample_rule' }],
          total: 1,
          page: 1,
          totalPages: 1,
        }),
        { status: 200 },
      ),
    );
    const tools = captureTools(registerYaraReadTools, fetchImpl);
    const result = await tools['list_yara_rules']({ search: 'sample', page: 1 });
    expect(calls[0].url).toBe('http://localhost:3000/api/yaras?page=1&search=sample');
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.results[0].name).toBe('sample_rule');
  });

  it('get_yara_ruleはIDをパスへ埋め込む', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () =>
        new Response(JSON.stringify({ _id: 'yara-1', rule: 'rule sample {}' }), {
          status: 200,
        }),
    );
    const tools = captureTools(registerYaraReadTools, fetchImpl);
    await tools['get_yara_rule']({ id: 'yara-1' });
    expect(calls[0].url).toBe('http://localhost:3000/api/yaras/yara-1');
  });

  it('get_yara_rules_jsonは同期済みJSONを切り詰め付きで返す', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () =>
        new Response(
          JSON.stringify([
            { name: 'r1', rule: 'z'.repeat(9000) },
            { name: 'r2', rule: 'short' },
          ]),
          { status: 200 },
        ),
    );
    const tools = captureTools(registerYaraReadTools, fetchImpl);
    const result = await tools['get_yara_rules_json']({});
    expect(calls[0].url).toBe('http://localhost:3000/api/yaras/json');
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed[0].rule).toContain('[truncated ');
    expect(parsed[1].rule).toBe('short');
  });
});
