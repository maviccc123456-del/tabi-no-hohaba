---
task_id: B-002
test_files:
  - backend/tests/test_db_init.py
test_command: cd backend && pytest -q
---

# testspec-B-002 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | DB が初期化されている（migration が適用済み） | テストコードから SQLAlchemy の `inspect(engine)` を実行する | `inspect(engine).has_table("users")` の戻り値が `True` である |
| T-02 | 正常 | 既存の `get_db` 依存関数を通してセッションが取得できる | User テーブルへ 1 件（`user_id`=`u_tanaka`, `display_name`=任意）を `add` して `commit` する | `commit` 後に同じセッションで `select(User)` で取得すると、投入した 1 件が返り、その `user_id` が `"u_tanaka"` である |
| T-03 | 正常 | SQLite 接続が確立されている | エンジンへ `PRAGMA journal_mode` を問い合わせる | 返り値が `"wal"` である |
| T-04 | 正常 | `/api/health` が既存どおり動く | テスト用クライアントで `GET /api/health` を叩く | HTTP 200 が返り、JSON が `{"status": "ok", "database": "ok"}` である |
| T-05 | 異常 | `user_id` が一意制約を持つことを確認したい | 同じ `user_id` で 2 件目を `add` して `commit` する | `IntegrityError` が送出される（一意制約が効いている） |
| T-06 | 境界値 | DB が head まで適用済みである（B-102 が rooms/members を、B-002 が users を作るチェーン） | `inspect(engine).get_table_names()` を実行し、順序に依存しないよう集合へ変換する | `set(その結果)` が `{"users", "rooms", "members"}` と一致する（Alembicの内部管理テーブル`alembic_version`は常に存在するため除外） |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**

## 匿名性の検証（該当する場合は必須）

本タスクは制約・ルーム・通知等の匿名性対象データを扱わないため、匿名性の検証項目は不要。

## テスト対象外（このタスクでは確認しない）

- 固定デモユーザー 3 人のシード投入結果（B-101 の担当）
- 認証・ルーム・プラン等の API 挙動（B-101 以降）
- 当日モードの `_mock/*` や `live` の動作（段3）