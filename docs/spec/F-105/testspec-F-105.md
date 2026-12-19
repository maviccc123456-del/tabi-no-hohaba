---
task_id: F-105
test_files:
  - backend/tests/test_rooms.py
  - frontend/src/components/room/InviteModal.test.tsx
  - frontend/src/components/room/RoomHeader.test.tsx
test_command: cd backend && pytest -q && cd ../frontend && npm test
---

# testspec-F-105 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にする。「適切に動く」は不可。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | 幹事がルームを作成し、`GET /rooms/{id}` を認証付きで叩く | レスポンスを得る | ステータス 200 で、JSON の `invite_code` が 6 桁の数字列（正規表現 `^\\d{6}$`）かつ `invite_url` が `/invites/` で始まる文字列 |
| T-02 | 境界値 | 非幹事（参加者）が `GET /rooms/{id}` を認証付きで叩く | レスポンスを得る | ステータス 200 で、JSON の `invite_code` が `null` かつ `invite_url` が `null` |
| T-03 | 異常 | 認証なしで `GET /rooms/{id}` を叩く | レスポンスを得る | ステータス 401 が返る |
| T-04 | 正常 | 幹事ボタン「メンバーをさそう」を描画し、`fetchRoom` が `{ invite_code: "482917", invite_url: "/invites/x" }` を解決する | ボタンを `click` する | アクセシブル名「いっしょに行く人を さそう」を持つ要素が取得できる（モーダルが開く） |
| T-05 | 正常 | T-04 でモーダルが開いた状態 | `invite_code` の表示を確認する | 画面にテキスト「482917」が存在する |
| T-06 | 正常 | T-04 の状態で `navigator.clipboard.writeText` を spy する | 「番号をコピー」ボタンを `click` する | `navigator.clipboard.writeText` が引数 `"482917"` で呼ばれる |
| T-07 | 正常 | T-04 の状態で `navigator.clipboard.writeText` を spy する | 「招待リンクをコピー」カードを `click` する | `navigator.clipboard.writeText` が引数 `"/invites/x"`（= `invite_url`）で呼ばれる |
| T-08 | 正常 | モーダルが開いている | 「とじる」ボタンを `click` する | `onClose` が 1 回呼ばれ、モーダルのタイトル要素が DOM から消える |
| T-09 | 異常 | `fetchRoom` が `new Error("network")` で reject する | ボタンを押してモーダルを開く | モーダル内にテキスト「招待リンクを取得できません」が存在する |
| T-10 | 正常 | ルームに参加メンバーが複数いる | 幹事が `GET /rooms/{id}` を認証付きで叩く | レスポンス JSON に `members` キーが存在しない（匿名性原則#2） |

> **区分は「正常」「異常」「境界値」の3種すべてを含むこと。** T-01(正常) / T-02(境界値・非幹事) / T-03(異常)。テスト対象は backend `test_rooms.py` と frontend `InviteModal.test.tsx` / `RoomHeader.test.tsx`。

## 匿名性の検証（該当する場合は必須）

T-10 で `GET /rooms/{id}` に `members[]` を足していないことを検証する。

## テスト対象外（このタスクでは確認しない）

- リンクコピー / LINE / メール / 電話シェアの実外部連携（存在しない。全カードは URL コピーで代替）
- `/join`（F-106 実装済み・別タスク）
- 招待トークン再発行 API（実装しない）
- QRコード生成（実装しない・人間の判断済み）