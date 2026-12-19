---
task_id: B-403
title: B-403 旅後の振り返り `POST /rooms/{id}/reviews`
layer: backend
stage: 4
depends_on: [B-203]
target_files:
  - backend/app/schemas/room.py
  - backend/app/services/room_service.py
  - backend/app/api/routes/rooms.py
  - backend/tests/test_reviews.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# devspec-B-403 — 旅後の振り返り POST /rooms/{id}/reviews

## 1. 目的（なぜ作るか）

旅の終わりに、本人だけが直近の行程を振り返り、**次の自分の旅の好みに反映**させる。
`a_bit_hard` なら次回は歩行上限を短く、`easy` なら長くして、**プロフィールが段階的に学習**する。
これが AGENTS.md の「旅後の学習」であり、ルーム領域（当日まで）と個人プロフィール（次回以降）を
繋いで「使うほど良くなる」循環を閉じる役割を持つ。回答は**本人の `User` レコードにのみ書き込み**、
他メンバーには一切公開・突合されない（匿名性の維持）。デモ（AGENTS.md §11 ⑦）では
「次回はもう少し短めにご提案します」と出る箇所を支える。

## 2. スコープ

### やること
- `POST /api/rooms/{room_id}/reviews` を実装する（認証必須）
- リクエスト `{ "feeling": "just_right" | "a_bit_hard" | "easy" }` を受け付ける
- 内部で本人の `User` プロフィールを更新する：
  - `a_bit_hard` → `walk_limit_min × 0.85`
  - `easy` → `walk_limit_min × 1.1`
  - `just_right` → 歩行上限は変更しない
  - いずれの `feeling` でも `trip_count += 1`、`profile_updated_at = now()`
- レスポンスで `{ accepted, message, profile_updated }` を返す
- `walk_limit_min` は B-201 の Constraint 制約と同じ **5〜120** にクランプする
- 共通エラー形式 `{code, message, detail}` に従う

### やらないこと
- `POST /rooms/{id}/confirm`（4-8）の変更（phase 遷移は絡めない）
- `GET /plans`（B-202）・`PUT /constraint`（B-201）の変更
- プランの再生成・ルームの `selected_*` 更新（レビューはルームの行程を変えない）
- 個人の回答を他メンバーへ表示・集計する機能（`answers[]` 等は作らない）
- ムード表示・前回との差分グラフなど `{accepted, message, profile_updated}` 以外の UI 用データ
- レビュー回答の DB 永続化（`trip_count` / `walk_limit_min` / `profile_updated_at` の更新のみ。履歴行は作らない）
- 3名未満ルール（group_summary 詳細値の抑制は B-202 の責務。本タスクは関与しない）

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `POST /api/rooms/{room_id}/reviews` |
| 認証 | 必須。`get_current_user_id` を依存に使う（クッキー `session_id`） |
| 権限 | **認証済みメンバーなら誰でも可**（幹事限定ではない。各自が自分の感想を答えるため） |
| リクエスト | `{ "feeling": "a_bit_hard" }`（`"just_right"` / `"a_bit_hard"` / `"easy"` のいずれか） |
| 成功レスポンス | `200` `ReviewResponse { accepted: bool, message: string, profile_updated: bool }` |
| エラー | 未認証 `401 NOT_AUTHENTICATED` / room 不在・非メンバー `404 ROOM_NOT_FOUND` / `feeling` 不正 `422`（Pydantic 検証） |

> `docs/api.md`（6-3, §4, §6）が唯一の正。食い違ったら api.md を正として人間に確認する。

### 共通エラー形式（既存 `app/core/errors.py` を利用）

| HTTP | code | message | detail |
|---|---|---|---|
| 401 | `NOT_AUTHENTICATED` | ログインしてください | null |
| 404 | `ROOM_NOT_FOUND` | このご招待は期限が過ぎています | null |

- `feeling` の列挙外（例 `"terrible"`）は Pydantic の値検証で **422** を返す（`Literal` 指定。`INVALID_INPUT` ではなく標準 422。api.md 6-3 に含まれず、既存の select_plan の `plan_id`（Service 検証で 400）とは扱いを分ける）
- 既存の `AppError` + `main.app_error_handler` をそのまま使う。`message` は api.md §6 の表の日本語を**そのまま**使う。

## 4. データモデル / 型

### Schema（`app/schemas/room.py` に追加）

```
class ReviewRequest(BaseModel):
    feeling: Literal["just_right", "a_bit_hard", "easy"]

class ReviewResponse(BaseModel):
    accepted: bool
    message: str          # 固定: 「次回はもう少し短めにご提案します」
    profile_updated: bool # 歩行上限を変更したら true
```

- `feeling` は `Literal` で指定し、列挙外は Pydantic が **422** を返す
- `message` は api.md 6-3 の文言をそのまま（**1文言固定**。feeling では分岐しない）
- `profile_updated` は `a_bit_hard` / `easy` のとき `true`、`just_right` のとき `false`

### 変更しない DB スキーマ（既存 `User` モデルをそのまま使う）

```
User:
  walk_limit_min    # 既存。範囲 5〜120。レビューで係数調整
  trip_count        # 既存。全 feeling で +1
  profile_updated_at# 既存。更新時刻
```

