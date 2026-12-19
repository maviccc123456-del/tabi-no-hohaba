---
task_id: B-203
test_files:
  - backend/tests/test_selection.py
  - backend/tests/test_rooms.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# testspec-B-203 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## 前提

- ルームの用意は `POST /api/rooms`（B-102）で行い、`db_session` で `Member` を追加・`Room.phase` を書き換える（`POST /rooms/{id}/confirm` は未実装のため）。
- 作成者は参加メンバーかつ `is_organizer=True`。
- **テスト用ヘルパー**（`test_selection.py` 内）: `make_confirmed_room(client, db_session, *, phase="confirmed", organizer="u_demo1", extra_members=None) -> room_id` を作り、利用する。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | ログイン済み `logged_in`（`u_demo1`・幹事）、ルーム phase が `confirmed` | 認証を `u_demo1` にし、`POST /api/rooms/{id}/selection` を body `{"plan_id":"p_std"}` で叩く | HTTP 200。body の `selected_plan_id` が `"p_std"`、`phase` が `"selected"`、`booking.status` が `"mock"`、`booking.message` が `"デモのため、実際の予約や支払いは行われません。"` に完全一致 |
| T-02 | 正常 | T-01 で確定を完了した直後（phase=`selected` に遷移済み） | `GET /api/rooms/{id}` を `u_demo1` で叩く | HTTP 200。`selected_plan_id` が `"p_std"`（null でない）。DB 上で `Room.phase` が `"selected"` |
| T-03 | 異常 | ルームに参加メンバーが2人（幹事 `u_demo1` と非幹事 `u_member`）、phase が `confirmed` | `login_as("u_member")` にしたうえで `POST /api/rooms/{id}/selection` を `{"plan_id":"p_easy"}` で叩く | HTTP 403。body の `code` が `"NOT_ORGANIZER"`、`message` が空でない |
| T-04 | 異常 | ルームとは無関係のユーザー（メンバーでない `u_stranger`）、phase が `confirmed` | `login_as("u_stranger")` にしたうえで `POST /api/rooms/{id}/selection` を `{"plan_id":"p_std"}` で叩く | HTTP 404。body の `code` が `"ROOM_NOT_FOUND"` |
| T-05 | 異常 | ルーム phase が `collecting`（確定する前）、作成者 `u_demo1` | `POST /api/rooms/{id}/selection` を `{"plan_id":"p_std"}` で叩く | HTTP 422。body の `code` が `"NOT_CONFIRMED"` |
| T-06 | 正常（再選択） | ルーム phase が `selected`（一度 `POST {"plan_id":"p_std"}` で確定済み・200）、作成者 `u_demo1` | 同じルームにもう一度 `POST /api/rooms/{id}/selection` を `{"plan_id":"p_easy"}` で叩く | HTTP 200。body の `selected_plan_id` が `"p_easy"`、`phase` が `"selected"`。DB 上で `Room.selected_plan_id` が `"p_easy"` に更新される。**確定後のプラン変更（再選択）を許可する**（旅の開始後は不可） |
| T-07 | 異常 | ルーム phase が `confirmed`、作成者 `u_demo1` | `POST /api/rooms/{id}/selection` を `{"plan_id":"p_invalid"}`（3案に無いID）で叩く | HTTP 400。body の `code` が `"INVALID_INPUT"`。DB 上で `Room.selected_plan_id` が `None` のまま |
| T-08 | 異常 | 未認証（`session_id` クッキーなし）、ルーム phase が `confirmed` | 認証依存を差し替えずに `POST /api/rooms/{id}/selection` を `{"plan_id":"p_std"}` で叩く | HTTP 401。body の `code` が `"NOT_AUTHENTICATED"` |
| T-09 | 境界値 | 存在しない `room_id`、ログイン済み | `POST /api/rooms/r_none/selection` を `{"plan_id":"p_std"}` で叩く | HTTP 404。body の `code` が `"ROOM_NOT_FOUND"` |
| T-10 | 正常（匿名） | ルーム phase が `confirmed`、作成者 `u_demo1` | `POST /api/rooms/{id}/selection` を `{"plan_id":"p_std"}` で叩く | HTTP 200。レスポンス JSON の**キーに `user_id` と `constraint` が存在しない** |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-10 | 正常 | ルーム phase が `confirmed`、作成者 `u_demo1` | `POST /api/rooms/{id}/selection` を `{"plan_id":"p_std"}` で叩く | レスポンス JSON のキーに `constraint` と `user_id` が存在しない（`user_id` トップレベル / `constraint` いずれも） |

## テスト対象外（このタスクでは確認しない）

- `POST /rooms/{id}/confirm`（4-8）の実装とテスト（別タスク。B-203 は phase を DB で直接書き換え）
- `GET /plans`（B-202）、`PUT /constraint`（B-201）、段3 `/live`・`/_mock/*` のテスト
- `Idempotency-Key` ヘッダによる冪等（本設計では未実装）
- 3名未満の `group_summary` 詳細値（B-202 の責務）
- `planning` phase 分岐の個別テスト（実装が `phase in ("confirmed","planning")` なら T-01＝confirmed が同条件を満たすため。B-203 のテスト対象外とする）