#!/usr/bin/env node
/**
 * tag-website.mjs
 *
 * WebsiteにタグをAPI経由で設定する。
 *
 * 使い方:
 *   node tag-website.mjs <websiteId> <key>=<value> [<key>=<value> ...]
 *
 * 例:
 *   node tag-website.mjs 6b1e2674a2c3bced979a8a6d category=phishing
 *   node tag-website.mjs 6b1e2674a2c3bced979a8a6d  # タグなしで空配列(クリア)
 */

const BASE_URL = process.env.PENGOVR_API_BASE_URL ?? 'http://localhost:3000';
const websiteId = process.argv[2];
const tagArgs   = process.argv.slice(3);

if (!websiteId) {
  console.error('Usage: node tag-website.mjs <websiteId> [key=value ...]');
  process.exit(1);
}

const tags = tagArgs.map(arg => {
  const idx = arg.indexOf('=');
  if (idx < 0) { console.error(`Invalid tag format: "${arg}" (expected key=value)`); process.exit(1); }
  return { key: arg.slice(0, idx), value: arg.slice(idx + 1) };
});

async function main() {
  // 更新前の取得
  const before = await (await fetch(`${BASE_URL}/api/websites/${websiteId}`)).json();

  // PATCH
  const res = await fetch(`${BASE_URL}/api/websites/${websiteId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tag: tags }),
  });
  if (!res.ok) {
    const text = await res.text();
    console.error(`PATCH failed: ${res.status} ${text}`);
    process.exit(1);
  }
  const after = await res.json();

  console.log('\n## タグ更新結果');
  console.log('  ID     :', websiteId);
  console.log('  URL    :', before.url ?? '-');
  console.log('  更新前 :', JSON.stringify(before.tag ?? []));
  console.log('  更新後 :', JSON.stringify(after.tag ?? []));
  console.log('');
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
