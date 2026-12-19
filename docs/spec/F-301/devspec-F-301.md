---
task_id: F-301
title: 当日画面
layer: frontend
stage: 3
depends_on: [B-302, B-301, F-204]
target_files:
  - frontend/src/app/rooms/[id]/live/page.tsx
  - frontend/src/app/rooms/[id]/live/today.tsx
  - frontend/src/app/rooms/[id]/live/today.test.tsx
  - frontend/src/lib/api.ts
  - frontend/src/lib/api.test.ts
  - frontend/src/components/plan/plan-step.tsx
  - frontend/src/components/plan/today-step.tsx
  - frontend/src/components/plan/plan-step.test.tsx
  - frontend/src/components/notice/notice.tsx
test_command: cd frontend && npm test
---

# devspec-F-301 — 当日画面

## 1. 目的（なぜ作るか）

旅の**当日**、全員のスマホに開かれる画面。確定した旅程を「きょうのながれ」として時系列で見せつつ、
リラックスしたまま進められるよう、時計が進み歩数が増えると**通知を先回りして出す**。
「○○さんが遅れています」ではなく「**少し間隔が開いています**」と、
個人名を出さずに集団のペース配慮を促すのが核（AGENTS.md の匿名性の原則4）。
2秒ポーリングで `GET /live` のイベントを受信し、「そろそろ休憩しませんか」などを休憩が来る前に伝える。
iOS のスリープでポーリングが止まる問題を、`visibilitychange` での復帰時再取得で回避する（tasks.md F-301 注意）。

## 2. スコープ

### やること
- ルート `/rooms/[id]/live`（当日画面）の新規作成。PC / SP のレスポンシブ1実装
- ルーム詳細 `GET /rooms/{id}`（`fetchRoom`）で `phase` を取得し、**`phase === "traveling"` のときだけ live をポーリング**する（SWR の conditional fetching）
  - それ以外（`collecting` / `confirmed` / `selected` 等）は「まだ当日ではありません」と案内
- 2秒ポーリング `GET /rooms/{id}/live?since=<next_since>`（SWR `refreshInterval: 2000`）。初回は `since` 省略
  - **`next_since` は `useRef` で保持**し、コンポーネント内インライン fetcher で次回に渡す
  - レスポンス到着時に `sinceRef.current = data.next_since` を更新
- `visibilitychange` リスナーを `useEffect` で張り、`visibilityState === "visible"` になったら即 `mutate()`（iOS スリープ復帰対策）
- 確定済みの旅程（タイムライン）は `GET /rooms/{id}/plans`（`fetchPlans`）から **`selected_plan_id` に一致するプラン**を選んで表示
- 画面構成（デザイン `PC / today` / `SP / today` に従う）:
  - **App Bar**: 画面タイトル「きょうの 旅」＋「1日目」バッジ（SP）/ Header にルーム名・日付・「いま HH:MM」時計（PC）
  - **Card いま（Now）**: 仮想時刻 `server_time` と `timeline.start_at` を比較して現在地を判定し、現在のスポット名＋「つぎは HH:MM <次のスポット>」を表示。全行程終了後は「つぎは」欄を出さない
  - **Card きょうのながれ**: 確定プランの `timeline` を `C / Plan Step` 相当で全件表示。過去=`おわりました`／現在=`いま ここ`／未来=通常表示
  - **Card 歩数**: 「あなたの歩数」ラベル＋`state.cumulative_steps`（本人）の値＋進捗バー（`cumulative_steps / 選択プランの breakdown.steps` を目標値とした割合）＋メモ文言
  - **Notice**: `GET /live` の `events[]` の**最新1件**を `C / Notice`（バリアントは type で分岐）で表示。表示があるときだけ出す
  - **Btn Rest**: デザインどおり表示するが **disabled**（休憩追加は B-401 / F-401 の担当）
- 読み込み中・エラー・空データの出し分け（後述）

