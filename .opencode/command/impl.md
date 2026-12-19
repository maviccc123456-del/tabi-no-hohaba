---
description: devspec/testspec からテストと実装を書き、テストが全通するまで自分で回す
agent: build
---

タスク **$ARGUMENTS** を実装する。

まず `.opencode/skills/impl/SKILL.md` を読み、**その手順に厳密に従うこと。**

## 先に頭に入れること

**あなたが実装を最後までやり切る。** 人間に「次はどうしますか」と聞きに戻らない。

```
devspec / testspec を読む → テストを書く
   → 実装を書く → テストコマンドを自分で実行 → 失敗なら直す → また実行
   → 全部通ったら lint / 型 / ビルド → 記録 → 完了
```

### 絶対に守ること

1. **テストを緩めて通さない。** 期待値の書き換え・skip・コメントアウト・assert の弱体化は禁止。
   テストが通らないのは実装が足りないから
2. **テストを先に書く。** 実装を書いてからテストを書かない
3. 書き換えてよいのは `backend/app/` `backend/tests/` `frontend/src/` と、
   `docs/spec/$ARGUMENTS/impl-log-$ARGUMENTS.md`、`docs/worklog/` だけ
4. `AGENTS.md` `docs/api.md` `docs/tasks.md` `backend/data/` は**触らない**
5. 依存パッケージを勝手に追加しない
6. **目安8周。** 通らなければ止めて、何が詰まっているか報告する

`docs/spec/$ARGUMENTS/devspec-$ARGUMENTS.md` が無ければ**中断**し、
「`/spec $ARGUMENTS` を先に実行してください」と伝えること。

終わったら `impl-log-$ARGUMENTS.md` と worklog を書き、`feat: [$ARGUMENTS] ...` でコミットし、
「**`/new` でセッションを切ってから** `/review $ARGUMENTS`」と伝える。
