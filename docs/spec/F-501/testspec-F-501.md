---
task_id: F-501
test_files:
  - frontend/src/components/home/TopBar.test.tsx
  - frontend/src/components/FontScaler.test.tsx
test_command: cd frontend && npm test
---

# testspec-F-501 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | ホーム TopBar を表示している | 「文字サイズ」ボタン（`aria-label="文字を大きくする"`）をクリックする | モーダルが開き、「標準」「大」「特大」の3つの選択肢が画面に表示される |
| T-02 | 正常 | 文字サイズモーダルが開いている | 「大」をクリックする | `localStorage["font-scale"]` が `"large"` になり、モーダルが閉じる |
| T-03 | 正常 | ホーム TopBar を表示している | 「つかいかた」ボタンをクリックする | モーダルが開き、「ルームを作り」「みんなに あわせた 3つの 予定」「休憩」を含む案内文が表示される |
| T-04 | 正常 | `FontScaler` をマウントし `localStorage["font-scale"]="large"` をセットしている | コンポーネントの `useEffect` が実行される | `document.documentElement` に class 名 `font-scale-large` が付与される |
| T-05 | 正常 | `FontScaler` をマウントし `localStorage["font-scale"]="xl"` をセットしている | コンポーネントの `useEffect` が実行される | `document.documentElement` に class 名 `font-scale-xl` が付与される |
| T-06 | 境界値 | `FontScaler` をマウントし `localStorage["font-scale"]="standard"`（または未設定）である | コンポーネントの `useEffect` が実行される | `document.documentElement` の class に `font-scale-*` が含まれない |
| T-07 | 異常 | `localStorage["font-scale"]` に不正値（例 `"huge"`）が入っている | `FontScaler` をマウントして `useEffect` を実行する | `document.documentElement` の class に `font-scale-*` が含まれない（`"standard"` 扱いになる） |
| T-08 | 正常 | 文字サイズモーダルが開き `localStorage["font-scale"]="xl"` である | モーダルを開く | 選択肢のうち「特大」が選択中（aria-checked または active クラス）として強調表示される |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**

## 匿名性の検証（該当する場合は必須）

本タスクは個人の制約・回答・通知に一切触れないローカル UI 機能のため、匿名性に抵触する実装は無い。
「つかいかた」説明文に個人名・回答対応（誰が何を選んだか）が含まれないことを T-03 の文言確認で担保する。

## テスト対象外（このタスクでは確認しない）

- ホーム以外の画面への「文字サイズ / つかいかた」ボタン追加（スコープ外）
- サーバー通信・API 呼び出し（本タスクは外部通信なし）
- `zoom` の実ブラウザ描画結果の視覚検証（CSS `zoom` の効き自体はブラウザ責務につき単体テストでは対象外）
- 文字サイズ設定のページ遷移後の永続性（`localStorage` 保存と `useEffect` 読込の2点を個別に検証する）