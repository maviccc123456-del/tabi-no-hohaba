---
task_id: F-203
title: プラン比較画面
layer: frontend
stage: 2
depends_on: [B-202, B-203]
target_files:
  - frontend/src/app/rooms/[id]/recommend/page.tsx
  - frontend/src/app/rooms/[id]/recommend/recommend.tsx
  - frontend/src/app/rooms/[id]/recommend/recommend.test.tsx
  - frontend/src/components/plan/plan-card.tsx
  - frontend/src/components/plan/score-meter.tsx
  - frontend/src/components/plan/plan-badge.tsx
  - frontend/src/components/plan/plan.test.tsx
  - frontend/src/lib/api.ts
test_command: cd frontend && npm test
---

# devspec-F-203 — プラン比較画面

## 1. 目的（なぜ作るか）

シニア層の制約を匿名で集めた集団条件から、バックエンドが「ゆったり／標準／しっかり」の3案を生成する。
本画面はその3案をユーザー自身に比べさせ、**負担スコアの単独表示**ではなく**内訳（歩数・移動時間・休憩・予算）を必ず併記**して、
「どれを選んでも段差の少ない道を通る」ことを伝え、**本人が1案を選んで納得してもらう**ための画面である。
自動決定はしない（AGENTS.md: 旅程の完全自動決定の禁止）。「最も制約の強い人に合わせた・誰の事情かは出さない」という
匿名の言い回しが、この画面の「みんなで選んだ」納得感を作る。

## 2. スコープ

### やること
- ルート `/rooms/[id]/recommend`（プラン比較画面）の新規作成。PC / SP のレスポンシブ1実装
- `GET /rooms/{id}/plans`（SWR）で3案を取得する
- 各プランカードに以下を表示:
  - 写真（`hotel.image_url` / プラン非依存の `timeline` 冒頭スポット画像は使わない。無い場合は surface の写真プレースホルダ）
  - プラン名（`label_ja`: ゆったり／標準／しっかり）＋ `why`（「なぜこの案か」の一行・デザインの `Tag`）
  - Score Meter（からだの負担度を**ラベル**で表示。数値の `burden_score` は**単独で出さない**）
  - Load Bar（負担のセグメント棒。`label_ja` に応じた色で描く）
  - **Facts（内訳・必ず併記）**: あるく歩数・移動の時間・休憩の回数・1人あたり（`breakdown` の `steps`/`move_min`/`rests`/`cost`）
  - Badges（`hotel.badges`。段差・送迎・車いす等）
  - Mini Timeline（`timeline` から先頭3件の `start_at`＋`name`）
  - 「選ぶ」主ボタン → **確認モーダルを挟む** → `POST /rooms/{id}/selection` → 成功で `/rooms/[id]` へ遷移
- 標準（`p_std`）のカードに「みんなに ちょうどよい」リコバッジを付け、その「選ぶ」ボタンを accent 色にする
- `relaxation.applied === true` のとき `relaxation.message` を**必ず画面表示**（ヘッダ直下の注意帯）。黙って緩めない
- 読み込み中・エラー・データ空の出し分け（後述）

### やらないこと
- 「並び替え」機能の実装。tasks.md の完了条件に含まれず、SPデザインにも無い。API が返す3案の順序をそのまま表示する
- `POST /rooms/{id}/plans/{plan_id}/rests`（休憩追加。F-401 / B-401 の担当）。デザインの `Btn Rest（ここで休憩を入れる）` は**出すが disabled**（今日動く合意優先）
- 確定画面（`PC / room (プラン決定後)` / `SP / room (プラン決定後)`）の実装。確定後は `/rooms/[id]` へ遷移するだけで、当画面の表示は F-204 の担当
- プラン変更反映モーダル（`Modal / プラン変更反映`）の実装。**F-204 で決まった後、既に確定済みプランを変えるためのもの**。本タスクの初期選択で出す確認モーダルとは別物
- `C / Tab Bar`（F-102 の担当。本画面にもタブバーが出ていないため再現しない）
- `C / Status Bar`（端末ステータスバー模造品・Webで再現しない）
- グループ内訳（`group_summary` の詳細値 `max_walk_min` 等）の数値表示。デザインに無く、H1/Sub の文言で代替される
- ソート・フィルタ・preview 等

## 3. インターフェース

### 画面・コンポーネント（frontend）

| 項目 | 内容 |
|---|---|
| ルート | `/rooms/[id]/recommend` |
| Server / Client | `page.tsx` は Server Component の器（`params.id` を読んで props に渡す）。`"use client"` は `recommend.tsx` 配下のリーフのみ |
| 呼ぶAPI | `GET /rooms/{id}/plans`（SWR。`refresh` は送らない。`excluded` は件数の表示に利用）<br>`POST /rooms/{id}/selection`（選択確定） |
| 状態 | loading（「プランを つくっています…」）/ error（ErrorNotice＋再読み込み）/ 空（契約上なU fallback文言）に分ける（下表） |
| props | `Recommend{ roomId: string }`。`PlanCard` は `{ plan: Plan; reco?: boolean; selecting: boolean; onSelect(): void }` |

