---
task_id: B-201
title: B-201 匿名制約 `PUT /rooms/{id}/members/me/constraint`
layer: backend
stage: 2
depends_on: [B-104]
target_files:
  - backend/alembic/versions/b201_constraint_and_profile.py
  - backend/app/models/member.py
  - backend/app/models/user.py
  - backend/app/models/__init__.py
  - backend/app/schemas/room.py
  - backend/app/services/room_service.py
  - backend/app/api/routes/rooms.py
  - backend/tests/conftest.py
  - backend/tests/test_constraint.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# devspec-B-201 — 匿名制約 PUT /rooms/{id}/members/me/constraint

## 1. 目的（なぜ作るか）

参加者が**匿名で**自分の身体的な制約（歩行上限・階段・トイレ・聴覚・休憩間隔・人体図タップ）を回答し、サーバがそれを **`min`/`all`/`any` で集団条件に畳み込める状態**にする。課題の核心は「階段はきつい」「トイレが近い」を言い出せないことにあるため、**端末を覗かれても漏れないよう送信内容を一切エコーバックしない**（匿名性の原則3）。このタスクで `GET /rooms/{id}` の `answered_count` / `my_answered` が実数・実判定になり、B-202（`GET /plans`）が使う集団条件の畳み込みヘルパーを提供する。

## 2. スコープ

### やること
- `PUT /api/rooms/{room_id}/members/me/constraint` を実装する（認証必須）
- `Member` に `constraint`（JSON）列を追加し、migration を追加する
- **`User` にプロフィール列を追加**し、`use_my_profile: true` / `save_to_profile: true` を完全実装する
- `docs/api.md` 4-6 の Request 全フィールド（`use_my_profile` `source` `tapped_parts` `answers` `save_to_profile`）を受け付ける Schema を追加する
- `docs/api.md` 4-6 の Response（`accepted` `answered_count` `message`）を返す。**エコーバックしない**
- `room_service.py` のプレースホルダ `_count_answered` / `_has_answered` を実数・実判定へ置換する
- 集団条件の畳み込みヘルパー `fold_group_constraint` を `room_service.py` に追加する（B-202 が再利用。3名未満は `based_on` のみ）
- シードユーザー（`u_tanaka` `u_suzuki` `u_sato` 等）の `User` 行にも既定プロフィールが入るよう、テスト・シードの都合で `User` 列の既定値を定める

### やらないこと
- `GET /rooms/{id}/plans`（**B-202 の担当**）。ただし集団条件の畳み込みロジック `fold_group_constraint` は本タスクで用意し、B-202 が `group_summary` に流用する
- `POST /rooms/{id}/confirm`（**B-203 / 4-8 の担当**）。本タスクは `phase` に依らず回答を受理する
- `POST /rooms/{id}/selection`（B-203）
- `POST /rooms/{id}/join` と `GET /invites/{token}`（**B-104 の担当**。未実装）。本タスクのテストは `member` 行を `db_session` で直接用意する
- `GET /live` や `/_mock/*`（段3）
- `/me/profile` の独立エンドポイント（api.md §1 で実装しないと決定。プロフィールは本PUTの中で読み書きするだけ）
- `User.trip_count` の増加（**B-403 / reviews の担当**）。本タスクは列の追加のみで、更新はしない
- エラー body を `docs/api.md` §6 の `{code, message, detail}` 形式へ統一すること（**API全体の横断課題**。本タスクは既存実装に合わせ `detail` のみ返す）
- `Idempotency-Key` の扱い（api.md では `4-1` `5-4` のみ推奨。本エンドポイントは対象外）

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `PUT /api/rooms/{room_id}/members/me/constraint` |
| 認証 | **必要**。既存の `get_current_user_id`（`backend/app/api/deps.py`）を `Depends` で使う |
| リクエスト | `ConstraintRequest`（下表）。`room_id` はパスパラメータ |
| 成功レスポンス | `200` `ConstraintResponse`（`accepted` `answered_count` `message`） |
| エラー | 未認証 `401` / ルーム不存在・非参加 `404` / 入力範囲外 `422` |

**Request（`docs/api.md` 4-6 が唯一の正）**

