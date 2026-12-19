---
task_id: B-103
title: B-103 ルーム取得 `GET /rooms/{id}`
layer: backend
stage: 1
depends_on: [B-102]
target_files:
  - backend/app/core/areas.py
  - backend/app/schemas/room.py
  - backend/app/services/room_service.py
  - backend/app/api/routes/rooms.py
  - backend/tests/conftest.py
  - backend/tests/test_rooms.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# devspec-B-103 — ルーム取得 GET /rooms/{id}

## 1. 目的（なぜ作るか）

ルームの現在の状態（参加人数・回答件数・フェーズ）を1本のAPIで返す。**匿名性の原則2の実装そのもの**であり、「誰が回答したか」を返さずに「何人が回答したか」だけを見せることで、参加者が互いに忖度せずに回答できる状態を作る。F-202「回答待ち画面」がこのAPIをポーリングして「4人中3人が回答済み」を描画する。

## 2. スコープ

### やること
- `GET /api/rooms/{room_id}` を実装する（認証必須）
- `docs/api.md` 4-2 の12フィールドを `RoomDetailResponse` で返す
- エリアコード（`hakone` 等）から日本語名への変換表を `app/core/areas.py` に置く
- `title` が `null` のときのフォールバック文言を組み立てる
- ルームが存在しない場合・**自分が参加していない場合**の 404 を実装する
- 既存 `tests/conftest.py` に、任意のユーザーIDでログイン状態を作る fixture を**追加**する

### やらないこと
- **DBスキーマの変更（migration の追加）を一切行わない。** `alembic/versions/` `app/models/` は触らない
- `members.constraint` 列の追加（**B-201 の担当**）。本タスクは `answered_count` / `my_answered` を固定値で返す
- `rooms.selected_plan_id` 列の追加（**B-203 の担当**）。本タスクは `selected_plan_id` を固定 `null` で返す
- `POST /rooms/{id}/join` と `GET /invites/{token}`（B-104 の担当）
- プラン生成・`plans` テーブル（B-202 の担当）
- ルーム一覧 `GET /rooms`（api.md の17本に無い。別途タスク化が必要）
- エラー body を `docs/api.md` §6 の `{code, message, detail}` 形式へ統一すること（**API全体の横断課題**。§9 保留を参照）
- `expires_at` の期限切れ判定（参加できるかの判定は B-104 の担当）

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `GET /api/rooms/{room_id}` |
| 認証 | **必要**。既存の `get_current_user_id`（`backend/app/api/deps.py`）を `Depends` で使う |
| リクエスト | パスパラメータ `room_id`（`Room.room_id` の文字列。`Room.id` の整数PKではない）。ボディなし |
| 成功レスポンス | `200` `RoomDetailResponse`（下表の12フィールド） |
| エラー | 未認証 `401` / ルーム不存在・非参加 `404`（どちらも同じ body） |

**成功レスポンスの形（`docs/api.md` 4-2 が唯一の正）**

| フィールド | 型 | このタスクでの値 |
|---|---|---|
| `room_id` | `string` | `Room.room_id` |
| `title` | `string` | `Room.title`。`null` なら `"{area_name}の旅"` |
| `date` | `string` (date) | `Room.date` |
| `area_name` | `string` | `AREA_NAMES` で変換。未知コードはコードをそのまま |
| `headcount` | `int` | `Room.headcount` |
| `joined_count` | `int` | `members` の該当ルーム行数 |
| `answered_count` | `int` | **固定 `0`**（B-201 が差し替え） |
| `is_organizer` | `bool` | 自分の `members` 行の `is_organizer` |
| `my_answered` | `bool` | **固定 `false`**（B-201 が差し替え） |
| `plans_ready` | `bool` | `Room.phase` が `planning` 以降なら `true` |
| `selected_plan_id` | `string \| null` | **固定 `null`**（B-203 が差し替え） |
| `phase` | `Phase` | `Room.phase` |

> `docs/api.md` （4-2 GET /rooms/{room_id}）が唯一の正。食い違ったら api.md を正として人間に確認する。

**ルーターの登録は不要。** `app/main.py` は既に `app.include_router(rooms.router, prefix="/api/rooms")` 済みなので、既存の `app/api/routes/rooms.py` に `@router.get("/{room_id}")` を足すだけでよい。

