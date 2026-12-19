---
task_id: F-204
title: 確定画面
layer: frontend
stage: 2
depends_on: [F-203, B-202, B-203]
target_files:
  - frontend/src/app/rooms/[id]/page.tsx
  - frontend/src/components/room/ConfirmedPlan.tsx
  - frontend/src/components/room/ConfirmedPlan.test.tsx
  - frontend/src/components/room/ConfirmPlanModal.tsx
  - frontend/src/components/room/ConfirmPlanModal.test.tsx
  - frontend/src/components/room/PlanStep.tsx
  - frontend/src/components/room/ScoreMeter.tsx
  - frontend/src/components/ui/badge.tsx
  - frontend/src/components/ui/notice.tsx
  - frontend/src/lib/api.ts
test_command: cd frontend && npm test
---

# devspec-F-204 — 確定画面

## 1. 目的（なぜ作るか）

プランが確定した後の体験を担う2画面を作る。

1. **プラン確定モーダル** — F-203 で選んだ1案を「このプランで決めますか？」と確認し、`POST /rooms/{id}/selection` を呼んで確定する。あとから変更できることを示し（「あとから 何度でも 変えられます」）、**デモでは予約や支払いが発生しない**ことを説明する（段0〜2の明示的な説明箇所）。
2. **確定後の旅程表示** — 確定したプランを**時系列で読める**ように表示する。`breakdown` 併記で負担スコアが独り歩きしないようにし、デモの予約案内を旅程の隣に置く。

**本タスクは F-203（プラン比較）に依存するが、単体で作れる範囲（モーダル部品 + 確定後表示画面）を先行実装する。** 選択の導線（モーダルをどこから開くか）は F-203 が組み込む。本タスク内では確定後の旅程表示を `/rooms/[id]` に置き、未選択なら空状態を出す。

## 2. スコープ

### やること
- **プラン確定モーダル** `ConfirmPlanModal`（`Modal / プラン確定` 準拠。PC は中央ダイアログ / SP は既存 `BottomSheet`）
  - タイトル「この プランで 決めますか？」+ サブ「あとから 何度でも 変えられます。」
  - プラン要約カード（プラン名 + `why` の一行 + `breakdown` 内訳の4項目）
  - `Notice`（予約案内）: 「デモのため、実際の予約や支払いは行われません。」
  - フッター2ボタン「まだ 決めない」/「この プランで 決める」
  - 「この プランで 決める」で `POST /rooms/{id}/selection` を呼び、成功で確定状態に遷移
- **確定後の旅程表示** `ConfirmedPlan`（`room (プラン決定後)` 準拠）
  - `GET /rooms/{id}` の `selected_plan_id` で対象プランを特定
  - `GET /rooms/{id}/plans` から該当プランの `timeline`（`C / Plan Step`)・`breakdown`・`hotel` を表示
  - `breakdown` 併記の負担表示（`C / Score Meter`）
  - 予約案内 `Notice`
- `src/lib/api.ts` にプラン・選択・旅程表示用の型と関数を追加
- `src/components/room/PlanStep.tsx`（`C / Plan Step`）、`src/components/ui/badge.tsx`（`C / Badge`）、`src/components/ui/notice.tsx`（`C / Notice`）を新規実装

### やらないこと
- **プラン比較画面（F-203）本体。** 3案を並べて選ぶ recommend 画面。モーダルを開く導線を含む
- **選択導線の組み込み。** モーダルを「どこで開くか」は F-203 が決める。本タスクはモーダル部品の提供と `POST /selection` の呼び出し実装まで
- **`POST /rooms/{id}/selection` のバックエンド実装**（B-203 が担当）。本タスクはフロントから呼ぶのみ。未実装ならエラー表示にフォールバック
- **Day Tabs（1日目/2日目）の実装。** B-202 の `Plan.timeline` は単一日分で日付情報が無い。日別タブは B 側が日別データを返すようになるまで保留
- **負担グラフ（Load Graph / Bar のセグメント描画）の再現。** デザイン上の棒グラフはセグメント幅が手書きで、データ駆動にできないためスコープ外。`Score Meter`＋`breakdown` の文字列併記で負担を伝える（AGENTS.md「burden_score 単独表示禁止」は満たす）
- **タイムラインの `move` 車両移動アイコン等、`TimelineItem.type` による細分化表示。** まず `spot`/`rest` を時系列に並べる
- **`C / Status Bar`・`C / Tab Bar`・`C / PC Header` の実装**（Web では再現しない方針、F-202 に倣う）
- 宿カード（`Card 宿`）・`Card おしらせ`・`Card きょうのようす`（当日モード用の側列）。当日モード（F-301）に回す
- **匿名性に反する表示**（誰が選択したか、個人の constraint など）

