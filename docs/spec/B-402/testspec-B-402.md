---
task_id: B-402
test_files:
  - backend/tests/test_weather.py
test_command: cd backend && pytest -q
---

# testspec-B-402 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | ログイン中で、作成済みルームの `area="hakone"` かつ `date="2026-09-20"` である | `GET /api/rooms/{room_id}/weather` を叩く | HTTP 200 が返り、body に `disclaimer` があり、`hourly` が空でない |
| T-02 | 正常 | T-01 と同じ前提 | 同エンドポイントを叩く | body の `hourly[0]` に `hour` `temp_c` `humidity` `wbgt` `level` の5キーがすべて存在する |
| T-03 | 正常 | T-01 と同じ前提 | 同エンドポイントを叩く | weather.json の `wbgt` 値に対し、`wbgt < 24` なら `level=="safe"`、`24<=wbgt<28` なら `level=="caution"`、`28<=wbgt<31` なら `level=="warning"`、`31<=wbgt` なら `level=="danger"` が返る |
| T-04 | 正常 | T-01 と同じ前提 | 同エンドポイントを叩く | body の `disclaimer` が weather.json の値（「暑さ指数（環境情報）です。健康状態の診断は行いません。」）と一致する |
| T-05 | 異常 | 認証トークンなし（ログイン状態でない）で叩く | `GET /api/rooms/{room_id}/weather` を叩く | HTTP 401 が返り、body の `code` が `NOT_AUTHENTICATED` である |
| T-06 | 異常 | ログイン中だが、存在しない `room_id` を指定する | `GET /api/rooms/{room_id}/weather` を叩く | HTTP 404 が返り、body の `code` が `ROOM_NOT_FOUND` である |
| T-07 | 異常 | ログイン中で、作成済みルームの `area` または `date` が weather.json に無い | `GET /api/rooms/{room_id}/weather` を叩く | HTTP 404 が返り、body の `code` が `WEATHER_NOT_FOUND` である |
| T-08 | 境界値 | `wbgt == 24.0` の行がある | 同エンドポイントを叩く | 該当行の `level` が `caution` である（24 は caution に含む） |
| T-09 | 境界値 | `wbgt == 28.0` の行がある | 同エンドポイントを叩く | 該当行の `level` が `warning` である（28 は warning に含む） |

## 匿名性の検証（該当する場合は必須）

本タスクは個人データ・通知を扱わない。`GET /api/rooms/{room_id}/weather` のレスポンスに個人情報は含まれない。以下の項目で限定確認する。

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-10 | 正常 | T-01 と同じ前提 | 同エンドポイントを叩く | body の JSON に `members` キーが存在しない |

## テスト対象外（このタスクでは確認しない）

- `/live` の `heat_warning` イベント発火（連動は本タスクのスコープ外）
- 天気の数値精度・WBGTの実測正しさ（モック値の素通しのため）
- フロントエンド表示