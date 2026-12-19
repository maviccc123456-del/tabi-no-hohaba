---
task_id: B-205
title: POST /rooms/{id}/confirm 実装（メンバー確定）
layer: backend
stage: 2
depends_on: [B-201]
target_files:
  - backend/app/services/room_service.py
  - backend/app/schemas/room.py
  - backend/app/api/routes/rooms.py
  - backend/tests/test_confirm.py
test_command: cd backend && pytest -q
---

# devspec-B-205 — POST /rooms/{id}/confirm（メンバー確定）

## 1. 目的（なぜ作るか）

シニアのグループ旅行では「いつ回答を待つのをやめるか・誰がいつまでに」を誰も言い出せない。
幹事が**明示的に締め切りを宣言できる**操作を提供し、以後の参加受け付けを止める。これが
「回答収集 → プラン提示」を繋ぐゲートであり、`GET /plans` の前提（`phase == "confirmed"`）
を満たすための唯一の遷移経路。回答が1件も無い状態で締め切るとプランを生成できないので、
その場合はエラーにする（匿名・個人情報なしのまま）。

## 2. スコープ

### やること
- `POST /api/rooms/{room_id}/confirm` を追加し、幹事のみ `phase` を `collecting → confirmed` にする
- 以後の `join` を拒否できるよう `phase` を `confirmed` に書き換えるだけでよい（`join_room` の `is_invite_valid` が `phase == "collecting"` を要求するため、追加コードは不要）
- `confirm` 特有の既存機構（`join` 停止）を壊さないことをテストで保証する

### やらないこと
- 未回答者への個別催促・通知（`_mock` / `live` の領域）
- `planning / selected / traveling / done` への遷移
- メンバー個人情報（`member_count` 以外の一覧・`members[]`）を返すこと
- `ConfirmRequest` ボディ・クエリの追加（Request なし）

## 3. インターフェース

### API

| 項目 | 内容 |
|---|---|
| メソッド / パス | `POST /api/rooms/{room_id}/confirm` |
| 認証 | 必要（セッション Cookie）。未認証は 401 `NOT_AUTHENTICATED` |
| リクエスト | なし（body 不要） |
| 成功レスポンス | 200。`{ "phase": "confirmed", "member_count": int, "answered_count": int, "unanswered_count": int }` |
| エラー | 404 `ROOM_NOT_FOUND` / 403 `NOT_ORGANIZER` / 409 `CONFLICT` / 422 `NOT_ENOUGH_ANSWERS` |

> `docs/api.md` が唯一の正。本節は 4-8 の実装。食い違ったら api.md を正として人間に確認する。

### 新規レスポンススキーマ（`app/schemas/room.py`）

```
class ConfirmResponse(BaseModel):
    phase: Literal["confirmed"]
    member_count: int   # 確定した人数（同居メンバー全員）
    answered_count: int
    unanswered_count: int   # 未回答者の人数のみ。誰かは返さない
```

## 4. データモデル / 型

DB 変更なし。`Room.phase`（`collecting → confirmed`）と `Member.constraint` を読み取るだけ。
`Room` に `confirmed_at` 等の新規カラムは**追加しない**（不要）→ **Alembic マイグレーション不要**。

```
// 利用中の既存フィールド
Room.phase: str                       # collecting → confirmed に更新
Member.is_organizer: bool             # 幹事判定
Member.constraint: dict | None        # 回答済み判定（isnot(None)）
```

## 5. 処理の流れ

`room_service.confirm_room(db, room_id, user_id) -> ConfirmResponse`

1. `Room` を room_id で取得。無ければ `404 ROOM_NOT_FOUND`
2. `Member` を (room_id, user_id) で取得。無ければ `404 ROOM_NOT_FOUND`（部屋の存在を漏らさない）
3. `membership.is_organizer` が偽なら `403 NOT_ORGANIZER`
4. `room.phase != "collecting"` なら `409 CONFLICT`（すでに確定・それ以降）
5. `answered_count = _count_answered(db, room_id)`。`0` なら `422 NOT_ENOUGH_ANSWERS`
6. `member_count = 当該 room の Member 総数`
7. `room.phase = "confirmed"`、commit、refresh
8. `ConfirmResponse(phase=..., member_count=..., answered_count=..., unanswered_count=member_count - answered_count)` を返す

`POST /api/rooms/{room_id}/confirm` ルート（`app/api/routes/rooms.py`）は `confirm_room` を呼ぶだけの薄いハンドラにし、`room_service` の例外は AppError で変換する冗長を持たない（`select_plan` と同じく Service 内で raising）。

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 認証なし | 401 `NOT_AUTHENTICATED` | もう一度リンクを開いてください |
| 部屋が存在しない・参加していない | 404 `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| 幹事ではない | 403 `NOT_ORGANIZER` | この操作は幹事の方のみ行えます |
| すでに確定済み / 以後のフェーズ | 409 `CONFLICT` | すでに確定済みです |
| 回答が1件もない | 422 `NOT_ENOUGH_ANSWERS` | 回答がまだありません。回答を待ってから確定してください |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | 制約値は一切返さない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | `member_count`（人数）のみ返す。未回答者の**誰か**は返さない |
| 3 | `PUT /constraint` はエコーバックしない | しない | 本タスクは constraint を書き込まない |
| 4 | 通知に個人名を含めない | しない | 通知を作らない |

が該当しない旨を明示。

## 8. 完了条件

- [ ] `docs/api.md` 4-8 の仕様どおりに動く
- [ ] `testspec-B-205.md` の全項目が通る（テストが緑）
- [ ] `下記 §7` のとおり匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] 後の `join` が `ROOM_CLOSED` で拒否される（回帰が無い）
- [ ] Alembic マイグレーションを新規追加していない（不要確認済み）

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 既 confirm 以降の連打 | 409 `CONFLICT`「すでに確定済みです」 | 冪等に再確定すると冴えない。2重確定を事前に防ぐ |
| 回答1件も無し | 422 `NOT_ENOUGH_ANSWERS` | api.md 4-8 の明示仕様 |
| `member_count` / `answered_count` / `unanswered_count` | 人数のみ返す | 匿名性4原則2の通り、個人を特定できない |
| Request body | なし | api.md「Request：なし」 |
| マイグレーション | 不要 | `phase` は既存カラム |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| なし | — | — |