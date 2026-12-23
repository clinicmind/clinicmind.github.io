// Quiet motion (branch claude/quiet-motion): does it answer the visitor, stay still when asked, and leave the help information alone?
// With previewRef: main site and PsyPick come from that branch; Practice and Lamplight are the live pages with the proposed CSS added in this browser only.
// Without previewRef: everything is the live site as it is, and Lamplight must have no such motion.
const LIVE = !JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '../request.json'), 'utf8')).previewRef;
const B = LIVE ? 'https://clinicmind.github.io' : 'http://127.0.0.1:8080';
const LAMP = "/* 建議：人間燈火安靜動效（未套用；交人間燈火頻道決定）。求助視窗 #sheet 不加。 */\n@media screen and (prefers-reduced-motion:no-preference){\n.panel .opt,.panel .btn,.panel .tpl button{transition:border-color .2s,background .2s,transform .18s cubic-bezier(.2,.6,.2,1)}\n.panel :is(.opt,.btn,.tpl button):active{transform:scale(.98)}\n.door{transition:transform .28s cubic-bezier(.2,.6,.2,1),box-shadow .28s cubic-bezier(.2,.6,.2,1)}\n@media (hover:hover){.door:hover{transform:translateY(-2px);box-shadow:0 0 0 1.5px var(--lamp),0 14px 44px rgba(255,196,107,.18)}.door.res:hover{box-shadow:0 0 0 1.5px var(--teal),0 14px 44px rgba(127,224,207,.16)}}\n}\n";
const PRACTICE = "/* /* ---------- quiet motion (2026-12) ----------\n   Only answers what the learner does: colours ease, a pressed button gives slightly, a drawer opens smoothly.\n   Nothing loops, nothing enters by itself, no new dependency. With reduced motion none of it applies. */\n@media screen and (prefers-reduced-motion: no-preference) {\n  .btn, label.check, .studio-chip, .effort-opt, .prologue-chips .chip {\n    transition: color 140ms ease-out, background-color 140ms ease-out, border-color 140ms ease-out, box-shadow 140ms ease-out, transform 140ms ease-out;\n  }\n  .btn:active:not(:disabled):not([aria-disabled='true']) { transform: scale(0.98); }\n  .meter .seg { transition: background-color 200ms ease-out; }\n  @supports (interpolate-size: allow-keywords) {\n    :is(.guide-drawer, .growth-ahead, .plan-whole) { interpolate-size: allow-keywords; }\n    :is(.guide-drawer, .growth-ahead, .plan-whole)::details-content {\n      block-size: 0; overflow: clip; overflow-clip-margin: 8px;\n      transition: block-size 220ms ease-out, content-visibility 220ms allow-discrete;\n    }\n    :is(.guide-drawer, .growth-ahead, .plan-whole)[open]::details-content { block-size: auto; }\n  }\n}\n";
const wait = (p, ms) => p.waitForTimeout(ms);
const css = (loc, prop) => loc.evaluate((e, k) => getComputedStyle(e)[k], prop);
const open = async (browser, visit, url, { width = 'desktop', still = false, add } = {}) => {
  const v = await visit(browser, { width });
  await v.page.emulateMedia({ reducedMotion: still ? 'reduce' : 'no-preference' });
  await v.page.goto(url, { waitUntil: 'load' });
  if (add) await v.page.addStyleTag({ content: add });
  await wait(v.page, 1500);
  return v;
};
module.exports = async ({ browser, visit, overflow }) => {
  const rows = [];
  const step = async (name, fn) => { try { const [ok, evidence] = await fn(); rows.push({ step: name, result: ok ? 'PASS' : 'FAIL', evidence }); } catch (e) { rows.push({ step: name, result: 'UNKNOWN', evidence: e.message }); } };
  const opening = async (page, sel) => { // heights of a drawer while it opens
    const d = page.locator(sel).first(); await d.scrollIntoViewIfNeeded(); await wait(page, 300);
    return d.evaluate((el) => new Promise((done) => {
      const h = [Math.round(el.getBoundingClientRect().height)]; el.querySelector('summary').click(); const t0 = performance.now();
      const tick = () => { h.push(Math.round(el.getBoundingClientRect().height)); performance.now() - t0 < 600 ? requestAnimationFrame(tick) : done({ from: h[0], to: h.at(-1), steps: new Set(h).size }); };
      requestAnimationFrame(tick);
    }));
  };
  for (const width of ['desktop', 'phone']) for (const p of ['/', '/faq.html', '/articles.html', '/resources.html', '/psypick/', '/psypick/#/family'])
    await step(`${p}（${width}）載入、不多出闊度`, async () => {
      const { ctx, page, log } = await open(browser, visit, B + p, { width });
      const o = Math.max(0, await overflow(page)); await page.screenshot({ path: `out/motion${p.replace(/[/.#]+/g, '-')}-${width}.png` }); await ctx.close();
      const errs = log.errors.filter((e) => !/googlesyndication|doubleclick|ERR_|Failed to load resource/.test(e));
      return [!o && !errs.length, `多出 ${o}px；錯誤 ${errs.join('；').slice(0, 200) || 0}`];
    });
  for (const still of [false, true]) {
    const m = still ? '減少動態' : '一般';
    await step(`主站首頁：卡片、導覽列（${m}）`, async () => {
      const { ctx, page } = await open(browser, visit, B + '/', { still });
      const c = page.locator('.start-card').first(); await c.hover(); await wait(page, 500);
      const t = await css(c, 'transform'), s = await css(c, 'boxShadow'); await page.screenshot({ path: `out/motion-home-hover-${still ? 'still' : 'on'}.png` });
      const plain = page.locator('div.service-card').first(); await plain.scrollIntoViewIfNeeded(); await plain.hover(); await wait(page, 500); const pt = await css(plain, 'transform');
      const nav = page.locator('#site-nav a:not(.btn-reserve):not(.nav-support)').nth(1); await nav.hover(); await wait(page, 500); const u = await css(nav, 'backgroundSize');
      await ctx.close();
      const flat = (x) => x === 'none' || x === 'matrix(1, 0, 0, 1, 0, 0)';
      return [flat(pt) && s !== 'none' && (still ? flat(t) : t.endsWith('-2)') && u.startsWith('100%')), `入口卡 ${t}；不能按的服務卡 ${pt}；導覽底線 ${u}`];
    });
    await step(`主站首頁：逐段捲動後所有卡片全部清楚（${m}）`, async () => {
      const { ctx, page } = await open(browser, visit, B + '/', { still, width: 'phone' });
      const dim = await page.evaluate(async () => { const out = []; for (const e of document.querySelectorAll('.concern-list > li, .service-grid > *, .approach-list > div, .steps > li')) { e.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); const o = +getComputedStyle(e).opacity; if (o < 0.99) out.push(`${e.textContent.trim().slice(0, 8)}=${o}`); } return out; });
      await ctx.close(); return [!dim.length, `未完全清楚：${dim.join('、') || 0}`];
    });
    await step(`常見問題：打開摺疊（${m}）`, async () => {
      const { ctx, page } = await open(browser, visit, B + '/faq.html', { still, width: 'phone' }); const r = await opening(page, '.faq-item'); await page.screenshot({ path: `out/motion-faq-open-${still ? 'still' : 'on'}.png` }); await ctx.close();
      return [r.to > r.from + 20 && (still ? r.steps <= 3 : r.steps > 4), `高度 ${r.from} → ${r.to}px，經過 ${r.steps} 個不同高度`];
    });
    await step(`PsyPick：卡片、收藏、歸檔（${m}）`, async () => {
      const { ctx, page } = await open(browser, visit, B + '/psypick/', { still }); await page.locator('.card.sig').first().waitFor({ timeout: 8000 });
      const c = page.locator('.card.sig').first(); await c.hover(); await wait(page, 400); const s = await css(c, 'boxShadow'); await page.screenshot({ path: `out/motion-psypick-hover-${still ? 'still' : 'on'}.png` });
      const star = c.locator('.fav-star'); await star.hover(); await page.mouse.down(); await wait(page, 250); const t = await css(star, 'transform'); await page.mouse.up();
      const r = await opening(page, '.archive-fold'); await ctx.close();
      return [s !== 'none' && r.to > r.from && (still ? t === 'none' && r.steps <= 3 : t.includes('0.82') && r.steps > 4), `陰影${s === 'none' ? '沒有' : '有'}；按星 ${t}；歸檔 ${r.from} → ${r.to}px，${r.steps} 個高度`];
    });
  }
  await step('求助資訊和自我評量沒有加動效', async () => {
    const { ctx, page } = await open(browser, visit, B + '/resources.html');
    const bad = await page.evaluate(() => [...document.querySelectorAll('.crisis-box, .crisis-warning, .crisis-box a, #help *, .calm button, .scale summary')].filter((e) => { const c = getComputedStyle(e); return c.animationName !== 'none' || (c.transitionProperty.includes('transform') && c.transitionDuration !== '0s'); }).length);
    const r = await opening(page, 'details.scale'); await ctx.close();
    return [!bad && r.steps <= 3, `有動效的元素 ${bad}；自我評量即時打開（${r.steps} 個高度）`];
  });
  for (const still of [false, true]) {
    const m = still ? '減少動態' : '一般';
    await step(`Practice 正式頁${LIVE ? '' : '＋建議樣式'}（${m}）`, async () => {
      const { ctx, page, log } = await open(browser, visit, 'https://practice.clinicmind-inquire.workers.dev/', { still, width: 'phone', add: LIVE ? undefined : PRACTICE });
      const b = page.locator('.landing-actions .btn').first(); await b.scrollIntoViewIfNeeded(); const box = await b.boundingBox();
      await page.mouse.move(box.x + 10, box.y + 10); await page.mouse.down(); await wait(page, 300); const t = await css(b, 'transform'); await page.screenshot({ path: `out/motion-practice-${still ? 'still' : 'on'}.png` });
      await page.mouse.move(2, 2); await page.mouse.up(); const o = Math.max(0, await overflow(page)); await ctx.close();
      return [!o && !log.errors.length && (still ? t === 'none' : t.includes('0.98')), `按鈕 ${t}；多出 ${o}px；錯誤 ${log.errors.join('；').slice(0, 150) || 0}`];
    });
    await step(`人間燈火正式頁${LIVE ? '：沒有加' : '＋建議樣式'}（${m}）`, async () => {
      const { ctx, page } = await open(browser, visit, 'https://clinicmind.github.io/lamplight/', { still, add: LIVE ? undefined : LAMP });
      const d = page.locator('.door').first(); await d.scrollIntoViewIfNeeded(); await d.hover(); await wait(page, 500); const t = await css(d, 'transform'); await page.screenshot({ path: `out/motion-lamp-${still ? 'still' : 'on'}.png` });
      await page.locator('#helpBtn').click(); await wait(page, 300); const n = await page.evaluate(() => [...document.querySelectorAll('#sheet *')].filter((e) => getComputedStyle(e).transitionProperty.includes('transform') && getComputedStyle(e).transitionDuration !== '0s').length); await ctx.close();
      return [!n && (still || LIVE ? t === 'none' : t.endsWith('-2)')), `入口 ${t}；求助視窗內有動效的元素 ${n}`];
    });
  }
  return rows;
};
