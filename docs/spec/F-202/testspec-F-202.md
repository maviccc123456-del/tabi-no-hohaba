---
task_id: F-202
test_files:
  - frontend/src/components/room/AnswerWaiting.test.tsx
test_command: cd frontend && npm test
---

# testspec-F-202 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## 前提（テストの土台）

- `vitest` + `@testing-library/react`（`frontend/package.json` に導入済み）
- `@/lib/api` の `fetcher` を `vi.mock("@/lib/api")` でモックする（`msw` は新規導入しない）
- `next/navigation` の `useRouter` をモックし、`replace` を `vi.fn()` で観測する
- SWR のキャッシュがテスト間で漏れないよう、各テストを `<SWRConfig value={{ provider: () => new Map() }}>` で包む
- ポーリングはフェイクタイマーで制御する。`refreshInterval` の再検証は `vi.advanceTimersByTime` で進めるか、モックの解決を直接変更してsimulate する
- `AliceTime` / 実時間に依存する表示（日付など）はこの画面で使わないため、日付は検証しない

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `fetcher` が `{ headcount: 4, answered_count: 3, my_answered: true, ... }` を返す | `<AnswerWaiting roomId="rm_1" />` を描画し、解決を待つ | 「4人中 3人が こたえました」という文言（空白正規化して比較）が1つ表示される |
| T-02 | 正常 | T-01 と同じ状態で解決済み | `answered_count` を 3 → 4 に変えてポーリングを再検証させる | 再検証後、`fetcher` が `/rooms/rm_1` に対して2回以上呼ばれ、文言が「4人中 4人が こたえました」に更新される |
| T-03 | 正常 | `fetcher` が `{ headcount: 4, answered_count: 4, ... }` を返す | `<AnswerWaiting roomId="rm_1" />` を描画し、解決を待つ | `router.replace` が引数 `"/rooms/rm_1/plans"` で1回呼ばれる |
| T-04 | 異常 | `fetcher` が `new ApiError(500, "...")` で reject する | `<AnswerWaiting roomId="rm_1" />` を描画し、reject を待つ | `role="alert"` の要素が1つ存在し、その `textContent` に「更新してください」が含まれる。件数カードは表示されない |
| T-05 | 異常 | `fetcher` が `new TypeError("network")` で reject する | `<AnswerWaiting roomId="rm_1" />` を描画し、reject を待つ | `role="alert"` の要素が1つ存在し、その `textContent` に「つながりませんでした」が含まれる |
| T-06 | 境界値 | `fetcher` が解決しない Promise を返す（確認中のまま） | `<AnswerWaiting roomId="rm_1" />` を描画する | 「確認中…」というテキストが1つ存在し、件数カードの文言は DOM に存在しない |
| T-07 | 境界値 | `fetcher` が `{ headcount: 1, answered_count: 1, ... }` を返す（1人ルームで即全員） | `<AnswerWaiting roomId="rm_1" />` を描画し、解決を待つ | `router.replace` が `"/rooms/rm_1/plans"` で1回呼ばれる |
| T-08 | 境界値 | `fetcher` が `{ headcount: 4, answered_count: 3, ... }` を返し、全員ではない状態で解決済み | 解決後、`answered_count` を変えずに短時間放置する | `router.replace` が **呼ばれない**（件数の表示は維持） |

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-09 | 正常 | `fetcher` が `{ headcount: 4, answered_count: 3, my_answered: true, ... }` を返す | `<AnswerWaiting roomId="rm_1" />` を描画し、解決を待つ | DOM 内に `members` ・アバター・他者の名前・イニシャルに該当する要素が存在しない（アクセシブル名に人名を含む要素が0個） |

## テスト対象外（このタスクでは確認しない）

- 実バックエンド（B-103）との疎通。B-103 が未実装のため、`@/lib/api` の `fetcher` モックで代替する
- `refreshInterval` の厳密な間隔（2000ms ちょうどであること）。jsdom のタイマー精度に依存するため、再検証が走ることだけを確かめる
- PC / SP のブレークポイント切り替え。jsdom では実効幅を再現できないため、実機・DevTools で確認する
- アンケート本体・からだの調子の表示。F-201 の担当
- `ui-design.pen` とのピクセル単位の一致。色・文字サイズ・角丸は `/review` で目視確認する
- Cookie が実際に送出されるか（`credentials: "include"`）。jsdom では検証できないため、実機で確認する