## 3. インターフェース

### 画面・コンポーネント（frontend）

| 項目 | 内容 |
|---|---|
| ルート | `/rooms/[id]`（確定後の旅程表示を置く。選択導線は F-203 が別画面から遷移/モーダルで組み込む） |
| Server / Client | `page.tsx` は Server Component の薄い器。`"use client"` は `ConfirmedPlan.tsx` とモーダルリーフのみ |
| 呼ぶAPI | `GET /rooms/{id}`（selected_plan_id を取得）/ `GET /rooms/{id}/plans`（対象プランの timeline を取得）/ `POST /rooms/{id}/selection`（モーダル確定時） |
| 状態 | loading / error / 空データ を出し分ける（下表） |
| props | `ConfirmedPlan({ roomId: string })`、`ConfirmPlanModal({ open, onClose, plan, roomId, onConfirmed })` |

### 新規コンポーネントの責務

| コンポーネント | 責務 | 対応 pen |
|---|---|---|
| `ConfirmPlanModal.tsx` | 確定モーダル。選択プラン要約 + `POST /selection` | `Modal / プラン確定` |
| `ConfirmedPlan.tsx` | 確定後の旅程表示（timeline・breakdown・Notice） | `PC / room (プラン決定後)`・`SP / room (プラン決定後)` |
| `PlanStep.tsx` | タイムラインの1行（時刻・タイトル・補足・バッジ） | `C / Plan Step` |
| `ScoreMeter.tsx` | 負担表示（キャプション + 値 + 5セグメントバー） | `C / Score Meter` |
| `ui/badge.tsx` | アイコン + ラベルの角丸ピル | `C / Badge` |
| `ui/notice.tsx` | アイコン + 見出し + 本文の情報カード | `C / Notice` |

### デザイン参照（frontend 必須）

原本は `docs/design/ui-design-v2.pen`。

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `PC / room (プラン決定後)`（`EILZU`） |
| 対応フレーム（SP） | `SP / room (プラン決定後)`（`wbeo5`） |
| 対応モーダル（PC/SP） | `Modal / プラン確定`（`wmAby`）。SP は既存 `BottomSheet` に載せる |
| 実装する範囲 | 両方（SP 390px 基準のレスポンシブ。`md` で PC の横並び） |
| 使う共通コンポーネント | `C / Plan Step` → `PlanStep.tsx` / `C / Score Meter` → `ScoreMeter.tsx` / `C / Badge` → `ui/badge.tsx` / `C / Notice` → `ui/notice.tsx` / ボタンは既存 `BigButton` |
| 使うトークン | `bg-ground`(画面地) / `bg-surface` + `stroke-line`(カード地枠) / `text-ink`(見出し) / `text-ink-soft`(本文) / `text-primary`(時刻・負荷色) / `text-accent`(休暇) / `bg-good-tint`+`text-good` / `bg-warn-tint`+`text-warn`(セグメント) / `bg-primary-tint`(Notice) / `bg-surface-2`(要約内訳) / `font-head` `font-body` は既存の `@theme` で定義済み |
| デザインに無い状態 | loading:「確認中…」を中央に表示 / error: `ErrorNotice`（`role="alert"`） / 空(未選択): `C / Empty State` に倣い「まだ プランが 決まっていません」 |
| デザインと AGENTS.md が食い違う点 | 負担グラフ（Bar）は手書きセグメント幅でデータ駆動不能 → 実装しない（`Score Meter` + `breakdown` 文字列で代替）。**これは合格条件「旅程が時系列で読める」に影響しない** |

