---
task_id: F-203
test_files:                    # テストを実装するファイル。/impl がここにだけテストを書く
  - frontend/src/app/rooms/[id]/recommend/recommend.test.tsx
  - frontend/src/components/plan/plan.test.tsx
test_command: cd frontend && npm test
---

# testspec-F-203 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

対象画面: `/rooms/[id]/recommend`。`GET /rooms/{id}/plans`（SWR）で3案を取得し、各案の内訳併記と選択確定を行う。
B-202 / B-203 は未実装のため、テストは apiFetch の mock（`fetcher` / `selectPlan` を vi.mock）で書く。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `GET /rooms/{id}/plans` が `relaxation.applied=false` かつ `plans: [ゆったり(p_easy)・標準(p_std)・しっかり(p_full)]` を返す | 画面を描画する | プランカードがちょうど3枚表示され、各カードに `label_ja`（ゆったり温泉プランなど）の見出しがある。見出し「3つの プランから えらんでください」がある |
| T-02 | 正常 | 標準(p_std)カードの `breakdown={steps:5400, move_min:120, rests:2, cost:26000}` を返す | 画面を描画する | 当カード内に「5,400歩」「2時間」「2回」「26,000円」という4つの内訳値テキストが存在する（`toLocaleString` のカンマ付き） |
| T-03 | 正常 | 各プランの `why` が設定されている（例 `p_easy`=`最も歩行の短い方に合わせています`） | 画面を描画する | 各カードに `why` の文言がテキストで表示される |
| T-04 | 正常 | `plan_id === "p_std"` を含む3案を返す | 画面を描画する | `p_std` カードに「みんなに ちょうどよい」バッジが表示される。`p_easy`・`p_full` カードには表示されない |
| T-05 | 正常 | `GET /rooms/{id}/plans` が `relaxation.applied=true` かつ `relaxation.message="送迎なしの宿も含めています。"` を返す | 画面を描画する | メッセージ「送迎なしの宿も含めています。」が画面上に表示される |
| T-06 | 正常 | `selectPlan` が成功（`{ selected_plan_id:"p_std", phase:"selected", booking:{...} }`）を返す | `p_std` の「選ぶ」→ 確認モーダル「このプランに決める」を押す | `selectPlan` が引数 `("123", "p_std")` で1回だけ呼ばれ、そのあと `useRouter.push` が `/rooms/123` で呼ばれる |
| T-07 | 異常 | `POST /selection` が `ApiError(403)` を投げる | `p_full` の「選ぶ」→ 確認モーダル「このプランに決める」を押す | モーダルが閉じず、`role="alert"` の ErrorNotice に「もう一度お試しください」を含む文言が表示される。「このプランに決める」ボタンが再び押せる（disabled でない） |
| T-08 | 異常 | `GET /rooms/{id}/plans` が `ApiError(500)` を投げる | 画面を描画する | プランカードは表示されず、`role="alert"` の ErrorNotice に「もう一度お試しください」を含む文言と「再読み込み」ボタンが表示される |
| T-09 | 境界値 | `breakdown` の `move_min=55`（60未満）・`cost=28000` のプランを含む3案を返す | 画面を描画する | 当カードの移動時間が「55分」と表示され、「1時間」や「0時間55分」とは表示されない。「28,000円」と表示される |
| T-10 | 正常 | `GET /rooms/{id}/plans` を返し、`relaxation.applied=false` の3案を返す | 「再読み込み」を押す（任意：`isLoading` 復帰を確認） | プランカードが3枚表示されたまま、画面に「プランを つくっています…」は表示されない |

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-11 | 正常 | `GET /rooms/{id}/plans` が `group_summary` の**詳細値**（max_walk_min / stairs_ok / break_every_min / toilet_priority）を含む JSON を返す | 画面を描画する | 画面上に「参加者N名」「何歩まで」「階段」等、group_summary の個別数値ラベルを表示したテキストが**存在しない**。個人名も表示されない |

## テスト対象外（このタスクでは確認しない）

- `POST /rooms/{id}/plans/{pid}/rests`（休憩追加）の実動作。**F-401 / B-401 の担当**。本タスクでは `ここで休憩を入れる` ボタンが `disabled` であることのみ確認してもよい
- 確定画面（`/rooms/[id]`）の内容表示。**F-204 の担当**。本タスクは選択成功後の遷移先 URL まで
- プラン変更反映モーダル。**F-204 の担当**
- Tailwind の実際のスタイル色の再現（visual は /review でデザイン対比確認）
- `GET /rooms/{id}/plans` の実バックエンド整形（B-202 の担当。未実装のため mock で検証）