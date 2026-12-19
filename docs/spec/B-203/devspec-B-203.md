---
task_id: B-203
title: B-203 確定 `POST /rooms/{id}/selection`
layer: backend
stage: 2
depends_on: [B-202]
target_files:
  - backend/app/models/room.py
  - backend/app/schemas/room.py
  - backend/app/services/room_service.py
  - backend/app/api/routes/rooms.py
  - backend/app/core/errors.py
  - backend/alembic/versions/
  - backend/tests/test_selection.py
  - backend/tests/test_rooms.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# devspec-B-203 — 確定 POST /rooms/{id}/selection

## 1. 目的（なぜ作るか）

F-203（プラン比較画面）で幹事が選んだ **3案のうち1案** を確定し、ルームを `selected` 状態へ遷移させる。これで「ログイン → 確定 → 当日」のクリティカルパス（AGENTS.md §4 鎖A）が一本通る。自動決定はせず、あくまで**幹事の選択**を記録する点がコンセプト「3計画を提示し、ユーザー自身に選ばせる」の要。確定後は `GET /rooms/{id}` で選ばれた `selected_plan_id` が返ることを完了条件とする（B-103 からの引き継ぎ）。

## 2. スコープ

### やること
- `POST /api/rooms/{room_id}/selection` を実装する（認証必須・**幹事のみ**）
- **`rooms.selected_plan_id` 列（nullable String）を追加**し、Alembic migration を含める（B-103 が固定 `null` で返していた列の実値化）
- `room_service.get_room_detail` の固定 `null` を **実値** に差し替える（B-103 の引き継ぎ指示）
- リクエスト `{ "plan_id": "p_std" }` を受け、`plan_id` を 3案分（`p_easy`/`p_std`/`p_full`）に限定検証する
- 成功時に `room.phase` を `"selected"` に遷移させ、`selection_plan_id` を保存する
- レスポンスで `booking.status = "mock"` と固定メッセージを返す
- 共通エラー形式 `{code, message, detail}` に従う（`NOT_ORGANIZER` / `ALREADY_SELECTED` を追加利用）

### やらないこと
- `POST /rooms/{id}/confirm`（4-8）の実装。B-203 は `rooms.phase` を DB で直接見て判定する
- `GET /plans`（B-202）、`PUT /constraint`（B-201）の変更
- 段3以降の `/live` ・`/_mock/*` ・`POST /_mock/clock` の実装（phase から `traveling` への遷移は段3の担当）
- プラン再計算・プラン内容の DB 保存（`selected_plan_id` のみ保存する）
- `Idempotency-Key` ヘッダの実装（api.md 5-4 は「推奨」。本設計では再送は常に `409 ALREADY_SELECTED` で冪等に処理されるため不要）
- 個人情報（`user_id`・`constraint`）をレスポンスへ含めること

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `POST /api/rooms/{room_id}/selection` |
| 認証 | 必須。`get_current_user_id` を依存に使う（クッキー `session_id`） |
| 権限 | **幹事のみ**。参加メンバーで幹事でない → `403 NOT_ORGANIZER` |
| リクエスト | `{ "plan_id": "p_std" }`（`string`） |
| 成功レスポンス | `200` `SelectionResponse`（構造は §4） |
| エラー | 未認証 `401 NOT_AUTHENTICATED` / room 不在・非メンバー `404 ROOM_NOT_FOUND` / 非幹事 `403 NOT_ORGANIZER` / 確定済み `409 ALREADY_SELECTED` / `phase` が decided 対象外 `422 NOT_CONFIRMED` / `plan_id` 不正 `400 INVALID_INPUT` |

> `docs/api.md`（5-4, §4, §6）が唯一の正。食い違ったら api.md を正として人間に確認する。

### 共通エラー形式（既存 `app/core/errors.py` を利用）

