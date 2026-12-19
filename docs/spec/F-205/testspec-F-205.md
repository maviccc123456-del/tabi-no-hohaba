---
task_id: F-205
test_files:
  - frontend/src/lib/plans.test-d.ts
  - frontend/src/app/rooms/[id]/recommend/recommend.test.tsx
test_command: cd frontend && npm test
---

# testspec-F-205 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## 前置き（検証手段）

型の不変条件は `@vitest/typecheck`（`*.test-d.ts`）で検証する。
`npm test` を `vitest run --typecheck` に変更し、以下の型テストと既存テストがすべて通ることを確認する。

- `src/lib/plans.test-d.ts` を新設し、`GroupSummary` / `BadgeType` の型な正当性を type-level で検査する
- `vitest.config.mts` の `include` に `src/**/*.test-d.ts` を加える（既存 `src/**/*.test.{ts,tsx}` のままでは拾えない）
- 型テストは `describeType` / `expectTypeOf`（`vitest` から import）を使い、ランタイム無依存にする

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `GroupSummary` 型が api.md どおりに定義済み | `based_on: "参加者4名の回答"` を代入する型変数を用意 | 型が許容（`expectTypeOf<GroupSummary>()` の `.extends` / `.toBeAssignableTo` が成立） |
| T-02 | 正常 | — | `GroupSummary` に詳細4項目（`max_walk_min` / `stairs_ok` / `break_every_min` / `toilet_priority`）を含むオブジェクトを代入 | 型が許容 |
| T-03 | 境界値 | 3名未満で詳細値が無い | `GroupSummary` に `based_on` のみ（詳細なし）のオブジェクトを代入 | 型が許容（optional のため）。`@ts-expect-error` が付いていないこと |
| T-04 | 異常 | — | `GroupSummary` に `based_on` を入れ忘れたオブジェクトを代入 | 型エラー（`@ts-expect-error` を挟んで成立する） |
| T-05 | 正常 | `BadgeType` が定義済み | `["elevator", "step_free", "barrier_free_toilet"]` を `PlanHotel["badges"]` に代入 | 型が許容 |
| T-06 | 異常 | — | 未知の文字列（例 `"pool"`）を `PlanHotel["badges"]` に代入 | 型エラー（`@ts-expect-error` を挟んで成立する） |
| T-07 | 正常 | `PlanResponse.group_summary` が `GroupSummary` | `response.group_summary.based_on` にアクセス | `string` 型として渡る |
| T-08 | 正常 | 詳細値が optional | `response.group_summary.max_walk_min` にアクセス | `number \| undefined` 型として渡る |
| T-09 | 正常 | 既存実装 | `npm test`（`vitest run --typecheck`）を実行 | `recommend.test.tsx` 含む既存テストが全件 pass（回帰なし） |
| T-10 | 正常 | 既存実装 | `recommend.test.tsx` の `as PlanResponse["group_summary"]` キャストを確認 | キャストが除去されている（型が広がり不要になった） |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**

## テスト対象外（このタスクでは確認しない）

- バックエンド（`plan.py` / `plan_service.py`）の挙動・テスト（B-202 が担当）
- `plan-card.tsx` などの表示UIの見た目・アクセシビリティ
- `BadgeSource` オブジェクトの中身の厳密な型（値の使われ方を `impl` で確認して decide）
- `group_summary` 詳細値の画面への表示（現仕様では表示しない）