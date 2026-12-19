---
task_id: F-202
title: 回答待ち画面
layer: frontend
stage: 2
depends_on: [F-201, B-103]
target_files:
  - frontend/src/app/rooms/[id]/page.tsx
  - frontend/src/components/room/AnswerWaiting.tsx
  - frontend/src/components/room/AnswerWaiting.test.tsx
  - frontend/src/lib/api.ts
test_command: cd frontend && npm test
---

# devspec-F-202 — 回答待ち画面

## 1. 目的（なぜ作るか）

F-201 で全員が匿名で制約を回答する間、回答者は「あと何人待てばいいか」だけを知りたい。
実担当者は「4人中3人がこたえた」と答えるだけでよい。**この画面に個人の名前・顔・回答状況は一切出さない**ことで、
「まだ答えてないのは誰か」を探る空気を生まない。全員が答えたら自動でプラン画面へ進む導線を用意する。

## 2. スコープ

### やること
- `/rooms/[id]` ルートの新設（専用SP回答待ち画面。`md` 以上は中央寄せのレスポンシブ1実装）
- `GET /rooms/{id}` を SWR の `refreshInterval` でポーリングし、件数を自動更新する
- 「4人中 3人が こたえました」形式の件数カードを表示（answered_count / headcount）
- `answered_count === headcount` になったら `/rooms/[id]/plans` へ `router.replace` する
- `src/lib/api.ts` に `RoomDetail` 型と `fetchRoom(id)` を追加

### やらないこと
- **アバター・顔・イニシャル・名前・「誰が回答済みか」の表示。** 匿名性原則2を守るため、人数の件数のみ
- **アンケート本体（場所・やりたいこと・食べたいものの選択タイル）。** F-201 の担当
- **からだの調子（人体図タップ）。** F-201 の担当
- PC の `Card 回答のようす`（名前付き回答状況・プログレスバー・人数行）。**匿名性原則2に反するため実装しない。pen 側の修正を申し出る**
- プラン画面（F-203）本体。未実装なら自動遷移先は行き止まりでよい
- `C / Tab Bar`・`C / Status Bar` の実装（Web では再現しない方針）

## 3. インターフェース

### 画面・コンポーネント（frontend）

| 項目 | 内容 |
|---|---|
| ルート | `/rooms/[id]` |
| Server / Client | `page.tsx` は Server Component の薄い器。`"use client"` は `AnswerWaiting.tsx` リーフのみ |
| 呼ぶAPI | `GET /rooms/{id}`（SWR・key = `/rooms/{id}`・`refreshInterval` で2秒ポーリング） |
| 状態 | loading / error / 空データ を出し分ける（下表） |
| props | `AnswerWaiting({ roomId: string })`。router は `useRouter()` で取得 |

#### `GET /rooms/{id}`（`docs/api.md` 4-2 が唯一の正）

| フィールド | 型 | 説明 |
|---|---|---|
| `room_id` | `string` | — |
| `title` | `string` | — |
| `date` | `string` (date) | — |
| `area_name` | `string` | — |
| `headcount` | `int` | 作成時に確定した総人数 |
| `joined_count` | `int` | 参加済み人数 |
| `answered_count` | `int` | 回答済み人数 |
| `is_organizer` | `bool` | — |
| `my_answered` | `bool` | 自分が回答済みか |
| `plans_ready` | `bool` | — |
| `selected_plan_id` | `string \| null` | — |
| `phase` | `Phase` | — |

> **`members[]` を含めない。** 画面でも件数のみ扱う。

### デザイン参照（frontend 必須）

原本は `docs/design/ui-design.pen`。対応する部分は SP フレーム `SP / room (プラン決定前)` 冒頭の「Status Card」。
専用の「回答待ち」フレームは pen に存在しないため、Status Card の意匠を流用して最小限の待ち画面を組む。

| 項目 | 内容 |
|---|---|
| 対応フレーム（SP） | `SP / room (プラン決定前)` の **Status Card**（`iRki4`）のみ流用 |
| 対応フレーム（PC） | 専用フレームなし → SP 準拠のレスポンシブ（`md` 以上で中央寄せ・最大幅 600px） |
| 実装する範囲 | 両方（SP 390px 基準のレスポンシブ1実装） |
| 使う共通コンポーネント | なし（件数カードは空のタイルのみなので新規に組む。`ErrorNotice` はエラー時に流用） |
| 使うトークン | `bg-ground`(画面地) / `bg-dsurface` + `ring-1 ring-dhairline`(カード、`card-base`相当) / `text-dink`(見出し) / `text-dink-muted`(補助) / `font-head`(見出し) / `font-body`(本文) |
| デザインに無い状態 | loading: 画面地のみ＋「確認中…」テキストを中央に出し、件数は描画しない<br>error: `ErrorNotice`（`role="alert"`・「かくにんできませんでした。画面を更新してください。」）を件数カード位置に出し、ポーリングは続行しない<br>空: `headcount` が 0 以下は発生しない想定（モックデータ保証）。万一 0 なら「0人中 0人が こたえました」を出す（要因は呼び元） |
| デザインと AGENTS.md が食い違う点 | pen の PC フレーム `PC / room (プラン決定前)` の `Card 回答のようす` は**名前付き回答行**を描いており、匿名性原則2 と F-202 の注記「誰が未回答かを表示しない」に反する。→ **実装しない。** 件数のみを表示し、pen 側の修正を人間に申し出る |

