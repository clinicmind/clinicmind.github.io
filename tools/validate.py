#!/usr/bin/env python3
"""PsyPick 資料自動檢查（T1-1）。

只用 Python 標準函式庫。檢查 site/data 的完整性與紅線合規：

  (a) 所有 JSON 可解析
  (b) index 的 slug 與 case 檔對應（include=true 的 case 必須在 index 內；
      index 內每則必須有 case 檔）
  (c) 沒有 kind=deal、沒有 deal_platforms、family topics 沒有「優惠」
  (d) 在架培訓的 format 不含「實體／現場／面授」，除非同時含「線上」
  (e) 每則有來源網址（case 的 posts[].url、family 的 url、會議的 url）
  (f) generated_at 不早於上一個版本（需 --prev-dir；在 GitHub Actions 自動取得）
  (g) 任一集合數量比上一個提交減少超過 5 項，而提交訊息沒有 [remove]，
      就失敗（需 --prev-dir 與 --message；在 GitHub Actions 自動取得）
  (h) 新條目（first_seen_at 在 2026-11-20 之後）必須有 evidence_quote，
      且不多於 40 字
  (i) 培訓 event_date 必須是 ISO 日期（YYYY-MM-DD）、空白或「隨選」（警告）
  (j) 迷幻藥／氯胺酮相關條目不可以有 poster 欄位
  (k) 新條目（first_seen_at 在 2026-11-24 之後）的 category 必須是
      「研究與證據／臨床實務／AI 與倫理／進修培訓」之一；舊條目只警告
  (l) family 的賞金獵人（kind=bounty）必須有 bounty 物件和 reward，
      親子活動（kind=activity）必須有 activity.date_start

用法：
  python3 tools/validate.py [--data-dir site/data] [--prev-dir DIR]
                            [--message "提交訊息"]

在 GitHub Actions 沒有給 --prev-dir 時，自動和「真站現在的版本」比較
（version.json 的 sha），所以一次壞推送被擋下後，再推一次也不會蒙混過關。
取不到真站版本時改用這次推送之前的提交；兩者都取不到只警告，不擋部署。

結束碼：0 = 通過（可帶警告）；1 = 失敗。
已知舊問題（舊條目缺 evidence_quote、event_date 舊格式等）列為警告，不算失敗。
"""

import argparse
import io
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
from datetime import date

ERRORS = []
WARNINGS = []

NEW_ENTRY_CUTOFF = "2026-11-20"
CATEGORY_CUTOFF = "2026-11-24"
VALID_CATEGORIES = ("研究與證據", "臨床實務", "AI 與倫理", "進修培訓")
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
IN_PERSON_WORDS = ("實體", "現場", "面授")
POSTER_BANNED_ZH = ("迷幻", "氯胺酮", "裸蓋菇", "搖頭丸", "大麻")
POSTER_BANNED_EN = ("psilocybin", "lsd", "mdma", "ketamine", "esketamine",
                    "ayahuasca", "psychedelic")


def err(rule, msg):
    ERRORS.append("[%s] %s" % (rule, msg))


def warn(rule, msg):
    WARNINGS.append("[%s] %s" % (rule, msg))


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def collect_urls_from_case(case):
    urls = []
    for p in case.get("posts") or []:
        if p.get("url"):
            urls.append(p["url"])
    return urls


LIVE_VERSION_URL = "https://clinicmind.github.io/psypick/data/version.json"
SHA = re.compile(r"^[0-9a-f]{40}$")


def git(*args):
    return subprocess.run(("git",) + args, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, check=True,
                          timeout=120).stdout


def live_sha():
    """真站現在部署的提交；PSYPICK_LIVE_SHA 供測試使用。"""
    if "PSYPICK_LIVE_SHA" in os.environ:
        return os.environ["PSYPICK_LIVE_SHA"]
    try:
        with urllib.request.urlopen(LIVE_VERSION_URL, timeout=20) as r:
            return json.load(r).get("sha") or ""
    except Exception:
        return ""


