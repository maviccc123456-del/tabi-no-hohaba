---
task_id: F-302
title: 操作卓UI
layer: frontend
stage: 3
depends_on: [B-301, F-101]
target_files:
  - frontend/src/app/console/page.tsx
  - frontend/src/components/console/ConsolePanel.tsx
  - frontend/src/lib/api.ts
  - frontend/src/app/console/ConsolePanel.test.tsx
test_command: cd frontend && npm test
---

# devspec-F-302 — 操作卓UI

## 1. 目的（なぜ作るか）

シニア向けアプリ（シニア層向け）のデモ当日モードを演出するため、オペレータ専用の「操作卓」画面を提供する。
審査員には見せない内部ツールであり、歩数の注入・仮想時刻の前進・デモデータのリセットをボタン操作で行う。
`GET /live`（B-302）が未実装の間も、`_mock/*` のレスポンス（`server_time` / `cumulative_steps` / `triggered_events`）を
操作卓上で直接確認できるようにし、当日モードの進行をデモの前に確かめられるようにする。

## 2. スコープ

### やること
- `/console` ページ（オペレータ専用・審査員非表示）を新設する
- 操作対象ルームの **`room_id` を直接入力**（選択式ではなく）できる入力欄を置く
- 3つの操作ブロックを実装する:
  - 歩数注入: `POST /_mock/steps`（`room_id` / `member_index`(任意=全員) / `add_steps`）
  - 時刻送り: `POST /_mock/clock`（`room_id` / `advance_min`）
  - リセット: `POST /_mock/reset`（リクエストなし）
- 歩数注入・時刻送りのレスポンスに含まれる `triggered_events[]` をタグとして表示する
- 実行結果（`server_time` / `cumulative_steps`）を表示する
- リセットは不可逆操作のため、実行前に confirm を挟む
- `_mock/*` の API 呼び出し関数を `frontend/src/lib/api.ts` に追加する

### やらないこと
- `_mock/*` バックエンド実装の配線修正（`main.py` のルーター登録。**別backend担当が対応**）
- `GET /rooms/{id}/live`（B-302, 別タスク）の実装・呼び出し。操作卓は `_mock/*` レスポンスのみを表示する
- `GET /rooms` によるルーム一覧取得・選択式 UI（URL パラメータや localStorage 参照を使わない）
- 高齢者向けのデザインデザインティック（`DESIGN.md` / `ui-design.pen`）の適用。**オペレータ向け画面なので shadcn デフォルトで組む**
- 当日画面（F-301）へのポーリング接続・`visibilitychange` ハンドリング
- 外部サービス連携・外部API呼び出し

## 3. インターフェース

### 画面・コンポーネント（frontend の場合）

| 項目 | 内容 |
|---|---|
| ルート | `/console` |
| Server / Client | Client Component（`"use client"`）。操作・状態を持つ `ConsolePanel` を葉のクライアントコンポーネントにし、`page.tsx` は薄いラッパーにする |
| 呼ぶAPI | `POST /_mock/steps` / `POST /_mock/clock` / `POST /_mock/reset` |
| 状態 | error: APIエラー（`ApiError`）のメッセージ・ステータスをそのまま表示。loading: 実行中は該当ボタンを disabled に |
| props | なし（`ConsolePanel` は `room_id` を内部 state で保持） |

### デザイン参照（frontend の場合・必須）

**オペレータ向け・審査員非表示のため、`ui-design.pen` / `DESIGN.md` のデザイントークンは適用しない。**

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | なし（`.pen` に操作卓フレームは存在しない） |
| 対応フレーム（SP） | なし |
| 実装する範囲 | デスクトップ想定・レスポンシブ（`max-w` で中央寄せ） |
| 使う共通コンポーネント | `Button` → `src/components/ui/button.tsx`（shadcn）。装飾不要 |
| 使うトークン | なし（shadcn デフォルト） |
| デザインに無い状態 | loading: 実行中はボタン disabled / error: 赤枠ボックスに `ApiError` メッセージ表示 / 空: — |

> 根拠: `docs/tasks.md` F-302 の注意「審査員には見せない画面。装飾は不要」。この画面は `ui-design.pen` に存在しないため、デザインフレーム対応不要と判断する。

## 4. データモデル / 型

`frontend/src/lib/api.ts` に追加する（docs/api.md §7 準拠）:

```ts
export type MockEventType =
  | "rest_suggestion"
  | "pace_gap"
  | "heat_warning"
  | "weather_change";

export type MockStepsBody = {
  room_id: string;
  member_index?: number | null; // null で全員
  add_steps: number;
};
export type MockClockBody = {
  room_id: string;
  advance_min: number;
};
export type MockStepsResult = {
  cumulative_steps: number[];
  triggered_events: MockEventType[];
};
export type MockClockResult = {
  server_time: string;
  triggered_events: MockEventType[];
};
export type MockResetResult = { reset: boolean };
```

### API 呼び出し関数（`apiFetch` を使う）
- `addMockSteps(body): Promise<MockStepsResult>` → `POST /_mock/steps`
- `advanceMockClock(body): Promise<MockClockResult>` → `POST /_mock/clock`
- `resetMock(): Promise<MockResetResult>` → `POST /_mock/reset`

`apiFetch` は既存実装（`frontend/src/lib/api.ts:20`）を再利用し、`credentials: "include"` でセッションを送る。

## 5. 処理の流れ

### 歩数注入
1. ユーザーが `room_id` / `add_steps` / `member_index`（任意）を入力
2. 実行ボタン押下 → `addMockSteps({ room_id, add_steps, member_index })` を呼ぶ
3. 成功 → `cumulative_steps` と `triggered_events[]` を表示
4. 失敗 → `ApiError` のメッセージ・ステータスをエラーボックスに表示

### 時刻送り
1. `room_id` / `advance_min` を入力
2. `advanceMockClock({ room_id, advance_min })` を呼ぶ
3. 成功 → `server_time` と `triggered_events[]` を表示

### リセット
1. 実行ボタン押下 → `window.confirm` で確認
2. OK → `resetMock()` を呼ぶ。成功で操作結果をクリア

### 入力値の扱い
- `member_index` が空文字なら `null`（全員に加算）として送る
- `add_steps` / `advance_min` は `Number()` で数値化して送る

## 6. 異常系の扱い

オペレータ向けのため**生の `ApiError` メッセージ（HTTPステータス含む）をそのまま表示する**。
日本語への翻訳・役訳は行わない（AGENTS.md §8 の日本語ルールはユーザー向け画面の話であり、審査員非表示の操作卓は対象外）。

| 状況 | 表示 |
|---|---|
| 401（セッションなし） | `ApiError` のメッセージ |
| 409（phase が `traveling` でない） | `ApiError` のメッセージ |
| 400 / 422（入力値不正） | `ApiError` のメッセージ |
| ネットワークエラー | `fetch` 由来の `Error` メッセージを表示 |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | `_mock/*` は `member_index` の歩数値のみで、制約内容は扱わない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | 操作卓は端末番号で区別するだけ。個人名・個人制約を表示しない |
| 3 | `PUT /constraint` はエコーバックしない | しない | 制約を送受信しない |
| 4 | 通知に個人名を含めない | しない | `triggered_events` はイベント種別のみ表示 |

## 8. 完了条件

- [ ] `/console` が開き、3つの操作（歩数注入 / 時刻送り / リセット）ができる
- [ ] `POST /_mock/steps` / `_mock/clock` / `_mock/reset` が正しく呼ばれ、レスポンスが表示される
- [ ] `triggered_events[]` が表示される
- [ ] リセット前に confirm が挟まれる
- [ ] `testspec-F-302.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない（制約・個人名を扱わない）
- [ ] `npm run lint` / `typecheck` / `test` が通る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| ルートパス | `/console` | tasks.md の注意どおり、審査員非表示の別画面 |
| room_id の入力 | 直接入力（選択式にしない） | `GET /rooms` は参加中ルームしか返さない。デモ対象を任意にするため |
| デザイン | shadcn デフォルト。DESIGN.md /.pen 非適用 | オペレータ向け・装飾不要。老眼向けトークンは不要 |
| triggered_events 表示 | 表示する | デモ進行状況をオペレータが確認できるように |
| エラー表示 | 生メッセージ | オペレータ向け。翻訳不要。日本語ルールの対象外 |
| リセット | confirm を挟む | 不可逆操作のため |
| 当日画面 (F-301) との接続 | しない（B-302 待ち） | B-302 未実装のため `_mock/*` レスポンス表示に留める |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| B-302（`GET /live`）実装後の、当日画面への接続方法 | backend担当 | B-302 実装後 |