## 4. データモデル / 型

**DBの列は1つも追加・変更しない。** B-102 が作成済みの `rooms` / `members` を読むだけ。

```python
# app/core/areas.py（新規）
# エリアコード → 表示用の日本語名。コードは backend/data/*.json の3種に対応する。
AREA_NAMES: dict[str, str] = {
    "hakone": "箱根",
    "atami": "熱海",
    "kawagoe": "川越",
}


def area_name(code: str) -> str:
    """未知のコードはそのまま返す（デモ中にエリアが増えても500にしない）。"""
    return AREA_NAMES.get(code, code)


# app/schemas/room.py（追記。既存の RoomCreate / RoomResponse は変更しない）
class RoomDetailResponse(BaseModel):
    room_id: str
    title: str
    date: date
    area_name: str
    headcount: int
    joined_count: int
    answered_count: int
    is_organizer: bool
    my_answered: bool
    plans_ready: bool
    selected_plan_id: str | None
    phase: str
```

- **`RoomResponse`（作成時の201）を流用しない。** 公開する項目が異なる
- `RoomDetailResponse` に `members` / `user_id` / `joined_at` を**定義しない**（持たなければ漏れない）
- `PLANS_READY_PHASES = {"planning", "selected", "traveling", "done"}` を `room_service` に定数で置く

## 5. 処理の流れ

1. `get_current_user_id(request)` で現在ユーザーIDを解決する（クッキー無し・空なら 401）
2. Controller は `Depends(get_db)` のセッションを `room_service.get_room_detail(db, room_id, user_id)` に渡す
3. Service が `rooms` を `room_id` で1件取得する。無ければ `None` を返す
4. Service が `members` を `(room_id, user_id)` で1件取得する。無ければ**非参加者**として `None` を返す
5. Controller は Service が `None` を返したら 404 を投げる（**3と4を区別せず同じ body を返す**）
6. Service が `joined_count` を `members` の該当ルーム行数として数える
7. Service が `answered_count` / `my_answered` を**専用の小関数**で求める。本タスクでは `0` / `False` を返すだけ
8. Service が `area_name()` でエリア名を引き、`title` が `None` なら `"{area_name}の旅"` を組み立てる
9. Service が `plans_ready` を `room.phase in PLANS_READY_PHASES` で判定する
10. `RoomDetailResponse` に変換して 200 で返す（`response_model` で公開項目を限定する）
11. ルート関数・Service 関数はいずれも `async def` ではなく `def` で書く（backend/AGENTS.md §3）
12. 読み取り専用なので `commit` しない

**B-201 / B-203 への引き継ぎを1箇所に閉じる。** 手順7の小関数（例 `_count_answered(db, room_id)` / `_has_answered(db, room_id, user_id)`）と、`selected_plan_id` を組み立てる箇所にコメントで担当タスクIDを書く。B-201 / B-203 はその中だけを差し替える。

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| ログインしていない（`session_id` クッキーなし） | 401 | もう一度リンクを開いてください |
| `room_id` が存在しない | 404 | このご招待は期限が過ぎています |
| ルームは存在するが自分が参加していない | 404 | このご招待は期限が過ぎています |

- **非参加者に 403 を返さない。** 403 だと「そのルームは存在する」と分かってしまい、`answered_count` の存在を推測させる。404 で存在自体を隠す
- エラー body は**既存実装に合わせて FastAPI 既定の `{"detail": "<日本語>"}`** とする（`deps.py` の 401 と同じ形）。`docs/api.md` §6 の `{code, message, detail}` との差は §9 の保留を参照

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | 本タスクは制約データを一切読まない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | **該当する（このタスクが原則2の本体）** | `RoomDetailResponse` に `members` / `user_id` / `joined_at` を定義しない。返すのは件数の `answered_count` と自分の分だけの `my_answered` / `is_organizer` |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | — |
| 4 | 通知に個人名を含めない | 該当しない | — |

補足:

