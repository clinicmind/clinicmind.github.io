// 書庫 after nine books were taken down (2026-12-24): their old addresses must be gone, the other four must open.
const fs = require('node:fs'), path = require('node:path');
const BASE = 'https://clinicmind.github.io', KEEP = { 'psychopathology-maddux': 25, 'psychopathology-atmospheres': 9, 'how-people-learn-ii': 16, 'imagination-social-perspectives': 18 };
const GONE = JSON.parse(fs.readFileSync(path.join(__dirname, '../pages/library-gone.json'), 'utf8'));
const get = async (u) => { const r = await fetch(BASE + u, { headers: { 'cache-control': 'no-cache' } }); return { u, status: r.status, body: await r.text() }; };
const all = async (urls) => { const out = []; for (let i = 0; i < urls.length; i += 10) out.push(...(await Promise.all(urls.slice(i, i + 10).map(get)))); return out; };
const gone = (r) => r.status === 404 && !/lib-meta|unit|學習目標/.test(r.body.replace(/<nav[\s\S]*?<\/nav>/g, ''));
module.exports = async ({ browser, visit, overflow, shot }) => {
  const rows = [], step = async (name, fn) => { try { const [ok, e] = await fn(); rows.push({ step: name, result: ok ? 'PASS' : 'FAIL', evidence: e }); } catch (e) { rows.push({ step: name, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); } };
  await step('書庫：收起的九冊，舊網址全部打不開', async () => { const r = await all(GONE), left = r.filter((x) => !gone(x)), books = GONE.filter((u) => u.endsWith('/')).length; return [!left.length && books === 9 && GONE.length === 124, `${books} 個書目頁、${GONE.length - books} 個章頁；仍打得開 ${left.map((x) => `${x.u} ${x.status}`).slice(0, 4).join('；') || 0}`]; });
  await step('書庫：檢查捉得到仍在線的頁（故意用一本未收起的書）', async () => { const r = await get('/library/how-people-learn-ii/'); return [!gone(r), `${r.status}，判為${gone(r) ? '已收起（錯）' : '仍在線'}`]; });
  await step('書庫：其餘四本和每一章都打得開', async () => {
    const o = [], bad = []; for (const [b, n] of Object.entries(KEEP)) { const i = await get(`/library/${b}/`), ch = [...new Set([...i.body.matchAll(new RegExp(`href="(/library/${b}/[^"#]+\\.html)`, 'g'))].map((m) => m[1]))], r = await all(ch); bad.push(...r.filter((x) => x.status !== 200).map((x) => x.u)); if (i.status !== 200 || ch.length !== n) bad.push(`${b}：${i.status}、${ch.length} 頁`); o.push(`${b} ${ch.length}`); }
    return [!bad.length, `${o.join('、')}；壞 ${bad.join('；') || 0}`]; });
  await step('書庫首頁、sitemap、llms.txt 沒有舊書', async () => { const r = await all(['/library/', '/sitemap.xml', '/llms.txt']); return [r.every((x) => x.status === 200 && !/oxford-psychopathology/i.test(x.body)), r.map((x) => `${x.u} ${x.status}、提到 ${(x.body.match(/oxford-psychopathology/gi) || []).length} 次`).join('；')]; });
  await step('書庫首頁（手機）：四本，搜尋可用', async () => { const v = await visit(browser, { width: 'phone' }), p = v.page; await p.goto(BASE + '/library/', { waitUntil: 'load' }); await p.waitForTimeout(800); const n = await p.locator('.lib-card').count(), o = await overflow(p); await shot(p, 'library-phone'); await p.fill('#lib-q', '創傷'); await p.waitForTimeout(1000); const c = await p.locator('[data-count]').innerText(); await v.ctx.close(); return [n === 4 && o <= 0 && !v.log.errors.length, `${n} 本；搜尋「創傷」：${c}；多出 ${o}px；錯誤 ${v.log.errors.length}`]; });
  return rows;
};