- **Alembic migration は不要**。列は既に存在する。新規列・新規テーブルは追加しない。

## 5. 処理の流れ

1. `get_current_user_id` で認証（失敗 → `401 NOT_AUTHENTICATED`）
2. `room_id` から `Room` を取得。無ければ `404 ROOM_NOT_FOUND`
3. **メンバー判定**：`Member(room_id, user_id)` が無ければ `404 ROOM_NOT_FOUND`（部屋の存在を漏らさない）
4. `user_id` から `User` を取得（シード済みユーザーが対象。`user` は必ず存在する前提）
5. `feeling` に応じて本人の `walk_limit_min` を調整（クランプ 5〜120）
   - `a_bit_hard` → `min(120, max(5, round(walk_limit_min × 0.85)))`、`profile_updated = True`
   - `easy` → `min(120, max(5, round(walk_limit_min × 1.1)))`、`profile_updated = True`
   - `just_right` → 変更なし、`profile_updated = False`
6. `trip_count += 1`、`profile_updated_at = now()` を必ず適用（全 feeling 共通）
7. `commit`。失敗したら `db.rollback()` して例外を伝える（backend/AGENTS.md §4）
8. `ReviewResponse(accepted=True, message=固定文言, profile_updated=...)` を 200 で返す

Service 関数は `room_service.save_review(db, room_id, user_id, data: ReviewRequest) -> ReviewResponse` を新設する。

ロジック中の定数は `room_service.py` 直下に置く：
`REVIEW_MESSAGE = "次回はもう少し短めにご提案します"` / `WALK_LIMIT_MIN = 5` / `WALK_LIMIT_MAX = 120` / `HARD_FACTOR = 0.85` / `EASY_FACTOR = 1.1`

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 未認証（session_id クッキーなし/空） | 401 `NOT_AUTHENTICATED` | ログインしてください |
| room_id が存在しない | 404 `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| 参加メンバーでない | 404 `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| `feeling` が列挙外（例 `"terrible"`） | 422（Pydantic） | — |

- HTTP ステータス・`code`・`message` は `docs/api.md` §6 の表に従う
- エラーは**握りつぶさない**（backend/AGENTS.md §3）。例外を伝播させ、共通ハンドラで整形して返す

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当する | レスポンスに `constraint`・`walk_limit_min` の値を含めない。`accepted`/`message`/`profile_updated` のみ返す |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当しない | 本タスクは `/reviews` で、`members[]` を返さない |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | レビューの `feeling` をレスポンスにエコーバックしない（`message` は固定） |
| 4 | 通知に個人名を含めない | 該当しない | — |

補足:
- レビュー回答は**本人の `User` レコードにのみ**書き込む。他メンバーの `User`・`Member` には一切触れない
- 「誰が何を答えたか」の突合になる集計・クロス集計は実装しない（名簿と回答の突合禁止）
- `User` は `join` で他メンバーに露出しない。レビューは単一本人のプロフィール更新に閉じる

## 8. 完了条件

- [ ] `docs/api.md`（6-3, §6）のレスポンス形状どおりに動く
- [ ] `docs/tasks.md` の完了条件（回答後に `trip_count` が増え、次回のプロフィールに反映される）を満たす
- [ ] `testspec-B-403.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に共通形式 `{code, message, detail}` + 日本語の平易なメッセージが返る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| phase 前提 | **検証なし**（どの phase でも受け付ける） | api.md 6-3 に phase 条件なし。レビューは旅後の任意タイミングで回答可能にし、phase 遷移と結び付けない |
| `message` 文言 | **1文言固定**（「次回はもう少し短めにご提案します」） | api.md 6-3 の例示をそのまま採用。`just_right`/`easy` でも同じ文言にし、`feeling` で分岐しない |
| `profile_updated` | **係数変更時のみ `true`**（`a_bit_hard`/`easy` = true、`just_right` = false） | 歩行上限が実際に変わったかどうかを意味させる。`just_right` は学習なし |
| `walk_limit_min` クランプ | **5〜120 にクランプ**（`round(×0.85)` / `round(×1.1)` の結果を 5〜120 に収める） | B-201 の Constraint 制約（5〜120）と整合させる。係数適用で範囲外にならないようにする |
| `trip_count += 1` | **全 feeling で +1** | api.md 6-3 は feeling を区別しない。「回数を数える」経験値として全回答で加算 |
| `profile_updated_at` | 全 feeling で `now()` に更新 | 最後にプロフィールが更新された時刻を保持。プロフィール対象の歩数上限が不変でも回答時刻として記録 |
| 権限 | **認証済みメンバーなら誰でも可**（幹事限定にしない） | 各自が自分の感想を答えるため。tasks.md B-403 に権限制約はない |
| `feeling` 不正 | Pydantic `Literal` で **422** | 列挙型の入力検証は Pydantic が担当。Service 側の `INVALID_INPUT`(400) は使わない |
| DB スキーマ変更 | **なし**（`User` の既存列を使う。Alembic migration 不要） | `walk_limit_min` / `trip_count` / `profile_updated_at` は既に B-203 で実装済み |
| レビュー履歴の永続化 | **しない**（`trip_count` + 歩数上限の更新のみ。履歴行なし） | api.md のデータモデルにレビュー履歴テーブルがない。不要なスキーマ追加をしない |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| なし | — | — |