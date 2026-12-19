---
task_id: F-301
test_files:                    # テストを実装するファイル。/impl がここにだけテストを書く
  - frontend/src/app/rooms/[id]/live/today.test.tsx
  - frontend/src/components/plan/plan-step.test.tsx
  - frontend/src/lib/api.test.ts
test_command: cd frontend && npm test
---

# testspec-F-301 — テスト仕様（当日画面）

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

対象画面: `/rooms/[id]/live`。`GET /rooms/{id}`（phase 判定）と `GET /rooms/{id}/live`（2秒ポーリング・since 差分）と
`GET /rooms/{id}/plans`（確定プランのタイムライン・歩数目標）を使用する。
**B-301 / B-302 は未実装**のため、テストは `fetchRoom` / `fetchLive` / `fetchPlans` を `vi.mock` した
「api.md 契約の mock」で書く。SWR の `refreshInterval` は `fakeTimers` で進める。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `fetchRoom` が `phase:"traveling"` を返す。`fetchPlans` が `selected_plan_id:"p_easy"` のプランで `timeline`（過去1・現在1・未来1）と `breakdown.steps=5000` を返す。`fetchLive` が `events:[]`・`state.cumulative_steps=4200`・`next_since:"s2"` を返す | 画面を描画する | 「きょうの 旅」と時計「いま HH:MM」、現在地の行程名、進捗バーが表示される。`fetchLive` が**初回は `?since` を付けずに**呼ばれた（インデックス0の呼び出し引数が `since=null`） |
| T-02 | 正常 | T-01 と同じ mock を返す。さらに2回目の `fetchLive` が `next_since:"s3"`・`events:`[`rest_suggestion`] を返す | 画面を描画してから `refreshInterval`（2000ms）を進める | 2回目の `fetchLive` は**前回の `next_since`（"s2"）を `?since` に付けて**呼ばれた。`rest_suggestion` の `event.message`（例「そろそろ休憩しませんか」）が画面上に表示される |
| T-03 | 正常 | `fetchRoom` が `phase:"traveling"` を返す。`timeline` が `start_at` 昇順で並び、`server_time` が現在行程の途中を指す | 画面を描画する | 現在の行程に「いま ここ」、その前の行程に「おわりました」、後ろの行程に通常表示が付く。Now Card に現在地の名前と「つぎは HH:MM <次の行程名>」が表示される |
| T-04 | 正常 | `events` が `[heat_warning]`（`message:"暑さ指数が高くなります"`）を返す | 画面を描画する | `heat_warning` の `event.message`（「暑さ指数が高くなります」）が `role="alert"` の `C / Notice` に表示され、その Notice のバリアントが `high`（エラー/高温強調）である（`data-notice-variant="high"`） |
| T-05 | 正常 | `events:[]`（通知なし）を返す | 画面を描画する | 「きょうの ながれ」と「あなたの歩数」カードは表示されるが、`C / Notice`（通知エリア）は1つも**描画されない** |
| T-06 | 正常 | T-01 の成功 mock で描画した後、`document.visibilityState` を `"visible"` にする | `visible` のとき `visibilitychange` イベントを発火させる | `fetchLive` が**即時**（`refreshInterval` を待たずに）再呼び出しされる（呼び出し回数が1回増える） |
| T-07 | 異常 | `fetchRoom` が `phase:"collecting"` を返す | 画面を描画する | 「まだ当日ではありません。当日にお ひらきください。」を含む文言が表示される。**`fetchLive` は一度も呼ばれない**（call 数が0） |
| T-08 | 異常 | `fetchLive` が `ApiError(500)` を投げる（`fetchRoom`・`fetchPlans` は成功） | 画面を描画する | 通知エリアが消えず、`role="alert"` の Notice（high バリアント）に「つながりませんでした。電波のよいところで もう一度 おためしください。」を含む文言と「再読み込み」ボタンが表示される。記事カード（きょうのながれ）は表示されたまま |
| T-09 | 異常 | `fetchRoom` が `ApiError(401)` を投げる | 画面を描画する | 上記エラーバリアントの Notice に「もう一度 おためしください」を含む文言と「再読み込み」ボタンが表示される。現在地・タイムラインは描画されない |
| T-10 | 境界値 | `state.cumulative_steps=5200`（目標 `breakdown.steps=5000` を超過） | 画面を描画する | 「あなたの歩数」の値が「5,200歩」と表示される。進捗バーの塗り幅が 100% を超えておらず、`role="progressbar"` の `aria-valuenow` が `100`（クランプ）になる |
| T-11 | 境界値 | `nameToTodayStepState`（現在地判定の純粋関数。`devspec` §5-4 参照）を、`start_at` が昇順の3行程で `server_time` が**現在行程の途中**（`start_at <= server_time < start_at + duration_min`）を指して呼ぶ | 各行程に `nameToTodayStepState(server_time, timeline)` を適用する | 現在行程が `"current"`、その前が `"past"`、その次が `"future"` になる。境界として、`server_time` が現在行程の `start_at + duration_min` をちょうど過ぎたとき、当行程は `"past"` になり、次の行程が `"current"` に繰り上がる |

## 匿名性の検証（AGENTS.md §2 原則4：通知に個人名を含めない）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-12 | 正常 | `fetchLive` が `events:[{ type:"pace_gap", message:"少し間隔が開いています" }]` を返す | 画面を描画する | `pace_gap` の `event.message`（「少し間隔が開いています」）がそのまま通知に表示される。画面に個人名や「○○さんが」「どなたが」等の**個人特定文言が存在しない**（`pace_gap` 由来の文言に「さん」「名前」を含まない）。また「みんなの平均 歩数」という文言は**表示されず**、代わりに「あなたの歩数」が表示される |

## テスト対象外（このタスクでは確認しない）

- `POST /rooms/{id}/plans/{pid}/rests`（休憩追加）の実動作。**F-401 / B-401 の担当**。本タスクでは `ここで休憩を入れる` ボタンが `disabled` であることのみ確認してもよい
- 操作卓 UI（歩数注入・時計送り）。**F-302 / backend `_mock/*` の担当**
- 確定画面（`/rooms/[id]`）。**F-204 の担当**
- `GET /rooms/{id}/live` / `GET /rooms/{id}/plans` の実バックエンド整形（B-302 / B-202 の担当。未実装のため mock で検証）
- Tailwind の実際のスタイル色の再現（visual は /review でデザイン対比確認）
- 通知の複数件履歴表示・切り替え（本タスクは最新1件のみ。実装しない方針）