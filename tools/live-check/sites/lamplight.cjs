// 人間燈火: the story「凌晨 1:47」, the town and the research room, played like a visitor on a phone.
// previewRef set → that branch on port 8080 (before it goes live); otherwise the public site.
const fs = require('node:fs');
const path = require('node:path');
const req = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'request.json'), 'utf8'));
const BASE = req.previewRef ? 'http://127.0.0.1:8080' : 'https://clinicmind.github.io';
const U = `${BASE}/lamplight/`;
const SIZES = [[360, 740], [390, 844], [768, 1024], [1440, 900]];

module.exports = async ({ browser, shot }) => {
  const rows = [];
  const step = async (name, fn) => {
    try { const [ok, evidence] = await fn(); rows.push({ step: `燈火 ${name}`, result: ok ? 'PASS' : 'FAIL', evidence }); } catch (e) { rows.push({ step: `燈火 ${name}`, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); }
  };
  const open = async (url, { w = 390, h = 844, reduced = true, seed = {} } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 700, hasTouch: w < 700, reducedMotion: reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, seed);
    await ctx.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()).catch(() => {}));
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/net::ERR_FAILED/.test(m.text())) errs.push(m.text()); });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(500);
    return { ctx, page, errs };
  };
  const pic = (page, n) => page.screenshot({ path: `out/lamp-${n}.png` });
  const say = (page, t) => page.locator('#panel button', { hasText: t }).first().click();
  const next = (page) => page.locator('#next').click();
  const small = (page) => page.evaluate(() => [...document.querySelectorAll('button,summary,a.btn')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => `${e.textContent.trim().slice(0, 14)} ${Math.round(e.getBoundingClientRect().height)}px`));
  const cam = (page) => page.evaluate(() => document.getElementById('scene').getAttribute('viewBox').split(' ').map(Number));

  await step('第一屏看齊三個選擇（390×844）', async () => {
    const { ctx, page, errs } = await open(`${U}?lang=zh`);
    const r = await page.evaluate(() => ({ b: [...document.querySelectorAll('.opt')].map((e) => Math.round(e.getBoundingClientRect().bottom)), h: innerHeight, t: document.querySelector('h1').innerText, lines: Math.round(document.querySelector('h1').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('h1')).lineHeight)) }));
    await pic(page, '01-first'); await ctx.close();
    return [r.b.length === 3 && Math.max(...r.b) <= r.h && !errs.length, `底邊 ${r.b.join('、')}，畫面高 ${r.h}；標題 ${r.lines} 行；錯誤 ${errs.join('；') || 0}`];
  });
  await step('路線甲、鏡頭過對面街、茶餐廳、危機字眼、六條熱線、複製、傳了', async () => {
    const { ctx, page, errs } = await open(`${U}?lang=zh`, { reduced: false });
    await say(page, '問 AI'); await next(page); await say(page, '由佢嘅角度睇'); await next(page); await say(page, '有點煩');
    const a = await cam(page);
    await say(page, '我瞓唔著'); await page.waitForTimeout(1500); const b = await cam(page); await pic(page, '02-cam-1500');
    await page.waitForTimeout(3000); const c = await cam(page); await pic(page, '02-cam-end');
    await next(page); await page.waitForTimeout(1200); await pic(page, '03-got'); await next(page); await page.waitForTimeout(1500); await pic(page, '03-cafe');
    await say(page, '我尋晚好驚佢會走'); await next(page); await next(page);
    const m = page.locator('#msg'), warn = page.locator('#riskBox .warn');
    await m.fill('我想死'); const risk = await warn.count(); await pic(page, '04-risk');
    await warn.locator('button').click(); const hot = await page.locator('.hot').count(); await pic(page, '04-hotlines');
    await page.keyboard.press('Escape'); const closed = !(await page.locator('#sheet.open').count());
    await m.fill('今天好開心'); const calm = await warn.count();
    await say(page, '這麼久才回覆'); await page.locator('#cp').click(); await page.waitForTimeout(300);
    const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '讀不到');
    await page.locator('#did').click(); await page.waitForTimeout(1500); const end = await page.locator('#panel').innerText(); await pic(page, '05-end');
    await page.locator('a[href*="town.html"]').first().click(); await page.waitForLoadState('load'); await page.waitForTimeout(2500);
    const town = await page.evaluate(() => ({ lamps: document.getElementById('lamps').innerText, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, sx: document.querySelector('.townscroll')?.scrollLeft }));
    await pic(page, '06-town'); await ctx.close();
    const ok = a[0] < 450 && b[2] > 400 && c[0] > 700 && risk === 1 && hot === 6 && closed && calm === 0 && clip.includes('這麼久才回覆') && /亮/.test(end) && town.over <= 0 && !errs.length;
    return [ok, `鏡頭 x ${a[0]} → ${b[0]}（寬 ${b[2]}）→ ${c[0]}；紅框 ${risk}→${calm}；熱線 ${hot}；Esc ${closed}；複製「${clip.slice(0, 12)}…」；${end.split('\n')[0]}；小鎮 ${town.lamps.replace(/\s+/g, ' ')}、捲到 ${town.sx}、多出 ${town.over}px；錯誤 ${errs.join('；') || 0}`];
  });
  await step('路線乙：不傳、等到天亮，清晨變亮', async () => {
    const { ctx, page, errs } = await open(`${U}?lang=zh`, { reduced: false });
    await say(page, '誰也不傳'); await say(page, '打開阿欣的對話'); await say(page, '很開心'); await say(page, '今晚先不傳');
    await page.waitForTimeout(4500); await next(page); await page.waitForTimeout(5000);
    const r = await page.evaluate(() => ({ clock: document.getElementById('clock').innerText, dawn: [...document.querySelectorAll('.dawnOnly')].map((e) => getComputedStyle(e).opacity), night: [...document.querySelectorAll('.nightOnly')].map((e) => getComputedStyle(e).opacity) }));
    await pic(page, '07-dawn'); await ctx.close();
    return [r.clock === '07:40' && r.dawn.every((o) => o === '1') && r.night.every((o) => o === '0') && !errs.length, `${r.clock}；晨光 ${r.dawn.join(',')}；夜色 ${r.night.join(',')}；錯誤 ${errs.join('；') || 0}`];
  });
  await step('英文版走完，內文沒有中文', async () => {
    const { ctx, page, errs } = await open(`${U}?lang=en`); const zh = [];
    const look = async () => { const t = await page.locator('#panel').innerText(); const m = t.match(/[\u4e00-\u9fff]+/); if (m) zh.push(m[0]); };
    await look(); await pic(page, '08-en');
    for (const t of ['Ask an AI']) await say(page, t);
    for (let i = 0; i < 20 && !(await page.locator('#did').count()); i++) { await look(); if (await page.locator('#next').count()) await next(page); else await page.locator('.opt').first().click(); }
    await look(); await page.locator('#did').click(); await look(); await pic(page, '08-en-end'); await ctx.close();
    return [!zh.length && !errs.length, `中文 ${zh.join('、') || 0}；錯誤 ${errs.join('；') || 0}`];
  });
  await step('只用鍵盤由第一屏到「兩扇窗都亮了」', async () => {
    const { ctx, page, errs } = await open(`${U}?lang=zh`, { w: 1440, h: 900 }); const lost = [];
    const go = async (sel) => { for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); const f = await page.evaluate((s) => { const e = document.activeElement, c = getComputedStyle(e); return { hit: !!e.closest(s), ring: c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 2, n: e.tagName + (e.id ? `#${e.id}` : '') }; }, sel); if (!f.ring) lost.push(f.n); if (f.hit) return page.keyboard.press('Enter'); } throw new Error(`Tab 去不到 ${sel}`); };
    for (let i = 0; i < 25 && !(await page.locator('#did').count()); i++) await go(await page.locator('#next').count() ? '#next' : '.opt');
    await go('#did'); const end = await page.locator('#panel').innerText(); await ctx.close();
    return [/亮/.test(end) && !lost.length && !errs.length, `${end.split('\n')[0]}；沒有焦點框的位置 ${[...new Set(lost)].join('、') || 0}；錯誤 ${errs.join('；') || 0}`];
  });
  await step('連續快按，鏡頭仍停在對的一幕', async () => {
    const { ctx, page, errs } = await open(`${U}?lang=zh`, { reduced: false });
    for (let i = 0; i < 25 && !(await page.locator('#did').count()); i++) { await page.evaluate(() => (document.querySelector('.opt') ?? document.querySelector('#next')).click()); await page.waitForTimeout(120); }
    await page.waitForTimeout(1200); const c = await cam(page); await pic(page, '05-fast'); await ctx.close();
    return [Math.abs(c[0] + c[2] / 2 - 600) < 3 && !errs.length, `鏡頭中心 ${Math.round(c[0] + c[2] / 2)}（街道是 600）；錯誤 ${errs.join('；') || 0}`];
  });
  await step('減少動態：鏡頭直接切到阿欣', async () => {
    const { ctx, page } = await open(`${U}?lang=zh`);
    await say(page, '好朋友阿欣'); await say(page, '有點煩'); await say(page, '我瞓唔著'); await page.waitForTimeout(500); const c = await cam(page); await ctx.close();
    return [c[0] > 700, `0.5 秒後鏡頭 x=${c[0]}`];
  });
  await step('安靜動效：按鈕和門有回應，求助視窗沒有；減少動態時全部沒有', async () => {
    const run = async (reduced) => {
      const { ctx, page, errs } = await open(`${U}?lang=zh`, { w: 1280, h: 900, reduced });
      const has = (await page.content()).includes('安靜動效');
      const hold = async (sel) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.hover(); await page.mouse.down(); await page.waitForTimeout(350); const t = await l.evaluate((e) => getComputedStyle(e).transform); await page.mouse.move(2, 2); await page.mouse.up(); await page.waitForTimeout(350); return t; };
      const opt = await hold('#panel .opt');
      const door = page.locator('#dTown'); await door.scrollIntoViewIfNeeded(); await page.mouse.move(2, 2); await page.waitForTimeout(400);
      const y0 = await door.evaluate((e) => e.getBoundingClientRect().top); await door.hover(); await page.waitForTimeout(450);
      const d = await door.evaluate((e) => ({ t: getComputedStyle(e).transform, s: getComputedStyle(e).boxShadow.slice(0, 40), y: e.getBoundingClientRect().top })); await pic(page, reduced ? '14-door-reduced' : '14-door');
      await page.evaluate(() => { const b = document.querySelector('#sheet'); b.classList.contains('open') || [...document.querySelectorAll('button')].find((e) => /求助|幫助|支援|需要/.test(e.textContent))?.click(); }); await page.waitForTimeout(300);
      const open2 = await page.locator('#sheet.open').count(); const box = open2 ? await hold('#box button, #box .btn') : '求助視窗沒有開到'; await pic(page, reduced ? '15-sheet-reduced' : '15-sheet');
      await ctx.close(); return { has, opt, d, dy: Math.round((d.y - y0) * 10) / 10, box, errs };
    };
    const n = await run(false), r = await run(true);
    const off = r.opt === 'none' && r.d.t === 'none' && r.d.s === 'none' && r.box === 'none';
    const on = !n.has || (/0[.]98/.test(n.opt) && n.dy === -2 && n.d.s !== 'none');
    return [off && on && n.box === 'none' && !n.errs.length && !r.errs.length, `${n.has ? '' : '這版還沒有動效；'}按鈕 ${n.opt}、門升 ${n.dy}px、光暈 ${n.d.s}、求助視窗 ${n.box}｜減少動態：按鈕 ${r.opt}、門 ${r.d.t}、光暈 ${r.d.s}、求助視窗 ${r.box}；錯誤 ${n.errs.concat(r.errs).join('；') || 0}`];
  });
  await step('研究圖書館：兩條補回的論文作者', async () => {
    const { ctx, page, errs } = await open(`${U}research.html?lang=zh`); const t = await page.content(); await ctx.close();
    const a = t.includes('Jaroszewski AC, Jonathan GK, Jones GM, Patel A, Jacoby RJ, Wilhelm S. Randomized'), b = t.includes('Liu L, Lin Y. Personality traits');
    return [a && b && !errs.length, `Jaroszewski 等六人 ${a}；Liu、Lin ${b}；錯誤 ${errs.join('；') || 0}`];
  });
  await step('四處更正和核對說明，中英文', async () => {
    const seed = {}; const { ctx, page, errs } = await open(`${U}research.html?lang=zh`); const r = await page.content(); const zf = await page.locator('#foot').innerText();
    await page.goto(`${U}research.html?lang=en`, { waitUntil: 'load' }); const ef = await page.locator('#foot').innerText();
    await page.goto(`${U}town.html?lang=zh`, { waitUntil: 'load' }); const t = await page.content();
    await page.goto(`${BASE}/`, { waitUntil: 'load' }); const secs = await page.locator('main section, section').count(); const h1 = await page.locator('h1').first().innerText(); await pic(page, '16-home'); await ctx.close();
    const must = ['AB 489：AI 不得暗示', 'AB 489: AI must not imply', '每年向州政府的防止自殺辦公室匯報', "state's Office of Suicide Prevention", '並沒有用得明顯較多', 'did not use it noticeably more', '十多倍（不同版本寫 14 或 16 倍）', '14 or 16 times', '正在逐項核對原文', 'still checking each one'];
    const gone = ['向公共衞生部門匯報', 'to the public health department', '於 2026 年 12 月 18 日核對', 'checked on 18 December 2026', 'up to 14-fold', '本來孤獨的人用得較多', 'Lonelier people may simply'];
    const miss = must.filter((x) => !r.includes(x)), left = gone.filter((x) => r.includes(x)); const town = t.includes('並沒有用得明顯較多') && t.includes('did not use it noticeably more') && !t.includes('本來孤單的人用得較多');
    return [!miss.length && !left.length && town && zf.includes('正在逐項核對原文') && ef.includes('still checking') && !errs.length, `欠 ${miss.join('、') || 0}；舊句仍在 ${left.join('、') || 0}；小鎮 ${town}；頁尾中英 ${zf.includes('正在逐項核對原文')}/${ef.includes('still checking')}；主站首頁「${h1.replace(/\s+/g, ' ')}」${secs} 段；錯誤 ${errs.join('；') || 0}`];
  });
  await step('研究區：先試一關', async () => {
    const { ctx, page, errs } = await open(`${U}research.html?lang=zh`);
    await page.locator('button', { hasText: '只有五分鐘' }).click(); await page.waitForTimeout(500);
    let seen = '';
    for (let i = 0; i < 30; i++) {
      seen = await page.locator('#app').innerText();
      if (seen.includes('由第一幕開始值班')) break;
      const did = await page.evaluate(() => { const v = (e) => e.offsetParent && !e.disabled; const q = (s) => [...document.querySelectorAll(`#app ${s}`)].filter(v); const p = q('.card:not(.open):not([aria-expanded=true])')[0] ?? null; const b = q('.btn').filter((e) => !/返回|選單/.test(e.textContent)); const o = q('.opt'); const t = globalThis.__n = (globalThis.__n ?? 0) + 1; const e = b[0] ?? (t % 2 ? p ?? o[0] : o[0] ?? p) ?? q('button')[0]; e?.click(); return e?.textContent?.trim().slice(0, 20); });
      if (!did) break; await page.waitForTimeout(350);
    }
    await pic(page, '11-taste'); await ctx.close();
    return [seen.includes('由第一幕開始值班') && seen.includes('今晚先到這裏') && !errs.length, `${seen.includes('由第一幕開始值班') ? '兩個按鈕都見到' : seen.slice(0, 120)}；錯誤 ${errs.join('；') || 0}`];
  });
  await step('研究圖書館：五項更正的引用', async () => {
    const { ctx, page, errs } = await open(`${U}research.html?lang=zh`);
    await page.locator('#libBtn:visible, #libTitle:visible').first().click(); await page.waitForTimeout(500);
    const t = await page.evaluate(() => document.body.innerText);
    const want = ['Randomized trial of a generative AI chatbot', 'Evaluation of alignment between large language models', 'relational lens. CHI 2026', 'Using artificial intelligence to improve empathetic statements', 'Gadhachanda KR'];
    const miss = want.filter((w) => !t.includes(w));
    await page.locator('#libSearch').fill('Gadhachanda'); await page.waitForTimeout(300); await pic(page, '11-library'); await ctx.close();
    return [!miss.length && !/Muvvala SB, et al/.test(t) && !errs.length, `欠 ${miss.join('、') || 0}；錯誤 ${errs.join('；') || 0}`];
  });
  await step('研究圖書館：逐個搜尋五項更正', async () => {
    const { ctx, page, errs } = await open(`${U}research.html?lang=zh`); const out = []; let ok = true;
    await page.locator('#libBtn:visible, #libTitle:visible').first().click();
    for (const [q, n] of [['Heinz', 1], ['McBain', 3], ['relational lens', 1], ['Koegel', 1], ['Gadhachanda', 1]]) { await page.locator('#libSearch').fill(q); await page.waitForTimeout(250); const d = await page.locator('#sheetBox li, #sheet li, dialog li').allInnerTexts(); const doi = [...new Set(d.join(' ').match(/10\.\d{4,}\/\S+/g) ?? [])]; if (doi.length !== n) ok = false; out.push(`${q} ${doi.length} 項（${doi.join('、')}）`); }
    await ctx.close(); return [ok && !errs.length, `${out.join('；')}；錯誤 ${errs.join('；') || 0}`];
  });
  await step('拿下的題目「50% 對 75% 道歉」不再出現，點亮過的人不受影響', async () => {
    const seed = { 'lamplight.town.v1': JSON.stringify({ lang: 'zh', lit: ['p-train', 'p-sycophancy', 'q-meet'], seen: {}, snd: false, newest: 'p-sycophancy' }) };
    const { ctx, page, errs } = await open(`${U}town.html?lang=zh`, { seed });
    const t = await page.evaluate(() => ({ lamps: document.getElementById('lamps').innerText.replace(/\\s+/g, ' '), wins: document.querySelectorAll('.win').length, on: document.querySelectorAll('.win.on').length, src: document.documentElement.innerHTML }));
    await pic(page, '13-town-removed');
    await page.goto(`${U}research.html?lang=zh`, { waitUntil: 'load' }); const r = await page.content(); await ctx.close();
    const bad = /事後寫信|follow-up letter/;
    return [t.wins === 55 && t.on === 2 && !bad.test(t.src) && !bad.test(r) && r.includes('10.1126/science.aec8352') && !errs.length, `${t.lamps}；窗 ${t.wins}、亮 ${t.on}；小鎮還有這題 ${bad.test(t.src)}、研究區 ${bad.test(r)}；原研究仍在 ${r.includes('10.1126/science.aec8352')}；錯誤 ${errs.join('；') || 0}`];
  });
  for (const p of ['index.html', 'town.html', 'research.html']) await step(`${p} 四個寬度：橫向捲動、按鈕高度、錯誤`, async () => {
    const out = []; let ok = true;
    for (const [w, h] of SIZES) { const { ctx, page, errs } = await open(`${U}${p}?lang=zh`, { w, h }); const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); const s = await small(page); if (o > 0 || s.length || errs.length) ok = false; out.push(`${w}：多出 ${o}px、矮按鈕 ${s.join('、') || 0}、錯誤 ${errs.join('；') || 0}`); if (w === 1440 || w === 390) await pic(page, `12-${p.replace('.html', '')}-${w}`); await ctx.close(); }
    return [ok, out.join('｜')];
  });
  return rows;
};