- `members` テーブルは `joined_count` の**件数集計と本人の参加判定にのみ**使う。行の中身をレスポンスへ載せない
- 参加者が3名未満でも `answered_count` は抑制せずそのまま返す。`docs/api.md` §7 の3名未満ルールは `group_summary` の**詳細値**にかかる規定で、件数のみの `answered_count` は対象外
- 「誰が未回答か」を返す要望が来ても実装しない（`docs/tasks.md` B-103 の注意書き）

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件（`answered_count` `my_answered` `phase` を返す／レスポンスに `members[]` が**含まれない**）を満たす
- [ ] `testspec-B-103.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] `alembic/versions/` と `app/models/` に変更が無い（migration ゼロ）
- [ ] 既存の B-102 のテスト（24件）が引き続き通る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| DBスキーマ | **一切変更しない。migration ゼロ** | 必要な列の持ち主が他タスク（`members.constraint` は B-201、`rooms.selected_plan_id` は B-203）。B-102 のマイグレーションとの衝突も避けられる |
| `answered_count` / `my_answered` | 固定 `0` / `false`。判定を小関数1つに閉じ込め B-201 が差し替える | 列が無い以上、本物の値は出せない。差し替え点を1箇所に集約して引き継ぎコストを下げる |
| `selected_plan_id` | 固定 `null`。B-203 が差し替える | 同上。B-203 の完了条件が「確定後 `GET /rooms/{id}` の `selected_plan_id` が埋まる」と名指ししている |
| `plans_ready` | `phase` が `planning` 以降なら `true` | `plans` テーブルが B-202 まで存在しない。定数 `false` より正確で、B-202 で実データに差し替えられる |
| `area_name` の変換場所 | **バックエンドで変換**。`app/core/areas.py` に3件の表を置く | `docs/api.md` 4-2 が `area_name` を要求し、F-102 の `RoomSummary` も `area_name` を前提にしている。B-102 devspec の「日本語名変換はフロント定数」と食い違うが api.md を正とする |
| 未知のエリアコード | コードをそのまま返す（500 にしない） | デモ中にエリアが増えても画面が壊れない |
| `title` が `null` のとき | `"{area_name}の旅"` にフォールバック | `docs/api.md` 4-2 の `title` は `string`（nullable でない）。B-102 は `null` 可で保存する |
| 非参加者のアクセス | **404**（403 を使わない） | 403 だとルームの存在が分かる。`docs/api.md` の 403 は `NOT_ORGANIZER` のみで、この用途のコードが無い |
| `expires_at` 切れ | 本タスクでは判定しない | 期限は「参加できるか」の話。締める判定は B-104 に置く |
| エラー body の形 | **既存実装に合わせて `{"detail": "<日本語>"}`** | B-102 がマージ済みでこの形。B-103 だけ別形式にするとAPI内に2形式が混在し、フロントがパーサを2本持つことになる |
| Schema 名 | `RoomDetailResponse`（`RoomResponse` を流用しない） | 公開項目が異なる。使い回すと片方の変更が他方に漏れる |
| ルーター登録 | `app/main.py` は変更しない | 既に `prefix="/api/rooms"` で登録済み。既存 `routes/rooms.py` に GET を足すだけ |
| テストのログインユーザー | 既存 `logged_in` fixture は変更せず、任意IDでログインする fixture を**追加**する | `logged_in` は `"u_demo1"` 固定で、非参加者の404を検証できない。共有 fixture の書き換えは B-102 のテストを壊す |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `members.constraint` 列の追加と `answered_count` の実データ化 | **B-201** | B-201 着手時（migration の `down_revision` は `b102_room_create`） |
| `rooms.selected_plan_id` 列の追加 | **B-203** | B-203 着手時 |
| エラー body を `docs/api.md` §6 の `{code, message, detail}` に統一するか | **チーム全体**（API横断） | 段2 着手まで。B-102 / B-103 の両方に影響する |
| ルーム一覧 `GET /rooms` の扱い（F-102 が叩いているが api.md の17本に無い） | 人間 | F-102 の本結線まで |
| 日時のタイムゾーン方針（現状は naive なローカル時刻） | B-301 の仮想時計と合わせて決める | 段3 着手時（B-102 から継続） |

## 10. F-202 への影響（依存タスクへの注意）

`answered_count` が固定 `0` のあいだ、**F-202「回答待ち画面」の完了条件「ポーリングで件数が更新される」は満たせない。** F-202 の実結線は B-201 の完了後になる。F-202 を先行実装する場合は、件数表示のUIまでを作り、値の検証は B-201 後に行うこと。
