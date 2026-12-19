---
task_id: B-201
test_files:
  - backend/tests/test_constraint.py
  - backend/tests/conftest.py
  - backend/tests/test_rooms.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# testspec-B-201 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## 前提（テストの土台）

既存の `backend/tests/conftest.py` の fixture をそのまま使う。

- `client` … `TestClient`。`get_db` はインメモリ DB に差し替え済み
- `db_session` … 同じインメモリ DB への直接セッション（行の検証・追加に使う）
- `login_as` … 任意のユーザーIDでログイン状態を作る fixture（B-103 で追加済み）
- `logged_in` … `get_current_user_id` を `"u_demo1"` に差し替える

**B-104（join）は未実装。** したがってテストでは、`POST /api/rooms`（B-102）でルームを作ったあと、
`db_session` で `members` 行（and `users` 行）を直接追加・編集して参加者を作る。
`User` のプロフィール初期値は migration の `server_default` 相当（**＝モデル定義上の `default` / `server_default`**。conftest は `create_all` でモデルを反映するため、ORM挿入時に SQLAlchemy 列の `default=` が効く）を持つ前提で検証する。

testspec は **モデル（`Base.metadata.create_all`）反映後のスキーマ**に依存する。conftest のインメモリDBはモデル定義（`Member.constraint` / `User` プロフィール列を含む）を `create_all` で自動反映し、Alembic の migration 自体は走らない。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `login_as("u_demo1")` で `POST /api/rooms` でルームを作成し、作成レスポンスの `room_id` を取得。起動後のシードもしくは `db_session` で `user_id="u_demo1"` の参加者が `room_id` のメンバーとして存在する | `PUT /api/rooms/{room_id}/members/me/constraint` を `{"answers":{"walk_limit_min":15,"stairs_ok":false}}` で叩く | HTTP 200。body の `accepted` が `true`、`answered_count` が 1、`message` が空でない文字列。`db_session` で確認すると該当 `Member.constraint` が `{"walk_limit_min":15,"stairs_ok":false,"toilet_frequent":false,"hearing_support":false,"break_every_min":90,"tapped_parts":[]}` に等しい（未指定は既定値で補完） |
| T-02 | 正常 | T-01 と同じく `room_id` を用意し、`db_session` で別ユーザー `u_demo2` も同じルームのメンバーとして追加してある | それぞれ `u_demo1` → `{"answers":{"walk_limit_min":15}}`、`u_demo2` → `{"answers":{"walk_limit_min":40}}` の順に PUT する | `u_demo1` の応答で `answered_count` が 1、`u_demo2` の応答で `answered_count` が 2 になる |
| T-03 | 正常 | ルームと参加者3名（`u_demo1` `u_demo2` `u_demo3`）を用意し、`db_session` で `u_demo1` の `Member.constraint` を `{"walk_limit_min":15,"stairs_ok":false,"toilet_frequent":false,"hearing_support":false,"break_every_min":60,"tapped_parts":[]}`、`u_demo2` を `{"walk_limit_min":40,"stairs_ok":true,"toilet_frequent":true,"break_every_min":90,"tapped_parts":[],"hearing_support":false}` に設定し、**`u_demo3` は `constraint=None`（未回答）のまま** commit している | `room_service.fold_group_constraint` を `db_session.query(Member).filter_by(room_id=...).all()` で呼ぶ | 返り値の `max_walk_min` が 15（`min(15,40,30)`。未回答者 u_demo3 は既定値 `walk_limit_min=30` で補完）、`stairs_ok` が `false`（`all(false,true,true)`）、`toilet_priority` が `true`（`any(false,true,false)`）、`break_every_min` が 60（`min(60,90,90)`）、`based_on` が `"参加者3名の回答"`（**総参加人数**）。未回答者を畳み込み対象から外す実装だと `rows=2<3` となり `max_walk_min` が返らないため、この Then が default 補完を強制する（review-201 #1 反映） |
| T-04 | 正常 | `use_my_profile` を使う前提。ルームと `user_id="u_demo1"` の参加者を用意し、`db_session` で該当 `User` のプロフィール列を `walk_limit_min=25, stairs_ok=false, tapped_parts=["knee"]` にして commit している | `PUT /api/rooms/{room_id}/members/me/constraint` を `{"use_my_profile":true}` で `"u_demo1"` として叩く | HTTP 200。`accepted` が `true`。`db_session` で確認すると該当 `Member.constraint` の `walk_limit_min` が 25、`stairs_ok` が `false`、`tapped_parts` が `["knee"]`（プロフィールが反映）。**`User` プロフィール列自体は上書きされない**：該当 `User.walk_limit_min` が 25 のまま・`profile_updated_at` が `null`（読み込むだけ。`profile_used = data.use_my_profile` ガードが効いている） |
| T-05 | 正常 | `save_to_profile` を使う前提。ルームと `user_id="u_demo1"` の参加者と `User` 行を用意している | `PUT .../constraint` を `{"answers":{"walk_limit_min":12,"stairs_ok":false},"save_to_profile":true,"source":"tap"}` で `"u_demo1"` として叩く | HTTP 200。`db_session` で確認すると該当 `User.walk_limit_min` が 12、`stairs_ok` が `false`、`source` が `"tap"`、`profile_updated_at` が非null（プロフィールが保存された） |
| T-06 | 異常 | `login_as("u_demo1")` でルーム・参加者を用意している | 認証なし（`session_id` クッキーなし）で `PUT /api/rooms/{room_id}/members/me/constraint` を叩く | HTTP 401。body の `detail` が空でない文字列 |
| T-07 | 異常 | `login_as("u_demo1")` で `POST /api/rooms` でルームを1件作成している（`u_demo1` は参加者） | `login_as("u_notmember")`（該当ルームの `members` 行を持たない）に差し替え、`PUT /api/rooms/{room_id}/members/me/constraint` を `{"answers":{"walk_limit_min":30}}` で叩く | HTTP 404。body の `detail` が空でない文字列 |
| T-08 | 正常（匿名性） | `login_as("u_demo1")` でルームと参加者を用意している | `PUT .../constraint` を `{"answers":{"walk_limit_min":15,"tapped_parts":["knee","hip"]}}` で叩く | HTTP 200。Response の JSON キーが `{"accepted","answered_count","message"}` のみに一致し、`constraint` / `tapped_parts` / `answers` / `walk_limit_min` / `source` などの個人値キーが**含まれない** |
| T-09 | 境界値 | ルームと参加者**2名**（`u_demo1` `u_demo2`）を用意し、両方の `Member.constraint` を `db_session` で設定して commit している | `room_service.fold_group_constraint` を該当2名のクエリで呼ぶ | 返り値のキーが `{"based_on"}` のみで、`max_walk_min` / `stairs_ok` / `break_every_min` / `toilet_priority` のキーを含まない。`based_on` が `"参加者2名の回答"` |
| T-10 | 異常（境界値） | `login_as("u_demo1")` でルームと参加者を用意している | `PUT .../constraint` を `{"answers":{"break_every_min":200}}`（上限180を超える）で叩く | HTTP 422（Pydantic バリデーション）。`Member.constraint` は変更されていない |
| T-11 | 正常（統合） | `login_as("u_demo1")` でルームと参加者2名（`u_demo1` `u_demo2`）を用意し、`u_demo1` が `PUT .../constraint` を `{"answers":{"walk_limit_min":15}}` で回答済み、`u_demo2` は未回答のまま | `GET /api/rooms/{room_id}` を `"u_demo1"` で叩く | HTTP 200。`answered_count` が 1（`_count_answered` の実数置換を GET 詳細へ統合）、`my_answered` が `true`（`_has_answered` の実判定）。B-103 の固定 `0`/`false` から実数・実判定へ置換されていることを統合レベルで検証 |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**
>
> `answered_count` ＝ 当該ルームで `Member.constraint` が非nullの人数（api.md 4-6 に明記がないため、本デザインで定義を明示）。

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-08 | 正常 | ルームと参加者を用意する | `PUT .../constraint` を人体図の `tapped_parts` 付きで叩く | レスポンスに `constraint` / `tapped_parts` / `answers` 等の個人値キーが存在しない（原則3：エコーバックしない） |