## 4. データモデル / 型

```ts
// frontend/src/lib/api.ts に追加
export type RoomDetail = {
  room_id: string;
  title: string;
  date: string;
  area_name: string;
  headcount: number;
  joined_count: number;
  answered_count: number;
  is_organizer: boolean;
  my_answered: boolean;
  plans_ready: boolean;
  selected_plan_id: string | null;
  phase: RoomPhase;
};

export function fetchRoom(roomId: string): Promise<RoomDetail> {
  return apiFetch<RoomDetail>(`/rooms/${roomId}`);
}
```

## 5. 処理の流れ

1. `/rooms/[id]` にアクセス。`page.tsx`（Server Component）が `<AnswerWaiting roomId={params.id} />` を描画するだけの器を返す
2. `AnswerWaiting`（Client）が `useSWR<RoomDetail>(\`/rooms/${roomId}\`, fetcher, { refreshInterval: 2000 })` で部屋情報を取得する
3. `isLoading` のあいだは「確認中…」のみを描画する
4. 取得できたら件数カードに「{headcount}人中 {answered_count}人が こたえました」を表示し、2秒ごとに再検証する
5. `error` になったら件数カード位置に `ErrorNotice` を表示し、ポーリングを止める（`errorRetryCount` を0にし、無限再試行を防ぐ）
6. `answered_count === headcount` になったら `refreshInterval` を `undefined` にしてポーリングを止め、`router.replace(\`/rooms/${roomId}/plans\`)` を呼ぶ
7. 遷移先 `/rooms/[id]/plans` は F-203 未実装のため行き止まり（404 か未実装画面）でよい

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `GET /rooms/{id}` が 4xx | `ApiError` | かくにんできませんでした。画面を更新してください。 |
| `GET /rooms/{id}` が通信断 | `TypeError` | つながりませんでした。電波の良いところでお試しください。 |
| `roomId` が不正 / ルームなし | `ApiError(404)` | この旅行のページが見つかりません。もどってください。 |

> `AGENTS.md` §8 の方針に従い「認証エラー」「500」などの専門用語を画面に出さない。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | 制約APIを呼ばない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | **する** | レスポンスの `members` は扱わない。画面には**件数のみ**を出し、アバター・名前・「誰が回答済みか」を一切表示しない |
| 3 | `PUT /constraint` はエコーバックしない | しない | 制約APIを呼ばない |
| 4 | 通知に個人名を含めない | しない | 通知を扱わない |

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件「ポーリングで件数が更新される」を満たす
- [ ] `testspec-F-202.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない（特に原則2：件数のみ・名前なし）
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] `npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` がすべて通る
- [ ] スマホ幅（390px）で横スクロールが出ない

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 画面構成 | 専用SP回答待ち画面を新設し、`md` 以上で中央寄せ | pen に専用フレームがなく、連続した待ち状態として最小限に絞るため |
| 件数の分母 | `headcount`（作成時に確定） | `headcount` が総数の正。作成者は未参加でも既に数に入る想定 |
| 遷移 | 全員回答で `/rooms/[id]/plans` へ `router.replace` | デモの流れで回答→プラン提示へ続ける。F-203 未実装なら行き止まりでよい |
| アバター | 出さない。件数のみ | 誰が回答済みかを見せない（匿名性原則2） |
| PC対応 | SP 基準のレスポンシブ1実装 | 匿名性重視の簡素な画面であり、PC 専用UIは不要 |
| ポーリング方式 | SWR `refreshInterval`（2秒） | コードベース初のポーラー。`frontend/AGENTS.md` §2 が SWR を指定 |
| テストのバックエンド | B-103 未実装のため `vi.mock("@/lib/api")` ＋ fetch 相当のスタブ | F-101 と同じ方式。実装は実パス `/rooms/{id}` を叩く |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| PC フレームの `Card 回答のようす` が匿名性原則2に反する件 | pen 所有者（デザイン担当） | F-203 実装を始める前。件数のみ表示へ pen を直す |
| 遷移先 `/rooms/[id]/plans` の導線 | F-203 担当 | F-203 実装時 |