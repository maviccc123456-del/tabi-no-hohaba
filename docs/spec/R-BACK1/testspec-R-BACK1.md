---
task_id: R-BACK1
test_files:
  - backend/tests/test_rooms.py
  - backend/tests/test_plans.py
  - backend/tests/test_live.py
  - backend/tests/test_mock.py
test_command: cd backend && pytest -q
---

# testspec-R-BACK1 — テスト仕様

`/impl` の実装ループはこの表の全項目が通るまで回る。
本タスクは**挙動不変のリファクタ**のため、既存テストに加えて、リファクタで触れた定数（phase / プランID / 開始時刻 / cookie）を
経由した経路が**従来どおりの結果**を返すことを検証する。数値・メッセージ・API形状が変わっていないことの証明が目的。

> テスト実装は既存の `tests/` ファイルへ追加、または既存テストの定数参照化を行う。
> **既存エンドポイントの期待値（ステータスコード・レスポンスJSON・日本語メッセージ）を書き換えない。**

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | 幹事が `POST /rooms` でルームを作成し、`GET /api/rooms/{id}` を叩くと `phase` が `"collecting"` と返る | リファクタ後のコードで同じ操作を行う | `GET /api/rooms/{id}` のレスポンス JSON の `phase` が文字列 `"collecting"` と一致する |
| T-02 | 正常 | ルームに3人が制約回答済みで、幹事が `POST /api/rooms/{id}/confirm` を叩く | リファクタ後のコードで同じ操作を行う | レスポンスの `phase` が `"confirmed"` であり、`GET /api/rooms/{id}` の `phase` も `"confirmed"` に変わる |
| T-03 | 正常 | `confirmed` のルームで幹事が `POST /api/rooms/{id}/selection` を plan_id=`p_std` で叩く | リファクタ後のコードで同じ操作を行う | レスポンスの `phase` が `"selected"` であり、`booking.status` が `"mock"` である |
| T-04 | 正常 | `selected` のルームで `POST /api/_mock/clock` を `advance_min=30` で叩くと traveling に切り替わる | リファクタ後のコードで同じ操作を行う | レスポンスの `server_time` が「ルーム日付の 09:00 に 30 分加算した値」に一致する（形式 `YYYY-MM-DDTHH:MM:SS`）。リファクタ後も開始時刻が `09:00` のままであることの検証 |
| T-05 | 正常 | `traveling` のルームで歩数差 800 を超える状態（旧PACE_GAP_STEPS=800）を作る | リファクタ後のコードで `GET /api/rooms/{id}/live` を叩く | レスポンスの `events[0].type` が `"pace_gap"` で、`message` が `"少し間隔が開いています"` と一致する（閾値・メッセージ・匿名性の維持） |
| T-06 | 正常 | 未ログイン（cookie `session_id` なし）で認証ゲートの先にある `GET /api/rooms/{id}`（不在ID）を叩く | リファクタ後、cookie 名を `settings.session_cookie` 経由で参照するコードで同じ操作を行う | HTTP 401 が返り、レスポンスの `code` が `"NOT_AUTHENTICATED"` である |
| T-07 | 異常 | cookie に不正な user_id（非シードユーザー）を入れる | リファクタ後、cookie 名を定数参照したコードで `GET /api/rooms/{id}`（不在ID）を叩く | HTTP 401 が返り、cookie 名が `"session_id"` のままである（名前が変わっていないことの検証） |
| T-08 | 異常 | `selected` ルームで `POST /api/rooms/{id}/selection` を存在しない plan_id（例 `p_xxx`）で叩く | リファクタ後のコードで同じ操作を行う | HTTP 400 が返り、`code` が `"INVALID_INPUT"` である（プランID集合の検証が維持されている） |
| T-09 | 境界値 | 緩和が必要なほど制約が厳しいルーム（候補ゼロ）で `GET /api/rooms/{id}/plans` を叩く | リファクタ後に定数（`RELAX_WALK_EXTRA_MIN` 等）を使うコードで同じ操作を行う | HTTP 422 が返り、`code` が `"NO_CANDIDATE"` である。すなわち緩和ロジックの数値が不変である |
| T-10 | 正常 | 制約を満たすルームが `confirm` 済み（`phase=="confirmed"`、未プラン）である | `GET /api/rooms/{id}/plans` を叩く | HTTP 200 が返り `code=="NOT_CONFIRMED"` にならない（`PLAN_ACCESSIBLE_PHASES` に `confirmed` を含むことの検証）。レスポンスの `plans` が3件で、各 `plan_id` が `"p_easy"`/`"p_std"`/`"p_full"` と一致する |

> **指摘#1（Blocker）の回帰防止**: T-10 は `confirmed` ルームで `GET /plans` が 200 になることを明示的に検証する。これにより、`PLANS_READY_PHASES`（4要素・plans_ready 用）と `PLAN_ACCESSIBLE_PHASES`（5要素・get_plans 用）の区別が誤って潰れ、「confirmed で GET /plans が 422」に退行する事故を防ぐ。

> **匿名性の検証**: T-05 は `pace_gap` の `message` が個人名を含まないことを検証しており、原則4（通知に個人名を含めない）の維持を担保する。
> `GET /rooms/{id}` に `members` を含めない原則2は、本リファクタがレスポンス形状を変えないため、既存の `test_rooms.py` で担保済み（追加し直さない）。

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-11 | 正常 | ルームに3人が参加し `GET /api/rooms/{id}` を叩く | リファクタ後のコードで同じ操作を行う | レスポンス JSON に `members` キーが存在せず、リファクタ前とレスポンスのキー集合が同一である |

## テスト対象外（このタスクでは確認しない）

- `frontend/` 配下のテスト・コード（フロントエンドはスコープ外）
- モックデータ（`backend/data/*.json`）のスキーマ検証（変更しないため）
- `AREA_NAMES` の追加・地域名の一致化（本タスク対象外）
- 新しい機能・API・DBカラムの追加（本タスクでは何も追加しない）