## テスト対象外（このタスクでは確認しない）

- `POST /api/rooms`（**B-102**）/ `GET /api/rooms/{room_id}`（**B-103**）の再検証。**置換後の `GET /api/rooms/{room_id}` への反映は T-11 で検証済み**。`test_rooms.py` の既存テスト（`answered_count=0` / `my_answered=false`）は、置換で赤にならないこと（回帰）のみの担保に使う
- （**注意**: レビュー指摘 #1 反映のためテスト項目は 11 件。10件上限は目安とし、統合（T-11）を「テスト対象外」に押しやらず明示した）
- `GET /rooms/{id}/plans` の `group_summary` レスポンス形状（**B-202 の担当**）。本タスクは畳み込みヘルパー `fold_group_constraint` の単体検証のみ
- `POST /rooms/{id}/confirm` / `POST /rooms/{id}/selection`（B-203）
- `POST /rooms/{id}/join` / `GET /invites/{token}`（**B-104 の担当**。未実装）
- `User.trip_count` の更新（**B-403 reviews の担当**。本タスクは列の追加のみ）
- `Idempotency-Key` / `_mock/*` / `live`
- エラー body が `docs/api.md` §6 の `{code,message,detail}` 形式であること（**API横断の保留事項**。本タスクは既存実装に合わせ `detail` のみ検証）
- 本物の `alembic upgrade head` の実行（conftest の `create_all` での自動反映に依存）