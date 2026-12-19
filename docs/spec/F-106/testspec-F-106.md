---
task_id: F-106
test_files:                    # テストを実装するファイル。/impl がここにだけテストを書く
  - backend/tests/test_invites.py
  - frontend/src/app/join/join-form.test.tsx
  - frontend/src/app/page.test.tsx
test_command: "backend: cd backend && pytest -q / frontend: cd frontend && npm test"
---

# testspec-F-106 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | 部屋が `invite_code` を持って存在する | `GET /api/invites/by-code/{invite_code}` を叩く | HTTP 200 で `JSON.invite_token` がその部屋の `invite_token` と一致する |
| T-02 | 正常 | 文字列（デジタル入力）で部屋を作成した | 部屋に紐づく番号で`/join`の画面で解決する | `invite_token` が得られ、`/j/{token}` と同じ画面へ遷移できる（= 同一 token を返す） |
| T-03 | 異常 | 存在しない `invite_code` | `GET /api/invites/by-code/{code}` を叩く | HTTP 404 で `JSON.code === "ROOM_NOT_FOUND"` であり `message` が空でない |
| T-04 | 異常 | `invite_code` が6桁でない（例: `"12345"`） | フロントの `join-form` で「参加する」を押す | 送信されず、ボタンが disabled のまま。解決APIは呼ばれない |
| T-05 | 境界値 | 部屋を作成した直後 | `POST /api/rooms` のレスポンスを確認する | `JSON.invite_code` が存在し、`/^\\d{6}$/` に一致する |
| T-06 | 境界値 | 6桁未満（5桁）の番号を入力 | フロント `join-form` の「参加する」ボタン | disabled のまま（`aria-disabled` か実施不能状態） |
| T-07 | 正常 | 期限切れの部屋の `invite_code` | `GET /api/invites/by-code/{code}` を叩く | HTTP 200 で `invite_token` を返す（有効判定は `/j/{token}` 側に委ねる） |
| T-08 | 異常 | 解決APIが 404 を返す | フロント `join-form` に番号を入力して「参加する」 | エラー文言「この番号で旅が見つかりませんでした。番号をご確認ください」が表示され、遷移しない |

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| A-01 | 正常 | 部屋に参加者がいる | `GET /api/invites/by-code/{code}` を叩く | レスポンスの JSON に `members` や個人の属性（体調・回答状況）が含まれない（`invite_token` のみ） |

## テスト対象外（このタスクでは確認しない）

- `/j/{invite_token}` の表示・参加ボタン・ログイン導線は F-104 のスコープ（F-106 は遷移先として再利用するのみ）
- 6けた番号の再発行・変更API（作成時固定にしたため）
- 番号をメール/LINEで実際に送信する機能