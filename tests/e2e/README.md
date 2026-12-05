# 端對端測試

在本機把網站、聊天後端（`worker/src/index.js`，用假的 Workers AI 回覆）和瀏覽器一起跑，驗證首頁、註冊／登入／忘記密碼、免費與付費會員的報告頁，以及 AI 聊天前後端串接。

需要 Node 22 以上與 Playwright（`npm i -D playwright && npx playwright install chromium`）。在專案根目錄開三個終端機：

```bash
python3 -m http.server 8000 --bind 127.0.0.1          # 網站
(cd tests/e2e && python3 -m http.server 8001 --bind 127.0.0.1)   # 用來測跨站呼叫被擋
node tests/e2e/worker-server.mjs 8787                 # 聊天後端
```

再執行：

```bash
node tests/e2e/e2e.js
```

每次重跑前先 `curl http://127.0.0.1:8787/__reset` 清空速率限制計數。
