---
task_id: R-FRONT1
title: フロントエンドのリファクタリング
layer: frontend
stage: 5
depends_on: []
target_files:
  - frontend/src/components/ui/badge.tsx
  - frontend/src/components/room/AnswerWaiting.tsx
  - frontend/src/lib/rooms.ts
  - frontend/src/lib/api.ts
  - frontend/src/lib/time.ts
  - frontend/src/lib/time.test.ts
  - frontend/src/components/notice/notice.tsx
  - frontend/src/components/ui/notice.tsx
  - frontend/src/app/rooms/[id]/live/today.tsx
  - frontend/src/app/j/[token]/invite.module.css
  - frontend/src/app/j/[token]/page.tsx
  - frontend/src/app/j/[token]/error.tsx
  - frontend/src/app/j/[token]/invite-accept-card.tsx
  - frontend/src/app/j/[token]/loading.tsx
  - frontend/src/lib/rooms.test.ts
  - frontend/src/lib/api.test.ts
  - frontend/src/components/**/*.tsx                      # リネーム対象（本番+テスト）
test_command: cd frontend && npm test && npm run lint && npm run build
---

# devspec-R-FRONT1 — フロントエンドのリファクタリング

## 1. 目的（なぜ作るか）

短期間に機能を追加したため、フロントに構造的な負債が溜まった。

- 未使用の**デッドコード**（`ui/badge.tsx`、`room/AnswerWaiting.tsx` など）が残っている
- 同名 `Notice` が2箇所に存在し、import 衝突の地雷になっている
- 唯一の **CSS Modules 島**（`j/[token]/invite.module.css`）が独自カラーパレットを持ち、Tailwind 統一方針から外れている
- `api.ts`（590行）がトランスポート・型・純関数を混在させている
- コンポーネントファイル名が **PascalCase と kebab-lowercase で混在**している

> **`src/proxy.ts` はデッドコードではない**（認証ガードを担う Next.js proxy）。削除対象に**含めない**。詳細は §2 やらないこと。

**挙動を一切変えず**に、これらを整理して「次の人が怖がらずに手を入れられる」コードにする。ユーザーに見える挙動は変えない。

> AGENTS.md §7.6「既存の動いているコードを『きれいにする』ためだけに書き換えない」に反する作業だが、**人間の明示依頼**によるため実施する。挙動不変を厳守し、`main` を壊さない。

## 2. スコープ

### やること（5項目）

1. **デッドコード削除**
   - `src/components/ui/badge.tsx`（`Badge` は未使用）
   - `src/components/room/AnswerWaiting.tsx`（`AnswerWaiting` は未使用。テスト `AnswerWaiting.test.tsx` も削除）
   - `src/lib/rooms.ts` の `loadRoomInvite()`（未使用の export。`saveRoomInvite` は書き込み専用だが残す＝Nit対応）
   - `src/lib/api.ts` の `fetchHealth()` と `Health` 型（未使用）
2. **Notice 2種の名前衝突解消**
   - `src/components/notice/notice.tsx`（live の注意喚起。variant="warn"/"high"）→ **`LiveNotice`** に改名
   - `src/components/ui/notice.tsx`（情報カード + `BookingNotice`）→ **`InfoNotice`** に改名
   - 両ファイルの export 名・import 元を更新
3. **j/[token] の CSS Modules 島の解消**
   - `invite.module.css` を **削除**し、`j/[token]` 配下4ファイル（`page`/`error`/`invite-accept-card`/`loading`）を **Tailwind + デザイントークン** に書き直す
   - CSS Modules 内の硬直した値（`--invite-primary` などで**値だけ直書き**している個所）は、`frontend/DESIGN.md` の**トークン名で参照**する形に置換（値が同一でもトークン名で書く。例: `#173f6e` は `colors.primary` として参照）
4. **api.ts の時間演算を分離**
   - `src/lib/api.ts` の純関数 `parseHM` / `toHM` / `addMinutes` / `nameToTodayStepState`（約60行）を、新設 `src/lib/time.ts` へ移動
   - `api.ts` は transport と型・データフェッチ関数だけを残す
   - `time.ts` は依存の無い**純関数のみ**（React / SWR に依存しない）
