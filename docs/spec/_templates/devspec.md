---
task_id: <タスクID>            # 例: B-201
title: <タスク名>              # docs/tasks.md の見出しと揃える
layer: backend | frontend | shared
stage: <段>                    # 例: 2
depends_on: [<依存タスクID>]   # 例: [B-104, S-001]
target_files:                  # /impl が DeepSeek に渡す・書き換えを許可するファイル
  - backend/app/xxx.py
test_command: <テスト実行コマンド>   # backend: cd backend && pytest -q / frontend: cd frontend && npm test
---

# devspec-<タスクID> — <タスク名>

## 1. 目的（なぜ作るか）

<このタスクが解いている課題を2〜3行。AGENTS.md のコンセプトと結びつける>

## 2. スコープ

### やること
- <箇条書き>

### やらないこと
- <ここに書いたものは実装させない。/review でスコープ外実装として指摘される>

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `PUT /api/rooms/{id}/members/me/constraint` |
| 認証 | 必要 / 不要 |
| リクエスト | <JSONの形> |
| 成功レスポンス | <ステータス + JSONの形> |
| エラー | <ステータスごとに> |

> `docs/api.md` が唯一の正。食い違ったら api.md を正として人間に確認する。

### 画面・コンポーネント（frontend の場合）

| 項目 | 内容 |
|---|---|
| ルート | `/rooms/[id]/constraint` |
| Server / Client | <どちらか。`"use client"` を付ける範囲> |
| 呼ぶAPI | <エンドポイント> |
| 状態 | loading / error / 空データ の出し分け |
| props | <型> |

### デザイン参照（frontend の場合・必須）

原本は `docs/design/ui-design.pen`。**ここに書いたフレーム名を `/impl` と `/review` が読む。**

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `PC / login` |
| 対応フレーム（SP） | `SP / login` |
| 実装する範囲 | PC のみ / SP のみ / 両方 |
| 使う共通コンポーネント | `C / Button Primary` → `src/components/ui/button.tsx` |
| 使うトークン | `$primary`(#16425B) / `$ink-soft`(#5E574A) / `$r-lg`(20) |
| デザインに無い状態 | loading: <どう見せるか> / error: <同> / 空: <同> |
| デザインと AGENTS.md が食い違う点 | <あれば、どちらを採るか決めて書く> |

## 4. データモデル / 型

```
<Pydantic モデル / SQLAlchemy の列 / TypeScript の型を書く>
```

## 5. 処理の流れ

1. <ステップ>
2. <ステップ>

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 認証なし | 401 | もう一度リンクを開いてください |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当する / しない | |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当する / しない | |
| 3 | `PUT /constraint` はエコーバックしない | 該当する / しない | |
| 4 | 通知に個人名を含めない | 該当する / しない | |

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件を満たす
- [ ] `testspec-<タスクID>.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
