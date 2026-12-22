// The content lock (Practice, 2026-12-23): without a class sign-in only the Intake module's files may be read. No file text is stored.
// Second half: the copyright page and robots.txt of the main site, and the data page.
const BASE = 'https://practice.clinicmind-inquire.workers.dev';
const MAIN = 'https://clinicmind.github.io';
module.exports = async ({ browser, visit, overflow, shot }) => {
  const rows = [];
  const add = async (step, run) => { try { const r = await run(); rows.push({ step, result: r.ok ? 'PASS' : 'FAIL', evidence: r.evidence }); } catch (e) { rows.push({ step, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); } };
  const api = await browser.newContext();
  const get = (p, headers) => api.request.get(BASE + p, { headers, maxRedirects: 0 });
  await add('lock 未登入逐個檔案讀', async () => {
    const seen = {}; const wrong = []; let mods = 0;
    for (const l of ['en', 'zh-Hant', 'zh-Hans']) {
      const st = await (await get(`/content/${l}/stages.json`)).json();
      for (const s of (Array.isArray(st) ? st : st.stages)) {
        const ix = await (await get(`/content/${l}/${s.slug}/index.json`)).json();
        for (const m of (Array.isArray(ix) ? ix : ix.modules)) {
          mods++;
          for (const f of ['module', 'models']) {
            const r = await get(`/content/${l}/${s.slug}/${m.slug}/${f}.json`);
            const open = s.slug === 'foundations' && m.slug === 'intake';
            const k = `${open ? 'Intake' : '其他'} ${r.status()}`; seen[k] = (seen[k] ?? 0) + 1;
            if (r.status() !== (open ? 200 : 401)) wrong.push(`${l}/${s.slug}/${m.slug}/${f} ${r.status()}`);
          }
        }
      }
    }
    return { ok: mods > 20 && !wrong.length, evidence: `${mods} 個模組版本；${JSON.stringify(seen)}；不對的：${wrong.join('、') || 0}` };
  });
  const locked = '/content/en/foundations/alliance/module.json';
  await add('lock 假登入', async () => {
    const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const forged = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ sub: '00000000-0000-4000-8000-000000000000', exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })}.AAAA`;
    const a = await get(locked, { authorization: 'Bearer nonsense', apikey: 'x' }); const c = await get(locked, { authorization: `Bearer ${forged}`, apikey: 'x' });
    return { ok: [401, 403].includes(a.status()) && c.status() === 403, evidence: `亂寫 ${a.status()}；偽造 ${c.status()}` };
  });
  await add('lock 變形地址', async () => {
    const out = [];
    for (const p of ['/content//en/foundations/alliance/module.json', '/content/en/foundations/%61lliance/module.json', '/content/en/foundations/intake/..%2Falliance/module.json', '/Content/en/foundations/alliance/module.json', '/content/en/foundations/alliance/module', `${locked}?x=1`]) {
      const r = await api.request.get(BASE + p); const t = await r.text(); out.push({ p, s: r.status(), leak: r.ok() && /"meta"|"drills"|"items"/.test(t.slice(0, 5000)) && !/^\s*<!doctype/i.test(t) });
    }
    return { ok: !out.some((o) => o.leak), evidence: out.map((o) => `${o.p.replace('/content', '')} ${o.s}${o.leak ? ' **漏**' : ''}`).join('；') };
  });
  for (const l of ['en', 'zh-Hant', 'zh-Hans']) for (const width of ['desktop', 'phone']) await add(`lock 訪客頁 ${l} ${width}`, async () => {
    const { ctx, page, log } = await visit(browser, { seed: { 'cm.guest.v1': 'on', 'cm.practice.locale': l }, width });
    const bad = [];
    for (const p of ['/', '/practice', '/s/foundations/m/intake', '/s/foundations/m/intake/drills/easy']) { await page.goto(BASE + p, { waitUntil: 'networkidle' }); if ((await page.locator('main').innerText()).length < 80) bad.push(p); if (await overflow(page) > 0) bad.push(`${p} 太闊`); }
    const errs = [...new Set(log.errors)];
    await page.goto(`${BASE}/s/foundations/m/alliance`, { waitUntil: 'networkidle' });
    const h = (await page.locator('main h1').first().innerText()).trim(); await shot(page, `lock-alliance-${l}-${width}`); const foot = (await page.locator('footer').innerText()).replace(/\s+/g, ' ').slice(0, 400);
    await ctx.close();
    return { ok: !bad.length && !errs.length && !/not found|wrong|錯誤|错误/i.test(h), evidence: `Intake 四頁有問題的：${bad.join('、') || 0}；聯盟頁標題「${h}」；錯誤 ${errs.join('；') || 0}；頁底：${foot}` };
  });
  await add('lock 訪客走完簡單級第 1、2 題', async () => {
    const { ctx, page } = await visit(browser, { seed: { 'cm.guest.v1': 'on', 'cm.practice.locale': 'en' }, width: 'phone' });
    await page.goto(`${BASE}/s/foundations/m/intake/drills/easy`);
    const done = [];
    for (let i = 0; i < 2; i++) {
      const box = page.getByRole('textbox', { name: /your response/i }).first(); await box.waitFor();
      await box.fill(`A made-up response number ${i + 1}, long enough to count.`); await page.getByRole('button', { name: /submit response/i }).click();
      await page.getByRole('checkbox').nth(0).check(); await page.getByRole('checkbox').nth(1).check();
      await page.getByRole('button', { name: /save self-check/i }).click(); await page.waitForTimeout(600);
      await shot(page, `lock-pilot-${i + 1}`); done.push(i + 1);
      const next = page.getByRole('button', { name: /next/i }).or(page.getByRole('link', { name: /next/i })).first(); if (i === 0) await next.click();
    }
    const n = await page.evaluate(() => JSON.parse(localStorage.getItem('cm.practice.v1') ?? '{}').attempts?.map((a) => a.itemId) ?? []);
    await ctx.close();
    return { ok: new Set(n).size === 2, evidence: `存了 ${n.join('、')}` };
  });
  await api.close();
  for (const width of ['desktop', 'phone']) for (const p of ['/copyright.html', '/youth-suicide-data.html', '/lamplight/']) await add(`主站 ${p} ${width}`, async () => {
    const { ctx, page, log } = await visit(browser, { width });
    const r = await page.goto(MAIN + p, { waitUntil: 'load' }); await page.waitForTimeout(1200);
    const o = await overflow(page); const t = await page.title(); const ni = await page.locator('meta[name=robots][content*=noindex]').count(); const errs = [...new Set(log.errors)]; await shot(page, `main${p.replace(/[/.]/g, '-')}${width}`); await ctx.close();
    return { ok: r.status() === 200 && o <= 0 && !errs.length && !ni, evidence: `${r.status()}「${t}」、多出 ${Math.max(0, o)}px、noindex ${ni}、錯誤 ${errs.join('；') || 0}` };
  });
  await add('主站 robots.txt', async () => {
    const c = await browser.newContext(); const t = await (await c.request.get(`${MAIN}/robots.txt`)).text(); await c.close();
    const star = /User-agent: \*\s*\n(?:#.*\n)*Allow: \//i.test(t);
    return { ok: star && /GPTBot/.test(t) && /CCBot/.test(t), evidence: t.replace(/\n+/g, ' ⏎ ').slice(0, 800) };
  });
  return rows;
};
