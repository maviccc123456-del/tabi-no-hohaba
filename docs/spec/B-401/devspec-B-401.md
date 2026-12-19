---
task_id: B-401
title: B-401 休憩追加 `POST /rooms/{id}/plans/{pid}/rests`
layer: backend
stage: 4
depends_on: [B-202, B-203]
target_files:
  - backend/app/models/room.py
  - backend/app/schemas/plan.py
  - backend/app/schemas/room.py
  - backend/app/services/plan_service.py
  - backend/app/services/room_service.py
  - backend/app/api/routes/rooms.py
  - backend/app/core/errors.py
  - backend/alembic/versions/
  - backend/tests/test_rests.py
  - backend/tests/test_plans.py
  - backend/tests/test_rooms.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# devspec-B-401 — 休憩追加 POST /rooms/{id}/plans/{pid}/rests

## 1. 目的（なぜ作るか）

確定した3プラン(3案)のうち、幹事が選び **確定したプランの行程(timeline)** に、実在の `bookable: true` スポットを休憩として差し込む。休憩場所には予約可能なスポットを使う。挿入後は `breakdown.rests` が増え、`burden_score` が下がる（負担軽減）ことで、F-401 の負担グラフと休憩ボタンのデモ見せ場（「押した瞬間にグラフが短くなる」）を支える。

## 2. スコープ

### やること
- `POST /api/rooms/{room_id}/plans/{plan_id}/rests` を実装する（認証必須・全メンバー可）
- **確定プランの timeline を保存する土台を作る** ー Room に `selected_timeline`(JSON) 列を追加し、`POST /selection`(B-203側)で確定プランの timeline を保存する
- 保存済みの確定プラン timeline に対し、`after_index` の位置に実在 `bookable` スポットを自動選出して挿入する
- 挿入後に `timeline.index` の振り直し、`breakdown` 再計算、`burden_score` 再計算を行う
- **確認用の参照手段** として、`GET /rooms/{id}` のレスポンスに `selected_timeline` を追加する
  - ※ **api.md 変更の仕様逸脱（下記）。人間の承認を得た**
- Alembic migration を追加（`b401_selected_timeline.py`）

### やらないこと
- `rest` の**削除**（api.md 5-3 `DELETE .../rests/{index}` は追加だけで足りるため対象外）
- `GET /plans`（比較画面・未確定の3案）への反映（保存済み timeline は返さない。確定後の参照は `GET /rooms/{id}` の `selected_timeline` を使う）
- 挿入するスポットをリクエストで指定する仕様（api.md の Request は `after_index` と `duration_min` のみ。サーバー自動選出）
- 段階的緩和の再実行 / 再エンドポイント。B-401 は既存の確定 timeline に挿入するだけ
- `backend/data/*.json` の変更（共有資産。尊重する）
- B-203（`POST /selection`）の既存インターフェース変更以外の改修。ただし `selected_timeline` 保存は本タスクが入れる

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `POST /api/rooms/{room_id}/plans/{plan_id}/rests` |
| 認証 | 必須。`get_current_user_id`。**全メンバー可（幹事限定にしない）** |
| リクエスト | `{ "after_index": int, "duration_min": int = 30 }`（`duration_min` 範囲 15〜60） |
| 成功レスポンス | `200` `RestInsertResponse`（`plan_id` / `burden_score` / `breakdown` / `inserted` / `timeline`） |
| エラー | 未認証 `401 NOT_AUTHENTICATED` / ルーム無 `404 ROOM_NOT_FOUND` / プラン未確定 `422 NOT_SELECTED` / plan_id不一致 `404 PLAN_NOT_FOUND` / 入力不正 `400 INVALID_INPUT` / 候補ゼロ `409 NO_REST_SPOT` |

> `docs/api.md`（5-2）が唯一の正。本タスクでは下記の仕様逸脱を含む。
> **仕様逸脱（人間承認済み）**: `GET /rooms/{id}`（4-2）のレスポンスに `selected_timeline: TimelineItem[] | null` を追加し、`POST /selection`（5-4）で保存するようにする。

### 共通エラー形式（`app/core/errors.py`、B-202 新設済みの AppError に追加）

| HTTP | code | message | detail |
|---|---|---|---|
| 401 | `NOT_AUTHENTICATED` | ログインしてください | null |
| 404 | `ROOM_NOT_FOUND` | このご招待は期限が過ぎています | null |
| 422 | `NOT_SELECTED` | 先に旅程を確定してください | null |
| 404 | `PLAN_NOT_FOUND` | この旅程は見つかりませんでした | null |
| 400 | `INVALID_INPUT` | 入力内容をご確認ください | null |
| 409 | `NO_REST_SPOT` | 休憩にできるスポットがありませんでした | null |

