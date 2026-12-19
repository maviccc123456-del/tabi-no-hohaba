---
task_id: R-BACK1
title: バックエンドのハードコード定数化（機能変更なし）
layer: backend
stage: 0
depends_on: [B-202, B-301, B-302, B-401]
target_files:
  - backend/app/core/phases.py
  - backend/app/core/plans.py
  - backend/app/core/config.py
  - backend/app/api/deps.py
  - backend/app/api/routes/rooms.py
  - backend/app/api/routes/live.py
  - backend/app/services/plan_service.py
  - backend/app/services/room_service.py
  - backend/app/services/live_service.py
  - backend/app/services/mock_service.py
  - backend/tests/test_plans.py
  - backend/tests/test_rooms.py
  - backend/tests/test_live.py
  - backend/tests/test_rests.py
  - backend/tests/test_selection.py
test_command: cd backend && pytest -q
---

# devspec-R-BACK1 — バックエンドのハードコード定数化

## 1. 目的（なぜ作るか）

`backend/app/` に散らばるハードコード値（フェーズ文字列・プランID・開始時刻・cookie名・魔法数値）は、
同じ意味の値を複数ファイルが別々に持っているため、将来の変更で齟齬が起きる。
今回のリファクタで「同じ値 = 同じ定数」に統一し、**挙動を一切変えずに**保守しやすくする。
デモの通り（ログイン → 確定 → 当日通知）を壊さないことが最優先。

## 2. スコープ

### やること

- `core/` 配下に定数を集約する新規モジュールを置く（`phases.py` / `plans.py`）
- フェーズ文字列・プランID・開始時刻・cookie名・magic number を定数に置き換え、参照箇所を置換する
- 既存テスト全体（`pytest`）が green のままであることを検証する

### やらないこと（機能変更を防ぐため）

- **APIのレスポンス形状・HTTPステータスコード・エラーメッセージを変えない**
- **UI表示テキスト**（アプリ内日本語メッセージ）を変えない。`live_service.MESSAGES`・`room_service` の `CONSTRAINT_MESSAGE`・`BOOKING_MESSAGE` は内容そのまま
- **DBスキーマ / モックデータ**（`backend/data/*.json`）を変えない
- **デザイン・Tailwind・フロントエンド**には一切触らない（`frontend/` は対象外）
- `AREA_NAMES`（地域名マッピング）を今回のスコープで追加・変更しない。**既存 `core/areas.py` はフロントと不整合があるが、それは本タスク対象外**（挙動変更を伴うため、別途協議）
- `DEMO_USERS`（ダミーユーザー）はモック定義として保持。今回変更しない
- 定数化でなく「ロジックの再設計」「計算式の変更」は行わない。**数値は現状そのまま**、名前を付けるだけ

## 3. インターフェース

### API（backend の場合）

**本タスクはAPI形状を一切変更しない。** 以下は「変わらないこと」の確認用。

| 項目 | 内容 |
|---|---|
| 影響するエンドポイント | `POST /rooms` `GET /rooms/{id}` `GET /rooms/{id}/plans` `POST /rooms/{id}/selection` `PUT /rooms/{id}/members/me/constraint` `POST /rooms/{id}/confirm` `POST /rooms/{id}/plans/{pid}/rests` `GET /rooms/{id}/live` `POST /_mock/*` |
| リクエスト / 成功レスポンス / エラー | `docs/api.md` の現状定義のまま。**何も変えない** |

> `docs/api.md` が唯一の正。今回のリファクタはAPIを変更しないため、`docs/api.md` の変更も不要。

### 画面・コンポーネント（frontend の場合）

**該当なし。** フロントエンドは対象外。

## 4. データモデル / 型

**DBテーブル・APIスキーマ（Pydantic）は変更しない。** 変更はコード内のハードコード値 を定数参照に置き換えることのみ。

### 新規モジュールの設計（`core/`）

#### `backend/app/core/phases.py`

ルームの `phase` 文字列と、その集合・遷移に使う定数を集約する。