### API（呼ぶ側の契約のみ）

`docs/api.md` 5-1 / 5-4 が唯一の正。session はクッキー方式のため全リクエスト `credentials: "include"`（`apiFetch` で一元済み）。

| 呼び出し | 内容 |
|---|---|
| `GET /rooms/{id}/plans` | `{ generated_at, group_summary, relaxation, excluded, plans }`。`plans` は必ず3件（`Plan[3]`）。`relaxation.applied` が true なら `message` を必ず表示 |
| `POST /rooms/{id}/selection` | Body `{ plan_id }`。成功で `{ selected_plan_id, phase, booking }`。`booking.message`「デモのため、実際の予約や支払いは行われません。」は確定画面（F-204）で使う表示なので本画面では出さない |

> 依存 **B-202 / B-203 は未実装**。本タスクは api.md の契約に沿って型・UI・テストを書き、実際の取得は B-202/B-203 の完了後に結線する（Vitest は mock fetcher で動かす）。

### デザイン参照（必読）

原本は `docs/design/ui-design.pen`。**対応フレームは `PC / recommend` と `SP / recommend`。**

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `PC / recommend` |
| 対応フレーム（SP） | `SP / recommend` |
| 実装する範囲 | **両方**（SP 390px を基準に組み、`md` 以上で PC の横並び3カラム［`md:grid-cols-3`］へ。F-201 と同方針） |
| 使う共通コンポーネント | `C / Button Primary`（`wys5y`）→ `src/components/ui/big-button.tsx`<br>`C / Score Meter`（`vE8px`）→ `src/components/plan/score-meter.tsx`（新規）<br>`C / Badge`（`DGmno`）→ `src/components/plan/plan-badge.tsx`（新規）<br>`ErrorNotice` → `src/components/ui/error-notice.tsx` |
| 使うトークン | `$ground`(#F4F1E9) / `$surface`(#FFFFFF) / `$surface-2`(#FAF7F0) / `$line`(#E4DDCB) / `$frame`(#D8CFBC) / `$ink`(#211D17) / `$ink-soft`(#5E574A) / `$primary`(#16425B) / `$on-primary`(#FFFFFF) / `$primary-tint` / `$accent`(#D9532E) / `$on-accent` / `$accent-tint` / `$good`(#2E7D5B) / `$good-tint` / `$warn`(#9A6712) / `$r-md`(14) / `$r-lg`(20) / `$r-xl`(28) / `$font-head`(Zen Maru Gothic) / `$font-body`(Zen Kaku Gothic New)<br>→ Tailwind: `bg-ground` / `bg-surface` / `bg-surface-2` / `border-line` / `text-ink` / `text-ink-soft` / `bg-primary`/`text-on-primary` / `bg-accent` / `bg-good-tint`/`text-good` / `bg-warn` / `rounded-[28px]` / `font-head` |
| デザインに無い状態 | **loading**: プラン生成は重いため、全体スピナーは置かず「プランを つくっています…」の**簡易メッセージ＋`aria-busy="true"`** をヘッダ下に表示。生成完了でカードへ置換<br>**error**: ヘッダ下に `$high-tint` 帯・`$high` 文字・`role="alert"` の `ErrorNotice`「プランを 読みこめませんでした。もう一度お試しください。」＋「再読み込み」主ボタン（`mutate()` を呼ぶ）<br>**空（plans が0件）**: API は必ず3件返す契約（`Plan[3]`）のため、念のため「今はプランを 用意できませんでした。時間をあけて もう一度お試しください。」を表示 |
| デザインと AGENTS.md が食い違う点 | なし。デザインの `Tag`（例「歩く時間を いちばん少なく」）は api.md の `Plan.why`（例「最も歩行の短い方に合わせています」）を表示する。`burden_score` の数値は出さず、`C / Score Meter` のラベル（やさしい／ふつう／しっかり）に閉じる |

### 数を出すときの単位フォーマット（`breakdown`）

| breakdown フィールド | 画面表示 | 例 |
|---|---|---|
| `steps` | 歩（`toLocaleString`） | `3,200歩` |
| `move_min` | 分→「X時間Y分」。60未満は「Y分」 | `1時間20分` / `55分` |
| `rests` | 回 | `3回` |
| `cost` | 円（`toLocaleString`） | `28,000円`（ラベルは「1人あたり」） |

### 決めた見せ方の規則

- **Score Meter のラベル**: `label_ja` をそのまま使う〔ゆったり=やさしい(good) / 標準=ふつう(warn) / しっかり=しっかり(accent)〕。`burden_score` の絶対値は判定に使わない（表示も出さない）
- **リコバッジ**: `plan_id === "p_std"` のカードに「みんなに ちょうどよい」を付け、その `選ぶ` ボタンを accent 化。それ以外は primary
- **`why`（Tag）**: 各カード名の下に `plan.why` を表示
- **Mini Timeline**: `timeline` の先頭3件（`start_at` ＋ `name`）のみ表示
- **Badges**: `hotel.badges` の各バッジ名を `plan-badge` で表示。`hotel === null`（日帰り）や `badges` が空ならバッジ行を出さない

## 4. データモデル / 型

```ts
// frontend/src/lib/api.ts に追加
export type PlanLabel = "easy" | "standard" | "full";

export type Breakdown = {
  steps: number;        // 歩
  move_min: number;     // 分
  rests: number;        // 回
  cost: number;         // 円
  stairs_count: number; // 箇所（画面では表示しない）
};

export type Plan = {
  plan_id: string;      // p_easy / p_std / p_full
  label: PlanLabel;
  label_ja: string;     // ゆったり / 標準 / しっかり
  burden_score: number; // 0〜100。単独表示禁止
  breakdown: Breakdown;
  why: string;          // 「最も歩行の短い方に合わせています」
  hotel: {
    hotel_id: string;
    name: string;
    badges: string[];
    badge_source: Record<string, unknown>;
    bath_distance_m: number | null;
    price: number;
    image_url: string;
  } | null;
  timeline: {
    index: number;
    type: string;
    name: string;
    start_at: string;           // HH:MM
    duration_min: number;
    steps?: number;
    stairs?: boolean;
    toilet?: boolean;
    indoor?: boolean;
    cost?: number;
    source?: string;
    bookable?: boolean;
    removable?: boolean;
  }[];
  heat_risk: { from: string; to: string; wbgt: number; level: string }[]; // 画面では表示しない（B-402/weather）
};

export type Relaxation = {
  applied: boolean;
  steps: string[];
  message: string | null; // applied=true なら必ず表示
};

export type PlanResponse = {
  generated_at: string;
  group_summary: { based_on: string }; // 詳細値は表示しない・匿名3名未満ルールとも整合
  relaxation: Relaxation;
  excluded: { hotels: number; spots: number; reason_top: string };
  plans: Plan[]; // 必ず3件
};

export type SelectionResult = {
  selected_plan_id: string;
  phase: "selected";
  booking: { status: "mock"; message: string };
};

export function fetchPlans(roomId: string): Promise<PlanResponse>; // SWR fetcher 用 key = `/rooms/{id}/plans`
export function selectPlan(
  roomId: string,
  planId: string,
): Promise<SelectionResult>; // POST /rooms/{id}/selection
```

## 5. 処理の流れ

1. `/rooms/[id]/recommend` へアクセス。`page.tsx`（Server）が `params.id` を読み `<Recommend roomId={id} />` を描画
2. `Recommend`（Client）は `useSWR<PlanResponse>(\`/rooms/${roomId}/plans\`, fetcher)` で3案を取得
3. `isLoading` 中は「プランを つくっています…」表示（`aria-busy`）
4. 取得完了 → header（H1「3つの プランから えらんでください」＋ Sub）+ **relaxation 注意帯（あれば）** + 3枚の `PlanCard` を描画
   - `relaxation.applied === true && relaxation.message` → `relaxation-tint` 帯で `message` を表示
5. 各 `PlanCard`:
   - 写真 / 名前(`label_ja`) / `why` / Score Meter / Load Bar / Facts(内訳) / Badges / Mini Timeline
   - 標準カードにリコバッジ＋accent「選ぶ」、他は primary「選ぶ」
   - `Btn Rest（ここで休憩を入れる）` は disabled で表示（F-401/B-401 担当）
6. 「選ぶ」タップ → **確認モーダル**（`C / Button Primary` 準拠の「このプランに決める」＋キャンセル）を表示
7. 確認モーダルの「このプランに決める」タップ → `selectPlan(roomId, plan.plan_id)`。送信中はボタン disabled（二重送信防止）。成功で `router.push(\`/rooms/${roomId}\`)`（F-204 確定画面へ）
8. 失敗時は ErrorNotice「プランを 決められませんでした。もう一度お試しください。」をモーダル内に表示し、再度試せる
9. `GET /plans` 失敗時は ErrorNotice＋「再読み込み」ボタン（fetchPlans を `mutate`）。空（plans 0件）は fallback 文言

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `GET /plans` が 4xx / 5xx | `ApiError` | ErrorNotice「プランを 読みこめませんでした。もう一度お試しください。」＋「再読み込み」ボタン |
| `GET /plans` が通信断 | `TypeError` | ErrorNotice「つながりませんでした。電波の良い場所でお試しください。」＋「再読み込み」ボタン |
| `GET /plans` が `422 NOT_CONFIRMED`（phase=collecting・未締め切り） | `ApiError` | ErrorNotice「メンバーを 確定してから もう一度お試しください。」＋「再読み込み」。先に F-202 側で締め切る導線は当タスク外 |
| `POST /selection` が 4xx / 5xx（不在・権限なし含む） | `ApiError` | 確認モーダル内に ErrorNotice「プランを 決められませんでした。もう一度お試しください。」モーダルは閉じず再試行可 |
| 送信中に「このプランに決める」を再度押す | — | ボタンが `disabled` で何も起きない（リクエスト1回） |
| `plans` が0件 | — | 「今はプランを 用意できませんでした。時間をあけて もう一度お試しください。」 |

> 専門用語（認証エラー / 500 / plan_id 等）を画面に出さない。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | `GET /rooms/{id}/plans` の `group_summary` は**畳み込み後の集団値のみ**で、表示も `based_on` 相当の文言に留める。個人名・個別制約は出さない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当しない | 当画面は `GET /plans` を使い、メンバー一覧を取得・表示しない |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | 送信はしない。制約値の再表示はしない |
| 4 | 通知に個人名を含めない | 該当しない | 通知を扱わない |

> tasks.md F-203 注意「**スコア単独で表示しない。** 必ず内訳を併記する。緩和が発生していたら `relaxation.message` を必ず表示」を §5-4 / §3-Facts で満たす。
> AGENTS.md §2「負担スコアを単独表示しない。必ず breakdown（歩数・移動時間・休憩・予算）を併記」を満たす。

## 8. 完了条件

- [ ] `docs/tasks.md` F-203 の完了条件（3案が並び、負担スコア＋内訳＋「なぜこの案か」、1つ選んで確定できる）を満たす
- [ ] `testspec-F-203.md` の全項目が通る
- [ ] `burden_score` を単独表示していない（必ず `breakdown` 併記）
- [ ] `relaxation.applied === true` なら `relaxation.message` を表示している
- [ ] 匿名性の4原則に違反していない（§7）
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] `cd frontend && npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` がすべて通る
- [ ] スマホ幅（390px）で横スクロールが出ない

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 並び替え機能 | **実装しない**。API が返す3案の順序をそのまま表示 | tasks.md の完了条件に含まれず、SPデザインに無いため。デモの核（3案提示＋選択）に集中（人間と合意済み） |
| ルート | `/rooms/[id]/recommend` を新規作成 | 既存パターン（`/rooms/[id]/constraint`）と揃える |
| PC / SP | 両方（レスポンシブ1実装。SP 390px 基準、`md` 以上で3カラム） | pen に両方あり |
| 確定時の遷移 | 「選ぶ」→**確認モーダル**→ `POST /selection` → 成功で `/rooms/[id]` へ | 人間と合意済み（不可逆操作の確認）。確認モーダルは F-204 の「プラン変更反映」モーダルとは別物 |
| Score Meter | 数値 `burden_score` は出さず、`label_ja` をラベル（やさしい/ふつう/しっかり）表示。色は good/warn/accent | AGENTS.md の「負担スコア単独表示禁止」と `C / Score Meter` の見た目に準拠 |
| `why`（なぜこの案か） | デザインの `Tag` 欄に `plan.why` を表示 | api.md `Plan.why` が tasks.md の「なぜこの案か」に対応 |
| リコバッジ | `p_std` に「みんなに ちょうどよい」＋ accent ボタン | デザインで標準案にのみ付いているため |
| `Btn Rest` | **disabled で表示**（実装は F-401/B-401 の担当） | 本タスクで休憩追加を実装しないため。visual の整合だけ保つ |
| group_summary 詳細値 | 表示しない。H1/Sub の文言で代替 | デザインに数値表示が無い。3名未満の匿名ルールとも整合 |
| `booking.message` | 本画面では出さない | 確定画面（F-204）で使う表示のため |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `GET /rooms/{id}/plans` の実データ（`group_summary` 詳細・`plans` 形状）実在確認 | backend（B-202） | F-203 /impl 後に実結線。Vitest は api.md 契約の mock で先行 |
| `POST /rooms/{id}/selection` の実在・権限（幹事のみ 403）確認 | backend（B-203） | F-203 /impl 後の実結線。権限エラーは一般の ErrorNotice で処理 |
| `hotel.badges` / `BadgeType` の列挙値の確定 | backend（B-202） | F-203 /impl 時。取り得る値を api.md から確認する |