### ヘッダー・タブの扱い

- `PC Header`・`Tab Bar`・`Status Bar` は Web で再現しない（F-202 と同方針）。SP の `App Bar`（戻るボタン + タイトル + 招待ボタン）は既存 home の AppBar に倣い、最小限だけ用意する（戻るは `router.back()`、タイトルは room タイトル）。招待ボタンは F-104 のスコープで省略可

## 4. データモデル / 型

```ts
// frontend/src/lib/api.ts に追加

export type PlanBreakdown = {
  steps: number;
  move_min: number;
  rests: number;
  cost: number;
  stairs_count: number;
};

export type TimelineItem = {
  index: number;
  type: "move" | "spot" | "rest" | "hotel";
  name: string;
  start_at: string;      // "HH:MM"
  duration_min: number;
  steps?: number | null;
  stairs?: boolean | null;
  toilet?: boolean | null;
  indoor?: boolean | null;
  cost?: number | null;
  source?: string | null;
  bookable?: boolean | null;
  removable?: boolean | null;
};

export type Hotel = {
  hotel_id: string;
  name: string;
  badges: string[];
  badge_source: Record<string, unknown>;
  bath_distance_m?: number | null;
  price: number;
  image_url: string;
};

export type Plan = {
  plan_id: string;          // p_easy / p_std / p_full
  label: string;
  label_ja: string;         // ゆったり / 標準 / しっかり
  burden_score: number;
  breakdown: PlanBreakdown;
  why: string;
  hotel: Hotel | null;
  timeline: TimelineItem[];
  heat_risk: unknown[];
};

export type PlansResponse = {
  generated_at: string;
  group_summary: Record<string, unknown>;
  relaxation: { applied: boolean; steps: string[]; message: string | null };
  excluded: { hotels: number; spots: number; reason_top: string };
  plans: Plan[];
};

export type SelectionResult = {
  selected_plan_id: string;
  phase: "selected";
  booking: { status: "mock"; message: string };
};

export function fetchPlans(roomId: string): Promise<PlansResponse> {
  return apiFetch<PlansResponse>(`/rooms/${roomId}/plans`);
}

export function selectPlan(roomId: string, planId: string): Promise<SelectionResult> {
  return apiFetch<SelectionResult>(`/rooms/${roomId}/selection`, {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ plan_id: planId }),
  });
}
```

> `RoomDetail` は既存（`selected_plan_id`, `title`, `date`, `area_name` を持つ）。F-202 で追加済み。

## 5. 処理の流れ

### 確定後の旅程表示（`ConfirmedPlan`）

1. `useSWR(\`/rooms/${roomId}\`, fetcher)` で `RoomDetail` を取得
2. `isLoading` 中は「確認中…」を表示。`error` は `ErrorNotice`、`!data` は null を返す
3. `data.selected_plan_id` が `null` → **空状態**「まだ プランが 決まっていません」を表示（F-203 が選択するまで）
4. `selected_plan_id` あり → `useSWR(\`/rooms/${roomId}/plans\`, fetcher)` を取得
   - `plans` から `plans.find(p => p.plan_id === selected_plan_id)` で対象プランを特定
   - 見つからない（`selected` してない等）→ 空状態 or ErrorNotice
5. 対象プランの `timeline` を `PlanStep` で時系列に並べる（`index` 昇順）
6. 冒頭にプラン名 + `C / Score Meter`（`breakdown` を併記）+ `why` の一行を表示
7. 画面下部に予約案内 `Notice` を表示（`booking.message` 相当の文言）

### プラン確定モーダル（`ConfirmPlanModal`）

