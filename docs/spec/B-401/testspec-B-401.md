---
task_id: B-401
test_files:
  - backend/tests/test_rests.py
  - backend/tests/test_selection.py
  - backend/tests/test_rooms.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# testspec-B-401 — 休憩追加 POST /rooms/{id}/plans/{pid}/rests

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## テスト準備（前提）

- `backend/tests/test_rests.py` を新規作成する。`make_selected_room` ヘルパーで、DB に直接 `phase="selected"`・`selected_plan_id="p_std"`・`selected_timeline`(既知の内容) を持つ Room を用意してから叩く。
  - `selected_timeline` のシード例（hakone エリアに依存しない小さいもの）:
    ```json
    [
      {"index":0,"type":"spot","name":"スポットA","start_at":"09:00","duration_min":60,"steps":1000,"cost":100,"bookable":true},
      {"index":1,"type":"rest","name":"休憩","start_at":"10:00","duration_min":30,"cost":0},
      {"index":2,"type":"spot","name":"スポットB","start_at":"10:30","duration_min":60,"steps":2000,"cost":200,"bookable":true}
    ]
    ```
  - シード時、`step` は最後（挿入前に index を振り直す前提）なので index は入力から合わせる。
- ユーザーは `logged_in` fixture（既存）で認証済み。権限は全メンバー可のため幹事である必要はない。

## テスト項目（全12件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `selected_timeline` が上記の3要素（spot/rest/spot）である | `POST /api/rooms/{id}/plans/p_std/rests` に `{"after_index":0, "duration_min":30}` を送る | 200 が返る。`body["inserted"]["index"]` が 1、`body["inserted"]["type"]` が `"rest"`、`body["inserted"]["bookable"]` が `true`。`body["timeline"]` の長さが 4、index が 0..3 で連続している |
| T-02 | 正常 | `selected_timeline` の spot 合計 steps が 3000 で休憩1つ（rests=1） | `POST /rests` で `after_index` に休憩でない要素（index=0）を選び `{"duration_min":30}` を送る | 200 が返る。`body["breakdown"]["rests"]` が 2（+1）、`body["breakdown"]["steps"]` が 3300 に増え（= 挿入スポットの steps 300 加算）、`body["burden_score"]` が `int` で 0〜100 に収まる。さらに `body["burden_score"]` が `breakdown` から式 `(steps/100)*1.0 + move_min*0.5 - rests*5 + stairs_count*8` を丸めた値と一致する（再計算の整合） |
| T-03 | 正常 | 確定済みルーム（selected）で認証済みメンバー | `POST /rests` で挿入成功後、`GET /api/rooms/{id}` を叩く | 200 が返る。`body["selected_timeline"]` が挿入後の timeline（長さ 4）と一致し、`body` に `members` キーが存在しない |
| T-04 | 異常 | `selected_timeline` も `selected_plan_id` も未設定（phase=`confirmed`） | `POST /rests` を送る | 422 が返る。`body["code"]` が `"NOT_SELECTED"`、`body["message"]` が空でない |
| T-05 | 異常 | 確定済みだが、`plan_id` が `"p_std"`、`selected_plan_id` が `"p_easy"` で不一致 | `POST /api/rooms/{id}/plans/p_std/rests` を送る | 404 が返る。`body["code"]` が `"PLAN_NOT_FOUND"` |
| T-06 | 異常 | `after_index` に timeline 長以上の値（例 `after_index=99`）を指定 | `POST /rests` を送る | 400 が返る。`body["code"]` が `"INVALID_INPUT"` |
| T-07 | 境界値 | `after_index` が timeline の末尾（`len(timeline)-1`）を指定 | `POST /rests` を送る | 200 が返る。`inserted["index"]` が末尾、`timeline` の最後尾に挿入される |
| T-08 | 境界値 | `duration_min` に範囲下限 `15` を指定 | `POST /rests` を送る | 200 が返る。`inserted["duration_min"]` が 15 |
| T-09 | 異常 | `duration_min` に `14`（範囲外）を指定 | `POST /rests` を送る | 400 が返る。`body["code"]` が `"INVALID_INPUT"` |
| T-10 | 正常 | 認証トークンなし | `POST /rests` を送る | 401 が返る |
| T-11 | 異常 | 認証済みだがルームの**メンバーではない**ユーザー（room 内に Member 行が無い） | `POST /rests` を送る | 404 が返る。`body["code"]` が `"ROOM_NOT_FOUND"`（room の存在を漏らさない） |
| T-12 | 異常 | エリア内 `bookable` スポットを timeline に**すべて**含ませた（未採用ゼロ） | `POST /rests` を送る | 409 が返る。`body["code"]` が `"NO_REST_SPOT"` |

### 補足: 候補ゼロ（`NO_REST_SPOT`）について

- T-12 として採番済み。エリア `hakone` で、`selected_timeline` にエリア内の `bookable==true` スポットを**すべて**含ませた状態（未採用スポットがゼロ）で `POST /rests` を送ると、409 `NO_REST_SPOT` を返す。
- T-02 の `steps` 期待値は、調べるハードコード（`3300`）ではなく、`backend/data/spots.json` から「boxの最小 bookable スポット」の steps を読んで期待値を作る（共有JSONの実値変更に耐える）。

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-03 | 正常 | 確定済みルーム | `GET /api/rooms/{id}` を叩く | `body` に `members` キーが存在しない。代わりに `selected_timeline` が返る |

## テスト対象外（このタスクでは確認しない）

- rest の**削除**（api.md 5-3 は対象外タスク）
- 未確定（比較段階）の3案すべてへの挿入
- `GET /plans` が保存済み timeline を返すこと（本タスクでは返さない仕様）
- `heat_risk` の値（B-402）
- リクエストで挿入スポットを指定する仕様（本タスクはサーバー自動選出のため存在しない）