---
task_id: S-001            # 例: B-201
title: モックデータのスキーマ確定              # docs/tasks.md の見出しと揃える
layer: shared
stage: 0                    # 例: 2
depends_on: []
target_files:                  # /impl が DeepSeek に渡す・書き換えを許可するファイル
  - backend/data/*.json
test_command: cd backend && .venv/bin/python -m pytest -q
---

# devspec-S-001 — モックデータのスキーマ確定

## 1. 目的（なぜ作るか）

外部APIを一切叩かない3日間設計のため、`backend/data/` 配下の5つのJSONが唯一のデータソースになる。
ここを決め切らないと、プラン生成（B-202）・当日モード（B-301）・気象（B-303）が同時に止まる。
**このタスクが遅れると全員止まるので、最優先で終わらせる。**

## 2. スコープ

### やること
- `spots.json` `hotels.json` `steps.json` `weather.json` `golf.json` のフィールド・型・単位・ID規則を確定する
- 各JSONにサンプル3件以上が入る（完了条件）
- エリア3種（箱根 `hakone` / 川越 `kawagoe` / 熱海 `atami`）すべてを、同一エリア内でプランが組める量だけシードする
- フラット配列＋各要素に `area` フィールドという構造を全ファイルで統一する

### やらないこと
- 実際のプラン生成ロジック・エンドポイント（B-202/他に委譲）
- `POST /search/hotels` など段6の公開API（スコープ外）
- 乱数や動的外部取得によるデータ生成

## 3. インターフェース

>`/impl` では**バックエンドがこれらを読み込んでテストできること**までを確認する。
> 実際のルート/エンドポイントは実装しない（S-001 はデータ層のみ）。

### 読み込み経路
- パス: `backend/data/<file>.json`
- ロード: 起動時に都度 `json.load` する。DBには保存しない（読み取り専用の静的アセット）
- 管理: `backend/data/` は**3人の共有資産。変更は全員合意が必要**（AGENTS.md §7）

### 共通規則（5ファイルすべて）
| 項目 | 規則 |
|---|---|
| 最上位 | フラットな配列。各要素が `area` フィールドを持つ |
| `area` | `hakone` / `kawagoe` / `atami` のいずれか |
| フィールド名 | snake_case（BACKEND_RULES） |
| 距離 | メートル（`_m` 接尾） |
| 徒歩時間 | 分（`_min` 接尾） |
| ID | 文字列の固定ID。**配列 index を使わない**。接頭語 `hotel_` `spot_` `golf_` |

## 4. データモデル / 型

### spots.json

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| `sid` | `string` | ✔ | 固定ID（`spot_owakudani`） |
| `area` | `string` | ✔ | エリア |
| `name` | `string` | ✔ | 表示名 |
| `category` | `string` | ✔ | `onsen` / `sightseeing` / `dining` / `shopping` / `history` |
| `stairs` | `bool` | ✔ | 階段の有無 |
| `toilet_available` | `bool` | ✔ | トイレ有無 |
| `indoor` | `bool` | ✔ | 屋内か |
| `steps` | `int` | ✔ | 滞在中の歩数（負担スコア用） |
| `stay_min` | `int` | ✔ | 標準滞在時間（分） |
| `bookable` | `bool` | ✔ | 休憩挿入候補か |
| `cost` | `int` | — | 入場料・飲食目安（円） |
| `source` | `string` | — | demo_travel/gurunavi/… |

### hotels.json

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| `hotel_id` | `string` | ✔ | 固定ID（`hotel_hakone1`） |
| `area` | `string` | ✔ | エリア |
| `name` | `string` | ✔ | 表示名 |
| `badges` | `string[]` | ✔ | 一等地表示。`elevator` / `step_free` / `room_meal` / `shuttle` / `barrier_free_toilet`（api.md BadgeType と一致） |
| `bath_distance_m` | `int\|null` | ✔ | 風呂までの距離（m）。null=日帰り不可等 |
| `price` | `int` | ✔ | 円/人 |
| `image_url` | `string` | ✔ | 画像URL（モック） |
| `shuttle_available` | `bool` | ✔ | **段階的緩和①用。送迎あり** |
| `room_meal` | `bool` | ✔ | **段階的緩和③用。部屋食あり** |
| `source` | `string` | — | `demo_travel` |

> `badges` は表示用（Hotel）。`shuttle_available` / `room_meal` / `bath_distance_m` はプラン生成フィルタと段階的緩和の判定用。表示用とフィルタ用は分離する。

### steps.json

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| `from` | `string` | ✔ | 起点ID（`hotel_*` / `spot_*` / `golf_*`） |
| `to` | `string` | ✔ | 終点ID |
| `distance_minutes` | `int` | ✔ | 徒歩時間（分）。双方向で同値 |
| `direction` | `string` | ✔ | `both` |
| `area` | `string` | ✔ | エリア（`hakone`/`kawagoe`/`atami`）。同一エリア内エッジのみ |

> エッジは同一 `area` 内でのみ定義する。プラン生成が `from` `to` を引いて `move_min` と負担スコアを算出する。「フラット配列＋各要素に `area`」の共通規約（§5-2）に合わせ、各エッジにも `area` を持つ。T-04 の同一エリア検証はこの `area` を参照する。

### weather.json

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| `area` | `string` | ✔ | エリア |
| `date` | `string` (YYYY-MM-DD) | ✔ | 対象日 |
| `disclaimer` | `string` | ✔ | 医療判断をしない旨（必須） |
| `hourly[]` | `object[]` | ✔ | 時間別 |
| `hourly[].hour` | `int` | ✔ | 0〜23 |
| `hourly[].temp_c` | `float` | ✔ | 気温 |
| `hourly[].humidity` | `int` | ✔ | % |
| `wbgt` | `float` | ✔ | 簡易近似 |
| `rain_chance` | `int` | ✔ | 降水確率 % |

> `level`（safe/caution/warning/danger）は backend が wbgt から**計算**する。JSONに持たせない。

### golf.json

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| `gid` | `string` | ✔ | 固定ID（`golf_hakone1`） |
| `area` | `string` | ✔ | エリア |
| `name` | `string` | ✔ | 表示名 |
| `cart_available` | `bool` | ✔ | カート利用可 |
| `step_free` | `bool` | ✔ | 階段なし |
| `price` | `int` | ✔ | 円 |
| `slots` | `string[]` | ✔ | 空き時間帯（`["07:00","09:00"]`） |
| `source` | `string` | — | `golf` |

## 5. 処理の流れ

1. `backend/data/` に5ファイルを作成
2. 各ファイルを**フラット配列**で書く（各要素に `area`）
3. hotels.json / spots.json はエリアごとに `hotel_*` `spot_*` の固定IDを振る
4. steps.json は同一エリア内で `from`→`to` を双方向エッジとして定義
5. weather.json は `hourly[]` を 0〜23（または稼働時間帯）持たせる
6. golf.json は空き `slots` を持つ
7. 全ファイルの load を通し、スキーマ違反や area の不整合がないことをテストで確認

## 6. 異常系の扱い（データ整合性チェック）

| 状況 | 期待する動作 |
|---|---|
| `from`/`to` の ID が hotels/spots/golf に存在しない | steps.json ロード時にエラー |
| `area` の値が `hakone`/`kawagoe`/`atami` 以外 | スキーマ検証エラー |
| 必須キー欠落 / 型不一致 | スキーマ検証エラー |
| JSON がパース不能 | ロード時に例外 |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | モックデータに個人情報を含めない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | データ層のみ。API形状には関与しない |
| 3 | `PUT /constraint` はエコーバックしない | しない | — |
| 4 | 通知に個人名を含めない | しない | モックデータに個人名を入れない |

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件を満たす（各JSONにサンプル3件以上・構造に全員合意）
- [ ] 5ファイルが `backend/data/` に置かれ、json.load で読める
- [ ] 全ファイルがフラット配列＋ `area` フィールド構成
- [ ] 同一エリア内でプランが組めるだけのシード量（hotel 4〜6 / spot 6〜10 / steps 8〜15 エッジ / weather・golf 各1以上）を主エリアに用意
- [ ] `testspec-S-001.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| ファイルの責務 | spots=スポット / hotels=宿 / steps=徒歩エッジ / weather=気象 / golf=ゴルフ枠 | api.md の各型と対応させるため |
| ID体系 | 全地点を文字列固定IDで共通化（`hotel_*` `spot_*` `golf_*`）、steps.json のエッジで結ぶ | BACKEND_RULES「ID を index にしない」 |
| プラン組む範囲 | 同一 `area` 内のみ | エリアをまたぐ旅程を作らないため |
| hotels.json のフィルタ | `shuttle_available`/`room_meal`/`bath_distance_m` を表示用 `badges` と分離して明示 | 段階的緩和の判定を確実にするため |
| 時間帯の保持 | `hourly[]` 配列（0〜23） | api.md `/weather` の形状に一致 |
| 気象レベル | `level` は JSON に持たせず backend が wbgt から計算 | 導出は1箇所に閉じる |
| ファイル最上位 | フラット配列＋各要素に `area` | 要素が自己完結し取り回しやすい |
| シード範囲 | 3エリアすべて。主エリアは厚め | どのエリアでデモっても通す（refreshを見せる） |
| シード量 | hotel 4〜6 / spot 6〜10 / steps 8〜15 / weather・golf 各1以上（エリアごと） | refresh で別候補が出る量 |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| 各ファイルの実データの具体的な地名・URL | 人間 | `/impl` 前 |
| `steps.json` の稼働詳細（hotel→spot の戻りで何本引くか） | プラン生成設計（B-202） | プラン生成着手時 |