### やらないこと
- 休憩追加（`POST /plans/{id}/rests`、B-401 / F-401 の担当）。`C / Rest Button` は disabled で表示するだけ
- プラン変更・再選択（F-204 / 操作卓側の担当）
- 操作卓 UI（`/console`、F-302 の担当）
- `C / Tab Bar` / `C / Status Bar`（端末ステータスバー模造品・Webで再現しない。デザインにあるが他画面と同方針で省く）
- 通知の履歴表示・複数件の切り替え。**最新1件のみ**（vs デザインが単一 `C / Notice` のため。切替 UI はデザインに無い）
- 「みんなの平均 歩数」表記は**使わない**。api.md の `state.cumulative_steps` は本人の値のため、ラベルは「あなたの歩数」に修正する（人間と合意済み）
- 現在地の「徒歩6分 ・ 段差なし」等の詳細サブ文言は導出しない。行程名と時刻のみ提示

## 3. インターフェース

### 画面・コンポーネント（frontend）

| 項目 | 内容 |
|---|---|
| ルート | `/rooms/[id]/live` |
| Server / Client | `page.tsx` は Server Component の器（`params.id` を読んで props に渡す）。`"use client"` は `today.tsx` 配下のリーフのみ |
| 呼ぶAPI | `GET /rooms/{id}`（phase 判定。SWR）<br>`GET /rooms/{id}/live`（SWR `refreshInterval: 2000`・`since` 差分）<br>`GET /rooms/{id}/plans`（確定プランのタイムライン・歩数目標。SWR） |
| 状態 | loading / error / 非traveling 案内 / 空（イベント無し）の出し分け（下表） |
| props | `Today{ roomId: string }`。`TodayStep` は `{ item: TimelineItem; state: "past" \| "current" \| "future" }` |

### API（呼ぶ側の契約のみ）

`docs/api.md` 4-2 / 5-1 / 6-1 が唯一の正。session はクッキー方式のため全リクエスト `credentials: "include"`（`apiFetch` で一元済み）。

| 呼び出し | 内容 |
|---|---|
| `GET /rooms/{id}` | `{ phase, selected_plan_id, ... }`。`phase === "traveling"` で live を有効化 |
| `GET /rooms/{id}/plans` | `{ plans: Plan[3], ... }`。`plan_id === selected_plan_id` の `timeline`・`breakdown.steps` を使う |
| `GET /rooms/{id}/live?since=<next_since>` | `{ server_time, events[], next_since, state: { cumulative_steps, since_last_rest_min } }`。初回は `since` 省略。`events` は最大60秒1件 |

> 依存 **B-301 / B-302 は未実装**。本タスクは api.md の契約に沿って型・UI・テストを書き、実際の取得は B-301/B-302 の完了後に結線する（Vitest は mock fetcher で動かす）。

### デザイン参照（必読）

