import {
  encodeUrlForLookup,
  summarizeList,
  truncateDeep,
  truncateString,
} from '../lib/format';

describe('summarizeList', () => {
  it('一覧レスポンスからページング情報と件数を取り出す', () => {
    const summary = summarizeList({
      results: [{ _id: 'a' }, { _id: 'b' }],
      total: 21,
      page: 2,
      totalPages: 11,
    });
    expect(summary.total).toBe(21);
    expect(summary.page).toBe(2);
    expect(summary.totalPages).toBe(11);
    expect(summary.count).toBe(2);
    expect(summary.results).toHaveLength(2);
  });

  it('resultsがない/壊れたレスポンスでも空一覧として扱う', () => {
    const summary = summarizeList(null);
    expect(summary.count).toBe(0);
    expect(summary.results).toEqual([]);
    expect(summary.total).toBeUndefined();
  });

  it('docs/totalDocs形状(実APIのwebpages/responses等)にも対応する', () => {
    const summary = summarizeList({
      docs: [{ _id: 'webpage-9' }],
      totalDocs: 12,
      page: 1,
      totalPages: 12,
    });
    expect(summary.total).toBe(12);
    expect(summary.count).toBe(1);
    expect((summary.results[0] as Record<string, unknown>)._id).toBe('webpage-9');
  });
});

describe('encodeUrlForLookup', () => {
  it('utf-8 base64でエンコードする(API側のBuffer復号と対)', () => {
    const url = 'https://例え.jp/path?q=1';
    const encoded = encodeUrlForLookup(url);
    expect(Buffer.from(encoded, 'base64').toString('utf-8')).toBe(url);
  });
});

describe('truncateString / truncateDeep', () => {
  it('長い文字列は上限で切り詰め、欠落文字数を注記する', () => {
    const long = 'x'.repeat(5000);
    const truncated = truncateString(long, 100);
    expect(truncated.startsWith('x'.repeat(100))).toBe(true);
    expect(truncated).toContain('[truncated 4900 chars]');
  });

  it('オブジェクト内の長大フィールドだけが切り詰められる', () => {
    const input = {
      _id: 'webpage-1',
      har: JSON.stringify({ log: { entries: new Array(500).fill('a'.repeat(50)) } }),
      nested: { body: 'b'.repeat(9000), ok: true },
    };
    const out = truncateDeep(input, 100) as typeof input;
    expect(out._id).toBe('webpage-1');
    expect(out.har.length).toBeLessThan(200);
    expect(out.har).toContain('[truncated ');
    expect(out.nested.body).toContain('[truncated ');
    expect(out.nested.ok).toBe(true);
  });

  it('配列とプリミティブはそのまま扱われる', () => {
    const out = truncateDeep({ list: ['short', 42, null] }, 100) as Record<
      string,
      unknown
    >;
    expect(out.list).toEqual(['short', 42, null]);
  });
});
