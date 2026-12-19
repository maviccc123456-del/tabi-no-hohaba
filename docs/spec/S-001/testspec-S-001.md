---
task_id: S-001
test_files:                    # テストを実装するファイル。/impl がここにだけテストを書く
  - backend/tests/test_mock_data.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# testspec-S-001 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## 前提（テストフィクスチャ）

テストは `backend/data/` にある実 JSON を `json.load` して検証する。テストデータを自作せず公開されたデータファイルを検査する。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `backend/data/hotels.json` が存在する | ファイルを開いて件数を数える | パースでき、要素が 3 件以上ある |
| T-02 | 正常 | `backend/data/spots.json` が存在する | ファイルを開いて件数を数える | パースでき、要素が 3 件以上ある |
| T-03 | 正常 | `steps.json` の `from`/`to` を収集する | hotels.json / spots.json / golf.json の ID 集合と照合する | `from` と `to` の指す ID がすべて、hotels / spots / golf のいずれかの `hotel_id` / `sid` / `gid` と一致する（孤立エッジなし） |
| T-04 | 正常 | `steps.json` を読み込む | 各エッジの `from.area` と `to.area` を対応要素から引く | すべて `from` と `to` が同一 `area` である（エリアをまたぐエッジがない） |
| T-05 | 正常 | weather.json を読み込む | 各要素の `hourly[]` を走査する | すべての `hour` が 0〜23 の範囲で、`disclaimer` が空でない |
| T-06 | 正常 | すべてのデータファイルを読み込む | 各要素の `area` を集める | `area` の値がすべて `hakone` / `kawagoe` / `atami` のいずれかである |
| T-07 | 異常 | `backend/data/` のいずれかの JSON が壊れている | `json.load` を実行する | 例外が発生する（データ破損を検出できる） |
| T-08 | 異常 | 必須キーが検証スキーマに定義されている | 各要素に必須キーが存在するか検査する | hotels / spots / gor_a / steps / weather の必須キー欠落が 0 件である |
| T-09 | 境界値 | `area` ごとに絞り込む | 各エリアの hotels と spots の件数を数える | すべての `area` で hotels ≥ 1 かつ spots ≥ 1 である |
| T-10 | 境界値 | `bookable: true` の spot を抽出する | 数を数える | 休憩挿入候補（bookable=true）が 1 件以上ある |

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| — | — | S-001 はデータ層のみ。API レスポンス形状に関与しないため匿名性検証は不要 | — | — |

## テスト対象外（このタスクでは確認しない）

- プラン生成ロジック（B-202）
- ルーム/メンバー/プランなどの DB データ（他タスク）
- 実際のエンドポイントのレスポンス（他タスクが `/impl` で検証）