原本は **`docs/design/ui-design-v2.pen`**（人間の指示により v2 を正とする。**当日画面専用フレームが v2 にのみ存在**）。
**対応フレームは `PC / today` と `SP / today`。** 既存の `docs/design/ui-design.pen` には当日画面フレームが無いため使用しない。

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `PC / today` |
| 対応フレーム（SP） | `SP / today` |
| 実装する範囲 | **両方**（SP 390px を基準に組み、`md` 以上で PC の左右2カラム［Flow Column＋Side Column］へ。F-203 と同方針） |
| 使う共通コンポーネント | `C / Notice`（`GTThr`）→ `src/components/notice/notice.tsx`（新規）。バリアントは `Notice バリエーション` の `fill`/`icon`/色を参照<br>`C / Plan Step`（`K6EtC`）→ `src/components/plan/plan-step.tsx`（新規・当日状態対応）<br>`C / Rest Button`（`WZeLV`）→ 既存 `plan-card.tsx` と同様に disabled 表示<br>`C / Score Meter`（`vE8px`）→ 当日では未使用（recommend で使用済みの `score-meter.tsx` を利用しない）<br>`C / Loading`（`C / Loading`）→ loading の実体 |
| 使うトークン | `$ground`(#F4F1E9) / `$surface`(#FFFFFF) / `$surface-2`(#FAF7F0) / `$line`(#E4DDCB) / `$primary`(#16425B) / `$on-primary`(#FFFFFF) / `$primary-tint`(#E2EBF0) / `$accent`(#D9532E) / `$accent-tint`(#FBE9E2) / `$good`(#2E7D5B) / `$good-tint`(#E3F0E9) / `$warn`(#9A6712) / `$warn-tint`(#F7EDDA) / `$high`(#C0432B) / `$high-tint`(#F7E3DE) / `$ink`(#211D17) / `$ink-soft`(#5E574A) / `$r-md`(14) / `$r-lg`(20)<br>→ Tailwind: `bg-ground` / `bg-surface` / `bg-surface-2` / `border-line` / `bg-primary`/`text-on-primary` / `bg-primary-tint` / `bg-accent-tint`/`text-accent` / `bg-good-tint`/`text-good` / `bg-warn-tint`/`text-warn` / `bg-high-tint`/`text-high` / `text-ink` / `text-ink-soft` / `rounded-[20px]` |
| デザインに無い状態 | **loading**: ルーム詳細取得中は `C / Loading`（`aria-busy`）<br>**error**: ルーム詳細・live・plans の取得が 401/404/通信断のとき、`C / Notice` の **エラーバリアント（high）** で「つながりませんでした。電波のよいところで もう一度 おためしください。」＋「再読み込み」ボタン（`mutate`）<br>**非traveling**: `phase` が `traveling` 以外のとき「まだ当日ではありません。当日にお ひらきください。」を表示<br>**空（events が0件）**: `C / Notice` 自体を出さない（通知エリア非表示） |
| デザインと AGENTS.md が食い違う点 | **歩数カードのラベル**: デザインは「みんなの平均 歩数」だが、api.md の `state.cumulative_steps` は本人の値のため、**「あなたの歩数」に修正**する（人間と合意済み・匿名性に反する表記を避ける） |

### デザインに無い / 追加の決め事

- **進捗バー（Card 歩数）**: 目標値 = 選択プランの `breakdown.steps`。`state.cumulative_steps / breakdown.steps` を割合で塗る。<0 は 0%、>100% は 100% にクランプ。メモ文言は「きょうの めやす {目標歩数}歩 に 近づいています。」を基本とし、目標到達時は「きょうの めやすに たりました。」
- **`server_time` の現在地判定**: `server_time`（datetime）と `timeline[].start_at`（`HH:MM`）の時刻を 'HH:MM' 同士で比較。**未達の最初の行程**を現在地、その1つ後を「つぎに」とする。現在地の行程終了（`start_at + duration_min`）後は次の行程が現在地になる（実装詳細は `/impl` で判定関数を純粋関数化して単体テストする）

## 4. データモデル / 型

```ts
// frontend/src/lib/api.ts に追加
// LiveEventType は api.md §schema `EventType` のうち live イベントで使用する4種に対応。
// 画面では各 type が `C / Notice` のバリアント（heat_warning=high、他=warn）に割り当たる。
export type LiveEventType =
  | "rest_suggestion"
  | "pace_gap"
  | "heat_warning"
  | "weather_change";

export type LiveEvent = {
  event_id: string;      // ev_ + 連番
  type: LiveEventType;
  created_at: string;    // datetime。画面では未使用だが、型は api.md の真の契約を反映する
  message: string;       // 画面に出す平易な本文（「そろそろ休憩しませんか」など）
  action: Record<string, unknown> | null; // 画面では直接表示しない
};

export type LiveState = {
  cumulative_steps: number;  // 本人の累積歩数
  since_last_rest_min: number; // 最終休憩からの経過（分）。画面では「あなたの歩数」カードの直後に補足として出す
};

export type LiveResponse = {
  server_time: string;        // 仮想時刻（datetime）
  events: LiveEvent[];        // 最大60秒1件
  next_since: string;         // 次回の ?since= に渡す
  state: LiveState;
};

// 当日の現在地判定（TodayStep の state を決める純粋関数）
export type TodayStepState = "past" | "current" | "future";

// 各行程の state を決める純粋関数。testspec T-11 が単体テストの対象。
// server_time が [start_at, start_at + duration_min) に含まれる行程を current、
// それ以前を past、それ以後（未達の最初）を future とする。start_at 昇順前提。
export function nameToTodayStepState(
  serverTime: string,
  timeline: TimelineItem[],
): TodayStepState[];

export function fetchLive(roomId: string, since: string | null): Promise<LiveResponse>;
// GET /rooms/{id}/live。since が null なら ?since を付けない（初回）
```

## 5. 処理の流れ

1. `/rooms/[id]/live` へアクセス。`page.tsx`（Server）が `params.id` を読み `<Today roomId={id} />` を描画
2. `Today`（Client）は `fetchRoom(roomId)` を `useSWR` で取得し、`phase` を確認
3. `phase !== "traveling"` → 「まだ当日ではありません」を表示して終了（live ポーリングは開始しない）
4. `phase === "traveling"` のとき:
   - `fetchPlans(roomId)` から選択プラン（`plan_id === selected_plan_id`）を取り、`timeline`・`breakdown.steps` を得る
   - `useSWR<LiveResponse>(liveKey, /* インライン fetcher */ () => fetchLive(roomId, sinceRef.current), { refreshInterval: 2000 })`
   - レスポンス到着ごとに `sinceRef.current = data.next_since` を更新
5. `useEffect` で `visibilitychange` を監視し、`visible` になったら `liveMutate()` と `plansMutate()`（必要な方）を呼ぶ（iOS スリープ復帰対策）
6. 表示:
   - `server_time` と `timeline[].start_at` を比較して、各行程の `state`（past / current / future）を算出
   - **Card いま**: current の行程名＋「つぎは HH:MM <次の行程名>」（current が無ければ「予定はすべておわりました」）
   - **Card きょうのながれ**: timeline 全件を `TodayStep` で描画（past=「おわりました」/ current=「いま ここ」/ future）
   - **Card 歩数**: `state.cumulative_steps` を「あなたの歩数」値に、進捗バー目標を `breakdown.steps` に表示。`since_last_rest_min` を補足表示
   - **Notice**: `events` の**最後の1件**を `event.type` に応じたバリアントの `Notice` で表示（events 空なら非表示）
   - **Btn Rest**: disabled で表示
7. `visibilitychange` での `mutate` 後、次の poll で差分（`since`）だけを取り、新イベントがあれば Notice を更新

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `GET /rooms/{id}` が 401 / 404 / 通信断 | `ApiError` / `TypeError` | `C / Notice` エラーバリアント（high）「つながりませんでした。電波のよいところで もう一度 おためしください。」＋「再読み込み」ボタン（`roomMutate`） |
| `GET /rooms/{id}` で `phase` が `traveling` 以外 | — | 「まだ当日ではありません。当日にお ひらきください。」 |
| `GET /live` が 4xx/5xx / 通信断（ポーリング中） | `ApiError` / `TypeError` | 同エラーバリアントの `C / Notice` で表示＋「再読み込み」（`liveMutate`）。画面が真っ白にならないこと |
| `GET /plans` が失敗（選択プラン取得不可） | `ApiError` / `TypeError` | 同エラーバリアントで「行程を よみこめませんでした。もう一度 おためしください。」＋「再読み込み」 |
| `events` が空（通知なし） | — | `C / Notice` を出さない（通知エリア非表示） |
| 選択プランが `plans` に見つからない | — | 「行程を よみこめませんでした。もう一度 おためしください。」 |

> 専門用語（認証エラー / 500 / event_id 等）を画面に出さない。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | `state.cumulative_steps`（本人）は自分にのみ返る api.md の live レスポンスを使う。他メンバーの個人値は取得しない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | メンバー一覧は取得・表示しない。件数（joined_count）は出さない |
| 3 | `PUT /constraint` はエコーバックしない | しない | 制約送信はしない |
| 4 | 通知に個人名を含めない | **する** | `GET /live` の `events[].message` は既に「そろそろ休憩しませんか」「少し間隔が開いています」等の集団文言。**個人名・「○○さんが」等を追加で合成しない**。`since_last_rest_min` も本人の値のみ |

> tasks.md F-301 注意「`visibilitychange` で復帰時に即時再取得する」を §5-5 / §5-7、`C / Notice` のエラー扱いで満たす。
> AGENTS.md §2「通知に個人名を含めない」を §7 で満たす。

## 8. 完了条件

- [ ] `docs/tasks.md` F-301 の完了条件（確定した旅程の進行表示、2秒ポーリングで通知を受信）を満たす
- [ ] `testspec-F-301.md` の全項目が通る
- [ ] `phase === "traveling"` のときだけ live をポーリングしている（非travelingでも安全）
- [ ] 2秒ポーリングと `visibilitychange` 復帰時 `mutate` を実装している
- [ ] 匿名性の4原則に違反していない（§7）
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] `cd frontend && npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` がすべて通る
- [ ] スマホ幅（390px）で横スクロールが出ない

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| ルート | `/rooms/[id]/live` を新規作成 | 当日モード専用の別画面（人間と合意済み）。F-204（`/rooms/[id]` 確定画面）とは分離 |
| デザイン原本 | **`docs/design/ui-design-v2.pen`** の `PC / today` / `SP / today` を正とする | 当日画面フレームは v2 にのみ存在（人間の指示により v2 に従う） |
| 旅程データ取得 | `GET /rooms/{id}/plans`（`fetchPlans`）から `selected_plan_id` に一致するプランの `timeline`・`breakdown.steps` を使う | `GET /live` は `state` と `events` のみで行程を含まない（人間と合意済み） |
| traveling 判定 | `GET /rooms/{id}` の `phase === "traveling"` で分岐（conditional fetching）。非travelingは「まだ当日ではありません」 | `GET /live` の非traveling時挙動は B-302 未定義のため（人間と合意済み） |
| ポーリング方式 | SWR `refreshInterval: 2000` ＋ `useRef` で `next_since` を保持し、インライン fetcher で `?since` を渡す | frontend/AGENTS.md の「SWR を使う」方針と `since` 差分取得を両立（人間と合意済み） |
| visibilitychange | `useEffect` で監視し `visible` で `mutate()` | iOS スリープでポーリングが止まる対策（tasks.md 注意） |
| 現在地判定 | `server_time` と `timeline[].start_at` を比較（最先の未達行程＝現在地・次＝「つぎに」） | デザインの Now Card ／「きょうのながれ」の進行表示に対応 |
| 歩数カードの値 | `state.cumulative_steps`（本人）を表示し、ラベルを「あなたの歩数」に修正。目標＝`breakdown.steps` | api.md の値とデザインラベル「みんなの平均 歩数」が食い違うため（人間と合意済み） |
| 通知表示 | 受信 `events` の**最新1件**を `C / Notice` で type 別バリアント表示。空なら非表示 | デザインは単一 `C / Notice`。切替 UI はデザインに無い |
| 通知バリアント | `rest_suggestion`/`pace_gap`/`weather_change`=warn、`heat_warning`=high、エラー=high | `Notice バリエーション` の warn/high を type で割り当て |
| Btn Rest | disabled で表示 | F-301 の依存は B-302 のみ。休憩追加は B-401 / F-401 の担当（人間と合意済み） |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `GET /rooms/{id}/live` の実レスポンス（`state.cumulative_steps` / `events[].action` 等の実在・`server_time` の形式）確認 | backend（B-301 / B-302） | F-301 /impl 後の実結線。Vitest は api.md 契約の mock で先行 |
| `GET /live` の非traveling時挙動（422 or 200）確認 | backend（B-302） | F-301 は phase 分岐で回避するため、実結線時に整合を確認 |
| `timeline[].start_at` が `HH:MM` 固定か（日跨ぎ・`server_time` との比較方法） | backend（B-202） | F-301 /impl 時。`HH:MM` 同士の文字列比較を前提に、実データで検証 |