#!/usr/bin/env node
/**
 * analyze-website.mjs
 *
 * pengovr APIからwebsiteの詳細と、紐づく最新webpageの一覧を取得してサマリを出力する。
 *
 * 使い方:
 *   node analyze-website.mjs <websiteId> [apiBaseUrl]
 *   node analyze-website.mjs --url <encodedUrl> [apiBaseUrl]
 *
 * 例:
 *   node analyze-website.mjs 6b1e2674a2c3bced979a8a6d
 *   node analyze-website.mjs --url https://example.com
 */

const BASE_URL = process.env.PENGOVR_API_BASE_URL ?? 'http://localhost:3000';

let websiteId = null;
let lookupUrl = null;

for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--url') {
    lookupUrl = process.argv[++i];
  } else if (!websiteId) {
    websiteId = process.argv[i];
  }
}

if (!websiteId && !lookupUrl) {
  console.error('Usage: node analyze-website.mjs <websiteId>');
  console.error('       node analyze-website.mjs --url <url>');
  process.exit(1);
}

async function get(path) {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json();
}

async function main() {
  // URLで検索する場合はbase64エンコードして by-url を使う
  if (lookupUrl && !websiteId) {
    const encoded = encodeURIComponent(Buffer.from(lookupUrl, 'utf-8').toString('base64'));
    const site = await get(`/api/websites/by-url/${encoded}`);
    websiteId = site._id;
  }

  const website = await get(`/api/websites/${websiteId}`);

  // 紐づくWebpageの一覧(最新10件)
  let webpages = [];
  try {
    const result = await get(`/api/webpages?input=${encodeURIComponent(website.url)}&limit=10`);
    webpages = result.docs ?? result.results ?? [];
  } catch {}

  console.log('\n' + '='.repeat(60));
  console.log('WEBSITE ANALYSIS SUMMARY');
  console.log('='.repeat(60));

  console.log('\n## 基本情報');
  console.log('  ID         :', websiteId);
  console.log('  URL        :', website.url);
  console.log('  タグ       :', JSON.stringify(website.tag ?? []));
  console.log('  グループ   :', JSON.stringify(website.group ?? []));
  console.log('  作成日時   :', website.createdAt);
  console.log('  更新日時   :', website.updatedAt);

  // トラッキング設定
  const track = website.track ?? {};
  console.log('\n## トラッキング');
  console.log('  period     :', track.period ?? 0, '(0=OFF)');
  console.log('  counter    :', track.counter ?? 0);

  // GSB判定
  const gsb = website.gsb?.lookup;
  console.log('\n## GSB判定');
  if (!gsb) {
    console.log('  (未実施)');
  } else if (gsb.threatMatches?.length) {
    console.log('  ⚠️  脅威あり:', JSON.stringify(gsb.threatMatches));
  } else {
    console.log('  ✓ 脅威なし (threatMatches: 0件)');
  }

  // 最終Webpage(last)の情報
  const last = website.last;
  if (last && typeof last === 'object') {
    console.log('\n## 最終スキャン');
    console.log('  ID         :', last._id);
    console.log('  最終URL    :', last.url ?? '-');
    console.log('  ステータス :', last.status ?? '-');
    console.log('  タイトル   :', last.title || '(空)');
    console.log('  Wappalyzer :', (last.wappalyzer ?? []).join(', ') || '-');
    const bgp = last.remoteAddress?.bgp?.[0];
    const geo = last.remoteAddress?.geoip?.[0];
    if (bgp) console.log('  ASN/組織   :', `AS${bgp.asn} ${bgp.name}`);
    if (geo) console.log('  国(GeoIP)  :', `${geo.country_long}(${geo.country})`);
    const tls = last.securityDetails;
    if (tls) console.log('  TLS        :', `${tls.protocol} / ${tls.issuer}`);
    console.log('  リクエスト :', (last.requests ?? []).length, '件');
    console.log('  レスポンス :', (last.responses ?? []).length, '件');
    console.log('  ペイロード :', (last.payloads ?? []).length, '件');
  }

  // Webpage履歴
  if (webpages.length) {
    console.log('\n## Webpage履歴(最新' + webpages.length + '件)');
    for (const wp of webpages) {
      console.log(`  ${wp.createdAt ?? '-'} | ${wp._id} | status=${wp.status ?? '-'} | req=${wp.requestCount ?? (wp.requests ?? []).length} res=${wp.responseCount ?? (wp.responses ?? []).length} payloads=${(wp.payloads ?? []).length}`);
    }
  }

  console.log('\n' + '='.repeat(60) + '\n');
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
