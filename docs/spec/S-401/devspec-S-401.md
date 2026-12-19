---
task_id: S-401
title: recommend ページで休憩を増やせるようにする
layer: shared
stage: 4
depends_on: [B-401, F-401]
target_files:
  - backend/app/services/plan_service.py
  - backend/app/api/routes/rooms.py
  - backend/tests/test_rests.py
  - frontend/src/components/plan/plan-card.tsx
  - frontend/src/app/rooms/[id]/recommend/recommend.tsx
  - frontend/src/components/plan/plan-card.test.tsx
  - frontend/src/app/rooms/[id]/recommend/recommend.test.tsx
test_command: "cd backend && pytest -q && cd ../frontend && npm test -- --run"
---

# devspec-S-401 — recommend ページで休憩を増やせるようにする

## 1. 目的（なぜ作るか）

`/recommend`（プラン比較）の各プランカードにある「休憩を1つふやす」ボタンは、
現状 `disabled` の仮置き（準備中）で、押しても何も起きない。
幹事が比較段階でも休憩を足して自分の納得いくプランに**手を加えられる**ようにし、
ボタンを機能させる。休憩は「疲れる前に休む」ための、身体的な負担を下げる操作であり、
デモ導入の助けにもなる。

AGENTS.md §2 の判断基準（**匿名性を守る > デモが動く > 美しさ > 拡張性**）に照らし、
匿名性を損なわず、確認済みの確定プラン動作（confirmed-plan からの休憩追加）を壊さないこと。

## 2. スコープ

### やること
- バックエンド: `POST /rooms/{id}/plans/{pid}/rests` を「未確定プラン（比較段階の3案）にも挿入可能」に拡張する。
  - 位置指定（`after_index` / `insert_at`）が**両方欠落**のときは、**スポットの境目だけを全探索して負担スコア最小になる位置に自動挿入**する（行程の分割はしない）。
  - 未確定プランは `generate_plans()` を再生成して timeline を用意し、**レスポンスにのみ返す（DB保存しない）**。
  - 確定プラン（`room.selected_plan_id` 一致）は従来どおり `selected_timeline` に挿入し DB 保存する。
- フロントエンド: `plan-card.tsx` の「休憩を1つふやす」ボタンを有効化する。
  - 押すと `insertRest(roomId, planId, {})`（位置指定なし）を呼び、**返り値で該当プランだけを `mutate` でローカル差し替え**する（confirmed-plan と同方式）。
  - **幹事（`isOrganizer`）限定**。非幹事には休憩ボタンを表示しない。
  - 押下中は多重送信防止を入れる。

### やらないこと
- 行程の**分割**挿入（`_insert_at_time` の「前半・休憩・後半」分割）。自動挿入はスポットの境目のみ。
- 位置指定 UI（「どこに休憩を入れるか選ぶ」画面）。位置はバックエンドが自動決定する。
- 休憩の**削除**（`DELETE .../rests/{index}`）。スコープ外（既存方針のまま）。
- プランの永続化スキーマ追加。未確定プランは保存しない。
- 公開領域（段6）の検索 API への対応。

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `POST /api/rooms/{id}/plans/{plan_id}/rests` |
| 認証 | 必要 |
| リクエスト | `after_index`（int, 任意）/ `insert_at`（HH:MM, 任意）/ `duration_min`（int, 既定30, 15〜60） |

**リクエスト形状の変更**: 従来は「`after_index` と `insert_at` の**どちらか必須**（両方欠落は `400 INVALID_INPUT`）」だったが、
**両方欠落を「自動挿入」** に変更する。確定プランでも未確定プランでも、両方欠落で自動挿入が効く。

明示的な位置指定（`after_index` 単独 / `insert_at` 単独）は従来挙動をそのまま維持する。

| 項目 | 内容 |
|---|---|
| 成功レスポンス | 200。`plan_id` / `burden_score`（再計算後）/ `breakdown` / `inserted`（挿入された rest アイテム）/ `timeline`（index 振り直し済み）。既存 `RestInsertResponse` と同じ形 |
| エラー | 401 / 404 / 422 / 400 / 409。`docs/api.md` 参照 |