1. `open` が `true` のとき `BottomSheet`(SP) / 中央ダイアログ(PC) で描画
2. 選択した `Plan` の要約（プラン名 / `why` / `breakdown` 4項目）を `m2lkkZ` 構造で表示
3. 「この プランで 決める」押下 → `selectPlan(roomId, plan_id)` を呼ぶ。送信中は disabled にし二重送信を防ぐ（`Idempotency-Key` 付与）
4. 成功 → `onConfirmed(result)` を呼び、閉じる（確定後の旅程表示へ反映）
5. 失敗（B 側未実装含む）→ モーダル内 `ErrorNotice` で「まだ 予約できません。しばらくしてから お試しください。」を表示。閉じない
6. 「まだ 決めない」押下 → `onClose()` で閉じる

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `GET /rooms/{id}` が 4xx | `ApiError` | かくにんできませんでした。画面を更新してください。 |
| `GET /rooms/{id}` が通信断 | `TypeError` | つながりませんでした。電波の良いところでお試しください。 |
| `GET /rooms/{id}/plans` で 422 `NOT_CONFIRMED` | `ApiError(422)` | 先にメンバーを確定してください |
| プラン候補ゼロ（`NO_CANDIDATE`） | `ApiError(422)` | 条件に合う旅程が見つかりませんでした。日程を変えてお試しください |
| 対象プランが `plans` に見つからない | 空扱い | まだ プランが 決まっていません |
| `POST /rooms/{id}/selection` が 4xx/5xx（B 実装前を含む） | `ApiError` | まだ 予約できません。しばらくしてから お試しください。 |

> `AGENTS.md` §8 の方針に従い「認証エラー」「500」など専門用語は画面に出さない。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | constraint API を呼ばない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | **する** | レスポンスの `members` は扱わない。画面に誰が何を答えたかを一切出さない |
| 3 | `PUT /constraint` はエコーバックしない | しない | constraint API を呼ばない |
| 4 | 通知に個人名を含めない | しない | 通知を扱わない |

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件「**確定した旅程が時系列で読める**」「デモの予約に関する説明が表示される」を満たす
- [ ] `testspec-F-204.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない（原則2: 誰が選んだか・個人情報を出さない）
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] `npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` がすべて通る
- [ ] スマホ幅（390px）で横スクロールが出ない

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| スコープ | モーダル（`Modal / プラン確定`）+ 確定後旅程表示（`room プラン決定後`）の2画面 | tasks.md F-204「確定した旅程の表示」「デモの予約案内」の両方を満たす |
| 確定後データ取得 | `GET /rooms/{id}` の `selected_plan_id` → `GET /rooms/{id}/plans` の該当プラン | 既存 API のみで実現。B-203（selection）が書けば `selected_plan_id` が入る |
| 未選択の扱い | 空状態「まだ プランが 決まっていません」 | F-204 単独では選択導線が無いため必ず未選択状態が存在する |
| selection の B 未実装 | フロントは `POST /selection` を仕様どおり呼ぶ実装。失敗はエラー表示にフォールバック | バックエンドは他者が実装予定。フロント側は仕様を満たしつつ未実装でも壊れない |
| 負担グラフ | 実装しない。`Score Meter` + `breakdown` 文字列併記で代替 | 棒グラフのセグメント幅が手書きでデータ駆動不能。AGENTS.md「スコア単独表示禁止」は満たす |
| Day Tabs | 保留（1日分の Timeline のみ表示） | B-202 の timeline が単一日分で日付なし |
| SP/PC | 両方。SP 基準レスポンシブ、`md` で PC | 既存方針（F-202）に合わせる |
| 共通部品 | `PlanStep` / `ScoreMeter` / `ui/badge` / `ui/notice` を新規実装 | `Modal / プラン確定` と `room プラン決定後` の両方で再利用 |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| Day Tabs（日別タブ）のデータ | B-202 実装者 / B 側が日別 timeline を返すか | 段3 F-301 着手前 |
| モーダルの導線（どこで開くか） | F-203 担当 | F-203 実装時 |
| 負担グラフ（Load Graph）の再現 | デザイン担当 / データ駆動可否 | 段4 F-401 |
| `POST /selection` レスポンスの `booking.message` を表示するか | F-204 実装者 | /impl 時（画面では Notice 固定文言で足りる） |