| HTTP | code | message | detail |
|---|---|---|---|
| 400 | `INVALID_INPUT` | 入力内容をご確認ください | null |
| 401 | `NOT_AUTHENTICATED` | ログインしてください | null |
| 403 | `NOT_ORGANIZER` | この操作は幹事の方のみ行えます | null |
| 404 | `ROOM_NOT_FOUND` | このご招待は期限が過ぎています | null |
| 409 | `ALREADY_SELECTED` | すでに旅程が決まっています | null |
| 422 | `NOT_CONFIRMED` | 先にメンバーを確定してください | null |

- 既存の `AppError` + `main.app_error_handler` をそのまま使う。`message` は api.md §6 の表の日本語を**そのまま**使う。

## 4. データモデル / 型

### モデル追加（`rooms` に nullable String 列を追加）

```
# rooms テーブル（B-203 で追加）
selected_plan_id: str nullable=True   # 確定時に p_std などが入る。未確定は None
```

- SQLAlchemy の `String` 型。Alembic migration（revision id `b203_rooms_selected_plan`、`down_revision = "b202_members_constraint"`）を追加する。
- 既存の `rooms` 行は `selected_plan_id = None` のまま。

### Schema（`app/schemas/room.py` に追加）

```
class SelectionRequest(BaseModel):
    plan_id: str            # p_easy / p_std / p_full のみ許可（Service で検証）

class Booking(BaseModel):
    status: Literal["mock"]
    message: str            # 固定: 「デモのため、実際の予約や支払いは行われません。」

class SelectionResponse(BaseModel):
    selected_plan_id: str
    phase: Literal["selected"]
    booking: Booking
```

- `plan_id` の集合検証は Service 側で行い、不正なら `400 INVALID_INPUT` を投げる（Pydantic の `Literal` にせず、Service で検証して共通エラーを返す。api.md §6 の `INVALID_INPUT` に揃えるため）。
- `booking.message` は api.md 5-4 の文言を**そのまま**使う。

## 5. 処理の流れ

1. `get_current_user_id` で認証（失敗 → `401 NOT_AUTHENTICATED`）
2. `room_id` から `Room` を取得。無ければ `404 ROOM_NOT_FOUND`
3. **メンバー判定**：`Member(room_id, user_id)` が無ければ `404 ROOM_NOT_FOUND`（部屋の存在を漏らさない）
4. **幹事判定**：`membership.is_organizer` が `False` なら `403 NOT_ORGANIZER`
5. **確定済み判定（最優先）**：`room.selected_plan_id` が `None` でなければ `409 ALREADY_SELECTED`
   - ※ phase 前提（手順6）より**先**に判定する。`selected` 以降の再送で `NOT_CONFIRMED` を返さないため
6. **phase 前提**：`room.phase` が `("confirmed", "planning")` に含まれなければ `422 NOT_CONFIRMED`
   - 図上は planning → selected だが、`GET /plans`（B-202）は phase を変更しないため confirmed のまま。**confirmed と planning の両方を許可**する
7. **plan_id 検証**：`plan_id` が `{p_easy, p_std, p_full}` に含まれなければ `400 INVALID_INPUT`
8. `room.selected_plan_id = plan_id`、`room.phase = "selected"` に更新し `commit`。DB 更新に失敗したら `db.rollback()` して例外を伝える（backend/AGENTS.md §4）
9. `SelectionResponse` を組み立てて 200 で返す（`booking.status = "mock"`、`booking.message` は固定文言）

Service 関数は `room_service.select_plan(db, room_id, user_id, plan_id) -> RoomDetailResponse` 相当ではなく、`room_service.select_plan(...) -> SelectionResponse` を新設する。

- `get_room_detail` 内の「B-203 will replace selected_plan_id...」の固定 `null` を、`room.selected_plan_id` を返すように差し替える。

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 未認証（session_id クッキーなし/空） | 401 `NOT_AUTHENTICATED` | ログインしてください |
| room_id が存在しない | 404 `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| 参加メンバーでない | 404 `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| 参加メンバーだが幹事でない | 403 `NOT_ORGANIZER` | この操作は幹事の方のみ行えます |
| 確定済み（`selected_plan_id` 設定済み） | 409 `ALREADY_SELECTED` | すでに旅程が決まっています |
| `phase` が `collecting` など decided 対象外 | 422 `NOT_CONFIRMED` | 先にメンバーを確定してください |
| `plan_id` が 3案以外 | 400 `INVALID_INPUT` | 入力内容をご確認ください |