5. **ファイル命名規則を kebab-lowercase に統一**
   - PascalCase のコンポーネントファイルを kebab-lowercase にリネームし、**全 import パスを更新**（相対 import は相対で、`@/` は絶対パスで追従）
   - 対象（本番）: `src/components/` 配下の PascalCase ファイル
     - `home/`（8）: `ActionLinks` `FontScaleModal` `Greeting` `HomeTabs` `HowToModal` `RoomCard` `RoomList` `TopBar`
     - `room/`（PascalCase のもの）: `BeforeRoom` `BurdenGraph` `ConfirmPlanModal` `ConfirmedPlan` `InviteModal` `PlanStep` `PurposeForm` `RoomCreateModal` `RoomHeader` `ScoreMeter`
     - `FontScaler.tsx`、`console/ConsolePanel.tsx`
   - 対象（**テスト**）: 上記の対応 `.test.tsx` も同じく kebab にリネームする（`BeforeRoom.test.tsx`→`before-room.test.tsx` 等）。`room/AnswerWaiting.test.tsx` は削除対象（item1）
   - ルートローカル（既に kebab の `today.tsx` 等）と `plan/` `ui/` `question/` `notice/` は変更しない
   - リネーム後、`frontend/src/components/` 配下に PascalCase の `.tsx`/`.ts`（テスト含む）が残らないことを確認（testspec T-10）

### やらないこと（/review でスコープ外として指摘される）

- **`src/proxy.ts` は削除・変更しない**（Next.js proxy＝認証ガード。削除すると `/login` への未認証リダイレクトが消え、挙動不変を侵害する）※既存プロキシはこのまま稼働
- `text-sm` / `text-xs` 違反の修正（`ui/button.tsx` / `console/ConsolePanel.tsx` / `console/page.tsx`）→ **スコープ外（人間が明示的に除外）**
- `room/PlanStep.tsx` と `plan/plan-step.tsx` の統合
- **`room/ScoreMeter.tsx` の「役割再編」**：ファイル名は kebab 統一のため `score-meter.tsx` に**リネームするが**、formatting helper（`formatBurdenSteps` など）の別ファイル分離や re-export 構造の変更は**しない**
- `ui/badge.tsx` と `plan/plan-badge.tsx` の統合（`ui/badge.tsx` は削除するが統合はしない）
- zod 等の**ライブラリ追加**（外部API境界のランタイム検証）
- `api.ts` のドメイン型（約40個）の `types.ts` への分離
- Server/Client 境界（`"use client"`）の変更、挙動・見た目の変更
- `saveRoomInvite`（書き込み専用）の削除・改修（Nit 対応。今は行わない）

## 3. インターフェース

### 画面・コンポーネント（frontend の場合）

挙動不変のため、ルート・API・画面の見た目は**変更しない**。変更は「ファイルパス・export名・importパス」のみ。

| 項目 | 内容 |
|---|---|
| ルート | 全ルート現状維持（`/login` `/rooms/[id]` `/j/[token]` など） |
| Server / Client | 現状維持。`"use client"` は付け外ししない |
| 呼ぶAPI | 現状維持（変更なし） |
| 状態 | loading / error / 空データの出し分けは現状維持 |
| props | 現状維持。型は `time.ts` 分離以外変更しない |

### デザイン参照（frontend の場合）

挙動不変のため画面レイアウトは維持。**唯一の見た目変更**は `j/[token]` の CSS Modules → Tailwind+トークン化。このときの値を `frontend/DESIGN.md`（frontend の正）から取る。

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC / SP） | `j/[token]` 招待受け取り画面。ルートは `Modal / ルーム参加` 相当 |
| 実装する範囲 | 対象は `j/[token]` 旅全体は不変 |
| 使う共通コンポーネント | 既存（invite-accept-card の構成を維持） |
| 使うトークン | `frontend/DESIGN.md` のトークン名で参照する。invite.module.css の**値直書き**（`#173f6e` 等。`colors.primary` そのものでも値で書くのではなく）をトークン名参照へ置換 |
| デザインに無い状態 | loading/error は既存 `j/[token]/loading.tsx` `error.tsx` の見た目を維持（Tailwind へ置換するだけで見た目は変えない） |
| デザインと AGENTS.md が食い違う点 | なし（見た目不変を保つ） |

> `frontend/AGENTS.md` §11 により、フロントの見た目の正は `frontend/DESIGN.md`。root `AGENTS.md` の `docs/design/ui-design.pen` より優先する。

## 4. データモデル / 型

新設 `src/lib/time.ts` の署名（`api.ts` からの移設。**ロジックは変更しない**）。

```ts
// src/lib/time.ts（実装は api.ts から無改変で移す。署名・動作は絶対に変えない）
export function parseHM(hhmm: string): number; // "11:20" → 分(680)
export function toHM(totalMin: number): string; // 680 → "11:20"（時間は %24）
export function addMinutes(startAt: string, durationMin: number): string;
export function nameToTodayStepState(
  serverTime: string,
  timeline: TimelineItem[],
): TodayStepState[];
```