| フィールド | 型 | 必須 | 既定 | 説明 |
|---|---|---|---|---|
| `use_my_profile` | `bool` | — | `false` | `true` なら `answers` と `tapped_parts` は不要。プロフィールから読み込む |
| `source` | `ConstraintSource` | — | `tap` | `tap` `steps` `both` `learned`。**source別の禁則なし**。保存時に記録するだけ |
| `tapped_parts` | `BodyPart[]` | — | `[]` | 人体図タップ。**`answers.tapped_parts` より優先する**（人体図UIは常にここに送る） |
| `answers` | `Constraint \| null` | — | `null` | 部分指定可。各フィールドは既定値を持つ。省略/`null` なら要素すべて既定値として扱う |
| `save_to_profile` | `bool` | — | `true` | 入力があったときのみ有効。プロフィール列を保存する |

**Response（`docs/api.md` 4-6 が唯一の正。エコーバックしない）**

| フィールド | 型 | 説明 |
|---|---|---|
| `accepted` | `bool` | 常に `true`（受理したとき） |
| `answered_count` | `int` | 全メンバーのうち `constraint` が非nullの人数 |
| `message` | `string` | 「回答をお預かりしました。内容は誰にも表示されません。」 |

> `docs/api.md` 4-6 が唯一の正。食い違ったら api.md を正として人間に確認する。
> **`constraint` `tapped_parts` `answers` など個人の回答値を Response に含めない。** 端末を覗かれても漏れないようにする（原則3）。

**ルーターの登録は不要。** `app/main.py` は既に `app.include_router(rooms.router, prefix="/api/rooms")` 済み。既存の `app/api/routes/rooms.py` に `@router.put("/{room_id}/members/me/constraint")` を足す。

## 4. データモデル / 型

**DBマイグレーションを1本追加する（`b201_constraint_and_profile`）。** `down_revision` は末尾の `10862dd039a4`（users テーブル作成）。

```python
# app/models/member.py（追加）
class Member(Base):
    __tablename__ = "members"
    # 既存: id, user_id, room_id, is_organizer, joined_at
    constraint: Mapped[dict | None] = mapped_column(JSON, nullable=True)   # 未回答は None
    # ★ name を持たない。匿名性をデータ構造で担保

# app/models/user.py（追加。プロフィールは同テーブルに平坦に持つ）
class User(Base):
    __tablename__ = "users"
    # 既存: id, user_id, display_name
    walk_limit_min:    Mapped[int]  = mapped_column(Integer, default=30,  server_default="30")
    stairs_ok:         Mapped[bool] = mapped_column(Boolean, default=True, server_default=sa.true())
    toilet_frequent:   Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa.false())
    hearing_support:   Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa.false())
    break_every_min:   Mapped[int]  = mapped_column(Integer, default=90,  server_default="90")
    tapped_parts:      Mapped[list] = mapped_column(JSON, default=list,   server_default="[]")
    source:            Mapped[str]  = mapped_column(String, default="tap", server_default="tap")
    trip_count:        Mapped[int]  = mapped_column(Integer, default=0,   server_default="0")
    profile_updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
```

**Alembic マイグレーション（`sa.true()` `sa.false()` を使い、既存シード行にも既定値を入れる）。**

```python
"""add members.constraint and user profile columns
Revision ID: b201_constraint_and_profile
Revises: 10862dd039a4
"""
def upgrade():
    op.add_column("members", sa.Column("constraint", sa.JSON(), nullable=True))
    op.add_column("users", sa.Column("walk_limit_min", sa.Integer(), nullable=False, server_default="30"))
    op.add_column("users", sa.Column("stairs_ok", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("users", sa.Column("toilet_frequent", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("users", sa.Column("hearing_support", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("users", sa.Column("break_every_min", sa.Integer(), nullable=False, server_default="90"))
    op.add_column("users", sa.Column("tapped_parts", sa.JSON(), nullable=False, server_default="[]"))
    op.add_column("users", sa.Column("source", sa.String(), nullable=False, server_default="tap"))
    op.add_column("users", sa.Column("trip_count", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("users", sa.Column("profile_updated_at", sa.DateTime(), nullable=True))

def downgrade():
    for col in ("profile_updated_at","trip_count","source","tapped_parts","break_every_min",
                "hearing_support","toilet_frequent","stairs_ok","walk_limit_min"):
        op.drop_column("users", col)
    op.drop_column("members", "constraint")
```

**Schema（`app/schemas/room.py` に追記。既存の `RoomCreate` / `RoomResponse` / `RoomDetailResponse` は変更しない）**

