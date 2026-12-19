---
task_id: B-002
title: DB 初期化
layer: backend
stage: 0
depends_on: [B-001]
target_files:
  - backend/app/db/session.py
  - backend/app/models/user.py
  - backend/app/api/routes/health.py
  - backend/alembic/versions/
test_command: cd backend && pytest -q
---

# devspec-B-002 — DB 初期化

## 1. 目的（なぜ作るか）

デモを通しで流すためには、まず DB が確実にテーブルを作り、リクエストごとに write と read が競合せず動く基盤が要る。特に当日モードはフロントがポーリングで何度も `GET /live` を叩くため、SQLite の `database is locked` を防ぐ **WAL モードの有効化** が必須。本タスクで「テーブルが作られて 1 件 insert/select できる」状態を作り、後続タスク（B-101 以降）が迷わずモデルを追加できる土台とする。

## 2. スコープ

### やること
- `app/db/session.py` の SQLite 接続で `PRAGMA journal_mode=WAL` を有効化する
- `app/models/user.py` に `User` モデル（列: `id` / `user_id` / `display_name`）を追加する
- `app/models/__init__.py` を作り、`User` を import して `Base.metadata` に登録する
- Alembic の初期 migration を新規作成し、`alembic upgrade head` を適用して `users` テーブルを実際に作る
- 以降のタスク用に、"このマイグレーション生成コマンド" を手順として devspec に記録する

### やらないこと
- 固定デモユーザー 3 人（`u_tanaka` / `u_suzuki` / `u_sato`）の**シード投入**（これは B-101 の担当）
- 認証（login / session / logout）の実装（B-101）
- ルーム・制約・プランなど他のテーブルのモデル定義
- 実時間・外部 API への依存

## 3. インターフェース

本タスクは公開 API を新規追加しない。既存 `/api/health` の振る舞い（`status: ok`, `database: ok`）は維持する。DB 接続は従来どおり `get_db` 依存関数（`app/api/deps.py`）が返す。エラー時のメッセージは日本語の平易な文言にする。

## 4. データモデル / 型

```python
# backend/app/models/user.py
class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    display_name: Mapped[str] = mapped_column(String(128))
```

- `user_id` は API 上の公開識別子（`u_tanaka` など）で、一意制約を付ける
- `display_name` は画面表示用の名前（匿名性の原則には抵触しない。User はログイン時の本人情報であり、他メンバーへ公開しない Room メンバー名とは別物）

## 5. 処理の流れ

1. `app/db/session.py` で engine 生成後、SQLite の場合に `PRAGMA journal_mode=WAL` を実行する
2. `app/models/user.py` に `User` モデルを定義し、`app/models/__init__.py` から import して登録する
3. Alembic で `alembic revision --autogenerate -m "create users table"` を実行し、`alembic/versions/` に初期 migration を生成する
4. `alembic upgrade head` を実行して `users` テーブルを作成する
5. DB は実ファイル `app.db`（`DATABASE_URL`）に対して適用する

### 従うべき手順（マイグレーションの作り直し方・今後モデルを足すとき）

```bash
# backend/ にて
alembic revision --autogenerate -m "<説明>"   # 新モデル分の差分を生成
alembic upgrade head                            # テーブルへ適用
```

モデルを `app/models/__init__.py` へ import してから `--autogenerate` を実行すること（`Base.metadata` に載っていないと差分が出ない）。

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 認証なし | 401（本タスクでは対象 API なし） | もう一度リンクを開いてください |
| 存在しない ID | 404（本タスクでは対象 API なし） | 見つかりませんでした |

本タスクは公開 API を追加しないため、異常系の API 表は実質空。既存 `/api/health` の挙動は変えない。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | 制約を扱わない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | ルームを扱わない |
| 3 | `PUT /constraint` はエコーバックしない | しない | 制約を扱わない |
| 4 | 通知に個人名を含めない | しない | 通知を扱わない |

`User.display_name` は本人へのログイン結果表示のための項目であり、他メンバーへ公開する `Member.name` ではないため匿名性原則に反しない。

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件「テーブルが作成され、1件 insert/select できる」を満たす
- [ ] `testspec-B-002.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 検証に使うテーブル | `User` モデルを作成して兼ねる | B-101 で必ず必要になるため二重手間を避ける |
| User の列 | `id` / `user_id`(unique) / `display_name` | B-101 の login レスポンスと過不足なく対応 |
| テーブル作成方式 | Alembic migration を新規作成して適用 | BACKEND_RULES「モデル追加時は migration を追加」に準拠 |
| WAL 有効化の場所 | `engine` 生成時に `PRAGMA journal_mode=WAL` を実行 | 共通接続に適用され全リクエストに効く |
| シード投入 | B-101 で実施（B-002 ではしない） | tasks.md の B-101 責務と切り分け |
| テスト DB | 実 DB（`app.db`）に対して migration 適用と insert/select を検証 | チーム決定。migration は冪等で、検証データはテスト後に後片付け |
| migration チェーン | users の initial migration は `down_revision = "b102_room_create"` で B-102 のチェーンに連ねる | develop に B-102（rooms/members）が統合済みのため。`upgrade head` すると users/rooms/members の3テーブルになる。余計なテーブル混入の有無は testspec T-06 で「テーブル名の集合が `{users, rooms, members}` と一致する」ことで検証する |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| なし | — | — |