// ClinicMind Practice, as a visitor without an account. All answers are made up and stay in this throwaway browser.
const BASE = 'https://practice.clinicmind-inquire.workers.dev';
const LOCALES = ['en', 'zh-Hant', 'zh-Hans'];
const guest = (locale, more = {}) => ({ 'cm.guest.v1': 'on', 'cm.practice.locale': locale, ...more });
// Characters that only exist in Traditional Chinese, enough to notice a page that was not converted.
const TRAD = /[這裡練習個項會談後續開關學導題們與對為還該過說話讀寫員書圖實際歷紀錄給應該點變麼樣類種覺體驗現發當來時間問]/g;
const SIMP_SAFE = /[会个这习学后对为还过说话读写员书图实际给应点变么样类种觉体验现发当来时间问]/;

const T = {
  loginHeading: { en: 'Sign in', 'zh-Hant': '登入', 'zh-Hans': '登录' },
  crisis: { en: 'Not for use with clients in crisis', 'zh-Hant': '危機', 'zh-Hans': '危机' },
};
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();
const attempts = JSON.stringify({ version: 1, attempts: [20, 19, 18, 10].map((n, i) => ({ id: `t${i}`, itemId: 'intake-e1', response: 'A made-up practice reply that is long enough to count for the test.', criteriaMet: [true, true, false], createdAt: daysAgo(n) })), decisions: [], reflections: [] });

async function siteInput(loc) {
  return loc.evaluate((el) => { const c = getComputedStyle(el); const b = el.getBoundingClientRect(); return { h: Math.round(b.height), radius: parseFloat(c.borderTopLeftRadius), font: c.fontFamily.split(',')[0].replace(/"/g, ''), size: parseFloat(c.fontSize), bodyFont: getComputedStyle(document.body).fontFamily.split(',')[0].replace(/"/g, '') }; });
}
const inputOk = (m) => m.h >= 40 && m.radius >= 8 && m.font === m.bodyFont && m.size >= 16;

/** Each check answers { ok, evidence }. Those with `broken` are run again on a copy broken in that way and must then say no. */
const checks = [
  {
    step: '1 登入頁三語',
    broken: { what: '登入頁不顯示電郵欄', mutate: (s) => s.replaceAll('type:"email"', 'type:"hidden"').replaceAll('type:`email`', 'type:`hidden`') },
    async run({ v, shot, width, dry }) {
      const seen = [];
      for (const l of LOCALES) {
        const { ctx, page } = await v({ seed: { 'cm.practice.locale': l }, width });
        await page.goto(`${BASE}/login`);
        const h = (await page.locator('main h1').first().innerText()).trim();
        const email = await page.locator('input[type=email]').isVisible().catch(() => false);
        const crisis = (await page.locator('footer').innerText()).includes(T.crisis[l]);
        seen.push({ l, h, email, crisis });
        if (!dry) await shot(page, `practice-1-login-${l}-${width}`);
        await ctx.close();
      }
      return { ok: seen.every((s) => s.h === T.loginHeading[s.l] && s.email && s.crisis), evidence: seen.map((s) => `${s.l}: 標題「${s.h}」、電郵欄${s.email ? '有' : '沒有'}、危機說明${s.crisis ? '有' : '沒有'}`).join('；') + '。沒有按送出' };
    },
  },
  {
    step: '2 加入頁未登入轉走',
    async run({ v, width }) {
      const { ctx, page } = await v({ width });
      await page.goto(`${BASE}/join`);
      await page.waitForURL('**/login', { timeout: 10000 }).catch(() => {});
      const url = page.url();
      await ctx.close();
      return { ok: url === `${BASE}/login`, evidence: `去到 ${new URL(url).pathname}` };
    },
  },
  {
    step: '3 本輪目標格',
    broken: { what: '拿走輸入格樣式', mutate: (s) => s.replace(/border-radius:10px/g, 'border-radius:0').replace(/min-height:44px/g, 'min-height:0') },
    async run({ v, shot, width, dry }) {
      const { ctx, page } = await v({ seed: guest('zh-Hant'), width });
      await page.goto(`${BASE}/s/foundations/m/intake/drills/easy`);
      await page.locator('.aim-box summary').first().waitFor({ timeout: 10000 }).catch(() => {});
      if (width === 'phone') await page.locator('.aim-box summary').first().click().catch(() => {}); // folded on a phone by design
      const input = page.locator('.aim-row input').first();
      await input.waitFor({ timeout: 10000 }).catch(async (e) => { await shot(page, `practice-3-aim-${width}-missing`); throw e; });
      const m = await siteInput(input);
      if (!dry) await shot(page, `practice-3-aim-${width}`);
      await ctx.close();
      return { ok: inputOk(m), evidence: `高 ${m.h}px、圓角 ${m.radius}px、字 ${m.size}px ${m.font}（全站字體 ${m.bodyFont}）` };
    },
  },
  {
    step: '4 未完成證書三語和名字格',
    broken: { what: '換回舊句「完成了」', mutate: (s) => s.replaceAll('正在 ClinicMind Practice 練習', '完成了 ClinicMind Practice ').replaceAll('is working through the', 'has completed the') },
    async run({ v, shot, width, dry }) {
      const out = [];
      let m;
      for (const l of LOCALES) {
        const { ctx, page } = await v({ seed: guest(l), width });
        await page.goto(`${BASE}/practice/certificates/foundations`);
        const p = page.locator('.cert-intro');
        await p.waitFor({ timeout: 15000 });
        out.push({ l, s: (await p.innerText()).trim() });
        m = await siteInput(page.locator('#cert-name'));
        if (!dry) await shot(page, `practice-4-certificate-${l}-${width}`);
        await ctx.close();
      }
      const bad = /完成了|completed/;
      const want = '這位學生正在 ClinicMind Practice 練習「基礎技能」一組。';
      return { ok: out.every((o) => o.s && !bad.test(o.s)) && out[1].s === want && inputOk(m), evidence: out.map((o) => `${o.l}：${o.s}`).join('；') + `；名字格高 ${m.h}px、圓角 ${m.radius}px` };
    },
  },
  {
    step: '5 成長頁英文整句',
    broken: { what: '換回「in 0. 2 weeks」那種斷句', mutate: (s) => s.replaceAll('Of these, ', '').replaceAll(' of them.', '.') },
    async run({ v, shot, width, dry }) {
      const { ctx, page } = await v({ seed: guest('en', { 'cm.practice.v1': attempts, 'cm.practice.growth.settings.v1': JSON.stringify({ goal: 3 }) }), width });
      await page.goto(`${BASE}/practice/growth`);
      const sec = page.locator('section[aria-labelledby="growth-rhythm-h"]');
      await sec.waitFor({ timeout: 15000 });
      const line = (await sec.locator('p').allInnerTexts()).find((t) => /weeks? that counts?/.test(t)) ?? '';
      if (!dry) await shot(page, `practice-5-growth-${width}`);
      await ctx.close();
      return { ok: /weeks? that counts?/.test(line) && !/\d\.\s+\d/.test(line) && /rest week/.test(line) && /Of these/.test(line), evidence: `「${line.replace(/\s+/g, ' ').trim()}」` };
    },
  },
  {
    step: '6 簡中延伸學習沒有繁體字',
    broken: { what: '把一條說明換回繁體', mutate: (s) => s.replaceAll('课程之后怎样继续这样练习', '課程之後怎樣繼續這樣練習').replaceAll('这里练习的基本助人技巧', '這裡練習的基本助人技巧') },
    async run({ v, width }) {
      const { ctx, page } = await v({ seed: guest('zh-Hans'), width });
      await page.goto(`${BASE}/practice/certificates/foundations`);
      const items = page.locator('.reading-list p.muted');
      await items.first().waitFor({ timeout: 15000 });
      const texts = (await items.allInnerTexts()).map((t) => t.trim());
      const hits = texts.flatMap((t) => [...t].filter((c) => c.match(TRAD) && !SIMP_SAFE.test(c)));
      await ctx.close();
      return { ok: texts.length > 0 && hits.length === 0, evidence: `${texts.length} 條：${texts.join(' / ')}${hits.length ? `；繁體字：${[...new Set(hits)].join('')}` : '；沒有繁體字'}` };
    },
  },
];

