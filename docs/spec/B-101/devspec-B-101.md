---
task_id: B-101
title: 認証（login / session / logout）
layer: backend
stage: 1
depends_on: [B-002]
target_files:
  - backend/app/models/user.py
  - backend/app/models/__init__.py
  - backend/app/schemas/auth.py
  - backend/app/services/auth_service.py
  - backend/app/api/routes/auth.py
  - backend/app/api/deps.py
  - backend/app/main.py
  - backend/alembic/versions/
test_command: cd backend && .venv/bin/python -m pytest -q
---

# devspec-B-101 — 認証（login / session / logout）

## 1. 目的（なぜ作るか）

シニア層グループ旅行のデモフロー（ログイン → ルーム作成 → 参加 → 回答 → プラン）の**入り口**。デモ審査員が自分の端末で匿名で制約を答えるための第一歩であり、「本人のトークンでしか自分を見られない」を担保する認証基盤。`POST /auth/login` `GET /auth/session` `POST /auth/logout` を実装し、リロードしてもセッションが保たれるようにする（`GET /auth/session` がないと毎回ログイン画面に戻る）。

**B-102 が認証の受け口 `get_current_user_id(request) -> str` をスタブとして定義済み。** B-101 はこの関数の**内部だけ**を「users テーブルでの存在検証」に差し替える。戻り値の型 `str` と**呼び出し側契約 `Depends(get_current_user_id) -> str` は変えない**。users テーブルを参照するため `db: Session = Depends(get_db)` の依存引数を追加する（default値付きのため呼び出し側には影響しない）。

## 2. スコープ

### やること
- `users` テーブルを作成し、デモ3人（`u_tanaka` / `u_suzuki` / `u_sato`）を起動時シードする
- `POST /api/auth/login`：シード済み user_id を検証して `session_id` クッキー（値 = user_id）を発行し、`{user_id, display_name}` を返す
- `GET /api/auth/session`：クッキーの有効性から `{authenticated, user_id, display_name, has_profile}` を返す
- `POST /api/auth/logout`：クッキーを破棄し `{ok: true}` を返す
- `backend/app/api/deps.py` の `get_current_user_id` の内部を、クッキー値が users テーブルに存在するかを検証する実装に差し替える
- `app/main.py` に auth ルーターを登録する
- Alembic migration を追加する
- `app/models/__init__.py` に `user` を追加する（`Base.metadata` へ登録されるようにする）

### やらないこと
- 外部アカウント連携・パスワード検証・OAuth・2要素認証（モック認証で十分。AGENTS.md §7 スコープ外）
- 退会・パスワード再設定（スコープ外）
- `members.user_id` への users 外部キーの追加（B-102 完結後の別タスク。今回はスキーマを変えない）
- プロフィール（制約の保存）機能・`has_profile` の真値（未実装。常に `false` を返す）
- `GET /me/profile` 等の `/me/*` 独立エンドポイント（api.md 上存在しない。4-6 に統合される）
- セッションの有効期限管理・アクティブセッション数の制御（モック認証ではクッキー値=user_id で十分）

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `POST /api/auth/login` |
| 認証 | 不要 |
| リクエスト | `{ "user_id": "u_tanaka" }` |
| 成功レスポンス | 200 `{ "user_id": "u_tanaka", "display_name": "田中さん" }` ＋ `session_id` クッキー発行 |
| エラー | シード3人に無い user_id `404`（detail「このユーザーが見つかりません」） / 必須欠落・型不一致 `422` |

| 項目 | 内容 |
|---|---|
| メソッド / パス | `GET /api/auth/session` |
| 認証 | 不要（未ログインでも 200 を返す。401 にしない） |
| 成功レスポンス | 200 `{ "authenticated": bool, "user_id": string\|null, "display_name": string\|null, "has_profile": bool }` |
| エラー | なし |

| 項目 | 内容 |
|---|---|
| メソッド / パス | `POST /api/auth/logout` |
| 認証 | 不要（ログイン状態でなくても 200） |
| 成功レスポンス | 200 `{ "ok": true }` ＋ クッキー破棄 |

> `docs/api.md` §2・1-1・1-2・1-3 が唯一の正。食い違ったら api.md を正として人間に確認する。

### 認証の受け口（deps.py の差し替え）

| 項目 | 内容 |
|---|---|
| 依存関数 | `get_current_user_id(request, db: Session = Depends(get_db)) -> str`（戻り値の型と**呼び出し側契約 `Depends(...) -> str` は B-102 のまま不変。`db` 依存引数のみ追加**） |
| 入力 | セッションクッキー `session_id` |
| 正常 | クッキー値が users テーブルに存在する → その user_id を返す |
| 異常 | クッキー無し / 空 / users に存在しない値 → `HTTPException(401)`（detail「もう一度リンクを開いてください」） |
| 戻り値 | ユーザーIDの `str` |

### セッションクッキーの属性

| 属性 | 値 | 理由 |
|---|---|---|
| 名前 | `session_id` | B-102 スタブと揃える |
| 値 | ユーザーID（例 `u_tanaka`） | 決定済み。B-102 の「値=ユーザーID」契約を維持 |
| `HttpOnly` | `True` | JS から読めないようにする |
| `SameSite` | `lax` | 開発のCSRF対策として最小限 |
| `Secure` | `False` | 開発は http://localhost:8000 のため。https トンネル運用時は有効化を検討 |
| `Path` | `/` | 全APIで送信されるようにする |
| Max-Age | 設定しない（ブラウザセッション） | 今回は有効期限管理を行わない |

## 4. データモデル / 型

