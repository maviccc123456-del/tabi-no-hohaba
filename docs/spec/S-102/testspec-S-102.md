---
task_id: S-102
test_files:
  - backend/tests/test_rooms_list.py
test_command: cd backend && pytest -q
---

# testspec-S-102 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。

**前提（セットアップ共通手順）**:
- 認証済みユーザーは `login_as` / `logged_in` fixture（conftest.py 参照）で切り替える
- ルームは `POST /api/rooms` で作成し、作成者は自動的に `Member`（`is_organizer=True`）として登録される
- 別ユーザーは `POST /api/rooms/{id}/join`（`invite_token` 指定）でメンバー追加する。既定の参加者が `collecting` なので join は成功する

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | 認証ユーザー `u_tanaka` がルーム作成者（メンバー）として1ルームに属している | `u_tanaka` で `GET /api/rooms` を叩く | HTTP 200。`body["rooms"]` が長さ1で、その要素のキー集合が `{"room_id","title","date","area_name","headcount","joined_count","phase"}` と等しく、`joined_count"` == 1、`phase` == "collecting" である |
| T-02 | 正常 | `u_tanaka`（幹事）と `u_suzuki`（参加）の2人がルームAに、`u_suzuki` のみがルームBに属している | `u_suzuki` で `GET /api/rooms` を叩く | HTTP 200。`body["rooms"]` にルームA・ルームBの `room_id` が両方含まれる |
| T-03 | 異常 | あるルームに `u_tanaka` と `u_suzuki` が属し、`u_other` はどのルームにも属していない | `u_suzuki` はルームA・ルームB、`u_tanaka` はルームAのみに属する状態で `u_tanaka` が `GET /api/rooms` を叩く | HTTP 200。`body["rooms"]` の `room_id` の集合がルームAのみ（ルームBの `room_id` を含まない） |
| T-04 | 正常 | 認証ユーザーがどのルームにも属していない（ルーム未作成・未参加） | `GET /api/rooms` を叩く | HTTP 200。`body["rooms"]` が空リスト `[]` |
| T-05 | 異常 | 認証なし（セッション/依存上書きなし） | `GET /api/rooms` を叩く | HTTP 401。`body["code"]` == "NOT_AUTHENTICATED" で、`body["message"]` が空でない文字列 |
| T-06 | 正常 | `u_tanaka` がルーム作成者として属し、別ユーザー2名も参加（計3人）している | `u_tanaka` で `GET /api/rooms` を叩く | HTTP 200。該当ルームの `joined_count` == 3、`headcount` == 4、`date` が `YYYY-MM-DD` 形式 |
| T-07 | 正常 | `u_tanaka` が `title` を指定せずルーム作成した（title=null） | `u_tanaka` で `GET /api/rooms` を叩く | HTTP 200。該当ルームの `title` == "箱根の旅"（`area="hakone"` のとき） |
| T-08 | 境界値 | メンバー参加順が `u_suzuki` → `u_sato` の順に2ルームへ参加している（room1 は `u_suzuki` の `joined_at` が `u_sato` より早い） | `GET /api/rooms` を叩く | HTTP 200。`body["rooms"]` の要素順が `joined_at` 昇順（参加した順）で並んでいる |
| T-09 | 境界値 | `u_tanaka` がルームA（collecting）とルームB（confirmed）の両方に属している | `u_tanaka` で `GET /api/rooms` を叩く | HTTP 200。ルームA・ルームBの両方の `room_id` が含まれ、各要素の `phase` が保存値（"collecting"/"confirmed"）どおりに返る |
| T-10 | 正常 | 認証ユーザーがルームに属している（複数ルーム含む） | `GET /api/rooms` を叩く | HTTP 200。`rooms` の各要素について `"members"` キー・`"constraint"` キー・`"user_id"` キー・`"joined_at"` キーが存在しない |

> 区分内訳: 正常=6件（T-01,02,04,06,07,10）、異常=1件（T-05）、境界値=3件（T-03,08,09）

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-10 | 正常 | 認証ユーザーが複数ルームに属している | `GET /api/rooms` を叩く | HTTP 200。`rooms[]` の各要素に `members` キーが存在せず、`joined_count`（件数）のみ返る |

## テスト対象外（このタスクでは確認しない）

- フロント側の `fetchRooms` / `loadRoomsWithFallback` の動作（S-102 はバックエンドのみ。既存の frontend テストは変更しない）
- `docs/api.md` の文言・エンドポイント表の追記（人間の作業）
- 一覧項目の「詳細」フィールド（`selected_plan_id` / `answered_count` / `my_answered` 等）を一覧に含めないことの検証は T-10 のキー非存在、および devspec §2 のスコープ外で担保する