#!/usr/bin/env python3
"""
docs/tasks.md から Gitea Issue を一括生成する。

初回に1回だけ実行する。以後、ステータス管理は Gitea 側のみで行い、
tasks.md は仕様の参照先として据え置く（双方向同期はしない）。

使い方:
    export GITEA_URL="https://gitea.example.com"
    export GITEA_TOKEN="xxxxxxxx"
    export GITEA_OWNER="team"
    export GITEA_REPO="ashinami"

    python scripts/sync_issues.py --dry-run   # 確認
    python scripts/sync_issues.py             # 実行

前提:
    - ラベル「バックエンド」「フロントエンド」が作成済み
    - マイルストーンは自動作成される（なければ作る）
"""

import argparse
import os
import re
import sys
from pathlib import Path

import requests

TASKS_MD = Path(__file__).resolve().parent.parent / "docs" / "tasks.md"

STAGE_TITLES = {
    "0": "段0 準備",
    "1": "段1 土台",
    "2": "段2 心臓部",
    "3": "段3 当日モード",
    "4": "段4 厚み",
    "5": "段5 仕上げ",
    "6": "段6 公開領域",
}


def parse_tasks(text):
    """tasks.md の '### <ID> <タイトル>' ブロックを抽出する。"""
    tasks = []
    # 見出し行と、その次の見出しまでの本文を取る
    pattern = re.compile(
        r"^### ([BFS]-\d+)\s+(.+?)$\n(.*?)(?=^### |^## |\Z)",
        re.MULTILINE | re.DOTALL,
    )
    for m in pattern.finditer(text):
        task_id, title, body = m.group(1), m.group(2).strip(), m.group(3).strip()

        # 段はIDの数字1桁目から取る（B-201 → 2）
        stage = task_id.split("-")[1][0]

        # ラベル行を拾う
        label_m = re.search(r"^-\s*\*\*ラベル\*\*:\s*(.+?)$", body, re.MULTILINE)
        label = label_m.group(1).strip() if label_m else "バックエンド"

        tasks.append(
            {
                "id": task_id,
                "title": title,
                "body": body,
                "stage": stage,
                "label": label,
            }
        )
    return tasks


class Gitea:
    def __init__(self, url, token, owner, repo):
        self.api = f"{url.rstrip('/')}/api/v1"
        self.repo_path = f"{owner}/{repo}"
        self.s = requests.Session()
        self.s.headers.update(
            {"Authorization": f"token {token}", "Content-Type": "application/json"}
        )

    def _get(self, path, **kw):
        r = self.s.get(f"{self.api}{path}", **kw)
        r.raise_for_status()
        return r.json()

    def _post(self, path, json):
        r = self.s.post(f"{self.api}{path}", json=json)
        r.raise_for_status()
        return r.json()

    def labels(self):
        items = self._get(f"/repos/{self.repo_path}/labels", params={"limit": 100})
        return {x["name"]: x["id"] for x in items}

    def milestones(self):
        items = self._get(
            f"/repos/{self.repo_path}/milestones",
            params={"state": "all", "limit": 100},
        )
        return {x["title"]: x["id"] for x in items}

    def create_milestone(self, title):
        return self._post(f"/repos/{self.repo_path}/milestones", {"title": title})["id"]

    def existing_issue_ids(self):
        """既存 Issue のタイトルから [B-201] 形式のIDを集める。再実行時の重複防止。"""
        ids = set()
        page = 1
        while True:
            items = self._get(
                f"/repos/{self.repo_path}/issues",
                params={"state": "all", "limit": 50, "page": page},
            )
            if not items:
                break
            for it in items:
                m = re.match(r"^\[([BFS]-\d+)\]", it["title"])
                if m:
                    ids.add(m.group(1))
            page += 1
        return ids

    def create_issue(self, title, body, label_ids, milestone_id):
        payload = {"title": title, "body": body, "labels": label_ids}
        if milestone_id:
            payload["milestone"] = milestone_id
        return self._post(f"/repos/{self.repo_path}/issues", payload)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="作成せず内容だけ表示する")
    args = ap.parse_args()

    for key in ("GITEA_URL", "GITEA_TOKEN", "GITEA_OWNER", "GITEA_REPO"):
        if not os.environ.get(key):
            sys.exit(f"環境変数 {key} が設定されていません")

    if not TASKS_MD.exists():
        sys.exit(f"{TASKS_MD} が見つかりません")

    tasks = parse_tasks(TASKS_MD.read_text(encoding="utf-8"))
    print(f"tasks.md から {len(tasks)} 件のタスクを検出しました\n")

    if args.dry_run:
        for t in tasks:
            print(f"  [{t['id']}] {t['title']}")
            print(f"        ラベル: {t['label']} / {STAGE_TITLES[t['stage']]}")
        print("\n--dry-run のため作成していません")
        return

    g = Gitea(
        os.environ["GITEA_URL"],
        os.environ["GITEA_TOKEN"],
        os.environ["GITEA_OWNER"],
        os.environ["GITEA_REPO"],
    )

    labels = g.labels()
    for name in ("バックエンド", "フロントエンド"):
        if name not in labels:
            sys.exit(f"ラベル「{name}」がリポジトリに存在しません。先に作成してください")

    milestones = g.milestones()
    done = g.existing_issue_ids()
    if done:
        print(f"既存 Issue {len(done)} 件を検出。重複はスキップします\n")

    created = skipped = 0
    for t in tasks:
        if t["id"] in done:
            print(f"  skip   [{t['id']}] 既に存在します")
            skipped += 1
            continue

        ms_title = STAGE_TITLES[t["stage"]]
        if ms_title not in milestones:
            milestones[ms_title] = g.create_milestone(ms_title)
            print(f"  マイルストーン「{ms_title}」を作成しました")

        body = (
            f"{t['body']}\n\n"
            f"---\n"
            f"仕様の詳細は `docs/tasks.md` の `{t['id']}` を参照。\n"
            f"ブランチ: `feat/{t['id'].lower()}-<機能名>`\n"
            f"作業記録は `docs/worklog/` に残すこと。"
        )
        g.create_issue(
            title=f"[{t['id']}] {t['title']}",
            body=body,
            label_ids=[labels[t["label"]]],
            milestone_id=milestones[ms_title],
        )
        print(f"  create [{t['id']}] {t['title']}")
        created += 1

    print(f"\n完了: {created} 件作成 / {skipped} 件スキップ")


if __name__ == "__main__":
    main()