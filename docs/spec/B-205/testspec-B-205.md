---
task_id: B-205
test_files:
  - backend/tests/test_confirm.py
test_command: cd backend && pytest -q
---

# testspec-B-205 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## 前置き（ヘルパー）

`tests/test_selection.py` の `make_confirmed_room` と同じ形のヘルパーを `test_confirm.py` 内に再現する。
ただし confirm は `collecting` のルームを対象にするため、デフォルト `phase="collecting"` で作る。
組織幹事を `u_demo1`、追加メンバーを `extra_members` で与える。回答は `Member.constraint` を直接 `db_session` で設定する。

```
def make_room_in_collecting(client, db_session, *, organizer="u_demo1",
                            extra_members=None, answered=0) -> room_id
  # POST /api/rooms で collecting のルーム作成 → room.phase は無変更
  # organizer の user_id を organizer に差し替え
  # extra_members を Member として追加
  # answered 数だけ先頭メンバーに Member.constraint をダミー dict で設定
```

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `collecting` ルーム、幹事 `u_demo1`、メンバー計2名、回答2件 | `POST /api/rooms/{id}/confirm` を幹事で叩く | `200`。`phase=="confirmed"`、`member_count==2`、`answered_count==2`、`unanswered_count==0` |
| T-02 | 正常 | `collecting` ルーム、回答1件・未回答1件 | 幹事で confirm | `200`。`member_count==2`、`answered_count==1`、`unanswered_count==1`。DB の `room.phase=="confirmed"` |
| T-03 | 境界値 | `collecting` ルーム、メンバー計1名（幹事のみ）、回答0件 | 幹事で confirm | `422`。`body["code"]=="NOT_ENOUGH_ANSWERS"`。DB の `room.phase` は `collecting` のまま |
| T-04 | 異常 | 幹事ではないメンバーで confirm | `POST /api/rooms/{id}/confirm` を非幹事で叩く | `403`。`body["code"]=="NOT_ORGANIZER"` |
| T-05 | 異常 | ルームのメンバーでないユーザーで confirm | 同 `POST` を叩く | `404`。`body["code"]=="ROOM_NOT_FOUND"` |
| T-06 | 異常 | 存在しない room_id で confirm | `POST /api/rooms/r_nope/confirm` を叩く | `404`。`body["code"]=="ROOM_NOT_FOUND"` |
| T-07 | 異常 | 未認証ユーザーで confirm | `POST /api/rooms/{id}/confirm`（ログインなし）を叩く | `401`。`body["code"]=="NOT_AUTHENTICATED"` |
| T-08 | 異常 | すでに `phase=="confirmed"` のルーム | 幹事で confirm を再実行 | `409`。`body["code"]=="CONFLICT"`。DB の `room.phase` は `confirmed` のまま |
| T-09 | 正常 | confirm 直後（`phase=="confirmed"`）のルーム | 他人を `POST /api/rooms/{id}/join` で参加させようとする | `409`。`body["code"]=="ROOM_CLOSED"` |
| T-10 | 正常 | 回答が一部（1件）ある `collecting` ルーム | 幹事で confirm | `200` のレスポンス JSON に `user_id` / `constraint` / `members` / メンバー名のキーが**存在しない** |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-10 | 正常 | 回答が一部（1件）ある `collecting` ルーム | 幹事で confirm を叩く | レスポンス JSON に `user_id` / `constraint` / `members` / メンバー名のキーが存在しない（`member_count`・`answered_count`・`unanswered_count`・`phase` のみ） |

## テスト対象外（このタスクでは確認しない）

- `POST /selection`、`GET /plans`、`GET /rooms/{id}` の遷移自体（既存テスト `test_selection.py` / `test_plans.py` / `test_rooms.py` が担当）
- `_mock/*`、`GET /live`（当日モード）
- 未回答者への個別催促・通知配信
- 段階的緩和を含むプラン生成ロジック