`TodayStepState` 型（`"past" | "current" | "future"`）と `TimelineItem` 型は現状 `api.ts` に定義。**型の定義場所は現状維持**（`time.ts` へ型を移さない。`time.ts` は `api.ts` から import する）。→ 循環 import を避け、依存は `time.ts` → `api.ts` の一方向のみ（逆は不可）。

> 補足: `nameToTodayStepState` は現行 `api.ts:470` に実装され、引数は `(serverTime: "YYYY-MM-DDTHH:MM" 形, timeline: TimelineItem[])` で `TodayStepState[]` を返す。`time.ts` へ移動しても**この署名・引数・戻り値は変えない**。

## 5. 処理の流れ

**リファクタリングなのでユーザー処理フローは存在しない。** 実施手順のみ。

1. デッドコード削除 → `npm run build` を通して「本当に未使用だった」ことを確認
2. Notice 改名（`LiveNotice` / `InfoNotice`）→ import 元更新
3. `time.ts` に時間演算を移設 → `api.ts` からは削除・再export
4. `j/[token]` の CSS Modules → Tailwind 化
5. ファイル名 kebab 化 → 全 import 更新
6. `npm test && npm run lint && npm run build` が全て green になるまで確認

> 型チェックは `npm test`（=`vitest run --typecheck`）と `npm run build`（`next build` が型検査）が担う。`npm run typecheck` という script は**存在しない**ので使わない。

順序の狙い: ①③④はビルドで即時検出できるため先に潰し、⑤のリネーム（影響範囲最大）を最後に回す。

## 6. 異常系の扱い

挙動不変のため新たな異常系は生じない。誤って挙動・見た目が変わるのは**本タスクの失敗**であり、`npm run build` と既存テストで検出する。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | 画面・APIに触れない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | APIに触れない |
| 3 | `PUT /constraint` はエコーバックしない | しない | APIに触れない |
| 4 | 通知に個人名を含めない | しない | 通知文言に触れない |

リファクタリングは見た目・ロジック不変のため、**匿名性に影響する箇所には触れない**。

## 8. 完了条件

- [ ] 削除対象が実際に無い（未使用が確認できた。→ `npm run build` が通ることで担保）
- [ ] `npm test` が全 green（既存・新規の全テスト + 型チェックが壊れていない）
- [ ] `npm run lint` が通る
- [ ] `npm run build` が通る（リネーム後の import が全部正しい）
- [ ] `src/proxy.ts` が**未変更**のまま（認証ガードが生きている）
- [ ] 見た目・ルート・API・挙動が一切変わっていない
- [ ] `text-sm`/`text-xs` 等のスコープ外対象に手を付けていない
- [ ] `main` が壊れていない

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| スコープ | デッド削除 / Notice解消 / CSS島解消 / api分解(時間演算) / 命名kebab統一 の5項目 | 人間が選定。供益大・リスク小 |
| 命名規則 | kebab-lowercase に統一 | 支配的な既存方針。React はファイル名非依存 |
| api.ts 分解 | 時間演算のみ別ファイル `time.ts` | 型ごと分けると import 破壊リスク大。実害を優先 |
| Notice 改名 | `notice/notice.tsx`→`LiveNotice`、`ui/notice.tsx`→`InfoNotice` | 同名衝突を解消 |
| task_id | `R-FRONT1`（未定義タスク） | `R-BACK1` の慣習を意味名で踏襲 |
| text-sm 修正 | **スコープ外** | 人間が明示的に除外。将来タスクへ |
| `src/proxy.ts` | **削除・変更しない** | Next.js proxy＝認証ガード。delete すると挙動不変を破る（review Blocker#1） |
| 型チェックのコマンド | `npm test`（`vitest run --typecheck`）と `npm run build` | `npm run typecheck` は不存在（review Blocker#2） |
| kebab 化対象 | 本番 + `.test.tsx` の両方 | T-10 を達成可能にするため（review Major#3） |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `room/ScoreMeter.tsx` の「役割再編」（formatting helper 分離 / re-export 廃止） | 将来タスク | 別途 |
| `ui/badge` と `plan-badge` の統合 | 将来タスク | 別途 |
| `api.ts` の型の `types.ts` 分離 | 将来タスク | 別途 |
| `text-sm`/`text-xs` 違反の修正 | 将来タスク | 別途 |