```python
# 単体
PHASE_COLLECTING = "collecting"
PHASE_CONFIRMED = "confirmed"
PHASE_PLANNING = "planning"
PHASE_SELECTED = "selected"
PHASE_TRAVELING = "traveling"
PHASE_DONE = "done"

# Phase集合（参照元の意味を保つ）
#
# PLANS_READY_PHASES : "GET /rooms/{id}" の plans_ready フィールド用（計画済み = confirmed より後）。
#                      4要素。confirmed（未プラン）は含めない。
PLANS_READY_PHASES = frozenset({
    PHASE_PLANNING, PHASE_SELECTED, PHASE_TRAVELING, PHASE_DONE,
})
# PLAN_ACCESSIBLE_PHASES : GET /plans を許可するフェーズ。confirmed（member確定・未プラン）も含む。
#                          ↔ PLANS_READY_PHASES とは異なる概念なので分離する（指摘#1対応）。
PLAN_ACCESSIBLE_PHASES = frozenset({
    PHASE_CONFIRMED, PHASE_PLANNING, PHASE_SELECTED, PHASE_TRAVELING, PHASE_DONE,
})
SELECTABLE_PHASES = frozenset({PHASE_CONFIRMED, PHASE_PLANNING})
```

参照元（現在の値と対応）:

| 現在のリテラル | 置換後の定数 | 定義箇所（現状） |
|---|---|---|
| `{'planning','selected','traveling','done'}`（4要素） | `PLANS_READY_PHASES` | `room_service.py:32`（`plans_ready` フィールド `room_service.py:361` で使用） |
| `("confirmed","planning","selected","traveling","done")`（5要素）ゲート | `PLAN_ACCESSIBLE_PHASES` | `routes/rooms.py:132` の `GET plans` phase チェック（`not in` 判定） |
| `{'confirmed','planning'}` | `SELECTABLE_PHASES` | `room_service` |
| `"collecting"` | `PHASE_COLLECTING` | `room_service.create_room` / `confirm_room` / `save_purpose` / `room.Room.phase` 初期値 |
| `"confirmed"` | `PHASE_CONFIRMED` | `room_service.confirm_room` |
| `"selected"` | `PHASE_SELECTED` | `room_service.select_plan` |
| `"traveling"` | `PHASE_TRAVELING` | `live_service._room_and_member` / `mock_service.advance_clock` |

#### `backend/app/core/plans.py`

プランID・既定プラン・関連定数を集約する。

```python
PLAN_ID_EASY = "p_easy"
PLAN_ID_STD = "p_std"
PLAN_ID_FULL = "p_full"
DEFAULT_PLAN_ID = PLAN_ID_STD
VALID_PLAN_IDS = frozenset({PLAN_ID_EASY, PLAN_ID_STD, PLAN_ID_FULL})
```

参照元（現在の値と対応）:

| 現在のリテラル | 置換後の定数 | 定義箇所（現状） |
|---|---|---|
| `("p_easy","easy",...)` `("p_std",...)` `("p_full",...)` | `PLAN_ID_EASY`/`PLAN_ID_STD`/`PLAN_ID_FULL` | `plan_service.PLAN_DEFS` |
| `"p_std"` | `PLAN_ID_STD` | `plan_service._excluded` の `plan_id == "p_std"` 判定、`room_service` / `test` シード |
| `{"p_easy","p_std","p_full"}` | `VALID_PLAN_IDS` | `room_service.VALID_PLAN_IDS` |

#### `backend/app/core/config.py`（拡張）

cookie名・開始時刻などを `Settings` に持たせる。**既定値は現状と同一**。

```python
class Settings(BaseSettings):
    # ...（既存）
    session_cookie: str = "session_id"
```

`config.py` に置くのは cookie名（`session_id`）のみ。開始時刻 `09:00` は `plan_service.START_TIME` と `mock_service` の `time(9,0)` が同じ値を持つため、**`plans.py` 側に「開始時刻」定数を置き、`plan_service` と `mock_service` の両方から import する**。cookie名は `config.Settings.session_cookie` 経由で `api/deps.py` と各 route が参照する。

> `day_start_time`（文字列）と `plans.py` の日時表現が二重定義にならないよう、**指定はどちらか一方のみ**。実装では「開始時刻は `core/plans.py` の `DAY_START_TIME: str = "09:00"` を唯一の正とし、`mock_service` はこれを `time(9,0)` に変換して使う、`config` には日時を持たせない」方針を採る（後述の決めたこと参照）。

#### magic number の名前付け（各サービス内部に残す、値は現状同一）

| 現在の値 | 定数名（例） | 場所 |
|---|---|---|
| `80` | `STEPS_PER_MIN` | `plan_service` |
| `30` | `REST_DURATION` | `plan_service` |
| `0.70 / 0.85 / 1.00` | `REL_EASY_COEF / REL_STD_COEF / REL_FULL_COEF` | `plan_service`（既存・維持） |
| `5`（緩和時の歩数加算） | `RELAX_WALK_EXTRA_MIN` | `plan_service` |
| `40 / 80`（風呂距離） | `BATH_CLOSE_M / BATH_FAR_M` | `plan_service` |
| `540`（宿滞在） | `HOTEL_DURATION_MIN` | `plan_service` |
| `60` | `COOLDOWN_SEC` | `live_service`（既存・維持） |
| `800` | `PACE_GAP_STEPS` | `live_service`（既存・維持） |
| `100` | `STEPS_PER_WALK_MIN` | `live_service`（既存・維持） |

