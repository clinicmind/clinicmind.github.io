// ClinicMind Practice home page on a phone, as a self-study visitor: the prologue first, one header row, the notice where answering starts.
const BASE = 'https://practice.clinicmind-inquire.workers.dev';
const DONE = JSON.stringify({ completedAt: '2026-12-15T00:00:00.000Z', note: '' });
module.exports = async ({ browser, visit, overflow, shot }) => {
  const rows = [], errors = [];
  const step = async (name, fn) => { try { const [ok, e] = await fn(); rows.push({ step: `practice-home ${name}`, result: ok ? 'PASS' : 'FAIL', evidence: e }); } catch (e) { rows.push({ step: `practice-home ${name}`, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); } };
  const open = async (l, { w = 390, done = false, mutate } = {}) => {
    const v = await visit(browser, { width: 'phone', mutate, seed: { 'cm.guest.v1': 'on', 'cm.practice.locale': l, ...(done ? { 'cm.practice.prologue.v1': DONE } : {}) } });
    await v.page.setViewportSize({ width: w, height: 760 });
    await v.page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await v.page.locator('.module-list').first().waitFor({ timeout: 15000 });
    return v;
  };
  const home = async (l, w, mutate) => {
    const v = await open(l, { w, mutate }), p = v.page;
    const head = await p.locator('.site-header').boundingBox(), card = await p.locator('.prologue-card').boundingBox({ timeout: 4000 }), h1 = await p.locator('main h1').first().boundingBox(), btn = await p.locator('.prologue-card .btn.primary').boundingBox();
    const art = await p.locator('.prologue-card img').first().evaluate((i) => i.complete && i.naturalWidth > 0), notice = await p.locator('.notice').count(), o = await overflow(p);
    if (!mutate) { await p.screenshot({ path: `out/practice-home-${l}-${w}.png` }); if (w === 390) await shot(p, `practice-home-${l}-full`); errors.push(...v.log.errors); }
    await v.ctx.close();
    const end = Math.round(btn.y + btn.height);
    return [head.height <= 72 && card.y < h1.y && end <= 600 && art && !notice && o <= 0, `頁首高 ${Math.round(head.height)}px；序章在標題${card.y < h1.y ? '上面' : '下面'}；按鈕底 ${end}px；圖${art ? '載入' : '沒有載入'}；黃色通知 ${notice} 個；多出 ${o}px`];
  };
  for (const l of ['zh-Hant', 'zh-Hans', 'en']) for (const w of [390, 360]) await step(`首頁先見序章（${l}，${w}px）`, () => home(l, w));
  await step('按「開始」去到序章', async () => { const v = await open('zh-Hant'); await v.page.locator('.prologue-card .btn.primary').click(); await v.page.waitForURL('**/prologue', { timeout: 8000 }); await v.page.locator('main h1').first().waitFor(); await shot(v.page, 'practice-home-prologue'); const h = await v.page.locator('main h1').first().innerText(); errors.push(...v.log.errors); await v.ctx.close(); return [!!h, `標題「${h}」`]; });
  await step('看完序章後，一按就到 20 分鐘試行第一步，黃色通知在這裏', async () => {
    const v = await open('zh-Hant', { done: true }), p = v.page, card = await p.locator('.prologue-card').count(), again = await p.locator('.prologue-again').isVisible();
    await shot(p, 'practice-home-after'); await p.locator('.growth-go').click(); await p.getByRole('radio').first().waitFor({ timeout: 15000 });
    const url = new URL(p.url()).pathname, note = await p.getByRole('note').count(), head = Math.round((await p.locator('.site-header').boundingBox()).height); await p.screenshot({ path: 'out/practice-home-walkthrough.png' }); errors.push(...v.log.errors); await v.ctx.close();
    return [!card && again && url === '/s/foundations/m/intake/walkthrough/intake-s1' && note === 1 && head <= 72, `大卡 ${card} 張；「重看」${again ? '有' : '沒有'}；去到 ${url}；通知 ${note} 個；頁首高 ${head}px`];
  });
  rows.push({ step: 'practice-home Console 紅色錯誤', result: errors.length ? 'FAIL' : 'PASS', evidence: [...new Set(errors)].join('；').slice(0, 400) || '0 個' });
  // Broken on purpose: the check must say no.
  for (const [what, m] of [['拿走序章大卡', (s) => s.replaceAll('prologue-card', 'prologue-xcard')], ['手機頁首不收起全名', (s) => s.replaceAll('.brand-rest', '.brand-xrest').replaceAll('.label-full', '.label-xfull')]]) {
    let ok, e; try { [ok, e] = await home('en', 390, m); } catch (x) { ok = false; e = `讀不到：${x.message.split('\n')[0]}`; }
    rows.push({ step: `自我測試：${what}`, result: ok ? 'FAIL' : 'PASS', evidence: `${ok ? '沒有捉到' : '捉到'}；${e}` });
  }
  return rows;
};