```python
BodyPart = Literal["knee","lower_back","hip","foot","shoulder","eye","ear","heart"]
ConstraintSource = Literal["tap","steps","both","learned"]

class ConstraintAnswer(BaseModel):
    """docs/api.md の Constraint。部分指定可（Unset 既定値で補完）。"""
    walk_limit_min: int = Field(default=30, ge=5, le=120)
    stairs_ok: bool = True
    toilet_frequent: bool = False
    hearing_support: bool = False
    break_every_min: int = Field(default=90, ge=30, le=180)
    tapped_parts: list[BodyPart] = []

class ConstraintRequest(BaseModel):
    use_my_profile: bool = False
    source: ConstraintSource = "tap"
    tapped_parts: list[BodyPart] = []
    answers: ConstraintAnswer | None = None
    save_to_profile: bool = True

class ConstraintResponse(BaseModel):
    accepted: bool
    answered_count: int
    message: str
```

- **`ConstraintAnswer` にはフィールド既定値を持たせる。** `answers` を部分指定したとき、Pydantic が既定値で補完し、常に「完全な Constraint JSON」として `Member.constraint` に保存できる。
- `ConstraintResponse` に `constraint` / `tapped_parts` / `answers` / `source` / `use_my_profile` / `save_to_profile` を**定義しない**（持たなければ漏れない。原則3）。

## 5. 処理の流れ

1. `get_current_user_id(request)` で現在ユーザーIDを解決する（クッキー無し・空なら 401）
2. Controller は `Depends(get_db)` のセッションを `room_service.save_constraint(db, room_id, user_id, data)` に渡す
3. Service が `rooms` を `room_id` で1件取得する。無ければ `None` を返す
4. Service が `members` を `(room_id, user_id)` で1件取得する。無ければ**非参加者**として `None` を返す
5. Service が `users` を `user_id` で1件取得する（プロフィール読み書き用）
6. **制約を決定する**
   - `use_my_profile == True` → `users` のプロフィール列から `ConstraintAnswer` を組み立てる（`tapped_parts` は `users.tapped_parts`）。**profile は読み込むだけで上書きしない**
   - それ以外 → `answers`（`None` なら全て既定値の `ConstraintAnswer`）を土台にし、**リクエストの `tapped_parts` を優先して上書き**する
7. `member.constraint` に、完成した Constraint の dict を JSON として保存する（`db` に対して割当て）
8. `save_to_profile == True` **かつ** `use_my_profile == False`（＝新しい入力があった）のとき、`users` プロフィール列を保存値で更新し、`source` と `profile_updated_at = now` も更新する。**実装時は `profile_used = data.use_my_profile` を先頭で変数に取り、手順8のガードに使う**（読み込んだ値を誤って上書き保存しない縛りをコードでも担保する）
9. `db.commit()`。失敗したら `db.rollback()` して例外を伝える
10. 全メンバーのうち `constraint` が非nullの行数を数えて `answered_count` とする
11. `ConstraintResponse(accepted=True, answered_count=…, message="回答をお預かりしました。内容は誰にも表示されません。")` を返す

**集団条件の畳み込みヘルパー（`room_service.py` に追加。B-202 の `group_summary` が再利用）**

```python
CONSTRAINT_MESSAGE = "回答をお預かりしました。内容は誰にも表示されません。"

def fold_group_constraint(members: list[Member]) -> dict:
    """制約を min/all/any で畳み込む。3名未満は based_on のみ（個人が推測できるため）。

    畳み込み対象は**全メンバー**。未回答者は api.md 4-8 どおり既定値で扱う
    （`ConstraintAnswer()` の既定値で補完する。制約なし＝歩幅のばらつきに応じた既定値）。
    """
    total = len(members)
    if total < 3:
        return {"based_on": f"参加者{total}名の回答"}
    constraints = [
        m.constraint if m.constraint else ConstraintAnswer().model_dump()
        for m in members
    ]
    return {
        "max_walk_min":    min(c["walk_limit_min"] for c in constraints),
        "stairs_ok":       all(c["stairs_ok"] for c in constraints),
        "break_every_min": min(c["break_every_min"] for c in constraints),
        "toilet_priority": any(c["toilet_frequent"] for c in constraints),
        "based_on":        f"参加者{total}名の回答",
    }
```