> **以上の数値は一切変えない。** 変えるのは「リテラルの散在」の解消だけで、値は現状のまま。

## 5. 処理の流れ

1. `core/phases.py`, `core/plans.py` を新設（定数を定義）
2. `plan_service.py`・`room_service.py`・`live_service.py`・`mock_service.py`・`api/routes/rooms.py`・`api/routes/live.py`・`api/deps.py` の該当リテラルを定数参照へ置換
3. `mock_service` の開始時刻 `time(9,0)` を `core/plans.py` の開始時刻定数（`"09:00"`）から導出するよう変更
4. cookie名（`"session_id"`）を `config.Settings.session_cookie` 経由で参照するよう `api/deps.py` と route を変更
5. **数値・API形状・メッセージが一切変わっていない**ことを、git diff と既存テストで確認
6. `cd backend && pytest -q` が全件 green

## 6. 異常系の扱い

**本タスクは異常系の挙動を一切変更しない。** 現状の 401/403/404/409/422 と各エラーメッセージ（日本語）をそのまま維持する。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | 変更なし |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | 変更なし。定数化で `members` を足さない |
| 3 | `PUT /constraint` はエコーバックしない | しない | 変更なし |
| 4 | 通知に個人名を含めない | しない | `live_service.MESSAGES` は内容据え置き（個人名なし） |

## 8. 完了条件

- [ ] `backend/app/` 内の phase文字列・プランID・cookie名・開始時刻のハードコードが定数参照へ置換され、同じ意味の値が単一定義になっている
- [ ] magic number が「値の変更を伴わず」名前付き定数になっている（数値は現状と同一）
- [ ] APIレスポンス形状・ステータスコード・日本語メッセージが変更されていない
- [ ] `testspec-R-BACK1.md` の全項目が通る
- [ ] `cd backend && pytest -q` が全件 green（既存テストも含む）
- [ ] `frontend/` に一切変更がない

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 定数の集約場所 | `core/phases.py`, `core/plans.py` を新設し `config.py` は既存拡張 | 層の責務（backend/AGENTS.md §1,4）に沿う「設定値は core/config にまとめる」。ただし日時は config に置かず plans.py に一本化 |
| `get_plans` ゲートの定数分離（指摘#1） | `GET /plans` 許可ゲートは **5要素の `PLAN_ACCESSIBLE_PHASES`**（`confirmed`を含む）を新設して置換する。`PLANS_READY_PHASES`(4要素・`plans_ready` フィールド用) とは**別の定数**として分離・命名する | `routes/rooms.py:132` の 5要素ゲートと `room_service.py:32` の 4要素 `PLANS_READY_PHASES` は概念が異なる（前者は「GET /plans 可能」、後者は「plans_ready フラグ」）。混同すると confirmed で GET /plans が 422 に倒れる |
| 開始時刻（`09:00`）の唯一の正 | `core/plans.py` の `DAY_START_TIME: str = "09:00"`。`plan_service` は文字列のまま、`mock_service` は `time(9, 0)` へ変換して利用 | `plan_service.START_TIME` と `mock_service` の `time(9,0)` が同じ値だが別実装。一方へ寄せる（値は同一なので挙動不変） |
| cookie名（`session_id`） | `config.Settings.session_cookie` 経由で backend 側のみ統一 | backend 内で `api/deps.py` と route がリテラル重複。frontend `proxy.ts` は独立プロセスのため今回は backend 側のみ（同名を維持していれば挙動不変） |
| `AREA_NAMES`(hakone/atami/kawagoe) と frontend 地域リスト(熱海/箱根/京都/日光)の不一致 | **本タスク対象外。変更しない** | 一致化は挙動（表示地域）を変えるため、デモに影響し得る。別途協議が必要 |
| `DEMO_USERS`（ダミー3人） | 保持し、変更しない | モック定義。挙動変更を避ける |
| 異常系・メッセージ・API形状 | 一切変更しない | 機能変更ゼロの原則 |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| 地域名マスタ（backend と frontend）の正常化 | 人間（別途タスク化） | デモ後の改善フェーズ |