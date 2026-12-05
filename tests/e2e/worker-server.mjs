// Runs the real worker/src/index.js on Node with an in-memory rate limiter and a fake Workers AI binding.
import http from "node:http";
import worker from "../../worker/src/index.js";
const PORT = Number(process.argv[2] || 8787);
let hits = new Map(), lastInput = null;
const limiter = { limit: async ({ key }) => { const n = (hits.get(key) || 0) + 1; hits.set(key, n); return { success: n <= 8 }; } };
const AI = {
  run: async (model, input) => {
    lastInput = { model, input };
    const q = input.messages[input.messages.length - 1].content;
    if (q.includes("#503")) throw new Error("free allocation exceeded (simulated)");
    const reply = `【測試回覆】你問的是「${q.slice(0, 20)}」。從命盤看，這是一種傾向而非定論。`;
    const enc = new TextEncoder();
    return new ReadableStream({
      async start(c) {
        for (const ch of reply) { c.enqueue(enc.encode(`data: ${JSON.stringify({ response: ch })}\n\n`)); await new Promise(r => setTimeout(r, 5)); }
        c.enqueue(enc.encode("data: [DONE]\n\n")); c.close();
      },
    });
  },
};
const env = { ALLOWED_ORIGINS: "http://127.0.0.1:8000", AI, CHAT_LIMITER: limiter };
http.createServer(async (req, res) => {
  if (req.url === "/__last") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(lastInput)); }
  if (req.url === "/__reset") { hits = new Map(); lastInput = null; return res.end("ok"); }
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks);
  const r = await worker.fetch(new Request("http://127.0.0.1:" + PORT + req.url, { method: req.method, headers: req.headers, body }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  if (r.body) for await (const c of r.body) res.write(c);
  res.end();
}).listen(PORT, "127.0.0.1", () => console.log("worker on", PORT));
