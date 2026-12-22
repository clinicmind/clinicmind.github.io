// Practice, second set: what a visitor must not see (M-033), saved answers, and the further-reading links (M-030 step 5).
const BASE = 'https://practice.clinicmind-inquire.workers.dev';
const guest = (locale) => ({ 'cm.guest.v1': 'on', 'cm.practice.locale': locale });
const NOT_FOR_VISITORS = /待批改|待批阅|待批改|To review|上載功課|上传作业|交功課|交作业|AI 可以幫督導|AI 可以帮督导|邀請碼：|Invite code:/;

module.exports = async ({ browser, visit, shot }) => {
  const rows = [];
  const add = async (step, run) => { try { const r = await run(); rows.push({ step: `practice ${step}`, result: r.ok ? 'PASS' : 'FAIL', evidence: r.evidence }); } catch (e) { rows.push({ step: `practice ${step}`, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); } };

  for (const p of ['/supervisor/review', '/supervisor', '/supervisor/students/abc', '/reports']) {
    await add(`督導頁未登入 ${p}`, async () => {
      const { ctx, page } = await visit(browser, {});
      await page.goto(BASE + p, { waitUntil: 'networkidle' });
      const h = (await page.locator('main h1, main h2').first().innerText()).trim();
      const text = await page.locator('body').innerText();
      const at = new URL(page.url()).pathname;
      await ctx.close();
      return { ok: !NOT_FOR_VISITORS.test(text) && /Sign in|Deliberate practice|not found|找不到/i.test(h), evidence: `落在 ${at}，標題「${h}」，沒有督導內容：${!NOT_FOR_VISITORS.test(text)}` };
    });
  }
  await add('自學模式三語沒有督導入口', async () => {
    const found = [];
    let n = 0;
    for (const l of ['en', 'zh-Hant', 'zh-Hans']) {
      const { ctx, page } = await visit(browser, { seed: guest(l) });
      for (const p of ['/', '/practice', '/practice/plan', '/progress', '/practice/growth']) {
        await page.goto(BASE + p, { waitUntil: 'networkidle' });
        const m = (await page.locator('body').innerText()).match(NOT_FOR_VISITORS);
        n++;
        if (m) found.push(`${l} ${p}：${m[0]}`);
      }
      await ctx.close();
    }
    return { ok: !found.length, evidence: found.join('；') || `${n} 頁都沒有` };
  });
  await add('作答後重新整理仍在', async () => {
    const { ctx, page } = await visit(browser, { seed: guest('en') });
    await page.goto(`${BASE}/s/foundations/m/intake/drills/easy`);
    await page.getByRole('textbox', { name: /your response/i }).fill('A made-up response that is long enough to count.');
    await page.getByRole('button', { name: /submit response/i }).click();
    await page.getByRole('checkbox').nth(0).check();
    await page.getByRole('checkbox').nth(1).check();
    await page.getByRole('button', { name: /save self-check/i }).click();
    await page.goto(`${BASE}/s/foundations/m/intake`, { waitUntil: 'networkidle' });
    const before = (await page.locator('main').innerText()).match(/\d+ \/ 10 met/)?.[0];
    await page.reload({ waitUntil: 'networkidle' });
    const after = (await page.locator('main').innerText()).match(/\d+ \/ 10 met/)?.[0];
    await ctx.close();
    return { ok: before === '1 / 10 met' && after === before, evidence: `重新整理前「${before}」，後「${after}」` };
  });
  for (const t of ['foundations', 'ethics', 'eft', 'dbt']) {
    await add(`延伸學習連結 ${t}`, async () => {
      const { ctx, page } = await visit(browser, { seed: guest('en') });
      await page.goto(`${BASE}/practice/certificates/${t}`);
      const a = page.locator('.reading-list a');
      await a.first().waitFor({ timeout: 15000 });
      const links = await a.evaluateAll((xs) => xs.map((x) => ({ t: x.textContent.slice(0, 60), h: x.href })));
      const out = [];
      for (const l of links) { const r = await ctx.request.get(l.h, { timeout: 15000, headers: { 'user-agent': 'Mozilla/5.0' } }).catch(() => null); out.push({ ...l, s: r ? r.status() : 0 }); }
      await ctx.close();
      const dead = out.filter((x) => x.s === 404 || x.s === 410);
      const closed = out.filter((x) => x.s !== 200 && !dead.includes(x));
      return { ok: links.length > 0 && !dead.length, evidence: `${out.length} 條，正常 ${out.filter((x) => x.s === 200).length}，找不到 ${dead.length}${dead.map((x) => `（${x.h}）`).join('')}，拒絕自動讀取 ${closed.length}${closed.map((x) => `（${new URL(x.h).host} ${x.s}）`).join('')}` };
    });
  }
  return rows;
};
