---
task_id: F-101
test_files:
  - frontend/src/app/login/login-panel.test.tsx
test_command: cd frontend && npm test
---

# testspec-F-101 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## 前提（テストの土台）

- `vitest` + `@testing-library/react`（すでに `frontend/package.json` に導入済み）
- ネットワークは `vi.mock("@/lib/api")` で `login` / `fetcher` をモックする。**msw を新規導入しない**
- `next/navigation` の `useRouter` をモックし、`replace` の呼び出しを `vi.fn()` で観測する
- SWR のキャッシュがテスト間で漏れないよう、各テストを `<SWRConfig value={{ provider: () => new Map() }}>` で包む

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `fetcher` が `{ authenticated: false, user_id: null, display_name: null, has_profile: false }` を解決する | `<LoginPanel />` を描画し、解決を待つ | アクセシブル名「デモではじめる」のボタンと「電話番号ではじめる」のボタンがそれぞれ1つ取得できる |
| T-02 | 正常 | T-01 と同じ状態で描画済み | 「デモではじめる」ボタンを `click` する | アクセシブル名「田中さん」「鈴木さん」「佐藤さん」のボタンがそれぞれ1つ取得できる |
| T-03 | 正常 | T-01 と同じ状態で描画済み | 「電話番号ではじめる」ボタンを `click` する | アクセシブル名「田中さん」「鈴木さん」「佐藤さん」のボタンがそれぞれ1つ取得できる |
| T-04 | 正常 | T-02 でシートを開き、`login` が `{ user_id: "u_suzuki", display_name: "鈴木さん" }` を解決する | 「鈴木さん」ボタンを `click` し、解決を待つ | `login` が引数 `"u_suzuki"` でちょうど1回呼ばれ、`router.replace` が引数 `"/"` で呼ばれる |
| T-05 | 正常 | `fetcher` が `{ authenticated: true, user_id: "u_tanaka", display_name: "田中さん", has_profile: true }` を解決する | `<LoginPanel />` を描画し、解決を待つ | `router.replace` が引数 `"/"` で呼ばれ、アクセシブル名「デモではじめる」のボタンが DOM に存在しない |
| T-06 | 異常 | T-02 でシートを開き、`login` が `new ApiError(500, "...")` で reject する | 「田中さん」ボタンを `click` し、reject を待つ | `role="alert"` の要素が1つ存在し、その `textContent` に「もう一度」が含まれる。`router.replace` は呼ばれない |
| T-07 | 異常 | T-06 の直後（エラー帯が出ている） | 「田中さん」ボタンの `disabled` を確認し、再度 `click` する | ボタンの `disabled` が `false` であり、`login` の呼び出し回数が1回から2回に増える |
| T-08 | 異常 | `fetcher` が `new Error("network")` で reject する | `<LoginPanel />` を描画し、reject を待つ | アクセシブル名「デモではじめる」のボタンが1つ取得でき、`role="alert"` の要素は存在しない |
| T-09 | 境界値 | `fetcher` が解決しない Promise を返す（確認中のまま） | `<LoginPanel />` を描画する | 「確認中…」というテキストが1つ存在し、アクセシブル名「デモではじめる」のボタンは DOM に存在しない |
| T-10 | 境界値 | T-02 でシートを開き、`login` が解決しない Promise を返す | 「田中さん」ボタンを2回連続で `click` する | `login` の呼び出し回数がちょうど1回であり、「田中さん」「鈴木さん」「佐藤さん」の3ボタンすべての `disabled` が `true` |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**

## 匿名性の検証（該当する場合は必須）

**該当なし。** F-101 は認証のみを扱い、制約・ルーム・通知のいずれのAPIも呼ばないため、
匿名性の4原則（AGENTS.md §2）に触れる経路が存在しない。画面に表示される氏名は
「自分がこれから選ぶデモユーザー」の名前のみで、他メンバーの情報は一切現れない。

（`devspec-F-101.md` §7 に4原則すべての非該当理由を記載済み。）

## テスト対象外（このタスクでは確認しない）

- 実バックエンド（B-101）との疎通。B-101 が未実装のため、`@/lib/api` のモックで代替する
- 外部認証（OAuth）および SMS 認証の挙動。**そもそも実装しない**（devspec §2「やらないこと」）
- `ui-design.pen` とのピクセル単位の一致。色・文字サイズ・角丸はレビュー（`/review`）で目視確認する
- PC / SP のブレークポイント切り替え。jsdom では実効幅を再現できないため、実機・DevTools で確認する
- Cookie が実際に送出されるか（`credentials: "include"`）。jsdom の fetch では検証できないため、実機で確認する
- ホーム画面（`/`）の表示内容。F-102 の担当
- セッション未確定時のちらつき有無。目視確認の項目とする