- HTTP ステータス・`code`・`message` は `docs/api.md` §6 の表に従う。
- エラーは**握りつぶさない**（backend/AGENTS.md §3）。例外を伝播させ、共通ハンドラで整形して返す。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | レスポンスに `constraint` を含めない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当しない（B-103 で担保済み） | `selected_plan_id` を実値化するだけで、`members[]` は追加しない |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | — |
| 4 | 通知に個人名を含めない | 該当しない | — |

補足:
- `select_plan` の応答に `user_id`・`constraint` を含めない。`selected_plan_id` は「誰が選んだか」ではなく「どのプランに決まったか」であり、個人情報ではない。
- 3名未満ルール（group_summary 詳細値）は B-202 の責務で、本タスクでは関係しない。

## 8. 完了条件

- [ ] `docs/api.md`（5-4, §6）のレスポンス形状どおりに動く
- [ ] `docs/tasks.md` の完了条件（確定後 `GET /rooms/{id}` の `selected_plan_id` が埋まる）を満たす
- [ ] `testspec-B-203.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に共通形式 `{code, message, detail}` + 日本語の平易なメッセージが返る
- [ ] `GET /rooms/{id}`（B-103）の固定 `null` を実値に差し替えた（`backend/tests/test_rooms.py` の `selected_plan_id=null` 検証も整合させる）

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 前提 phase | **`confirmed` と `planning` の両方を許可**し、`selected` へ遷移 | `GET /plans`（B-202）は phase を変更しないため、planning を設定する経路が存在しない。confirmed のまま確定を叩けるようにしてデモ（create→confirmed→plans→selection）を一本で通す |
| 確定済み判定の優先順位 | **`409 ALREADY_SELECTED` を phase 前提より先に判定**（`selected_plan_id` が設定済みなら即 409） | 確定済み（phase=`selected`）の再送で `422 NOT_CONFIRMED` を返さない。state 特有のエラーを正しく出す。冪等性もこれで担保 |
| エラー判定順 | 認証 → room 404 → メンバー 404 → 幹事 403 → 確定済み 409 → phase 422 → plan_id 400 | 非幹事が room の確定状態を漏れ知見しないよう、確定済み判定は幹事判定より後に置く。plan_id 検証は保存直前の最後に置く |
| plan_id 検証 | `{p_easy, p_std, p_full}` のみ許可。それ以外は `400 INVALID_INPUT` | プランIDは 3案に固定（plan_service.PLAN_DEFS）。typo の落とし込みを DB で防ぐため保存前に検証 |
| 再送（冪等） | **常に `409 ALREADY_SELECTED`**（`Idempotency-Key` ヘッダは実装しない） | api.md 5-4 の「Idempotency-Key 推奨」は任意。決定済み state で再送は拒否するのが単純・決定的でテストしやすい |
| DB スキーマ | `rooms.selected_plan_id`（nullable String）を追加。Alembic migration `b203_rooms_selected_plan`（down=`b202_members_constraint`） | B-103 の引き継ぎ。完了条件「GET /rooms/{id} の selected_plan_id が埋まる」に必須 |
| `get_room_detail` 更新 | B-103 の固定 `null` を `room.selected_plan_id` 実値に差し替え | 完了条件そのもの。B-103 の引き継ぎ指示 |
| `booking.message` | api.md 5-4 の文言をそのまま返す | 「デモのため、実際の予約や支払いは行われません。」 |
| 幹事権限 | 参加メンバーで幹事でない → 403。非メンバー → 404 | api.md 5-4「権限：幹事のみ」。非メンバーには部屋の存在を漏らさない |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| なし | — | — |