def ci_baseline(data_dir, out_dir):
    """把比較基準的 data 目錄解到 out_dir，回傳 (基準 sha, 之後的提交訊息)。

    取不到就回傳 ("", "")，由呼叫者警告。
    """
    event = {}
    try:
        event = load_json(os.environ["GITHUB_EVENT_PATH"])
    except Exception:
        pass
    try:
        git("fetch", "--quiet", "--depth=50", "origin",
            os.environ.get("GITHUB_SHA") or "HEAD")
    except Exception:
        pass
    for sha in (live_sha(), event.get("before") or ""):
        if not SHA.match(sha) or set(sha) == {"0"}:
            continue
        try:
            try:
                git("cat-file", "-e", sha + "^{commit}")
            except Exception:
                git("fetch", "--quiet", "--depth=1", "origin", sha)
            with tarfile.open(fileobj=io.BytesIO(
                    git("archive", sha, "--", data_dir))) as tar:
                tar.extractall(out_dir, filter="data")
        except Exception:
            continue
        messages = [c.get("message") or "" for c in event.get("commits") or []]
        try:
            messages.append(git("log", "--format=%B",
                                sha + "..HEAD").decode("utf-8"))
        except Exception:
            pass
        return sha, "\n".join(messages)
    return "", ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", default="site/data")
    ap.add_argument("--prev-dir", default=None,
                    help="上一個提交的 data 目錄（供 (f)(g) 比較）")
    ap.add_argument("--message", default="",
                    help="本次提交訊息（供 (g) 檢查 [remove]）")
    args = ap.parse_args()
    data_dir = args.data_dir

    baseline_tmp = None
    if not args.prev_dir and os.environ.get("GITHUB_ACTIONS") == "true":
        baseline_tmp = tempfile.TemporaryDirectory()
        sha, message = ci_baseline(data_dir, baseline_tmp.name)
        if sha:
            args.prev_dir = os.path.join(baseline_tmp.name, data_dir)
            args.message = args.message or message
            print("比較基準：%s" % sha)
        else:
            warn("g", "取不到上一個版本，這次沒有做 (f)(g) 比較")

    # ---------- (a) JSON 可解析 ----------
    index = family = figures = conferences = None
    for name in ("index.json", "family.json", "figures.json", "conferences.json"):
        path = os.path.join(data_dir, name)
        try:
            data = load_json(path)
        except Exception as e:
            err("a", "%s 無法解析：%s" % (name, e))
            continue
        if name == "index.json":
            index = data
        elif name == "family.json":
            family = data
        elif name == "figures.json":
            figures = data
        else:
            conferences = data

    cases = {}  # slug -> case dict
    cases_dir = os.path.join(data_dir, "cases")
    case_files = []
    if os.path.isdir(cases_dir):
        case_files = sorted(f for f in os.listdir(cases_dir)
                            if f.endswith(".json"))
    for fn in case_files:
        path = os.path.join(cases_dir, fn)
        try:
            c = load_json(path)
        except Exception as e:
            err("a", "cases/%s 無法解析：%s" % (fn, e))
            continue
        slug = c.get("slug") or fn[:-5]
        cases[slug] = c

    if index is None:
        print("VALIDATION FAILED")
        for e in ERRORS:
            print("ERROR", e)
        return 1

    index_cases = index.get("cases") or []
    index_slugs = [c.get("slug") for c in index_cases]

    # ---------- (b) slug 對應 ----------
    for slug in index_slugs:
        if slug not in cases:
            err("b", "index 有 slug=%s 但沒有 case 檔" % slug)
    for slug, c in cases.items():
        if c.get("include") is not False and slug not in index_slugs:
            err("b", "case slug=%s include!=false 但不在 index 內" % slug)

    # ---------- (c) 優惠 ----------
    for slug, c in cases.items():
        if c.get("kind") == "deal":
            err("c", "case slug=%s kind=deal（優惠已停收）" % slug)
    for c in index_cases:
        if c.get("kind") == "deal":
            err("c", "index slug=%s kind=deal（優惠已停收）" % c.get("slug"))
    if family is not None:
        if "deal_platforms" in family:
            err("c", "family.json 仍有 deal_platforms 欄位")
        if "優惠" in (family.get("topics") or []):
            err("c", "family.json topics 仍含「優惠」")
        for it in family.get("items") or []:
            if it.get("kind") == "deal":
                err("c", "family slug=%s kind=deal（優惠已停收）"
                    % it.get("slug"))

    # ---------- (d)(e)(h)(i)(j) 逐 case 檢查 ----------
    missing_quote_old = 0
    for slug, c in cases.items():
        live = c.get("include") is not False
        # (e) 來源網址
        if live and not collect_urls_from_case(c):
            err("e", "case slug=%s 沒有任何 posts[].url" % slug)
        # (h) evidence_quote
        first_seen = (c.get("first_seen_at") or "")[:10]
        quote = c.get("evidence_quote")
        if first_seen and first_seen > NEW_ENTRY_CUTOFF:
            if not quote:
                err("h", "新條目 slug=%s 缺 evidence_quote" % slug)
            elif len(quote) > 40:
                err("h", "新條目 slug=%s evidence_quote 超過 40 字（%d 字）"
                    % (slug, len(quote)))
        else:
            if not quote:
                missing_quote_old += 1
            elif len(quote) > 40:
                warn("h", "舊條目 slug=%s evidence_quote 超過 40 字（%d 字）"
                     % (slug, len(quote)))
        # (k) 分類
        cat = c.get("category")
        if cat not in VALID_CATEGORIES:
            if first_seen and first_seen > CATEGORY_CUTOFF:
                err("k", "新條目 slug=%s category=「%s」不是站內分類（%s）"
                    % (slug, cat, "／".join(VALID_CATEGORIES)))
            else:
                warn("k", "舊條目 slug=%s category=「%s」不是站內分類"
                     % (slug, cat))
        # (j) 海報紅線
        if c.get("poster"):
            text = " ".join([c.get("title_zh") or "", c.get("title_en") or ""]
                            + list(c.get("tags") or []))
            low = text.lower()
            hit = [w for w in POSTER_BANNED_ZH if w in text]
            hit += [w for w in POSTER_BANNED_EN
                    if re.search(r"(?<![a-z])%s(?![a-z])" % w, low)]
            if hit:
                err("j", "slug=%s 屬迷幻藥／氯胺酮題材（%s）但有 poster"
                    % (slug, "、".join(hit)))
        # 培訓專項
        if c.get("kind") == "training":
            tr = c.get("training") or {}
            fmt = tr.get("format") or ""
            if live and any(w in fmt for w in IN_PERSON_WORDS) \
                    and "線上" not in fmt:
                err("d", "培訓 slug=%s format=「%s」含實體／現場／面授"
                    "而沒有線上" % (slug, fmt))
            ev = tr.get("event_date")
            if ev not in (None, "", "隨選") and not ISO_DATE.match(str(ev)):
                warn("i", "培訓 slug=%s event_date=「%s」不是 ISO 日期"
                     % (slug, ev))

    if missing_quote_old:
        warn("h", "舊條目缺 evidence_quote 共 %d 則（T1-6 分批補齊中）"
             % missing_quote_old)

    # family (e)
    if family is not None:
        for it in family.get("items") or []:
            if not it.get("url"):
                err("e", "family slug=%s 沒有 url" % it.get("slug"))
            # (l) 漏了這些，網頁整頁載入失敗或過了期也不會收起
            if it.get("kind") == "bounty" and not (it.get("bounty") or {}).get("reward"):
                err("l", "family slug=%s 是賞金獵人，但沒有 bounty.reward" % it.get("slug"))
            if it.get("kind") == "activity" and not (it.get("activity") or {}).get("date_start"):
                err("l", "family slug=%s 是親子活動，但沒有 activity.date_start" % it.get("slug"))
    # conferences (e)
    if conferences is not None:
        for it in conferences.get("items") or []:
            if not it.get("url") and not it.get("register_url"):
                err("e", "conferences slug=%s 沒有 url" % it.get("slug"))

    # ---------- (m) 本週三則 ----------
    wk_path = os.path.join(data_dir, "weekly.json")
    if os.path.exists(wk_path):
        try:
            wk = load_json(wk_path)
        except Exception as e:
            wk = None
            err("a", "weekly.json 無法解析：%s" % e)
        items = (wk or {}).get("items") or []
        if wk is not None:
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", wk.get("week_of") or ""):
                err("m", "weekly.json 的 week_of 要用 YYYY-MM-DD")
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", wk.get("checked") or ""):
                err("m", "weekly.json 要寫 checked：哪一天對過三則的原網頁")
            if not 1 <= len(items) <= 3:
                err("m", "weekly.json 要有 1 至 3 則，現在 %d 則" % len(items))
        for it in items:
            slug = it.get("slug")
            if slug not in index_slugs:
                err("m", "weekly.json slug=%s 不在索引內" % slug)
            for k in ("title_zh", "body_zh", "why_zh"):
                if not str(it.get(k) or "").strip():
                    err("m", "weekly.json slug=%s 缺 %s" % (slug, k))
            for k in ("body_zh", "why_zh"):
                if str(it.get(k) or "").strip()[-1:] not in "。？！」":
                    err("m", "weekly.json slug=%s 的 %s 要寫完整句子，以句號結尾" % (slug, k))
            ev = ((cases.get(slug) or {}).get("training") or {}).get("event_date") or ""
            if re.match(r"^\d{4}-\d{2}-\d{2}$", ev) and not it.get("until"):
                err("m", "weekly.json slug=%s 有舉行日期，要寫 until，過後才會自動收起" % slug)

    # figures 欄位漂移（警告）
    if figures is not None:
        miss = [u for u in figures.get("updates") or []
                if "tier" not in u or "verify_needed" not in u]
        if miss:
            warn("figures", "figures updates 缺 tier／verify_needed 共 %d 則"
                 % len(miss))

    # ---------- (f)(g) 與上一個提交比較 ----------
    if args.prev_dir:
        prev = {}
        for name in ("index.json", "family.json", "figures.json",
                     "conferences.json"):
            p = os.path.join(args.prev_dir, name)
            if os.path.exists(p):
                try:
                    prev[name] = load_json(p)
                except Exception:
                    prev[name] = None
        # (f) generated_at
        for name, cur in (("index.json", index), ("family.json", family),
                          ("conferences.json", conferences)):
            old = prev.get(name)
            if old and cur:
                if (cur.get("generated_at") or "") < (old.get("generated_at")
                                                      or ""):
                    err("f", "%s generated_at %s 早於上一個提交 %s"
                        % (name, cur.get("generated_at"),
                           old.get("generated_at")))
        if figures is not None and prev.get("figures.json"):
            if (figures.get("updated") or "") < \
                    (prev["figures.json"].get("updated") or ""):
                err("f", "figures.json updated %s 早於上一個提交 %s"
                    % (figures.get("updated"),
                       prev["figures.json"].get("updated")))
        # (g) 數量減少
        def count(data, key):
            return len(data.get(key) or []) if data else None
        cur_counts = {
            "index cases": len(index_cases),
            "family items": count(family, "items"),
            "figures updates": count(figures, "updates"),
            "conferences items": count(conferences, "items"),
            "case 檔案": len(case_files),
        }
        prev_counts = {
            "index cases": count(prev.get("index.json"), "cases"),
            "family items": count(prev.get("family.json"), "items"),
            "figures updates": count(prev.get("figures.json"), "updates"),
            "conferences items": count(prev.get("conferences.json"), "items"),
            "case 檔案": None,
        }
        prev_cases_dir = os.path.join(args.prev_dir, "cases")
        if os.path.isdir(prev_cases_dir):
            prev_counts["case 檔案"] = len(
                [f for f in os.listdir(prev_cases_dir)
                 if f.endswith(".json")])
        has_remove_tag = "[remove]" in (args.message or "")
        for label, cur_n in cur_counts.items():
            old_n = prev_counts.get(label)
            if cur_n is None or old_n is None:
                continue
            drop = old_n - cur_n
            if drop > 5 and not has_remove_tag:
                err("g", "%s 數量減少 %d（%d → %d），提交訊息沒有 [remove]"
                    % (label, drop, old_n, cur_n))
    else:
        print("NOTE: 未提供 --prev-dir，跳過 (f)(g) 比較檢查")

    # ---------- 輸出 ----------
    for w in WARNINGS:
        print("WARN", w)
    for e in ERRORS:
        print("ERROR", e)
    print("counts: index=%d family=%s figures_updates=%s conferences=%s "
          "case_files=%d" % (
              len(index_cases),
              len(family.get("items") or []) if family else "-",
              len(figures.get("updates") or []) if figures else "-",
              len(conferences.get("items") or []) if conferences else "-",
              len(case_files)))
    if ERRORS:
        print("VALIDATION FAILED (%d errors, %d warnings)"
              % (len(ERRORS), len(WARNINGS)))
        return 1
    print("VALIDATION PASSED (%d warnings)" % len(WARNINGS))
    return 0


if __name__ == "__main__":
    sys.exit(main())