- 既存の `AppError(status_code, code, message)` をそのまま使う。新コード（`NOT_SELECTED` `PLAN_NOT_FOUND` `NO_REST_SPOT`）を追加する。

## 4. データモデル / 型

### モデル追加（`rooms` に nullable JSON 列を追加）

```
# rooms テーブル（B-401 で追加）
selected_timeline: JSON nullable=True
```

- SQLAlchemy の `JSON` 型。Alembic migration（`b401_selected_timeline.py`）を追加し、`down_revision` を現最新のものにする。
- 既存の rooms 行は `selected_timeline=None` のまま（未確定 = 休憩挿入不可）。

### `RestInsertRequest` / `RestInsertResponse`（`app/schemas/plan.py`）

```
RestInsertRequest:
  after_index    int          # この index の直後に挿入。0〜(len(timeline)-1)
  duration_min   int = 30     # 15〜60

RestInsertResponse:
  plan_id        str
  burden_score   int          # 再計算後
  breakdown      Breakdown    # 再計算後
  inserted       TimelineItem # 挿入された実在スポット（type="rest"）
  timeline       TimelineItem[]  # index 振り直し済み
```

- `inserted` は `TimelineItem`（type="rest"）。`name` にスポット名、`cost` にスポットの料金、`source` をスポットの source、`bookable=true` を設定。
- `inserted` の `index` は `after_index + 1`。

## 5. 処理の流れ

1. `get_current_user_id` で認証（失敗 → `401 NOT_AUTHENTICATED`）
2. `room_id` から `Room` を取得（無し → `404 ROOM_NOT_FOUND`）
3. `room.selected_plan_id` と `room.selected_timeline` が保存済みか確認。無い・または `phase` が `selected`/`traveling`/`done` 以外 → `422 NOT_SELECTED`（未確定）
4. `plan_id != room.selected_plan_id` → `404 PLAN_NOT_FOUND`
5. `after_index` が 0 以上かつ `(len(timeline)-1)` 以下か検証（範囲外 → `400 INVALID_INPUT`）
6. `duration_min` が 15〜60 か検証（範囲外 → `400 INVALID_INPUT`）
7. **挿入スポットの自動選出**（`_pick_rest_spot`）:
   - `room.area` の `spots.json` から `bookable == true` のものを取得
   - **タイムラインに未採用** のものに絞る（採用済み `spot`/`rest` は除外）
   - 軽めカテゴリ（`category` が `onsen`/`cafe`/`food` 等の余暇系）を優先、その中で `sid` 辞書順で1つ選ぶ
   - 候補ゼロ → `409 NO_REST_SPOT`
8. 選んだスポットを `TimelineItem`（type="rest"）に変換し、`after_index + 1` の位置に挿入
9. **index 振り直し**: timeline を先頭から 0,1,2... と振り直す
10. **`breakdown` 再計算**（`_build_breakdown`）:
    - `rests` = timeline 内の `type=="rest"` の数（挿入で +1）
    - `steps` に挿入スポットの `steps` を加算（既存の `_build_breakdown` は `spots` から算出するため、挿入スポットも `spots` 相当に含めて再計算）
    - `move_min` / `stairs_count` も同様に再計算
11. **`burden_score` 再計算**（`_burden`）。`- rests * 5` により、通常は下がる
12. `room.selected_timeline` を更新して `commit`
13. `RestInsertResponse` を 200 で返す

### 補足: 再計算関数の扱い

