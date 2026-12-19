---
task_id: B-403
test_files:
  - backend/tests/test_reviews.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# testspec-B-403 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

テスト用ユーザーは **シード済みの `u_tanaka`** を使用する（レビューは `User` レコードを参照・更新するため、`u_demo1` のようなダミーIDは使わない）。シード初期値は `walk_limit_min = 30`、`trip_count = 0`。

テストのセットアップは既存 `tests/test_selection.py` の `make_confirmed_room` を参考に、ルーム1件とその唯一のメンバー（organizer）を作るヘルパー `make_room(client, db_session, member="u_tanaka")` を `test_reviews.py` 内に定義する。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | ログイン済みの `u_tanaka` が `u_tanaka` のみメンバーのルームを作成済み | `POST /api/rooms/{room_id}/reviews` に `{"feeling": "a_bit_hard"}` を送る | HTTP 200 が返り、body の `accepted` が true、`message` が「次回はもう少し短めにご提案します」、`profile_updated` が true になる |
| T-02 | 正常 | T-01 の直後、DB の `u_tanaka` の `walk_limit_min` が 30、`trip_count` が N である | T-01 のリクエストを送ったあと `db_session` で `User` を取得して確認する | `walk_limit_min` が `round(30 × 0.85) == 26` になり、`trip_count` が `N + 1` になっている |
| T-03 | 正常 | ログイン済みの `u_tanaka` がルームを作成済み | `POST /api/rooms/{room_id}/reviews` に `{"feeling": "easy"}` を送る | HTTP 200 が返り、body の `profile_updated` が true で、DB の `walk_limit_min` が `round(30 × 1.1) == 33` に増えている |
| T-04 | 正常 | ログイン済みの `u_tanaka` がルームを作成済み | `POST /api/rooms/{room_id}/reviews` に `{"feeling": "just_right"}` を送る | HTTP 200 が返り、body の `profile_updated` が false で、DB の `walk_limit_min` が 30 のまま変わらず、`trip_count` だけ `1` 増えている |
| T-05 | 境界値 | ログイン済みの `u_tanaka` の `walk_limit_min` を DB で 5 に設定し、ルームを作成済み | `POST /api/rooms/{room_id}/reviews` に `{"feeling": "a_bit_hard"}` を送る | HTTP 200 が返り、DB の `walk_limit_min` が下限の 5 のまま（5 より小さくならない） |
| T-06 | 境界値 | ログイン済みの `u_tanaka` の `walk_limit_min` を DB で 120 に設定し、ルームを作成済み | `POST /api/rooms/{room_id}/reviews` に `{"feeling": "easy"}` を送る | HTTP 200 が返り、DB の `walk_limit_min` が上限の 120 のまま（120 より大きくならない） |
| T-07 | 異常 | 未認証（`get_current_user_id` が未設定）状態 | `POST /api/rooms/{room_id}/reviews` に `{"feeling": "just_right"}` を送る | HTTP 401 が返り、body の `code` が `NOT_AUTHENTICATED`、`message` が空でない |
| T-08 | 異常 | ログイン済みの `u_tanaka` がルームを作成済みだが、`u_stranger`（非メンバー）に切り替え済み | `u_stranger` として `POST /api/rooms/{room_id}/reviews` に `{"feeling": "just_right"}` を送る | HTTP 404 が返り、body の `code` が `ROOM_NOT_FOUND` になる |
| T-09 | 異常 | ログイン済みの `u_tanaka` | 存在しない `room_id`（例 `r_none`）に対して `POST /api/rooms/r_none/reviews` に `{"feeling": "just_right"}` を送る | HTTP 404 が返り、body の `code` が `ROOM_NOT_FOUND` になる |
| T-10 | 異常 | ログイン済みの `u_tanaka` | `POST /api/rooms/{room_id}/reviews` に列挙外の `{"feeling": "terrible"}` を送る | HTTP 422 が返る |

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-11 | 正常 | ログイン済みの `u_tanaka` がルームを作成済み | `POST /api/rooms/{room_id}/reviews` に `{"feeling": "easy"}` を送り、レスポンス body の全キーを確認する | body に `user_id` / `constraint` / `walk_limit_min` / `members` のキーが存在しない（`accepted` / `message` / `profile_updated` のみ） |

## テスト対象外（このタスクでは確認しない）

- phase による拒否（設計上 phase 検証なし。どの phase でも同じ挙動）
- `feeling` 別の message 分岐（1文言固定のため、message は常に同じ文言）
- 幹事/非幹事の権限差（全メンバー許可のため区別しない）
- レビュー履歴の DB 保存（永続化しない設計のため）
- 他メンバーのプロフィールへの影響（本人の `User` のみ更新する設計のため）