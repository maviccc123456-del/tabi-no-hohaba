---
task_id: S-401
test_files:
  - backend/tests/test_rests.py
  - frontend/src/app/rooms/[id]/recommend/recommend.test.tsx
test_command: "cd backend && pytest -q && cd ../frontend && npm test -- --run"
---

# testspec-S-401 — recommend ページで休憩を増やせるようにする（テスト仕様）

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## バックエンド（backend/tests/test_rests.py）

### テスト項目（正常 / 異常 / 境界値）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-B01 | 正常 | 未確定のルーム（`phase`=`plans`・`selected_plan_id`=`None`・`area`=`hakone`）に認証済みメンバーでログインしている | `POST /api/rooms/{room_id}/plans/p_std/rests` に `{"duration_min":30}`（位置指定なし）を送る | HTTP 200。`body["plan_id"]` が `"p_std"`。`body["breakdown"]["rests"]` が元の値より1大きい。`body["timeline"]` の index が 0..N で連続整数。`body["inserted"]["type"]` が `"rest"` で `bookable` が `true` |
| T-B02 | 正常 | 未確定ルーム（`p_std` の timeline が複数スポットを持つ） | `POST /plans/p_std/rests` に位置指定なしを送る | HTTP 200。`body["burden_score"]` が `(steps/100)*1.0 + move_min*0.5 - rests*5 + stairs_count*8` を丸め0〜100にクランプした値と一致。挿入位置が「スポットの境目のどれか」であり、全候補位置の中で最小の burden_score を採っている |
| T-B03 | 正常 | **確定済みルーム**（`selected_plan_id`=`p_std`・`selected_timeline` 設定済み） | `POST /plans/p_std/rests` に `{"after_index":0,"duration_min":30}` を送る | HTTP 200。`body["inserted"]["index"]` が 1。`body["timeline"]` の長さが元+1。**従来の確定プラン動作が維持されている**こと |
| T-B04 | 境界値 | 未確定ルーム | `POST /plans/p_std/rests` に `{"duration_min":14}` を送る | HTTP 400。`body["code"]` が `"INVALID_INPUT"` |
| T-B05 | 異常 | 未確定ルームで、3案に存在しない `plan_id`（例 `p_nonexist`）を指定 | `POST /plans/p_nonexist/rests` に位置指定なしを送る | HTTP 404。`body["code"]` が `"PLAN_NOT_FOUND"` |
| T-B06 | 異常 | 認証済みだがルームの**メンバーではない**ユーザー | 未確定ルームの `POST /plans/p_std/rests` に位置指定なしを送る | HTTP 404。`body["code"]` が `"ROOM_NOT_FOUND"`（room の存在を漏らさない） |
| T-B07 | 異常 | 未確定ルーム・エリア内の `bookable` スポットを timeline にすべて含ませた状態（自動挿入でも選択余地なし） | `POST /plans/p_std/rests` に位置指定なしを送る | HTTP 409。`body["code"]` が `"NO_REST_SPOT"` |

> **匿名性の検証**: 本タスクの追加レスポンス（`plan_id`/`burden_score`/`breakdown`/`inserted`/`timeline`）に
> `members` や個人の回答・`user_id` は含めない。既存 T-03 で `GET /api/rooms/{id}` に `members` キーが無いことは担保済み。

### テスト項目：決定時（selection）の休憩引き継ぎ

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-S01 | 正常 | 確定前のルーム（`phase`=`confirmed`・`area`=`hakone`）に幹事でログイン | `POST /api/rooms/{room_id}/selection` に `{"plan_id":"p_std","add_rest_count":2}` を送る | HTTP 200。`room.selected_timeline` の `type=rest` 件数が、`add_rest_count` なし（`0`）で決定した場合より **+2 件**多い |
| T-S02 | 正常 | `add_rest_count` なし | `POST /api/rooms/{room_id}/selection` に `{"plan_id":"p_std"}` を送る | HTTP 200。`room.selected_timeline` が既存の素のタイムライン（休憩なしでの再生成結果）と一致 |
| T-S03 | 境界 | `add_rest_count` が範囲外 | `POST /api/rooms/{room_id}/selection` に `{"plan_id":"p_std","add_rest_count":-1}`（または `21`）を送る | HTTP 422（Pydantic 検証）。`room.selected_plan_id` が `None` のまま（決定されない） |

## フロントエンド（frontend/src/app/rooms/[id]/recommend/recommend.test.tsx）

### テスト項目

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-F01 | 正常 | `insertRest` をモックした状態・幹事（`is_organizer=true`）で `/rooms/123/recommend` を表示し、3案が描画されている | 標準プラン（`p_std`）カードの「休憩を1つふやす」ボタンをクリック | `insertRest` が `("123","p_std")` の位置指定なし（引数2つ、または position 無し）で1回呼ばれる。返り値の `timeline`/`breakdown`/`burden_score` が該当プラン `p_std` のみに反映され、他の2案（`p_easy`/`p_full`）は変化しない |
| T-F02 | 異常 | `insertRest` が `409 NO_REST_SPOT` を reject する | 「休憩を1つふやす」をクリック | カード内に「これ以上 休憩を ふやせません」を含むメッセージが表示される。ボタンは押せるまま（disable されない） |
| T-F03 | 境界値 | 非幹事（`is_organizer=false`） | `/rooms/123/recommend` を表示 | 各カードに「休憩を1つふやす」ボタンが**表示されない**。既存の「選ぶ」ボタンも無い |
| T-F04 | 正常 | 幹事・`insertRest` モック済み | 「休憩を1つふやす」をクリック直後にもう一度クリック | `insertRest` が多重送信されない（連打中は2回目以降が抑止される。押下中はボタンが disabled または ref で防止） |

## テスト対象外（このタスクでは確認しない）

- 休憩の**削除**API（`DELETE .../rests/{index}`）。スコープ外。
- 位置指定 UI（挿入位置を選ぶ画面）。自動挿入のみ。
- `docs/api.md` の文面更新自体（エージェントは書き換えない。人間に依頼）。