- 既存 `_build_breakdown(spots, timeline, hotel)` はスポットの `steps`/`move_min`/`stairs_count` を `spots` 引数から算出する。B-401 では既存スポット（`spots`）+ 挿入スポットをまとめて渡し、`rests` は timeline 由来で自動的に +1 される。
- `inserted` のスポットが `stairs` を持つ場合、`stairs_count` も増えうる。これは式上 `burden` を増やす方向だが、`-rests*5` と相殺されることを devspec の完了条件として「スコアが下がる」ことをテストで確認する。

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 認証なし（session_id クッキーなし/空） | 401 `NOT_AUTHENTICATED` | ログインしてください |
| room_id が存在しない | 404 `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| `selected_plan_id` / `selected_timeline` 未設定（未確定） | 422 `NOT_SELECTED` | 先に旅程を確定してください |
| `plan_id` が `selected_plan_id` と不一致 | 404 `PLAN_NOT_FOUND` | この旅程は見つかりませんでした |
| `after_index` が範囲外（負 or len 以上） | 400 `INVALID_INPUT` | 入力内容をご確認ください |
| `duration_min` が 15 未満・60 超 | 400 `INVALID_INPUT` | 入力内容をご確認ください |
| 挿入候補（未採用の bookable スポット）ゼロ | 409 `NO_REST_SPOT` | 休憩にできるスポットがありませんでした |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | レスポンスに個人の constraint を含めない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | **該当する** | `GET /rooms/{id}` に `selected_timeline` を追加するが、`members[]` は追加しない。既存の 4-2 の匿名性を保つ |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | — |
| 4 | 通知に個人名を含めない | 該当しない | — |

補足:
- B-401 のレスポンスには `user_id`・個人 `constraint` を**含めない**。`keep` は行程データのみ。
- `GET /rooms/{id}` への `selected_timeline` 追加は、このタスクの合意済み仕様逸脱。それ以外の匿名性原則は破らない。

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件（挿入後にスコアが下がる・`timeline` の index が振り直される）を満たす
- [ ] `docs/api.md`（5-2）のレスポンス形状（`plan_id` / `burden_score` / `breakdown` / `inserted` / `timeline`）どおりに動く
- [ ] （仕様逸脱承認済み）`GET /rooms/{id}` に `selected_timeline` を追加し、`POST /selection` で保存する
- [ ] `testspec-B-401.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない（`members[]` を返さない）
- [ ] エラー時に日本語の平易なメッセージが返る（AppError 形式）
- [ ] worklog に記録した（「次の人へ」「影響範囲」を含む）。**api.md の仕様逸脱（selected_timeline）を明記する**

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 永続化 | Room に `selected_timeline`(JSON) 列を追加し、`POST /selection` 時に確定プランの timeline を保存。B-401 はその保存済み timeline を読み込んで挿入・再保存 | B-202 は DB 保存しない再計算方式だが、休憩挿入結果が F-401 の再描画で消えては困るため永続化が必要と人間が選択 |
| 権限 | **全メンバー可**（認証必須のみ）。幹事限定にしない | api.md 5-2 に権限指定がなく、GET /plans と同等の全員可が素直 |
| 対象プラン | 確定プラン（`selected_plan_id` 一致）のみ。比較段階の3案には挿入しない | 永続化するなら対象を1つに絞るのが正しい・単純。F-401 は確定後の画面に対応 |
| 挿入スポットの決定 | サーバー自動選出。リクエストでスポットは指定しない（api.md の Request に無いため） | api.md に従う。自動で選べばデモの操作が1タップで済む |
| 挿入スポットの type | `type="rest"`、`bookable=true`、`name`=スポット名、`cost`/`source` をスポットから設定 | tasks.md 完了条件「スコアが下がる」を満たす（rests +1）。送客ポイントとして名前が表示される |
| 候補の選び方 | エリア内 `bookable==true` かつ **timeline 未採用** のスポット。軽めカテゴリ（onsen/cafe/food）優先 → sid 辞書順 | 重複挿入を防ぎ、自然な「休憩」に見える。決定的でテスト可能 |
| 参照API | `GET /rooms/{id}`（4-2）のレスポンスに `selected_timeline` を追加 | F-401 負担グラフの描画に必要。専用エンドポイントは増やさない |
| `GET /plans` | 生の3案を返す（保存済み timeline を反映しない） | 比較画面は確定前が前提。保存反映すると対象が曖昧になる |
| 異常系 | 既存 AppError パターンに統一。新コード `NOT_SELECTED` / `PLAN_NOT_FOUND` / `NO_REST_SPOT` を追加 | コード実装が一貫し、frontend 側の分岐が単純 |
| 再計算 | 既存 `_build_breakdown` / `_burden` を再利用。挿入スポットを `spots` に加え、`rests` は timeline 由来 | F-401 の「グラフが短くなる」= `burden_score` 低下を決定的に再現 |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| 軽めカテゴリの具体的な優先リスト（onsen/cafe/... の順） | B-401 実装者 | /impl 時（spots.json の category を見て決める。候補ゼロでも sid 辞書順のフォールバックで返せる） |
| `selected_timeline` を保存するのは `POST /selection` の返却時（`selected_plan_id` 設定後）か、別の場所か | B-203 実装者と調整 | /impl 時（B-203 の `select_plan` に組み込む） |

## 10. api.md への仕様逸脱（人間承認済み）

本タスクは、以下を `docs/api.md` に反映する必要がある（エージェントは api.md を直接書き換えない。**人間に反映を依頼する**）。

1. **`GET /rooms/{id}`（4-2）** の Response に `selected_timeline: TimelineItem[] | null` を追加
   - 確定済みなら保存済み timeline（休憩挿入反映済み）、未確定なら `null`
2. **`POST /selection`（5-4）** で確定プランの timeline を `rooms.selected_timeline` に保存する旨を追記
3. **`POST /plans/{plan_id}/rests`（5-2）** が「対象は確定プランのみ・全メンバー可」である旨を追記（現状は権限・対象が未記載）
4. B-401 の異常系（`422 NOT_SELECTED` / `404 PLAN_NOT_FOUND` / `409 NO_REST_SPOT`）を §6 のエラー表に追記