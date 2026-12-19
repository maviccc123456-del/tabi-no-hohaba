---
task_id: R-FRONT1
test_files:
  - frontend/src/lib/time.test.ts
test_command: cd frontend && npm test && npm run lint && npm run build
---

# testspec-R-FRONT1 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

リファクタリングなので「既存挙動が壊れていない」「削除対象が消えた」「新規ファイルが存在する」ことを機械的に検証する。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | リファクタリング後の作業ブランチにいる | `cd frontend && npm test` を実行する（=`vitest run --typecheck`。型検査を含む） | exit code が 0、かつ既存・新規の全テストが pass し、型エラーが 0 件 |
| T-02 | 正常 | リファクタリング後の作業ブランチにいる | `cd frontend && npm run lint` を実行する（実在する script。`typecheck` は存在しないので使わない） | exit code が 0、ESLint のエラー・警告が 0 件 |
| T-03 | 正常 | リファクタリング後の作業ブランチにいる | `cd frontend && npm run build` を実行する（`next build` が型検査も行う） | ビルドが成功し exit code が 0 |
| T-04 | 境界値 | デッドコード削除を終えた状態 | `ls frontend/src/components/ui/badge.tsx` を実行する | ファイルが存在しない（unused の `Badge` が削除された） |
| T-05 | 境界値 | デッドコード削除を終えた状態 | `ls frontend/src/components/room/AnswerWaiting.tsx` と `AnswerWaiting.test.tsx` を実行する | 両ファイルとも存在しない |
| T-06 | 異常 | リファクタリング後の作業ブランチにいる | `ls frontend/src/proxy.ts` を実行する | **ファイルが存在し、内容がリファクタリング前と同一**（認証ガード。削除・変更しない＝挙動不変） |
| T-07 | 正常 | `nameToTodayStepState` を `time.ts` へ分離した状態 | `src/lib/time.ts` を import し `nameToTodayStepState("2026-01-01T11:20:00", [{ index: 0, type: "stay", name: "A", start_at: "10:00", duration_min: 60 }, { index: 1, type: "stay", name: "B", start_at: "11:30", duration_min: 60 }])` を呼ぶ（引数は api.ts 版と同じ `TimelineItem[]` 型） | `["past", "current"]` を返す（11:20 は1件目 10:00+60=11:00 を過ぎ、2件目 11:30 未達 → current） |
| T-08 | 境界値 | `j/[token]` の CSS Modules 島解消を終えた状態 | `ls frontend/src/app/j/[token]/invite.module.css` を実行する | ファイルが存在しない（Tailwind 化で除去された） |
| T-09 | 境界値 | 命名 kebab 化を終えた状態 | `ls frontend/src/components/room/BeforeRoom.tsx` を実行する | ファイルが存在しない（`before-room.tsx` に改名された） |
| T-10 | 境界値 | kebab 化リネーム後（本番 + `.test.tsx`） | `index` ファイル以外の `frontend/src/components/` 配下を再帰走査し、`.tsx`/`.ts` ファイル名（`*.test.tsx` 含む）を列挙する | PascalCase（大文字始まり）のファイルが 0 件 |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**
> ※ T-01〜T-03 は検査・コマンド投入の成否（正常）。T-04〜T-06, T-08 は存在/非存在の確認（境界値/異常）。T-06 のみ「削除ではなく**保護**」を確認する異常系。T-07 は分離後の挙動不変の確認（正常）。T-09, T-10 はリネームの完了確認（境界値）。

## 匿名性の検証（該当する場合は必須）

本タスクは制約・通知・名簿などの匿名性に触れるロジック・文言を一切変更しない**挙動不変リファクタ**。よって匿名性固有の検証は該当しないが、`j/[token]` の CSS 変換で**値直書きの生 hex**（`.pen` や DESIGN.md のトークンに既に値が定義されていても）を持ち込まないことを「デザイントークン守護」の観点で検証する。`#173f6e` は DESIGN.md の `colors.primary` そのものなので、値でなく**トークン名**で参照すべき対象。

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-11 | 正常 | `j/[token]` の CSS Modules → Tailwind 化を終えた状態 | `src/app/j/[token]/` 配下の全 `*.tsx` を走査して `bg-[#` や `text-[#`・`style={{ color` 等の生 hex カラーを検索する | 生 hex カラーの出現が 0 件（`frontend/DESIGN.md` のトークンに揃えた） |

## テスト対象外（このタスクでは確認しない）

- `ui/button.tsx`, `console/ConsolePanel.tsx`, `console/page.tsx` の `text-sm`/`text-xs` は**スコープ外**。TODO として残す（テストでは触れない）
- **`src/proxy.ts` は削除・変更しない**（認証ガード。T-06 で protected を確認）
- `room/PlanStep.tsx` と `plan/plan-step.tsx` の統合は行わない
- `room/ScoreMeter.tsx` の**役割再編**（formatting helper 分離 / re-export 廃止）は行わない（ファイル名の `score-meter.tsx` への kebab 化は行う）
- 新しいライブラリ（zod 等）の導入は行わない
- backend のコードは一切変更しない（`backend/` はテスト対象外）