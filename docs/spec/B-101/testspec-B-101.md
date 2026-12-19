---
task_id: B-101
test_files:
  - backend/tests/test_auth.py
  - backend/tests/conftest.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# testspec-B-101 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

> **テストDBへのシードについて。** conftest の `session_factory` は in-memory DB に `Base.metadata.create_all` を
> 行う。この直後に `auth_service` の `seed_users(db)` を呼び、デモ3人を insert する。これにより
> `POST /auth/login` や `get_current_user_id` の「users 存在検証」がテストでも本番と同じ条件で動く。
> （B-102 のテストは rooms / members の件数を検証するだけで users の件数は見ないため影響しない。）
>
> 本テストは **スタブの差し替え（dependency_overrides）を使わず、実認証フローを叩く。**
> `logged_in` フィクスチャは使わない。

conftest には次を追加する。

- `session_factory` が in-memory DB を作成した直後にデモ3人をシードする（`seed_users` を呼ぶ）
- `TestClient(app)` の `with` コンテキスト内で起動時シード（startup イベント）が動くことを前提としない。テストは上のシードに依存する

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | in-memory DB にシード済み | `POST /api/auth/login` を `{"user_id":"u_tanaka"}` で叩く | HTTP 200。body の `user_id` が `"u_tanaka"`、`display_name` が `"田中さん"`。レスポンスに `session_id` クッキー（値 `"u_tanaka"`）が設定される |
| T-02 | 正常 | T-01 でログイン済み | `GET /api/auth/session` を叩く（クッキー自動送信） | HTTP 200。body が `{ "authenticated": true, "user_id": "u_tanaka", "display_name": "田中さん", "has_profile": false }` |
| T-03 | 正常 | T-01 でログイン済み | スタブ差し替えなしで `POST /api/rooms`（有効なペイロード）を叩く | HTTP 201（実 `get_current_user_id` がクッキー値 `"u_tanaka"` を users 検証して通す）。`members` の `user_id` が `"u_tanaka"` |
| T-04 | 正常 | T-01 でログイン済み | `POST /api/auth/logout` を叩く | HTTP 200。body が `{ "ok": true }`。レスポンスで `session_id` クッキーが削除される |
| T-05 | 正常 | T-04 でログアウト済み | `GET /api/auth/session` を叩く | HTTP 200。body の `authenticated` が `false`、`user_id` と `display_name` が `null` |
| T-06 | 異常 | シード済み | `POST /api/auth/login` をシードに無い `{"user_id":"u_unknown"}` で叩く | HTTP 404。body の `detail` が空でない。`session_id` クッキーは設定されない |
| T-07 | 正常 | 未ログイン（クッキーなし） | `GET /api/auth/session` を叩く | HTTP 200。`authenticated` が `false`、`user_id` が `null`（401 にならない） |
| T-08 | 異常 | シード済み | `session_id` クッキーをシードに無い値（例 `"u_ghost"`）で `POST /api/rooms` を叩く | HTTP 401。body の `detail` が空でない |
| T-09 | 境界値 | シード済み | 直接 DB セッションで `users` を検索し、表示名を確認する | `users` の件数がちょうど3、`("u_tanaka","田中さん")` `("u_suzuki","鈴木さん")` `("u_sato","佐藤さん")` の組が全て存在する |
| T-10 | 異常 | シード済み | `POST /api/auth/login` を `{"user_id":""}` と `{}`（user_id 欠落）でそれぞれ叩く | どちらも HTTP 422。`session_id` クッキーが設定されない |

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-02 | 正常 | ログイン済み | `GET /api/auth/session` のレスポンスを確認する | レスポンスに `display_name` は含まれるが、制約・体調・プロフィールを示すキー（`constraint` `profile` `has_profile` を `true` にする値）は含まれない |

## テスト対象外（このタスクでは確認しない）

- ルーム作成・参加・招待のレスポンス形状 / 匿名性（B-102 / B-103 / B-104 の担当）
- 制約の回答・集計（B-201 の担当）
- `has_profile` の真値（プロフィール未実装のため常に false を検証するのみ）
- ログアウト後の `get_current_user_id` が 401 になること（各認証必須エンドポイントの責務）