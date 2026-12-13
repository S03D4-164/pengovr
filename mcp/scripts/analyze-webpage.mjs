#!/usr/bin/env node
/**
 * analyze-webpage.mjs
 *
 * pengovr APIからwebpageの結果を取得し、アナリスト向けのサマリを出力する。
 * scrape_and_wait が返す webpageId を渡すだけで使える。
 *
 * 使い方:
 *   node analyze-webpage.mjs <webpageId> [apiBaseUrl]
 *
 * 例:
 *   node analyze-webpage.mjs 6b1e2d50a2c3bced979a8b1a
 *   node analyze-webpage.mjs 6b1e2d50a2c3bced979a8b1a http://localhost:3000
 *
 * 環境変数:
 *   PENGOVR_API_BASE_URL  apiBaseUrl の代わりに使用可能(既定: http://localhost:3000)
 */

import { Buffer } from 'node:buffer';

const BASE_URL = process.argv[3] ?? process.env.PENGOVR_API_BASE_URL ?? 'http://localhost:3000';
const webpageId = process.argv[2];

if (!webpageId) {
  console.error('Usage: node analyze-webpage.mjs <webpageId> [apiBaseUrl]');
  process.exit(1);
}

async function get(path) {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json();
}

async function main() {
  // 1. Webpage詳細の取得
  const webpage = await get(`/api/webpages/${webpageId}`);

  // 2. Requests/Responsesの取得
  const rr = await get(`/api/webpages/${webpageId}/requests-responses`);

  // 3. Website情報の取得(websiteIdが含まれる場合)
  let website = null;
  const websiteId = webpage.websiteId ?? webpage.website;
  if (websiteId) {
    try { website = await get(`/api/websites/${websiteId}`); } catch {}
  }

  // ========== サマリ出力 ==========

  console.log('\n' + '='.repeat(60));
  console.log('WEBPAGE ANALYSIS SUMMARY');
  console.log('='.repeat(60));

  // 基本情報
  console.log('\n## 基本情報');
  console.log('  ID         :', webpageId);
  console.log('  入力URL    :', webpage.input ?? '-');
  console.log('  最終URL    :', webpage.url ?? '-');
  console.log('  タイトル   :', webpage.title || '(空)');
  console.log('  ステータス :', webpage.status ?? '-');
  console.log('  取得日時   :', webpage.createdAt ?? '-');
  console.log('  Wappalyzer :', (webpage.wappalyzer ?? []).join(', ') || '-');

  // ネットワーク情報
  const dns = webpage.remoteAddress?.dns;
  const bgp = webpage.remoteAddress?.bgp?.[0];
  const geo = webpage.remoteAddress?.geoip?.[0];
  const tls = webpage.securityDetails;
  console.log('\n## ネットワーク');
  console.log('  IP         :', webpage.remoteAddress?.ip ?? '-');
  console.log('  ASN/組織   :', bgp ? `AS${bgp.asn} ${bgp.name} (${bgp.org})` : '-');
  console.log('  国(GeoIP)  :', geo ? `${geo.country_long}(${geo.country})` : '-');
  console.log('  TLS発行者  :', tls?.issuer ?? '-');
  console.log('  TLSプロトコル:', tls?.protocol ?? '-');
  if (dns?.records?.A?.length) console.log('  A レコード :', dns.records.A.join(', '));
  if (dns?.records?.CNAME?.length) console.log('  CNAME      :', dns.records.CNAME.join(', '));
  if (dns?.records?.NS?.length) console.log('  NS         :', dns.records.NS.join(', '));

  // セキュリティ
  const gsb = website?.gsb?.lookup;
  const yaraMatches = (() => {
    const y = webpage.yara;
    if (!y) return [];
    if (Array.isArray(y)) return y;
    if (Array.isArray(y.rules)) return y.rules;
    return [];
  })();
  console.log('\n## セキュリティ');
  console.log('  GSB判定    :', gsb
    ? (gsb.threatMatches?.length ? `⚠️  脅威あり: ${JSON.stringify(gsb.threatMatches)}` : '✓ 脅威なし')
    : '(未実施)');
  console.log('  YARAヒット :', yaraMatches.length ? `⚠️  ${yaraMatches.length}件` : '0件');
  if (yaraMatches.length) {
    for (const m of yaraMatches) {
      console.log('    -', m.name ?? m.ruleId ?? JSON.stringify(m));
    }
  }

  // リクエスト/レスポンス
  const requests = rr.requests ?? [];
  const responses = rr.responses ?? [];
  console.log('\n## HTTP通信');
  console.log('  リクエスト :', requests.length, '件');
  console.log('  レスポンス :', responses.length, '件');

  // リクエスト一覧(ナビゲーション系を先に、次にXHR/fetch)
  const navReqs = requests.filter(r => r.isNavigationRequest);
  const xhrReqs = requests.filter(r => r.resourceType === 'xhr' || r.resourceType === 'fetch');
  if (navReqs.length) {
    console.log('\n  ナビゲーション:');
    for (const r of navReqs) {
      console.log(`    [${r.method}] ${r.url}`);
      if (r.postData) console.log(`       body: ${r.postData.slice(0, 200)}`);
    }
  }
  if (xhrReqs.length) {
    console.log('\n  XHR/fetch:');
    for (const r of xhrReqs) {
      console.log(`    [${r.method}] ${r.url}`);
      if (r.postData) console.log(`       body: ${r.postData.slice(0, 300)}`);
    }
  }

  // ペイロード
  const payloads = webpage.payloads ?? [];
  console.log('\n## ペイロード:', payloads.length, '件');
  for (const p of payloads) {
    // Buffer形式の場合はデコード
    let text = '';
    if (p.payload?.data) {
      text = Buffer.from(p.payload.data).toString('utf-8');
    } else if (typeof p.payload === 'string') {
      try { text = Buffer.from(p.payload, 'base64').toString('utf-8'); } catch { text = p.payload; }
    }
    const textOnly = text
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 500);

    console.log(`\n  [${p._id}] md5=${p.md5}`);
    if (textOnly) console.log('  テキスト抜粋:', textOnly);

    // リンク抽出
    const hrefs = [...(text.matchAll(/href="([^"]+)"/g))].map(m => m[1]).filter(h => !h.startsWith('javascript'));
    const srcs  = [...(text.matchAll(/src="([^"]+)"/g))].map(m => m[1]).filter(s => /^https?:\/\//.test(s));
    if (hrefs.length) console.log('  hrefs:', hrefs.slice(0, 10).join(', '));
    if (srcs.length)  console.log('  external srcs:', srcs.slice(0, 10).join(', '));
  }

  // ページ本文の抜粋(スクリプト/スタイル除去済みテキスト)
  const content = webpage.content ?? '';
  const contentText = content
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 800);
  if (contentText) {
    console.log('\n## ページ本文抜粋(先頭800字)');
    console.log(' ', contentText);
  }

  // Websiteのタグ
  if (website) {
    console.log('\n## Websiteタグ:', JSON.stringify(website.tag ?? []));
  }

  console.log('\n' + '='.repeat(60) + '\n');
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