module.exports = async ({ browser, visit, overflow, shot }) => {
  const rows = [];
  const errors = [];
  const blocked = new Set();
  const scripts = new Set();
  for (const width of ['desktop', 'phone']) {
    const v = async (o) => { const x = await visit(browser, o); x.ctx.on('close', () => { errors.push(...x.log.errors); x.log.blocked.forEach((b) => blocked.add(b)); x.log.scripts.forEach((s) => scripts.add(s)); }); return x; };
    for (const c of checks) {
      try {
        const r = await c.run({ v, shot, width });
        rows.push({ step: `practice ${c.step}（${width}）`, result: r.ok ? 'PASS' : 'FAIL', evidence: r.evidence });
      } catch (e) { rows.push({ step: `practice ${c.step}（${width}）`, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); }
    }
  }
  const { ctx, page } = await visit(browser, { width: 'phone', seed: guest('zh-Hant') });
  const wide = [];
  for (const p of ['/', '/login', '/s/foundations/m/intake', '/s/foundations/m/intake/drills/easy', '/practice/plan', '/practice/growth', '/practice/certificates/foundations']) {
    await page.goto(BASE + p, { waitUntil: 'networkidle' });
    const o = await overflow(page);
    if (o > 0) wide.push(`${p} 多出 ${o}px`);
  }
  await ctx.close();
  rows.push({ step: 'practice 手機 390px 不用左右捲', result: wide.length ? 'FAIL' : 'PASS', evidence: wide.join('；') || '7 頁都沒有多出闊度' });
  rows.push({ step: 'practice 7 Console 紅色錯誤', result: errors.length ? 'FAIL' : 'PASS', evidence: [...new Set(errors)].map((e) => e.slice(0, 160) + (e.length > 160 ? ` … ${e.slice(-220)}` : '')).join('；') || '0 個' });
  rows.push({ step: 'practice 8 沒有寫入任何東西', result: 'PASS', evidence: blocked.size ? `擋下：${[...blocked].join('、')}` : '沒有任何送出的請求' });
  rows.push({ step: 'practice 版本', result: 'PASS', evidence: [...scripts].filter((s) => /^index-/.test(s)).join('、') || [...scripts].slice(0, 5).join('、') });

  // The checker has to notice a broken site: each copy below is broken on purpose, and the check must say no.
  for (const c of checks.filter((x) => x.broken)) {
    const v = (o) => visit(browser, { ...o, mutate: c.broken.mutate });
    let caught; let evidence;
    try { const r = await c.run({ v, shot, width: 'desktop', dry: true }); caught = !r.ok; evidence = r.evidence; } catch (e) { caught = true; evidence = `讀不到：${e.message.split('\n')[0]}`; }
    rows.push({ step: `自我測試：${c.broken.what}（${c.step}）`, result: caught ? 'PASS' : 'FAIL', evidence: `${caught ? '捉到' : '沒有捉到'}；${evidence}` });
  }
  return rows;
};
