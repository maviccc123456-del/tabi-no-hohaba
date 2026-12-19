---
task_id: F-206-fix
title: 決定前ページの confirmed 時 purpose保存スキップ（409修正）
layer: frontend
stage: 2
depends_on: [F-206, B-205, B-204]
target_files:
  - frontend/src/components/room/BeforeRoom.tsx
  - frontend/src/components/room/BeforeRoom.test.tsx
test_command: >-
  cd frontend && npm test; cd ../backend && source .venv/bin/activate && pytest -q
---

# devspec-F-206-fix — 決定前ページの confirmed 時 purpose保存スキップ（409修正）

## 1. 目的（なぜ作るか）

`POST /confirm` で `phase` が `confirmed` に移った後も、決定前ページ（`BeforeRoom`）に
目的アンケートの保存ボタン（「えらんだ内容で プランを見る」）が表示され続けるため、
押すたびに `PUT /purpose` が backend の `409 ALREADY_CONFIRMED` を返してループする。

- **409**: `BeforeRoom.handleNext` が confirmed でも無条件に `savePurpose` を呼んでしまう（B-205 の `save_purpose` は `collecting` の間だけ許可）。room-page.tsx:12 の `BEFORE_PHASES=["collecting","confirmed","planning"]` により confirmed の部屋も BeforeRoom を描画し続けるため、CTA を押すたびに 409 が連発する。**これが実際に再現する唯一のバグ。**
- **422（参考・実在しない）**: `GET /plans` は `PLAN_ACCESSIBLE_PHASES`（phases.py:24-30）に `confirmed` を含み、`confirm_room` は `db.commit()` で原子的に `phase=confirmed` にする。よって confirmed になった部屋の plans は**無条件で 200** になり、422 はコード上再現しない。spec の注記・回帰担保のみに留め、実装対象としない。

シニア層が「確定したのに再度保存しようとして失敗し続ける」状況は、
「迷わず安心して前に進める」というプロダクトコンセプトを損ねる。確定後は
目的フォームを再保存せず、推薦ページへすんなり導くことが本タスクの課題。

## 2. スコープ

### やること
- `BeforeRoom.handleNext` で、`room.phase === "confirmed"` のときは `savePurpose` を**スキップ**し、直接 recommend へ遷移する（再確定になる `POST /confirm` も呼ばない）
- `confirmed` 時は目的フォームの選択肢変更を無効化（読み取り専用）し、「すでに確定済みです」を明示
- `GET /plans` の 200（`relaxation.message` 表示を含む）は既存挙動の**回帰担保**としてのみ扱う（recommend は改修しない）

### やらないこと
- `docs/api.md` の API 形状変更（B-205 / B-204 / 5-1 の仕様は変更しない）
- backend の `save_purpose` の phase 制約を緩める（`confirmed` でも保存可能にする）— **匿名性・プロダクトの確定概念を壊すため許可しない**
- F-207 の phase 分岐の全面改修（confirmed の表示先を recommend から変えない）
- `GET /live` / 当日モード（段3）への介入

## 3. インターフェース

### 画面・コンポーネント（frontend の場合）

| 項目 | 内容 |
|---|---|
| ルート | `/rooms/[id]`（room-page → BeforeRoom）、`/rooms/[id]/recommend` |
| Server / Client | `BeforeRoom` は Client（既存）。変更は Client 内のロジックのみ |
| 呼ぶAPI | `PUT /rooms/{id}/purpose`（collecting のみ） / `POST /rooms/{id}/confirm`（collecting のみ） / `GET /rooms/{id}/plans`（confirmed でも 200・改修対象外） |
| 状態 | confirming: 常に表示（confirmed では保存スキップ）。error: 409 が出た場合は発生しないことを期待 |
| props | `BeforeRoom({ room: RoomDetail })`。`room.phase` / `room.is_organizer` を分岐に使用 |

> 変更点は `docs/api.md` を書き換えない（B-205 / B-204 のレスポンス形状は現状維持）。

### デザイン参照（frontend の場合・必須）

原本は `docs/design/ui-design.pen`。確認済みフレーム:

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `PC / room (プラン決定前)` |
| 対応フレーム（SP） | `SP / room (プラン決定前)` |
| 実装する範囲 | 両方（共通コンポーネントのロジック変更） |
| 使う共通コンポーネント | `C / Button Primary` → `src/components/ui/big-button.tsx`（既存） |
| 使うトークン | 既存 `BeforeRoom` のトークンを流用（`text-primary` / `bg-surface` 等）。新規トークンは追加しない |
| デザインに無い状態 | confirmed 時の「保存スキップ」はデザイン追加ではなく、既存 CTA の文言と disabled で示す |

