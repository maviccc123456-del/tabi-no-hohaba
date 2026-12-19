---
task_id: B-103
test_files:
  - backend/tests/test_rooms.py
  - backend/tests/conftest.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# testspec-B-103 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## 前提（テストの土台）

既存の `backend/tests/conftest.py` の fixture をそのまま使う。

- `client` … `TestClient`。`get_db` はインメモリ DB に差し替え済み
- `db_session` … 同じインメモリ DB への直接セッション（行の検証・追加に使う）
- `logged_in` … `get_current_user_id` を `"u_demo1"` に差し替える

**`logged_in` は書き換えない。** `"u_demo1"` 固定のままでは T-07（非参加者）が書けないため、
任意のユーザーIDでログイン状態を作る fixture を conftest に**追加**する
（例: `login_as` を呼ぶとその ID を返す差し替えを行い、後始末で `dependency_overrides` から取り除く）。
既存の B-102 のテスト24件が引き続き通ることを確認する。

ルームの用意は `POST /api/rooms`（B-102）で行い、`db_session` で行を足したり `phase` を書き換えたりする。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `logged_in`（`"u_demo1"`）で `POST /api/rooms` を `date=翌日 headcount=4 budget_per_person=20000 area=hakone` で叩き、ルームを1件作成している | 作成レスポンスの `room_id` を使って `GET /api/rooms/{room_id}` を叩く | HTTP 200。`room_id` が作成時の値と一致し、`phase` が `"collecting"`、`headcount` が 4、`date` が送信した日付文字列と一致、`is_organizer` が `true`、`joined_count` が 1 |
| T-02 | 正常 | `logged_in` で `area=hakone`・`title` を指定せず（`null`）にルームを作成している | `GET /api/rooms/{room_id}` を叩く | HTTP 200。`area_name` が `"箱根"`、`title` が `"箱根の旅"` |
| T-03 | 正常 | `logged_in` でルームを作成したあと、`db_session` で同じ `room_id` の `members` に `user_id="u_demo2"` と `user_id="u_demo3"`（いずれも `is_organizer=False`）を追加して commit している | `GET /api/rooms/{room_id}` を `"u_demo1"` で叩く | HTTP 200。`joined_count` が 3、`is_organizer` が `true` |
| T-04 | 正常 | `logged_in` でルームを作成した直後（`members.constraint` 列は存在しない） | `GET /api/rooms/{room_id}` を叩く | HTTP 200。`answered_count` が 0、`my_answered` が `false`、`selected_plan_id` が `null`、`plans_ready` が `false` |
| T-05 | 異常 | 依存の差し替えをせず、`session_id` クッキーも送らない | `GET /api/rooms/r_dummy000000` を叩く | HTTP 401。body の `detail` が空でない文字列 |
| T-06 | 異常 | `logged_in` でログイン状態にしている（該当 `room_id` のルームは存在しない） | `GET /api/rooms/r_notexist000` を叩く | HTTP 404。body の `detail` が空でない文字列 |
| T-07 | 異常 | `"u_demo1"` でルームを1件作成したあと、追加した fixture でログインユーザーを `"u_other"` に差し替える（`u_other` は `members` に行を持たない） | 作成済みの `room_id` で `GET /api/rooms/{room_id}` を叩く | HTTP **404**（403 ではない）。body の `detail` が空でない文字列 |
| T-08 | 境界値 | `logged_in` で `area="okinawa"`（`AREA_NAMES` に無いコード）を指定してルームを作成している | `GET /api/rooms/{room_id}` を叩く | HTTP 200。`area_name` が `"okinawa"`（コードがそのまま返る）。500 にならない |
| T-09 | 境界値 | `logged_in` でルームを作成したあと、`db_session` でその行の `phase` を `"planning"` に更新して commit している | `GET /api/rooms/{room_id}` を叩く | HTTP 200。`plans_ready` が `true`、`phase` が `"planning"` |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-10 | 正常 | T-03 と同じく、ルームに `"u_demo1"` `"u_demo2"` `"u_demo3"` の3人が参加している | `GET /api/rooms/{room_id}` を叩く | HTTP 200。レスポンスの JSON に `members` `user_id` `joined_at` `constraint` のいずれのキーも存在しない。返るキーが `docs/api.md` 4-2 の12フィールドと完全に一致する |

## テスト対象外（このタスクでは確認しない）

- `POST /api/rooms` の入力検証・201 の形状（**B-102 の担当**。既存24件で検証済み）
- `answered_count` / `my_answered` が実際の回答数に応じて増えること（**B-201 の担当**。`members.constraint` 列が無いため本タスクでは固定値のみ検証する）
- `selected_plan_id` に実際のプランIDが入ること（**B-203 の担当**）
- `plans_ready` が `plans` テーブルの件数と一致すること（**B-202 の担当**。本タスクは `phase` からの導出のみ検証する）
- `POST /rooms/{id}/join` と `GET /invites/{token}`（**B-104 の担当**）
- `expires_at` を過ぎたルームの挙動（本タスクは期限判定をしない。B-104 の担当）
- エラー body が `docs/api.md` §6 の `{code, message, detail}` 形式であること（**API横断の保留事項**。本タスクは既存実装に合わせて `detail` のみ検証する）
- DBマイグレーション（**本タスクは migration を追加しない**）