**決定時の休憩引き継ぎ**：`POST /rooms/{id}/selection` の Request に `add_rest_count`（int・任意・既定 `0`、`0..20`）を追加する。幹事が `/recommend` で「休憩をふやす」を押した累積回数をここに渡し、`select_plan` は `generate_plans()` の素の timeline へ `apply_rest_count` を適用した結果を `selected_timeline` に保存する。

```python
class SelectionRequest(BaseModel):
    plan_id: str
    add_rest_count: int = Field(default=0, ge=0, le=20)
```

> `docs/api.md` が唯一の正。**本タスクで api.md の対象ケース変更（両方欠落→自動挿入、未確定対応、`POST /selection` の `add_rest_count`）が起きる。**
> api.md はエージェントが書き換えない方針のため、対象エントリ（5-2 / 5-4）の変更は**人間に依頼・確認**する（※今回 `add_rest_count` 分は人間に確認のうえ人側で反映済み）。

### 画面・コンポーネント（frontend の場合）

| 項目 | 内容 |
|---|---|
| ルート | `/rooms/[id]/recommend`（`Recommend` コンポーネント） |
| Server / Client | Client（既存 `"use client"` のまま） |
| 呼ぶAPI | `PATTERN /rooms/{id}/plans`（SWR 取得）＋ `insertRest(roomId, planId, {})` |
| 状態 | 追加時: 押下中はボタン多重送信防止 / 409: 「これ以上 休憩を ふやせません」/ その他失敗: 「休憩を 追加できませんでした。もう一度お試しください。」リセット対象 |

### デザイン参照（frontend の場合・必須）

| 項目 | 内容 |
|---|---|
| 対応フレーム | 既存の `plan-card` のボタン実装（`PlanCard`）をそのまま使う。分割・新規画面なし |
| 実装する範囲 | 既存コンポーネントの有効化のみ |

## 4. データモデル / 型

### バックエンド

`RestInsertRequest`（既存、変更なし）
```python
class RestInsertRequest(BaseModel):
    after_index: int | None = Field(default=None, ge=0)
    insert_at: str | None = None
    duration_min: int = 30
```

`RestInsertResponse`（既存のまま）
```python
class RestInsertResponse(BaseModel):
    plan_id: str
    burden_score: int
    breakdown: Breakdown
    inserted: TimelineItem
    timeline: list[TimelineItem]
```

### フロントエンド

`insertRest` は既存のまま：
```ts
export function insertRest(
  roomId: string,
  planId: string,
  position: RestInsertPosition, // { afterIndex } | { insertAt } 両方空で自動
  durationMin = 30,
): Promise<RestInsertResponse>
```

`RestInsertPosition = { afterIndex: number } | { insertAt: string }` → **recommend からは空オブジェクト相当は送れない**ため、
`insertRest` の第3引数を省略可能（`position?: RestInsertPosition`）にする等、**自動挿入を呼べるように調整する**。
→ 呼び出し側は `insertRest(roomId, planId)` として位置指定なしで呼ぶ。

## 5. 処理の流れ

1. フロント `PlanCard` の「休憩を1つふやす」ボタン → `Recommend` のハンドラ（幹事のみボタン表示、連打防止）
2. `insertRest(roomId, planId)`（位置指定なし）を呼ぶ → `POST /rests`
3. バックエンド `insert_rest`:
   - 認証・membership 検証（既存）
   - `duration_min` 範囲チェック（既存）
   - **`room.selected_plan_id` が設定済み（確定）**なら従来どおり `selected_timeline` に挿入・DB保存
   - **未確定**なら `generate_plans()` で再生成 → `plan_id` が3案に無ければ `404 PLAN_NOT_FOUND`。あればその timeline を元に自動挿入（DB保存なし）
   - 位置指定が両方欠落なら**自動挿入**: 各スポットの境目（`after_index` 相当の index の直後）すべてで挿入を試し、`_burden(breakdown)` が最小になる位置を採用
   - `_pick_rest_spot` で挿入する実在スポットを決定（`bookable`、未使用）。無ければ `409 NO_REST_SPOT`
