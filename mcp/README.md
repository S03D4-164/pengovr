# pengovr MCP サーバー

pengovr の REST API を MCP(Model Context Protocol)経由でエージェント(Claude Desktop / Kiro / MCP Inspector など)に公開するサーバー。既存の Express API をラップするだけで動作し、api/worker/enricher/ui のコードは変更しない。

- 計画・進捗・バックログ: [docs/plan.md](docs/plan.md)
- ツールはすべて既存APIのエンドポイントに1対1で対応している(下表参照)。

## 起動方法

```bash
cd mcp
pnpm install
pnpm dev        # stdioサーバー(MCP InspectorやClaude Desktop/Kiroから利用)
pnpm dev:http   # Streamable HTTPサーバー(リモート/CI利用。トークン認証付き)
pnpm test       # 単体テスト(Jest、HTTPはモック)
pnpm build      # dist/ へのビルド(本番Dockerイメージで使用)
```

### 環境変数

| 変数 | 既定 | 説明 |
| --- | --- | --- |
| `PENGOVR_API_BASE_URL` | `http://localhost:3000` | 対象pengovr REST APIのベースURL |
| `PENGOVR_MCP_TOKEN` | (なし) | HTTPトランスポート用のBearerトークン(未設定時はHTTPサーバーが起動しない) |
| `PENGOVR_MCP_PORT` | `3100` | HTTPトランスポートの待受ポート |

stdioローカル利用ではトークン不要(API自体に認証がないため)。HTTP公開時は必ずトークンを設定すること。

## クライアント設定例

### Kiro(`.kiro/settings/mcp.json`)

```json
{
  "mcpServers": {
    "pengovr": {
      "url": "http://localhost:3100/mcp",
      "headers": { "Authorization": "Bearer dev-token" }
    }
  }
}
```

### リモート(HTTP)利用

`PENGOVR_MCP_TOKEN` を設定して `pnpm dev:http` を起動し、クライアントから MCP エンドポイント `http://<host>:3100/mcp` へ接続する。nginxを経由する場合は `/api/mcp` → `mcp:3100/mcp` のリバースプロキシ設定を利用する。要求ヘッダーに `Authorization: Bearer <token>` が必要。

## MCP Inspector での検証手順

```bash
cd mcp
PENGOVR_API_BASE_URL=http://127.0.0.1:3999 npx @modelcontextprotocol/inspector pnpm dev
```

ブラウザでInspectorを開き、Connect → Tools 一覧が30件表示されること、主要ツール(check_health、list_webpages、create_scraping_task、scrape_and_wait 等)を1回ずつ呼んで応答があることを確認する。APIを直接使う場合は `PENGOVR_API_BASE_URL` を実APIに向ける。

実APIを立てられない環境では、検証用モックAPI(`node scripts/mock-api.mjs`、127.0.0.1:3999)を対象に同じ手順で確認できる。

## スモークスクリプト

- `scripts/stdio-smoke.sh`: stdioサーバーを起動し、全ツールを順次実呼び出しする(進捗記録はplan.md参照)。
- `scripts/http-smoke.sh`: HTTPサーバーの認証拒否・initialize・tools/list・tools/call を検証する。

## ツール一覧(30件)

### 照会系(読み取り専用)

