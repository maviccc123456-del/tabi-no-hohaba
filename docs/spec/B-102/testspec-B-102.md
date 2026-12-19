---
task_id: B-102
test_files:
  - backend/tests/test_rooms.py
  - backend/tests/conftest.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# testspec-B-102 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

> 「ログイン済み」とは、`app.dependency_overrides[get_current_user_id]` を差し替えて
> 任意のユーザーID（例 `"u_demo1"`）を返す状態にすることを指す。
> **B-101 のログインAPIは一度も呼ばない。** これにより B-101 の実装を待たずにテストできる。

conftest.py には次の2つを用意する。

- DB セッションを返すフィクスチャ（`rooms` / `members` を直接検証するため）
- `get_current_user_id` を差し替えてログイン状態を作るフィクスチャ

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `get_current_user_id` を `"u_demo1"` に差し替えている | `POST /api/rooms` を `date=当日以降 headcount=4 budget_per_person=20000 area=hakone` で叩く | HTTP 201。`room_id` と `invite_token` が空でない文字列、`phase` が `"collecting"`、`invite_url` が `"/invites/" + invite_token` に一致 |
| T-02 | 正常 | T-01 でルームを作成した直後 | DB セッションで `rooms` と `members` を取得する | `members` にちょうど1行あり、`user_id` が `"u_demo1"`、`is_organizer` が `True` |
| T-03 | 異常 | 依存の差し替えをせず、`session_id` クッキーも送らない | `POST /api/rooms` を叩く | HTTP 401。body の `detail` が空でない |
| T-04 | 異常 | ログイン状態に差し替えている | `headcount=9`（上限8の1つ上）を送る | HTTP 422。`rooms` の件数が作成前と同じ |
| T-05 | 境界値 | ログイン状態に差し替えている | `headcount=2` `budget_per_person=5000`（どちらも最小）を送る | HTTP 201。`room_id` と `invite_token` が空でない |
| T-06 | 境界値 | ログイン状態に差し替えている | `headcount=8` `budget_per_person=100000`（どちらも上限）を送る | HTTP 201。`room_id` と `invite_token` が空でない |
| T-07 | 正常 | ログイン状態に差し替えている | `activity` と `nights` を指定せずに送る | HTTP 201。`rooms` の該当行の `activity` が `"onsen"`、`nights` が `0` |
| T-08 | 異常 | ログイン状態に差し替えている | `area=""` / `area="   "`（空白のみ）/ `nights=-1` / `activity="ラーメン"` の4パターンをそれぞれ送る | いずれも HTTP 422。`rooms` の件数が作成前と同じ |
| T-09 | 異常 | ログイン状態に差し替えている | `date` に前日（過去日）を送る | HTTP 422。`rooms` の件数が作成前と同じ |
| T-10 | 正常 | T-01 でルームが作成されている | 作成レスポンスの JSON のキーを確認する | body に `members` `user_id` `is_organizer` のいずれのキーも存在しない |

## テスト対象外（このタスクでは確認しない）

- `GET /rooms/{id}` のレスポンス形状（B-103 の担当）
- `POST /rooms/{id}/join` の参加導線（B-104 の担当）
- プラン生成・制約集約（B-201 / B-202 の担当）
- ログインAPI・users テーブル・デモユーザーのシード（**B-101 の担当**。本タスクは `get_current_user_id` を差し替えてログイン状態を作るため、B-101 の実装を待たない）

> 本タスクは認証受け口 `get_current_user_id` を B-102 側で定義して単独完結する。ログイン済み状態は `dependency_overrides` で依存を差し替えて再現するため、B-101 の実装を待たずに /impl できる。