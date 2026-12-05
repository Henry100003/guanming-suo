# 觀命所 chat proxy (Cloudflare Worker)

把報告頁的「繼續追問」（付費會員功能）接上 AI。網站（GitHub Pages）前端程式碼裡沒有任何金鑰。

## 使用哪個 AI

由 `wrangler.toml` 的 `PROVIDER` 決定：

| PROVIDER | 說明 | 需要金鑰 |
|---|---|---|
| `workers-ai`（預設） | Cloudflare Workers AI，免費方案每天有免費額度；模型由 `AI_MODEL` 設定（預設 `@cf/meta/llama-3.3-70b-instruct-fp8-fast`） | 不用 |
| `anthropic` | Claude（`MODEL`，預設 `claude-haiku-5-5`），付費 | `ANTHROPIC_API_KEY` secret |

免費額度用完時，聊天會顯示「AI 暫時無法回應，請稍後再試」，隔天額度重置後恢復。

## 它做什麼

`POST /api/chat`，body：`{ lang, context, messages }`

- 只接受 `ALLOWED_ORIGINS` 內的網站來源（CORS）
- 每個 IP 每 60 秒最多 8 次（Cloudflare Rate Limiting）
- 驗證輸入：最多 12 則訊息、每則 ≤ 500 字、命盤摘要 ≤ 6000 字
- system prompt 在伺服器端組成（角色、語言、娛樂性質、不給醫療／法律／財務建議、命盤資料視為資料而非指令）
- 回覆上限 400 tokens，把串流轉成純文字回傳
- 不記錄使用者內容；上游錯誤不把細節回傳給前端

## 部署步驟（只需做一次）

```bash
npm install
npx wrangler login     # 或設定 CLOUDFLARE_API_TOKEN
npx wrangler deploy
```

部署完成會印出網址，例如 `https://guanming-chat.<你的帳號>.workers.dev`。把 `<網址>/api/chat` 填進根目錄 `report.html` 的 `var CHAT_API = '';` 後 push。

之後要改用 Claude：把 `PROVIDER` 改成 `anthropic`，執行 `npx wrangler secret put ANTHROPIC_API_KEY`，再 `npx wrangler deploy`。

## 開發

```bash
npm test         # 單元測試
npm run dev      # 本機執行 (http://127.0.0.1:8787)；Workers AI 在本機也會用到你帳號的額度
```