```
# users テーブル（新規）
id:       int PK autoincrement
user_id:  str UNIQUE nullable=False（"u_tanaka" 等）
display_name: str nullable=False（"田中さん" 等）
created_at: datetime nullable=False
```

- シード: `u_tanaka`→「田中さん」 `u_suzuki`→「鈴木さん」 `u_sato`→「佐藤さん」
- シードは起動時（FastAPI startup イベント）に行い、`users` テーブルが空のときだけ 3 人を insert する（再起動で重複しない）
- 外部キーは張らない（`members.user_id` に対する FK は B-102 完了後の別タスク）
- シード済みの display_name は **`docs/api.md` / デザイン・他タスク（F-101）の正式値と一致させる**。F-101 は「田中さん 等」を採用済み

```
# schemas/auth.py
class LoginRequest(BaseModel):
    user_id: str = Field(min_length=1)

class SessionResponse(BaseModel):
    authenticated: bool
    user_id: str | None = None
    display_name: str | None = None
    has_profile: bool = False

class LogoutResponse(BaseModel):
    ok: bool = True
```

## 5. 処理の流れ

1. 起動時（lifespan）に `users` テーブルが空なら、共通ヘルパー `auth_service.seed_users(db)` で 3 人を seed する（冪等・空のときのみ insert）。※ この起動時シードは本番の app.db を対象とし、**テストDB（in-memory）には効かない**。テストは conftest の `session_factory` が `create_all` 直後に同ヘルパーの `seed_users(db)` を呼んで自前でシードする（testspec の注記どおり）
2. `POST /api/auth/login`：`LoginRequest` で検証 → `auth_service.get_user_by_id(db, user_id)` が users を検索（存在検証。seed 済みの3人かで判定）
   - 見つからない → `404`「このユーザーが見つかりません」
   - 見つかる → `session_id = user.user_id` として `Response.set_cookie(...)` で発行し、200 `{user_id, display_name}`
3. `GET /api/auth/session`：クッキー `session_id` の値で users を検索
   - クッキー無し / 空 / 対象ユーザー無し → 200 `{authenticated: false, user_id: null, display_name: null, has_profile: false}`
   - 有効 → 200 `{authenticated: true, user_id: ..., display_name: ..., has_profile: false}`
4. `POST /api/auth/logout`：`Response.delete_cookie("session_id")` で破棄し 200 `{ok: true}`
5. `get_current_user_id`：クッキー値が users に存在しない（無し・空・未知）→ 401。存在する → user_id を返す
6. ルート関数・Service 関数はいずれも `async def` ではなく `def`（同期SQLAlchemy構成。backend/AGENTS.md §3）

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `POST /auth/login` に users に無い user_id | 404 | このユーザーが見つかりません |
| `POST /auth/login` に user_id 欠落・空・型不一致 | 422 | 入力内容を確認してください |
| `get_current_user_id` でクッキー無し / 空 / 未シードの user_id | 401 | もう一度リンクを開いてください |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | 制約データは扱わない。`/auth/*` はものへの導線のみ |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当しない | rooms のレスポンスは B-103 の担当 |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | constraint は B-201 の担当 |
| 4 | 通知に個人名を含めない | 該当しない | 通知は当日モード（B-3xx）の担当 |

※ `session_id` はデモユーザーの識別にのみ使う。個々の制約・体調情報は users テーブルに持たない（プロフィール未実装）。ログにトークンや体調回答を出力しない。

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件（ログイン後にセッションが復元でき、リロードしても保たれる）を満たす
- [ ] `testspec-B-101.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] B-102 の `get_current_user_id` 受け口は**戻り値の型 `str` と呼び出し側契約 `Depends(...) -> str` を変えることなく** `db` 依存引数を追加し、B-102 のテストが壊れない

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| セッション方式 | `session_id` クッキーの値 = ユーザーID。login 時に values 検証し、cookie を発行 | B-102 の「値=ユーザーID」契約を維持し、実装が単純。モック認証で十分 |
| シード方法 | 起動時（startup）にコードで固定3人を insert（空のときのみ） | デモ3人は役割上コードに固定が自然。再起動時の重複を防ぐ |
| `has_profile` | 常に `false` | プロフィール（制約保存）機能が未実装。将来値を持つ余地を予約 |
| 未知 user_id の login | `404`「このユーザーが見つかりません」 | デモ3人固定の意味を保つ |
| 未ログインの session | `200` `{authenticated: false, ...}`（401 にしない） | フロント初期化で必ず叩く設計（api.md 1-2）。エラーにしない |
| クッキー属性 | HttpOnly + SameSite=Lax + Path=/ + Secure=False | 開発用最小限。https トンネル運用時は Secure 有効化を検討 |
| `get_current_user_id` | 内部を「users 存在検証」に差し替え、不正は 401。`db: Session = Depends(get_db)` を追加（戻り値 `str` と呼び出し側契約は不変） | users テーブル参照に必要が、呼び出し側に影響しない。B-102 の契約とテストを維持 |
| `members.user_id` FK | 今回は追加しない | B-102 のスキーマ・テストを変えない。別タスクで対応 |
| `users` の FK でなく `model` / migration | `models/user.py` 追加 + `models/__init__.py` に登録 + alembic 新規 migration（`b102_room_create` の後段） | backend/AGENTS.md §1 と、既存 migration 構成に従う |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `members.user_id` への users FK 追加 | チーム | B-102 完了後 |
| プロフィール（制約保存）と `has_profile` の真値 | B-201 / 4-6 の `save_to_profile` 実装時 | 段2 |
| `session_id` の `Secure=True`（https トンネル運用への切替） | インフラ担当 | B-003 トンネル公開時 |