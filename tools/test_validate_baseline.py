#!/usr/bin/env python3
"""validate.py 在 GitHub Actions 自動找比較基準的測試。

用法：python3 tools/test_validate_baseline.py
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = "psypick/data"


def run(cmd, cwd, env=None):
    return subprocess.run(cmd, cwd=cwd, env=env, stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT, text=True)


class Baseline(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        self.repo = os.path.join(self.tmp, "origin")
        os.makedirs(os.path.join(self.repo, DATA, "cases"))
        self.git("init", "-q", "-b", "main")
        self.git("config", "uploadpack.allowAnySHA1InWant", "true")
        self.git("config", "user.email", "t@example.invalid")
        self.git("config", "user.name", "t")
        self.good = self.commit(20, "good")

    def git(self, *a, cwd=None):
        r = run(["git", *a], cwd or self.repo)
        self.assertEqual(r.returncode, 0, r.stdout)
        return r.stdout.strip()

    def commit(self, n, message):
        d = os.path.join(self.repo, DATA)
        shutil.rmtree(os.path.join(d, "cases"))
        os.makedirs(os.path.join(d, "cases"))
        cases = []
        for i in range(n):
            slug = "c%03d" % i
            case = {"slug": slug, "include": True, "category": "研究與證據",
                    "first_seen_at": "2026-11-01",
                    "posts": [{"url": "https://example.org/%d" % i}]}
            with open(os.path.join(d, "cases", slug + ".json"), "w") as f:
                json.dump(case, f)
            cases.append(case)
        for name, body in (
                ("index.json", {"generated_at": "2026-12-01", "cases": cases}),
                ("family.json", {"generated_at": "2026-12-01", "items": []}),
                ("figures.json", {"updated": "2026-12-01", "updates": []}),
                ("conferences.json", {"generated_at": "2026-12-01",
                                      "items": []})):
            with open(os.path.join(d, name), "w") as f:
                json.dump(body, f)
        self.git("add", "-A")
        self.git("commit", "-q", "--allow-empty", "-m", message)
        return self.git("rev-parse", "HEAD")

    def validate(self, live, before="", actions=True):
        """像 actions/checkout 一樣，只取最新一個提交。"""
        work = tempfile.mkdtemp(dir=self.tmp)
        self.git("clone", "-q", "--depth=1", "file://" + self.repo, work)
        event = os.path.join(self.tmp, "event.json")
        with open(event, "w") as f:
            json.dump({"before": before, "commits": []}, f)
        env = dict(os.environ, PSYPICK_LIVE_SHA=live, GITHUB_EVENT_PATH=event,
                   GITHUB_ACTIONS="true" if actions else "false",
                   GITHUB_SHA=self.git("rev-parse", "HEAD"))
        return run([sys.executable, os.path.join(HERE, "validate.py"),
                    "--data-dir", DATA], work, env)

    def test_mass_drop_is_blocked(self):
        self.commit(5, "overwrite with an old copy")
        r = self.validate(live=self.good)
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("20 → 5", r.stdout)

    def test_second_push_after_a_blocked_one_is_still_blocked(self):
        bad = self.commit(5, "overwrite")
        self.commit(5, "try again")
        r = self.validate(live=self.good, before=bad)
        self.assertEqual(r.returncode, 1, r.stdout)

    def test_remove_tag_allows_it(self):
        self.commit(5, "clean up [remove]")
        r = self.validate(live=self.good)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_small_change_and_growth_pass(self):
        self.commit(16, "drop four")
        self.assertEqual(self.validate(live=self.good).returncode, 0)
        self.commit(40, "grow")
        self.assertEqual(self.validate(live=self.good).returncode, 0)

    def test_falls_back_to_previous_push(self):
        self.commit(5, "overwrite")
        r = self.validate(live="", before=self.good)
        self.assertEqual(r.returncode, 1, r.stdout)

    def test_no_baseline_only_warns(self):
        self.commit(5, "overwrite")
        r = self.validate(live="", before="")
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertIn("取不到上一個版本", r.stdout)

    def test_local_run_is_unchanged(self):
        self.commit(5, "overwrite")
        r = self.validate(live=self.good, actions=False)
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertIn("未提供 --prev-dir", r.stdout)


if __name__ == "__main__":
    unittest.main()