4. レスポンス（`plan_id` / `burden_score` / `breakdown` / `inserted` / `timeline`）を返す
5. フロントが返り値で該当 `plan_id` のプランだけ差し替え（`mutate`）
6. **幹事がプランを決定** → `POST /selection` へ `{ plan_id, add_rest_count }`（`add_rest_count` は「休憩をふやした回数」の累積）を送る
7. バックエンド `select_plan`（`room_service`）:
   - `generate_plans()` で素の3案を再生成
   - 対象 `plan_id` の timeline へ **`apply_rest_count(room, timeline, count=add_rest_count)`** を適用（未確定 `/rests` と同一ロジック）
   - 結果を `room.selected_timeline` に**DB保存**し `phase=selected` へ
8. `GET /plans` / `GET /rooms/{id}` が `selected_timeline`（休憩込み）を返すようになり、**決定後も休憩が残る**

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 認証なし | 401 | もう一度リンクを開いてください |
| 非メンバー | 404 ROOM_NOT_FOUND | このご招待は期限が過ぎています |
| 対象 plan が3案に無い（未確定時） / 確定プランと不一致 | 404 PLAN_NOT_FOUND | この旅程は見つかりませんでした |
| duration_min 範囲外・不正 | 400 INVALID_INPUT | 入力内容をご確認ください |
| 休憩スポットが無い | 409 NO_REST_SPOT | これ以上 休憩を ふやせません（confirmed-plan の「休憩できる場所が見つかりませんでした」に寄せる） |
| その他失敗 | — | 休憩を 追加できませんでした。もう一度お試しください。 |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | 比較段階のプラン全体に対する操作であり、個人の制約回答を特定・返却しない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当しない | 追加レスポンスに members は含めない |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | 対象外 |
| 4 | 通知に個人名を含めない | 該当しない | 対象外 |

## 8. 完了条件

- [ ] 幹事が recommend で「休憩を1つふやす」を押すと、そのプランのみ `breakdown.rests` / `timeline` が増える
- [ ] 非幹事には休憩ボタンが表示されない
- [ ] 確定プランからの休憩追加（confirmed-plan）が従来どおり動く
- [ ] 幹事が recommend で休憩を足した後プランを決定すると、その休憩が `selected_timeline` に反映され、決定後も（GET /plans / GET /rooms/{id} に）残る
- [ ] `testspec-S-401.md` の全項目が通る
- [ ] エラー時に日本語の平易なメッセージが返る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 自動挿入の位置決定 | スポットの境目のみを全探索し、負担スコア最小の位置 | 実装が最も簡単。分割ロジックを持ち込まない |
| 両方欠落時の扱い | `400 INVALID_INPUT` → **自動挿入**に変更 | recommend から位置指定なしで呼ぶため |
| 未確定プランの保存 | DB保存しない（レスポンスのみ） | recommend は SWR `mutate` で再取得するため永続化不要。 |
| 確定/未確定の分岐 | `room.selected_plan_id` の有無で自動判定 | 既存動作を維持 |
| フロントの更新方法 | `insertRest` 返り値で該当 `plan_id` のみローカル差し替え | confirmed-plan と同パターン。即時反映 |
| 認可（非幹事） | 非幹事には休憩ボタンを非表示 | 決定ボタンとは別に「幹事のみ」で制御 |
| フロントの `insertRest` シグネチャ | 第3引数 `position` を省略可能にする | recommend からの自動挿入（位置指定なし）を可能に |
| 決定時に休憩を引き継ぐ | `POST /selection` へ `add_rest_count`（任意・0..20）を渡す | 未確定プランはDB非保存のため、決定時に `apply_rest_count` を再適用して `selected_timeline` へ反映する。count の数字だけ送り行程データは送らない（改ざん不可） |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| ~~`docs/api.md` 5-2 / 5-4 の対象ケース変更（自動挿入・未確定対応・`add_rest_count`）~~ | 人間（api.md はエージェントが書き換えない） | 実装前 → **反映済み**（人間の確認のうえ人側で編集） |