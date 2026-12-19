---
task_id: F-302
test_files:
  - frontend/src/components/console/ConsolePanel.test.tsx
test_command: cd frontend && npm test
---

# testspec-F-302 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `/console` を開き `room_id` と `add_steps` を入力している | 「歩数を加算」を押す | `fetch` が `POST /api/_mock/steps` を `{ room_id, add_steps, member_index: null }` の body で呼び、レスポンスの `cumulative_steps` と `triggered_events` が画面（テキスト）に表示される |
| T-02 | 正常 | `room_id` と `advance_min` を入力している | 「時刻を進める」を押す | `fetch` が `POST /api/_mock/clock` を `{ room_id, advance_min }` の body で呼び、`server_time` と `triggered_events` が表示される |
| T-03 | 正常 | ルームID入力欄に任意の値を入れて操作する | 「歩数を加算」を押す | 送信 body の `room_id` が、入力した値と一致する |
| T-04 | 正常 | 対象メンバー欄が空のまま操作する | 「歩数を加算」を押す | 送信 body の `member_index` が `null`（全員）である |
| T-05 | 境界値 | 対象メンバー欄に `0` を入力している | 「歩数を加算」を押す | 送信 body の `member_index` が `0` である |
| T-06 | 異常 | API が 409 を返す | 「歩数を加算」を押す | 画面にエラーメッセージが表示され、`cumulative_steps` は出ない |
| T-07 | 異常 | API が 401 / 400 を返す | 「時刻を進める」を押す | 画面にエラーが表示される |
| T-08 | 正常 | 「デモデータをリセット」を押す | confirm ダイアログで OK を選ぶ | `fetch` が `POST /api/_mock/reset` を呼ぶ |
| T-09 | 異常 | 「デモデータをリセット」を押す | confirm ダイアログでキャンセルを選ぶ | `fetch` が `POST /api/_mock/reset` を**呼ばない** |
| T-10 | 正常 | 歩数注入に成功している | レスポンスの `triggered_events` を確認する | `triggered_events` の各要素（例 `rest_suggestion`）がテキストとして表示される |

## 匿名性の検証（該当する場合は必須）

このタスクは、制約（`constraint`）・個人名・メンバー一覧を**一切扱わない**。`_mock/*` レスポンスに個人を特定できる情報は無いため、匿名性検証項目はなし。

## テスト対象外（このタスクでは確認しない）

- `POST /_mock/steps` 等バックエンドの挙動（B-301 の担当。`main.py` のルーター配線も backend 担当）
- `GET /rooms/{id}/live`（B-302）の呼び出し
- ルーム一覧の取得・選択式 UI（本 spec では直接入力）
- 高齢者向けデザインティック（shadcn デフォルト）

> **補足**: `api.ts` の `_mock` 関数（`addMockSteps` / `advanceMockClock` / `resetMock`）は、`apiFetch` の既存実装に委譲するだけでロジックを持たない。ビジネスロジックは無いため個別テストは不要とし、`ConsolePanel` の操作テスト（fetch モック）で検証する。