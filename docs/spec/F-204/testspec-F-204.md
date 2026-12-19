---
task_id: F-204
test_files:
  - frontend/src/components/room/ConfirmedPlan.test.tsx
  - frontend/src/components/room/ConfirmPlanModal.test.tsx
  - frontend/src/components/room/PlanStep.test.tsx
test_command: cd frontend && npm test
---

# testspec-F-204 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

バックエンド（`GET /plans` / `POST /selection`）は必ず `vi.mock("@/lib/api")` でスタブする。実 API を叩かない。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `GET /rooms/{id}` が `selected_plan_id="p_std"`、`GET /plans` が `p_std` を含む3件を返す | `ConfirmedPlan` を描画する | 画面にプラン名（`p_std.label_ja`）と、timeline の `start_at` が昇順の一覧が描画される |
| T-02 | 正常 | 対象プランの `breakdown` が `{steps:5000, move_min:40, rests:2, cost:12000, stairs_count:1}` | `ConfirmedPlan` を描画する | 画面に「5000歩」「40分」「休憩2回」「¥12000」等、`breakdown` の数値が表示される（スコア単独でなく内訳が併記される） |
| T-03 | 境界値 | `GET /rooms/{id}` が `selected_plan_id=null` を返す | `ConfirmedPlan` を描画する | 画面に空状態「まだ プランが 決まっていません」が表示され、timeline は描画されない |
| T-04 | 異常 | `GET /rooms/{id}` が `ApiError(404)` を投げる | `ConfirmedPlan` を描画する | `role="alert"` のエラーに「この旅行のページが見つかりません」が表示される |
| T-05 | 正常 | `GET /plans` が対象プラン（`selected_plan_id`）を含むレスポンスを返す | `ConfirmedPlan` を描画する | 画面にデモの予約に関する説明文「デモのため、実際の予約や支払いは行われません」を含む `Notice` が表示される |
| T-06 | 正常 | `ConfirmPlanModal` が `open=true`、選択 `Plan` を props で受ける | モーダルを描画する | モーダルにプラン名・`why`・`breakdown` 4項目・「この プランで 決める」ボタン・予約案内 `Notice` が表示される |
| T-07 | 正常 | `ConfirmPlanModal` が開いており、`selectPlan` が成功を返すようスタブ | 「この プランで 決める」をクリックする | クリック中 disabled になり、成功後に `onConfirmed(result)` が `{selected_plan_id:"p_std", phase:"selected"}` で1回呼ばれる |
| T-08 | 異常 | `POST /selection` が `ApiError`（B 未実装相当）を投げるようスタブ | 「この プランで 決める」をクリックする | モーダルが閉じず、`role="alert"` のエラー「まだ 予約できません」が表示され、`onConfirmed` は呼ばれない |
| T-09 | 正常 | `ConfirmPlanModal` が `open=true` | 「まだ 決めない」をクリックする | `onClose()` が1回呼ばれ、`selectPlan` は呼ばれない |
| T-10 | 境界値 | timeline が `rest` を含む `Plan` を渡す | `PlanStep` で `rest` の要素を描画する | 時刻・タイトルが `accent` 色で描画され、`rest` であることが表示される |

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-11 | 正常 | ルームに3人が参加し、プラン確定済み | `ConfirmedPlan` を描画する | 描画されたHTMLテキストに、メンバー名・`members`・個人の制約値が一切含まれない |

## テスト対象外（このタスクでは確認しない）

- 負担グラフ（Load Graph / Bar）のセグメント描画（本タスクで実装しない）
- Day Tabs（1日目/2日目）の切り替え（本タスクで保留）
- `POST /selection` のバックエンド挙動（B-203 の担当）
- PC Header / Tab Bar / Status Bar の再現（Web では再現しない方針）
- 実際の API との結合（テストはすべて `vi.mock` でスタブ）