- この関数が返すのは**集団条件**であり、個人の値ではないため匿名性は保たれる。
- **参加者が3名未満では詳細値（`max_walk_min` 等）を返さず `based_on` のみ返す**（AGENTS.md §2 / api.md GroupSummary）。匿名性の閾値は**回答済み数ではなく総参加人数**で判定する（人数が少ないと個人が推測できるため）。
- 本タスクのAPIレスポンスには**含めない**（api.md 4-6 は `accepted`/`answered_count`/`message` のみ）。テストで直接検証する。

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 認証なし（`get_current_user_id` が 401 を投げる） | 401 | もう一度リンクを開いてください |
| ルーム不存在 | Controller で 404 | このご招待は期限が過ぎています |
| 自分がメンバーでない（非参加） | Controller で 404 | このご招待は期限が過ぎています |
| 入力範囲外（`walk_limit_min=200` など） | Pydantic が 422 | 入力内容をご確認ください |

- **`save_constraint` はルーム不存在・非参加を区別せず `None` を返す**（どちらも 404）。詳細を返すとルームの存在を漏らすため。
- role 判定は不要（認証済みの参加者なら誰でも回答できる。幹事限定ではない）。
- `source` の値の違いによる分岐は**しない**（全て同じ経路で保存する）。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当する | **どのAPIからも個人の制約を返さない。** 本タスクは `ConstraintResponse` に `constraint`/`tapped_parts`/`answers` を含めない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当する | `answered_count` は件数のみ。本タスクは `GET /rooms/{id}` を返さないが、`_count_answered`/`_has_answered` を実数に置換する（件数・自分のみ） |
| 3 | `PUT /constraint` はエコーバックしない | **該当する（核心）** | `ConstraintResponse` は受信内容を含まない。ログにも個人の体調回答を残さない |
| 4 | 通知に個人名を含めない | しない | 本タスクは通知を生成しない（B-302 の担当） |

補足：`Member` に `name` フィールドを**定義しない**（AGENTS.md §2）。データ構造で匿名性を担保する。

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件（「3人が回答すると `group_constraint` が正しく算出される」）を満たす
- [ ] `testspec-B-201.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない（特に原則3：エコーバックしない）
- [ ] エラー時に日本語の平易なメッセージが返る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| `use_my_profile` / `save_to_profile` | B-201 で **User プロフィール列を追加して完全実装**する | api.md 4-6 の必須仕様。`use_my_profile:true` が2回目以降の体験の核 |
| `use_my_profile=true` 時の profile 上書き | **読み込むだけで上書きしない** | `save_to_profile` は「入力があったとき」のみ有効。誤上書きを防ぐ |
| `save_to_profile` の有効条件 | `save_to_profile and not use_my_profile` | 新規入力時のみ保存。読み込み専用のときは DB 更新しない |
| 空回答（`answers` 未指定・`tapped_parts` 空） | **既定値で受理**する | B-202 の「制約なし = 既定値」と整合。実装がシンプル |
| `tapped_parts` の重複（トップレベル vs `answers.tapped_parts`） | **トップレベルの `tapped_parts` を優先** | 人体図UI（F-003）は常にトップレベルに送る |
| `source` の値 | 全値受け入れ。保存時に記録 | 歩数連携は本タスク外。分岐しない |
| `_count_answered` / `_has_answered` | 実数・実判定へ置換 | B-103で固定 `0`/`false` だったのを実装する |
| `fold_group_constraint` | 本タスクで用意し、B-202 が流用 | B-201の完了条件「集団条件の算出」を満たす・B-202 の段階的緩和が壊れないよう先に固める |
| 畳み込み対象 | **全メンバー**。未回答者は既定値 `ConstraintAnswer()` で補完する | api.md 4-8「未回答者は制約なし（既定値）として扱う」と 4-6 の内部 fold `for m in members` に一致させる（review-201 #1 反映） |
| `based_on` の人数 | **総参加人数**で出す | api.md の「参加者4名の回答」＝総数と解釈。回答数と混同しない（review-201 #5 反映） |
| 3名未満の集団条件 | 参加者が**3名未満**なら `based_on` のみ返す | 人数が少ないと個人が推測できるため（AGENTS.md §2）。閾値は総参加人数で判定（review-201 #1 反映） |
| `use_my_profile` の上書き防止 | `profile_used = data.use_my_profile` を先頭で変数化し、保存ガードに使う | 読み込んだ値を誤って上書き保存しない縛りをコードでも担保（review-201 #2 反映） |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| エラー body の `{code,message,detail}` 形式への統一 | API横断タスク | 段5 仕上げ |
| シードユーザーのプロフィール初期値 | B-101 シード実装と整合（既定値を既定値で持たせれば良い） | B-201 実装時に確認 |