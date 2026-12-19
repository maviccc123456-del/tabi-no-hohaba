---
description: 実装をセキュリティ/実装/構成/テストの4観点でレビューし、review-<タスクID>.md を出力する
agent: build
---

タスク **$ARGUMENTS** の実装をレビューする。

まず `.opencode/skills/review/SKILL.md` を読み、**その手順に厳密に従うこと。**

## 絶対の制約

**コードを一切修正しない。** このコマンドで書き換えてよいファイルは
`docs/spec/$ARGUMENTS/review-$ARGUMENTS.md` の**1つだけ**。

- `backend/` `frontend/` 配下の作成・変更・削除を、手段を問わず行わない
- `docs/api.md` `docs/tasks.md` `AGENTS.md` を書き換えない
- `git commit` / `git revert` / `git checkout --` を実行しない
- 1文字の typo でも直さない。**指摘として review に書く**（修正案をコードブロックで載せるのは可）

`git diff` の閲覧とテスト・lint・型チェックの**実行**は読み取り専用なので必ず行うこと。
報告に「直しました」と書かない。

## 前提

**実装したセッションのままレビューしない。** このコマンドを実行する前に `/new` でセッションを切ること。
切っていない場合は、その旨を伝えてから続ける。実装時の記憶ではなく、
`git diff` と devspec / testspec の記述だけを根拠に判断する。

## 手順の要点

1. `git diff main...HEAD` でレビュー対象を確定する
2. `docs/spec/$ARGUMENTS/devspec-$ARGUMENTS.md` `testspec-$ARGUMENTS.md` `AGENTS.md` `docs/api.md` を基準として読む
   - フロントエンドなら `docs/design/ui-design.pen` の該当フレームも抽出して突き合わせる
3. **テストを実際に走らせる。** 結果をレビューに貼る
4. セキュリティ（匿名性の4原則を最優先）/ 実装 / 構成 / テスト の4観点でチェックリストを潰す
5. `docs/spec/$ARGUMENTS/review-$ARGUMENTS.md` を `docs/spec/_templates/review.md` の構造で書き出す
6. 判定（承認 / 条件付き承認 / 差し戻し）と Blocker の件数を報告する