> デザインとの食い違いが発生した場合は `frontend/AGENTS.md` / `frontend/DESIGN.md` を正とする大前提で、軽微な確認は spec 内で人間に再確認する。

## 4. データモデル / 型

変更なし。`Purpose` / `RoomDetail` / `RoomPhase` の現状型を維持する。

```
// 既存（api.ts）
type RoomDetail = {
  phase: RoomPhase;        // "collecting" | "confirmed" | ...
  is_organizer: boolean;
  purpose: Purpose;
}
type Purpose = { places: string[]; activities: string[]; foods: string[] };
```

## 5. 処理の流れ

1. ユーザーが `/rooms/{id}` を開く（room-page）→ SWR で `GET /rooms/{id}` を取得
2. `room.phase` で分岐:
   - `collecting`: 現状どおり `BeforeRoom`（目的フォーム編集可、CTA 表示）
   - `confirmed`: `BeforeRoom` を表示しつつ、**目的フォームを読み取り専用**・CTA の文言を「プランを見る」に変更（`savePurpose` を呼ばない）
3. CTA 押下時:
   - `collecting`: `savePurpose` → `answered>=1` なら `confirmRoom` → `router.push('/recommend')`
   - `confirmed`: `savePurpose` をスキップ → 直接 `router.push('/recommend')`（purpose は確定済み・再確定不要）
4. `/recommend` は**今回改修しない**。`GET /plans` は `PLAN_ACCESSIBLE_PHASES` により confirmed でも 200 を返す既存挙動として、回帰担保のみ行う

## 6. 異常系の扱い

| 状況 | 現状の返り値 | 本修正での振る舞い |
|---|---|---|
| confirmed で `PUT /purpose` を呼んだ場合 | 409 `ALREADY_CONFIRMED` | **画面からこの操作を発生させない**（フロントで保存スキップ）。万一発生しても frontend の `errorMessage()`（BeforeRoom.tsx:16-24）は backend の message 本文を読まず固定文「保存できませんでした。もう一度お試しください。」を返す。文言はこの実装に合わせ、spec 側で backend message を表示すると想定しない |
| confirmed で `POST /confirm` を呼んだ場合 | 409 `ALREADY_CONFIRMED` | confirmed 時は confirm を呼ばず recommend へ遷移（409 を出さない） |
| confirmed で `GET /plans` | 200（`PLAN_ACCESSIBLE_PHASES` に confirmed 含有） | 既存挙動。回帰担保のみ（改修対象外） |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | — |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | — |
| 3 | `PUT /constraint` はエコーバックしない | しない | — |
| 4 | 通知に個人名を含めない | しない | — |

> 本タスクは目的フォームの保存タイミングのみ。匿名性の4原則に触れる変更は一切しない。

## 8. 完了条件

- [ ] confirmed の部屋で目的フォームを保存しようとしても 409 が出ない（保存スキップ）
- [ ] collecting の部屋の従来フロー（保存→確定→遷移）が壊れていない
- [ ] `GET /plans` が confirmed で 200（`relaxation.message` 表示を含む）を返す既存挙動が回帰していない
- [ ] `testspec-F-206-fix.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時 message が日本語の平易な表現

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| confirmed 時の目的フォーム | 読み取り専用＋CTA を「プランを見る」に | 保存自体を避け 409 を出さない。入力欄を残しつつ次の導線を明示 |
| confirmed 時の `savePurpose` | スキップ | 目的は確定済み。再保存は B-205 で禁止 |
| confirmed 時の `GET /plans` | 改修しない（既存挙動で 200） | `PLAN_ACCESSIBLE_PHASES`（phases.py:24-30）に confirmed が含まれ、`confirm_room` の commit で原子的に confirmed になる。422 はコード上再現せず、回帰担保のみ |
| backend の `save_purpose` phase 制約 | 変更しない | 確定概念と匿名性を壊すため。フロントの呼び分けで解決 |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| 無し（レビュー Major1 / Minor1〜3 対応済み。実装対象は 409 のみ・BeforeRoom のみに確定） | — | — |