| ツール | 対応エンドポイント | 概要 |
| --- | --- | --- |
| check_health | GET /api/health | APIの生存確認 |
| list_webpages | GET /api/webpages | Webpage一覧(search/期間/payloadId/yaraRuleId/ページング) |
| get_webpage | GET /api/webpages/:id | Webpage詳細 |
| get_webpage_requests_responses | GET /api/webpages/:id/requests-responses | リクエスト/レスポンス一覧(件数集計+切り詰め) |
| get_webpage_harfile | GET /api/webpages/:id/harfile | HAR取得(切り詰め、maxChars指定可) |
| list_websites | GET /api/websites | Website一覧(onlyTracking等) |
| get_website | GET /api/websites/:id | Website詳細 |
| find_website_by_url | GET /api/websites/by-url/:url(base64エンコード) | URLでWebsite検索 |
| list_responses | GET /api/responses | HTTP応答一覧(search/各種regex/payloadId/yaraRuleId) |
| get_response | GET /api/responses/:id | 応答詳細(本文切り詰め) |
| list_screenshots | GET /api/screenshots | スクリーンショット一覧 |
| get_screenshot | GET /api/screenshots/:id | 詳細+imageUrl(画像取得URL) |
| list_payloads | GET /api/payloads | ペイロード一覧 |
| get_payload | GET /api/payloads/:id | ペイロード詳細 |
| list_yara_rules | GET /api/yaras | YARAルール一覧 |
| get_yara_rule | GET /api/yaras/:id | YARAルール詳細 |
| get_yara_rules_json | GET /api/yaras/json | S3同期済みルールJSON |
| list_user_agents | GET /api/user-agents | UserAgentプロファイル一覧 |

### 指示系(調査の発火)

| ツール | 対応エンドポイント | 概要 |
| --- | --- | --- |
| create_scraping_task | POST /api/tasks | URL1件のスクレイピング投入(即時webpageId返却、optionsはnoenrich等をパススルー) |
| create_scraping_tasks | POST /api/tasks(逐次) | URL配列の一括投入(成否集約) |
| scrape_and_wait | POST /api/tasks + GET /api/webpages/:id ほか | 投入後、完了まで指数バックオフで待機しYARAヒット等のサマリを返す(タイムアウト時は継続中+webpageId) |
| search_payload_on_virustotal | POST /api/payloads/:id/vt-search | ペイロードのVT検索投入 |
| explain_with_ai | POST /api/ai/explain または /api/ai/explain-content | AI解説(Gemini/Bedrock)の投入。対象指定時はexplain、contentのみはexplain-content |
| get_ai_explanation_result | GET /api/ai/result/:taskId | AI解説結果の取得 |
| trigger_gsb_lookup | POST /api/websites/:id/gsb-lookup(-v5) | GSBルックアップ投入(v4/v5切替) |

### 運用系(変更。削除系は提供しない)

| ツール | 対応エンドポイント | 概要 |
| --- | --- | --- |
| create_yara_rule | POST /api/yaras | YARAルール登録(説明文で事前の重複確認を促す) |
| update_yara_rule | PUT /api/yaras/:id | YARAルール更新(before/after付き) |
| create_user_agent | POST /api/user-agents | UserAgentプロファイル登録 |
| update_user_agent | PUT /api/user-agents/:id | UserAgentプロファイル更新(before/after付き) |
| set_website_track | PATCH /api/websites/:id | 継続監視のON/OFF(before/after付き) |

### 意図的に除外している操作

- `POST /api/remove/*`(データ削除)と各種DELETE(YARAルール削除、UserAgent削除、Response削除)はMCPツール化していない。誤削除を避けるため、これらはUIでの実行を想定する。必要になった場合はplan.mdのバックログに記録して計画更新のうえ追加する。

## E2Eシナリオ(受け入れチェックリスト)

実スタック(docker-compose.min.yml 等)と実APIを対象に、次の一連をMCP経由(Inspectorまたはクライアント)で実行する。

1. `create_scraping_tasks` でURLリスト(2〜3件)を一括投入する。
2. `scrape_and_wait` で1件投入し、完了サマリ(requests/responses件数、YARAヒット数)を確認する。
3. `explain_with_ai` + `get_ai_explanation_result` でAI解説を取得する。
4. `list_responses`(yaraRuleId指定)→ `get_response` でYARAヒットを確認する。
5. `set_website_track` で監視ONにし、`list_websites`(onlyTracking=true)に出現することを確認する。

上記の実施結果は docs/plan.md の進捗記録欄に残す。
