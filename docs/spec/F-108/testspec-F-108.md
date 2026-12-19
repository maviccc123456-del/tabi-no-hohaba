---
task_id: F-108
test_files:
  - frontend/src/app/join/join-form.test.tsx
test_command: cd frontend && npm test
---

# testspec-F-108 — /join のキーボード入力受け付けと戻るボタン配置

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## 前提

- 既存テスト（`数字N` ボタンクリックで `code` を埋める）は**引き続き通る**こと。
- キー入力は不可視inputに `fireEvent.keyDown(input, { key })` を送って検証する。input には `aria-label="番号入力（キーボード）"` を付けて `screen.getByRole("textbox", { name: "番号入力（キーボード）" })` で取得できるようにする。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | フォームを描画し、不可視inputの `aria-label` が `番号入力（キーボード）` である | 不可視inputに `key: "1"` の `keyDown` を送る | 6桁表示の入力済み桁が 1 になり、「参加する」は disabled のまま |
| T-02 | 正常 | 不可視inputに `key: "1"` の `keyDown` を送り `code` が `"123"` | さらに `key: "7"` の `keyDown` を送る | `code` が `"1237"` になる（`数字7` ボタンクリックで確認できる） |
| T-03 | 正常 | `code` が `"123456"`（6桁） | 「参加する」をクリックする | `resolveInviteByCode` が `"123456"` で呼ばれる |
| T-04 | 異常 | 不可視inputに `key: "a"`（英字）の `keyDown` を送る | 何もしない | `code` に `a` が混入せず `code` は空のまま |
| T-05 | 異常 | 不可視inputに `key: "!"`（記号）の `keyDown` を送る | 何もしない | `code` は空のまま |
| T-06 | 正常 | `code` が `"12"` | 不可視inputに `key: "Backspace"` の `keyDown` を送る | `code` が `"1"` になる |
| T-07 | 境界値 | `code` が空（0桁） | 不可視inputに `key: "Backspace"` の `keyDown` を送る | エラーにならず `code` が空のまま（負の桁にならない） |
| T-08 | 正常 | `code` が `"123456"`（6桁） | 不可視inputに `key: "8"` の `keyDown` を送る | `code` が `"123456"` のまま（6桁上限で追加されない） |
| T-09 | 正常 | フォームを描画する | テンキーグリッド内から「戻る」を探す | テンキーグリッド（`KEYPAD` 由来のボタン群）の中に `aria-label="戻る"` のボタンが**存在しない** |
| T-10 | 正常 | フォームを描画する | 「参加する」ボタンの下にある戻るボタン（`aria-label="戻る"`）をクリックする | `replace` が `"/"` で呼ばれる |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**

## 匿名性の検証（該当する場合は必須）

このタスクは制約・歩数・通知・`GET /rooms/{id}` を扱わないため、匿名性の検証項目は不要（変更対象は `/join` の入力UIのみ）。

## テスト対象外（このタスクでは確認しない）

- `navigator.maxTouchPoints` による自動フォーカスの分岐（jsdom では `maxTouchPoints` を制御しにくく、`ref.focus()` の可否はブラウザ実装依存のため対象外。手動でPC/SPを確認する）。
- 6桁ボックスラッパーのクリック/タップによるフォーカス移譲の挙動（同上、DOMフォーカスは対象外）。
- 既存の404エラー表示・`resolveInviteByCode` の実エラーハンドリング（既存テストで担保済み）。