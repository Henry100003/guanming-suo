const { chromium, devices } = require('playwright');
const SITE = 'http://127.0.0.1:8000/', W = 'http://127.0.0.1:8787';
const results = []; let cur = '';
function check(name, ok, detail = '') { results.push({ area: cur, name, ok: !!ok, detail }); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'] });
  const ctx = await b.newContext();
  const errors = [];
  // Point the report page at the local worker.
  await ctx.route('**/report.html*', async route => {
    const r = await route.fetch(); let body = await r.text();
    body = body.replace("var CHAT_API = '';", `var CHAT_API = '${W}/api/chat';`);
    route.fulfill({ response: r, body });
  });
  const newPage = async () => { const p = await ctx.newPage(); p.on('pageerror', e => errors.push(p.url() + ' :: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(p.url() + ' :: console ' + m.text()); }); return p; };

  // ---------- 1. Every page, every language ----------
  cur = '1 頁面與語言';
  for (const page of ['index.html', 'auth.html', 'report.html', 'app.html']) {
    const p = await newPage(); await p.goto(SITE + page); await sleep(300);
    const langs = await p.$$eval('.lang-switch button', bs => bs.map(b => b.getAttribute('data-lang')));
    let okAll = langs.length === 4;
    const titles = [];
    for (const l of langs) {
      await p.click(`.lang-switch button[data-lang="${l}"]`); await sleep(150);
      const h1 = (await p.$eval('h1', e => e.innerText)).trim();
      titles.push(l + ':' + h1.slice(0, 14).replace(/\n/g, ' '));
      if (!h1 || h1 === '—' && page !== 'report.html') okAll = false;
    }
    await p.click('.lang-switch button[data-lang="zh-TW"]');
    check(`${page} 四種語言切換`, okAll, titles.join(' | '));
    await p.close();
  }

  // ---------- 2. Landing page ----------
  cur = '2 首頁';
  let p = await newPage(); await p.goto(SITE + 'index.html');
  await p.click('#calibrate-btn'); await sleep(200);
  check('沒填生日按校準會提示錯誤', (await p.$eval('#form-hint', e => e.style.color)) !== '' && await p.$eval('#reading', e => e.hidden));
  await p.fill('#f-date', '1990-05-15'); await p.fill('#f-time', '14:30'); await p.fill('#f-city', '台北');
  await p.click('#calibrate-btn'); await sleep(300);
  const sun = await p.$eval('#r-sun', e => e.textContent);
  check('填生日後顯示示範讀數', !(await p.$eval('#reading', e => e.hidden)) && sun.length > 0, '太陽星座：' + sun);
  await p.click('#plan2-btn'); await p.waitForURL(/auth\.html/);
  const u = new URL(p.url());
  check('「升級方案」帶到註冊頁並帶入付費方案與生辰', u.searchParams.get('mode') === 'signup' && u.searchParams.get('plan') === 'premium' && u.searchParams.get('d') === '1990-05-15' && u.searchParams.get('t') === '14:30' && u.searchParams.get('c') === '台北', u.search);
  await p.close();
  p = await newPage(); await p.goto(SITE + 'index.html'); await p.click('#nav-cta-btn'); await p.waitForURL(/auth\.html/);
  check('「免費體驗」帶到註冊頁（免費方案）', /mode=signup/.test(p.url()) && /plan=free/.test(p.url()));
  await p.close();

  // ---------- 3. Sign-up ----------
  cur = '3 會員註冊';
  p = await newPage(); await p.goto(SITE + 'auth.html?mode=signup&plan=premium&d=1990-05-15&t=14:30&c=%E5%8F%B0%E5%8C%97');
  check('註冊頁顯示已選付費方案', await p.$eval('#plan-badge', e => !e.hidden && e.textContent.includes('199')), await p.$eval('#plan-badge', e => e.textContent));
  await p.click('#submit-btn'); await sleep(150);
  const inv = await p.$$eval('.field.invalid', fs => fs.map(f => f.id));
  check('空白送出：姓名／Email／密碼／條款都報錯', ['field-name', 'field-email', 'field-password', 'field-terms'].every(x => inv.includes(x)), inv.join(','));
  await p.fill('#f-name', '測試會員'); await p.fill('#f-email', 'not-an-email'); await p.fill('#f-password', 'short'); await p.fill('#f-confirm', 'x'); await p.check('#f-terms');
  await p.click('#submit-btn'); await sleep(150);
  const inv2 = await p.$$eval('.field.invalid', fs => fs.map(f => f.id));
  check('Email 格式錯、密碼太短、確認密碼不符都會擋', ['field-email', 'field-password', 'field-confirm'].every(x => inv2.includes(x)) && !inv2.includes('field-name'), inv2.join(','));
  await p.fill('#f-email', 'member@example.com'); await p.fill('#f-password', 'Passw0rd!'); await p.fill('#f-confirm', 'Passw0rd!');
  await p.click('#submit-btn'); await sleep(300);
  check('資料正確：顯示註冊成功', await p.isVisible('#success-view'), await p.$eval('#success-title', e => e.textContent));
  await p.click('#continue-btn'); await p.waitForURL(/report\.html/);
  const ru = new URL(p.url());
  check('註冊後進入付費版報告，生辰與姓名都帶過去', ru.searchParams.get('tier') === 'premium' && ru.searchParams.get('n') === '測試會員' && ru.searchParams.get('d') === '1990-05-15', ru.search);
  await p.close();

  // ---------- 4. Login ----------
  cur = '4 會員登入';
  p = await newPage(); await p.goto(SITE + 'auth.html');
  check('預設是登入模式（不顯示姓名、確認密碼）', await p.$eval('#field-name', e => e.hidden) && await p.$eval('#field-confirm', e => e.hidden));
  await p.fill('#f-email', 'bad@'); await p.fill('#f-password', '123'); await p.click('#submit-btn'); await sleep(150);
  const inv3 = await p.$$eval('.field.invalid', fs => fs.map(f => f.id));
  check('Email／密碼格式錯會擋', inv3.includes('field-email') && inv3.includes('field-password'), inv3.join(','));
  await p.fill('#f-email', 'member@example.com'); await p.fill('#f-password', 'any-password-123'); await p.click('#submit-btn'); await sleep(300);
  check('任何格式正確的帳密都能「登入成功」（沒有後端驗證）', await p.isVisible('#success-view'));
  await p.click('#continue-btn'); await p.waitForURL(/report\.html/);
  check('登入後進入的是免費版（不記得會員是否付費）', new URL(p.url()).searchParams.get('tier') === 'free', new URL(p.url()).search);
  await p.close();
  p = await newPage(); await p.goto(SITE + 'auth.html');
  await p.click('#tab-signup'); const sw1 = await p.$eval('#field-name', e => !e.hidden);
  await p.click('#tab-login'); const sw2 = await p.$eval('#field-name', e => e.hidden);
  check('登入／註冊分頁切換', sw1 && sw2);
  await p.click('.toggle-visibility'); check('密碼顯示／隱藏切換', await p.$eval('#f-password', e => e.type) === 'text');

  // ---------- 5. Forgot password ----------
  cur = '5 忘記密碼';
  await p.click('#forgot-btn'); await sleep(100);
  check('「忘記密碼」打開重設表單', await p.isVisible('#reset-form'));
  await p.fill('#f-reset-email', 'x'); await p.click('#reset-form button[type=submit]'); await sleep(100);
  check('錯誤 Email 會擋', await p.$eval('#field-reset-email', e => e.classList.contains('invalid')));
  await p.fill('#f-reset-email', 'member@example.com'); await p.click('#reset-form button[type=submit]'); await sleep(100);
  check('正確 Email 顯示「已寄出」（實際沒有寄信）', await p.isVisible('#reset-sent-view'), await p.$eval('#reset-sent-sub', e => e.textContent));
  await p.click('#reset-sent-back-btn', { timeout: 3000 }).catch(() => {}); check('「返回登入」回到登入表單', await p.isVisible('#auth-form') && !(await p.isVisible('#reset-sent-view')));
  await p.close();

  // ---------- 6. Report: free member ----------
  cur = '6 報告頁（免費會員）';
  p = await newPage(); await p.goto(SITE + 'report.html?d=1990-05-15&t=14:30&c=%E5%8F%B0%E5%8C%97&tier=free'); await sleep(300);
  check('看不到聊天輸入框，只看到付費提示', await p.$eval('#chat-input-row', e => e.hidden) && !(await p.$eval('#chat-locked-note', e => e.hidden)), await p.$eval('#chat-locked-note span', e => e.textContent));
  check('沒有免費／付費切換鈕', (await p.$$('.tier-switch')).length === 0);
  check('事業／財運／感情卡片鎖住', await p.$eval('#card-career', e => e.hidden) && !(await p.$eval('#locked-combo', e => e.hidden)));
  await p.click('#chat-locked-note .lock-upgrade-btn'); await p.waitForURL(/auth\.html/);
  const uu = new URL(p.url());
  check('聊天區「立即升級」帶到付費註冊並保留生辰', uu.searchParams.get('plan') === 'premium' && uu.searchParams.get('mode') === 'signup' && uu.searchParams.get('d') === '1990-05-15', uu.search);
  await p.close();

  // ---------- 7. Report: premium member + chat backend ----------
  cur = '7 AI 聊天（付費會員 ↔ 後端）';
  await fetch(W + '/__reset');
  p = await newPage(); await p.goto(SITE + 'report.html?d=1990-05-15&t=14:30&c=%E5%8F%B0%E5%8C%97&n=%E6%B8%AC%E8%A9%A6&tier=premium'); await sleep(400);
  check('付費版顯示聊天輸入框與完整卡片', !(await p.$eval('#chat-input-row', e => e.hidden)) && !(await p.$eval('#card-career', e => e.hidden)));
  const ask = async q => { const n = await p.$$eval('.bubble.ai', x => x.length); await p.fill('#chat-input', q); await p.click('#chat-send'); await p.waitForFunction(n0 => { const a = document.querySelectorAll('.bubble.ai'); return a.length > n0 && !document.getElementById('chat-send').disabled; }, n, { timeout: 8000 }); return (await p.$$eval('.bubble.ai', x => x[x.length - 1].textContent)); };
  const r1 = await ask('財帛宮的廉貞代表什麼？');
  check('第 1 題：收到後端串流回覆', r1.includes('【測試回覆】') && r1.includes('財帛宮'), r1);
  let last = await (await fetch(W + '/__last')).json();
  const sys = last.input.messages[0];
  check('後端收到 system 指示、繁中設定與命盤資料', sys.role === 'system' && sys.content.includes('繁體中文') && /<chart_data>\n.+/s.test(sys.content) && sys.content.length > 300, `model=${last.model}; 命盤資料 ${sys.content.split('<chart_data>')[1].length} 字`);
  const r2 = await ask('那感情呢？');
  last = await (await fetch(W + '/__last')).json();
  check('第 2 題：多輪對話帶上前文', r2.includes('感情') && last.input.messages.length === 4 && last.input.messages[2].role === 'assistant', `送出 ${last.input.messages.length - 1} 則對話`);
  const r3 = await ask('<img src=x onerror="window.__xss=1">');
  check('輸入 HTML 不會被執行（XSS）', !(await p.evaluate(() => window.__xss)) && (await p.$$eval('.bubble.user img', x => x.length)) === 0);
  await p.click('.lang-switch button[data-lang="en"]'); await sleep(150);
  await ask('What about career?');
  last = await (await fetch(W + '/__last')).json();
  check('切換英文後，後端收到英文設定', last.input.messages[0].content.includes('Reply in English'));
  await p.click('.lang-switch button[data-lang="zh-TW"]');
  const r5 = await ask('測試額度用完 #503');
  check('後端回 503（如免費額度用完）：顯示「稍後再試」', r5.includes('AI 暫時無法回應'), r5);
  // 8 requests/minute per IP: 5 used so far in this window
  let shown429 = '';
  for (let i = 0; i < 4; i++) shown429 = await ask('連續提問 ' + i);
  check('同一 IP 每分鐘超過 8 次：被擋並顯示「稍後再試」', shown429.includes('AI 暫時無法回應'), shown429);
  await p.close();

  // ---------- 8. Backend down / other origins ----------
  cur = '8 後端異常與安全';
  await fetch(W + '/__reset');
  const ctx2 = await b.newContext();
  await ctx2.route('**/report.html*', async route => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()).replace("var CHAT_API = '';", "var CHAT_API = 'http://127.0.0.1:9/api/chat';") }); });
  p = await ctx2.newPage(); await p.goto(SITE + 'report.html?tier=premium'); await sleep(300);
  await p.fill('#chat-input', '後端掛掉時'); await p.click('#chat-send'); await sleep(1500);
  const fb = await p.$$eval('.bubble.ai', x => x[x.length - 1].textContent);
  check('後端連不上：退回內建示範答案，不會卡住', !(await p.$eval('#chat-send', e => e.disabled)) && !fb.includes('思考中'), fb);
  await ctx2.close();
  p = await newPage(); await p.goto('http://127.0.0.1:8001/');
  const cross = await p.evaluate(async W => { try { const r = await fetch(W + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang: 'zh-TW', context: '', messages: [{ role: 'user', content: 'hi' }] }) }); return 'status ' + r.status; } catch (e) { return 'blocked: ' + e.message; } }, W);
  check('其他網站呼叫 API 會被擋（CORS）', cross.startsWith('blocked'), cross);
  await p.close();
  const direct = await fetch(W + '/api/chat', { method: 'POST', headers: { Origin: 'http://127.0.0.1:8000', 'content-type': 'application/json' }, body: JSON.stringify({ lang: 'zh-TW', context: '', messages: [{ role: 'user', content: '我不是會員' }] }) });
  check('已知限制：不經網頁、直接偽造來源呼叫 API 仍可取得回覆（不檢查會員）', direct.status === 200, 'status ' + direct.status);
  const bad = await fetch(W + '/api/chat', { method: 'POST', headers: { Origin: 'http://127.0.0.1:8000', 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'x'.repeat(600) }] }) });
  check('超長訊息被後端拒絕', bad.status === 400, 'status ' + bad.status);
  p = await newPage(); await p.goto(SITE + 'report.html?tier=premium'); await sleep(300);
  check('已知限制：免費會員改網址 ?tier=premium 就能解鎖', !(await p.$eval('#chat-input-row', e => e.hidden)));
  await p.close();

  // ---------- 9. Mobile ----------
  cur = '9 手機版';
  const m = await b.newContext({ ...devices['iPhone 13'] });
  for (const [name, url] of [['auth', 'auth.html?mode=signup&plan=premium'], ['report', 'report.html?tier=premium'], ['index', 'index.html']]) {
    const mp = await m.newPage(); await mp.goto(SITE + url); await sleep(400);
    const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await mp.screenshot({ path: require('path').join(require('os').tmpdir(), `gm-mobile-${name}.png`), fullPage: false });
    check(`${name} 沒有橫向溢出`, overflow <= 1, `多出 ${overflow}px`);
    await mp.close();
  }
  await m.close();

  cur = '0 全部';
  const realErr = errors.filter(e => !e.startsWith('http://127.0.0.1:8001/')); check('所有頁面沒有 JavaScript 錯誤（不含刻意的跨站測試）', realErr.length === 0, realErr.slice(0, 5).join(' / '));
  await b.close();
  let area = '';
  for (const r of results) { if (r.area !== area) { area = r.area; console.log('\n## ' + area); } console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  — ' + r.detail : ''}`); }
  console.log(`\n${results.filter(r => r.ok).length}/${results.length} passed`);
  process.exitCode = results.every(r => r.ok) ? 0 : 1;
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(1); });
