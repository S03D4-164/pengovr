#!/usr/bin/env node
/**
 * list-recent.mjs
 *
 * 最近取得したWebpageの一覧をサマリ表示する。
 * スクレイピング結果をざっと確認する際に使う。
 *
 * 使い方:
 *   node list-recent.mjs [limit] [apiBaseUrl]
 *
 * 例:
 *   node list-recent.mjs 10
 *   node list-recent.mjs 20 http://localhost:3000
 */

const BASE_URL = process.env.PENGOVR_API_BASE_URL ?? 'http://localhost:3000';
const limit = parseInt(process.argv[2] ?? '10', 10);

async function get(path) {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json();
}

async function main() {
  const result = await get(`/api/webpages?limit=${limit}&page=1`);
  const webpages = result.docs ?? result.results ?? [];

  console.log(`\n最近のWebpage (${webpages.length}/${result.totalDocs ?? result.total ?? '?'}件)\n`);
  console.log('取得日時'.padEnd(26), '| ID'.padEnd(28), '| sts | req | res | pay | YARA | タイトル/URL');
  console.log('-'.repeat(110));

  for (const wp of webpages) {
    const date = (wp.createdAt ?? '').slice(0, 19).replace('T', ' ');
    const id   = (wp._id ?? '').slice(0, 24);
    const sts  = String(wp.status ?? '-').padStart(3);
    const req  = String(wp.requestCount ?? (wp.requests ?? []).length).padStart(3);
    const res  = String(wp.responseCount ?? (wp.responses ?? []).length).padStart(3);
    const pay  = String((wp.payloads ?? []).length).padStart(3);
    const yara = (wp.yara?.rules ?? wp.yara ?? []).length > 0 ? '✓' : ' ';
    const label = wp.title ? wp.title.slice(0, 30) : (wp.url ?? wp.input ?? '-').slice(0, 50);

    console.log(
      date.padEnd(26), '|',
      id.padEnd(26), '|',
      sts, '|', req, '|', res, '|', pay, '|',
      yara.padEnd(4), '|',
      label
    );
  }
  console.log('');
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
