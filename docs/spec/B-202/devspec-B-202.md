---
task_id: B-202
title: B-202 プラン生成 `GET /rooms/{id}/plans`
layer: backend
stage: 2
depends_on: [B-201, S-001]
target_files:
  - backend/app/schemas/room.py
  - backend/app/schemas/plan.py
  - backend/app/models/member.py
  - backend/app/services/plan_service.py
  - backend/app/services/room_service.py
  - backend/app/api/routes/rooms.py
  - backend/app/api/deps.py
  - backend/app/core/errors.py
  - backend/app/main.py
  - backend/alembic/versions/
  - backend/tests/test_plans.py
  - backend/tests/test_rooms.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# devspec-B-202 — プラン生成 GET /rooms/{id}/plans

## 1. 目的（なぜ作るか）

全員の制約（`members.constraint`）を畳み込んだ **集団条件** を元に、歩数・移動時間・休憩・予算・階段数を最適化した **3案（ゆったり/標準/しっかり）** を生成する。最難関タスクで、**段階的緩和**をプラン生成と同時に持つ。コンセプト「体重を本人に言わせない」の実現部であり、匿名性（個人の constraint を返さない）と負担スコアの透明性（`breakdown` 併記）が核になる。

## 2. スコープ

### やること
- `GET /api/rooms/{room_id}/plans` を実装する（認証必須）
- **`members.constraint` 列を nullable JSON として追加**し、Alembic migration を含める（B-201 が書き込む側、B-202 が読む側）
- **共通エラー形式 `{code, message, detail}` を `app/core/errors.py` で定義**し、`NOT_CONFIRMED` / `NO_CANDIDATE` / `NOT_AUTHENTICATED` を返す
- **B-102 の 401（`get_current_user_id`）も新形式に修正する**（`NOT_AUTHENTICATED` / 「ログインしてください」）。`backend/tests/test_rooms.py` の T-03 も更新する
- 集団条件の畳み込み（min/all/any）を Service に持つ
- プラン生成：制約フィルタ → 候補生成（貪欲法+時間枠）→ 負担スコア算出 → 3案
- **段階的緩和**を生成と同時に実装、`relaxation.applied/steps/message` を返す
- 日帰り（`nights=0`）のとき `hotel: null`、宿泊のとき宿を1件選ぶ

### やらないこと
- `POST /rooms/{id}/confirm`（4-8）の実装（別タスク。B-202 は `rooms.phase` を DB で直接見て判定する。テストは phase を直接書き換える）
- `PUT /constraint`（4-6）の実装（B-201 の担当。B-202 は `members.constraint` 列を**読むだけ**）
- `heat_risk` の実装（段4 B-402 の担当。B-202 は空配列 `[]` を返す）
- `POST /plans/{id}/rests`（5-2）、`POST /selection`（5-3）、`GET /live`（段3）など他エンドポイント
- プラン生成結果の DB 保存（**毎回再計算**。`refresh` は no-op）
- `members.constraint` 以外の個人情報（user_id 等）をレスポンスへ含めること
- `backend/data/*.json` の変更（7人の共有資産。尊重する）

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `GET /api/rooms/{room_id}/plans` |
| 認証 | 必須。`get_current_user_id`（B-102 の受け口）を依存に使う |
| Query | `refresh: bool = false`（`true` で再生成。**本設計では毎回再計算するため no-op**） |
| 成功レスポンス | `200` `PlansResponse`（構造は §4） |
| エラー | `phase` が `collecting` なら `422 NOT_CONFIRMED` / 未認証 `401 NOT_AUTHENTICATED` / 5段階緩和後も候補ゼロなら `422 NO_CANDIDATE` |

> `docs/api.md`（5-1, §3）が唯一の正。食い違ったら api.md を正として人間に確認する。

### 共通エラー形式（`app/core/errors.py`、本タスクで新設）

| HTTP | code | message | detail |
|---|---|---|---|
| 401 | `NOT_AUTHENTICATED` | ログインしてください | null（またはログ用文字列） |
| 422 | `NOT_CONFIRMED` | 先にメンバーを確定してください | null |
| 422 | `NO_CANDIDATE` | 条件に合う旅程が見つかりませんでした。日程を変えてお試しください | null |

- 実装：`HTTPException(status_code, detail=None)` を継承/利用し、**FastAPI の `exception_handler`** で `{code, message, detail}` に整形して返す。置き場所は `app/core/errors.py`（backend/AGENTS.md §1 の `core/` が妥当。設定・共通ロジックの置き場所）。
- `detail` はログ用（null で可）。`message` は api.md §6 の表の日本語を**そのまま**使う（専門用語にしない）。
- **この共通ハンドラは、`NOT_CONFIRMED` / `NO_CANDIDATE` を投げる B-202 と、401 を投げる B-102 の両方から使う。** B-102 の `get_current_user_id` は現在 `{"detail": "もう一度リンクを開いてください"}` を返しているため、ここで一緒に `NOT_AUTHENTICATED` / 「ログインしてください」へ揃える。

## 4. データモデル / 型

### モデル追加（`members` に nullable JSON 列を追加）

```
# members テーブル（B-202 で追加）
constraint: JSON nullable=True（B-201 が書き込む。B-202 は読む）
```

- SQLAlchemy の `JSON` 型（`sqlalchemy.JSON`）。Alembic migration（`b202_members_constraint.py` など）を追加し、`down_revision` を `b102_room_create` にする。
- 既存の `members` 行は `constraint=None` のまま維持（後追いで回答した場合を想定した既定値処理は §6 の「未回答」で扱う）。

### `Constraint`（未回答メンバーの既定値）

| フィールド | 型 | 既定 |
|---|---|---|
| `walk_limit_min` | int | 30 |
| `stairs_ok` | bool | true |
| `toilet_frequent` | bool | false |
| `hearing_support` | bool | false |
| `break_every_min` | int | 90 |
| `tapped_parts` | array | [] |

- `members.constraint` が `None`（未回答）のメンバーは、上記既定値で扱う（docs/api.md 4-8「未回答者は制約なし（既定値）」。

### `Constraints` レスポンス / 内部データ構造

```
GroupSummary:
  max_walk_min    int        # min(全員)
  stairs_ok       bool       # all(全員)
  break_every_min int        # min(全員)
  toilet_priority bool       # any(全員)  ← toilet_frequent
  based_on        str        # "参加者N名の回答"
  # 参加者3名未満のときは based_on のみ返し、上記4詳細値は返さない

Relaxation:
  applied  bool
  steps    string[]
  message  str | null

Excluded:
  hotels        int
  spots         int
  reason_top    str      # 「階段あり（N件）」など

Breakdown:
  steps        int
  move_min     int
  rests        int
  cost         int
  stairs_count int

TimelineItem:
  index        int
  type         str          # "move" | "spot" | "rest" | "hotel"（TimelineType。move は任意）
                           # ※api.md §3 の enum に合わせ move を含む。生成は車両移動があれば move を1要素置く
  name         str
  start_at     str          # "HH:MM"
  duration_min int
  steps        int | None   # spot のみ
  stairs       bool | None  # spot のみ
  toilet       bool | None  # spot のみ
  indoor       bool | None
  cost         int | None
  source       str | None   # demo_travel / golf / gurunavi
  bookable     bool | None
  removable    bool | None

Hotel:
  hotel_id       str
  name           str
  badges         list[str]
  badge_source   dict       # 口コミ由来（今回は空 dict も可）※裏仕様。見た目本位
  bath_distance_m int | None
  price          int
  image_url      str

Plan:
  plan_id     str          # p_easy / p_std / p_full
  label       str          # easy / standard / full
  label_ja    str          # ゆったり / 標準 / しっかり
  burden_score int         # 0〜100 に丸める（低いほど楽）
  breakdown   Breakdown    # 併記必須
  why         str
  hotel       Hotel | null # 日帰り（nights=0）は null
  timeline    TimelineItem[]
  heat_risk   list         # [] （段4で実装）

PlansResponse:
  generated_at   str          # ISO8601
  group_summary  GroupSummary
  relaxation     Relaxation
  excluded       Excluded
  plans          list         # 必ず3件
```

- `plans` は **必ず3件**（`p_easy` / `p_std` / `p_full`）。4件以上は禁止。
- `burden_score` を **単独で返さない**。必ず `breakdown` を併記する。

## 5. 処理の流れ

1. `get_current_user_id` で認証（失敗 → `401 NOT_AUTHENTICATED`。**共通エラー形式**）
2. `room_id` から `Room` を取得。**未実装扱いはしない（room は取得できる前提）**。`Room.phase` が `confirmed` でなければ `422 NOT_CONFIRMED`
   - ※ `POST /rooms/{id}/confirm`（4-8）は未実装のため、**テストでは `Room.phase` を直接 `confirmed` に書き換えて検証**する
3. `members` を取得し、`constraint` を読む。未回答（`None`）は既定 `Constraint` で扱う
4. **集団条件への畳み込み**（`app/services/plan_service.py`）:
   - `max_walk_min = min(全員.walk_limit_min)`
   - `stairs_ok = all(全員.stairs_ok)`
   - `break_every_min = min(全員.break_every_min)`
   - `toilet_priority = any(全員.toilet_frequent)`
   - **参加者3名未満**のときは `GroupSummary` の詳細4値を返さず `based_on` のみ返す（匿名性）
   - `based_on = "参加者{N}名の回答"`（N = confirmed 参加者数）
5. **段階的緩和ループ**（候補生成と同時に回す。生成専用関数を level パラメータで共通化）:
   ```
   L0: そのまま（送迎必須 かつ 部屋食必須 かつ 風呂距離<=40m かつ 歩行上限<=max_walk_min）
   L1: 送迎必須を外す          → relaxation.steps に "shuttle_required"
   L2: 部屋食必須を外す        → relaxation.steps に "room_meal"
   L3: 風呂距離 40m → 80m      → relaxation.steps に "bath_distance"
   L4: 歩行上限 +5分           → relaxation.steps に "walk_limit"
   ```
   - **同じエリア内**で、**候補ありの判定**を以下に統一する（宿とスポットの要件は分けて考える）:
     - **宿泊（`nights>0`）**: 候補の宿が1件以上 **かつ** 候補スポットが**最低2スポット**で「候補あり」
     - **日帰り（`nights=0`）**: 宿は要件に含めない（`hotel: null`）。**候補スポットが最低2スポット**あれば「候補あり」
       ※送迎・部屋食・風呂距離の緩和②③④は宿が存在する**宿泊時のみ**意味を持つ。日帰りではこれらは緩和対象にしない
   - 緩めたら `relaxation.applied=true` と `message` を設定する（緩和手続きは step6 の「候補あり」判定を使う）
   - L0 から順に試し、候補ができる最初のレベルで止まる。**L4 まで緩めても候補ゼロなら `422 NO_CANDIDATE`**
6. **候補生成（貪欲法 + 時間枠）**:
   - スポットを「制約フィルタ」で絞る:
     - `stairs_ok=false` のとき `stairs=true` のスポットを除外
     - `toilet_priority=true` のとき `toilet_available=false` のスポットを除外
   - 基準スポットを含め、**累積 `steps` が歩数上限を超えるまでスポットを採用**する。**採用順は歩数の昇順**（同じ criteria 内は `sid` の辞書順で安定化）。→ 実装が確定し、「最低2スポット」の判定が並び順に左右されない。
   - **「候補スポット＝最低2スポットを歩数上限内に収められない」場合を 候補ゼロ** とみなす（→ 段階的緩和 → L4 までゼロなら `422 NO_CANDIDATE`）。
   - 候補生成・畳み込みは `members.constraint` の **格納済み JSON をそのまま読む**。たとえ range（walk_limit_min 5〜120）外の値が書かれていても B-202 では再検証しない（範囲検証は B-201 の書き込み側の責務）。これにより、テストで `walk_limit_min` に 1 のような極小値を直接書き込めば NO_CANDIDATE を決定的に再現できる。
   - **歩数上限の換算を定める**: `max_walk_min`（分）は利率 `80 steps/min`（定数 `STEPS_PER_MIN = 80`）で歩数に換算する。すなわち **歩数上限（steps）= 採用レベルで用いる walk_min × 80**。これを貪欲の累積 `steps` と比較する。※この換算が無いと歩数上限が決まらず、T-05（NO_CANDIDATE）が実データで到達不能になるため必須。
   - 歩数上限は **3案で変える**（§「決めたこと」参照: ゆったり=上限の70%、標準=上限の85%（基準=max_walk_min or +5分）、しっかり=上限の100%）
   - timeline は `spot` を並べ、`break_every_min` ごとに `rest` を挿入。`start_at` は `09:00` から `duration_min` を刻んで算出。宿泊で送迎を使う想定の場合は車両移動として `move` 要素を1つ置いてもよい（任意）
7. **宿の選択**: ルームの `area`・`nights` に応じて hotels.json から選ぶ。`nights>0` なら timeline 冒頭に `hotel` item、`hotel` オブジェクトを返す。日帰りは `hotel: null`
8. **`breakdown` 算出**:
   - `steps` = timeline の spot の steps 合計
   - `move_min` = spot 間の移動時間の合計（steps.json の `distance_minutes` を使用、一本化すれば十分。無ければ推定値）
   - `rests` = timeline 内の `rest` 数
   - `cost` = 宿料金（宿泊時）+ spot の cost 合計
   - `stairs_count` = spot の `stairs=true` の数（箇所）
9. **`burden_score` 算出**（docs/api.md 5-1）:
   ```
   burden = (steps/100)*1.0 + move_min*0.5 - rests*5 + stairs_count*8
   ```
   0〜100 にクリップして int へ丸める。**必ず `breakdown` を併記する**
10. **`excluded` 算出**:
    - **基準は standard（`p_std`）プランの最終レベルでの採用結果**を使う（easy/full では採用スポット数が変わるため、`excluded` を単一値にするには1つのプランを基準に固定する）。
    - 母集合は**エリア内の hotels.json 全件 / spots.json 全件**とし、最終採用レベルで採用しなかった数を「除外数」として数える:
      - `hotels` = エリア内 hotels.json の全hotel数 −（最終レベルで採用したhotel数）。宿泊（nights>0）のときのみ定義、日帰りは `0`
      - `spots` = エリア内 spots.json の全spot数 −（`p_std` 最終レベルでタイムラインに採用したspot数）
    - `reason_top` = 除外理由を条件ごとに集計し、**最多の理由**を1つ「理由（N件）」形式で返す。同数なら優先度（階段→風呂距離→送迎→部屋食→予算→時間枠）で1つ選ぶ
11. `why` を固定文言の出し分けで設定（§「決めたこと」参照）
12. `PlansResponse` に組んで 200 で返す

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 未認証（session_id クッキーなし/空） | 401 `NOT_AUTHENTICATED` | ログインしてください |
| `phase` が `collecting` | 422 `NOT_CONFIRMED` | 先にメンバーを確定してください |
| 5段階緩和後も候補ゼロ | 422 `NO_CANDIDATE` | 条件に合う旅程が見つかりませんでした。日程を変えてお試しください |
| room_id が存在しない | 404 `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |

- HTTP ステータス・`code`・`message` は `docs/api.md` §6 の表に従う。
- エラーは**握りつぶさない**（backend/AGENTS.md §3）。例外を伝播させ、共通ハンドラで整形して返す。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | **該当する** | `GET /plans` のレスポンスに個人の `constraint` を**含めない**。`group_summary` は集団の畳み込み値のみ |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当しない | B-202 は plans エンドポイント。個人の user_id / constraint を返さない |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | B-202 は読むだけ（書き込みは B-201） |
| 4 | 通知に個人名を含めない | 該当しない | — |

補足:
- **参加者3名未満は `group_summary` の詳細値を返さない**（`based_on` のみ）。anon 性が最優先。
- レスポンスに `user_id`・個人 `constraint`・`constraint` キーそのものを**含めない**（testspec で検証）。

## 8. 完了条件

- [ ] `docs/api.md`（5-1, §3）のレスポンス形状どおりに動く
- [ ] `docs/tasks.md` の完了条件（厳しい制約でも候補ゼロにならず、緩和したら `relaxation.message` が返る、プラン3案が上限）を満たす
- [ ] `testspec-B-202.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない（3名未満の group_summary 詳細値を返さない、個人 constraint を含めない）
- [ ] エラー時に共通形式 `{code, message, detail}` + 日本語の平易なメッセージが返る
- [ ] B-102 の 401 も新形式 `NOT_AUTHENTICATED` に揃えた（`test_rooms.py` T-03 更新済み）

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 候補生成アルゴリズム | **貪欲法 + 時間枠**。スポットを制約でフィルタ後に「歩数・時間・予算上限に収まる限り順に採用」 | 軽い・決定的・緩和ループ（5段×3案）を何度も回せる。総当たりは実装/テストが膨らむ |
| 歩数換算 | **`walk_limit_min` × `80 steps/min`（`STEPS_PER_MIN=80`）**を歩数上限とする | 分→歩の換算を定めないと貪欲の上限が決まらず、NO_CANDIDATE（T-05）も実データで到達不能になる |
| 候補ゼロの定義 | **「最低2スポットを歩数上限内に収められない」を候補ゼロ**とする。宿条件は `nights>0` のときのみ要求（日帰りは宿不要）。送迎・部屋食・風呂距離の緩和は宿泊時のみ | 実データ（最小 bookable が 300〜400 steps/hakone）では「1スポットすら選べない」を walk 上限で再現できない。2スポット要求にすれば L4(+5分)時点でも到達可能になり T-05 が書ける。日帰りは宿が無いため緩和②③④は対象外 |
| 採用順・決定的性 | greedy の採用順は**歩数の昇順**（同基準内は `sid` 辞書順）。`excluded` は **standard（`p_std`）最終レベル**を基準に単一値に固定 | 並び順・複数プランで値が揺れない。T-04 の緩和テストは `nights=1` + `area=kawagoe` で決定的に再現 |
| 範囲外 constraint の扱い | `members.constraint` の格納値は B-202 では**再検証しない**（範囲検証は B-201 の書き込み側） | テストで `walk_limit_min=1` を直接書いて NO_CANDIDATE を決定的に再現するため |
| 3案の作り分け | **歩数上限を変える**。ゆったり=上限の70% / 標準=上限の85% / しっかり=上限の100%。同じ貪欲法を上限だけずらして3回実行 | 実装単純・`why` が説明しやすい・データ依存が少ない |
| Timeline の type | `move` を許可型に含める（宿泊送迎の車両移動で1要素を置き得る）。必ず生成するわけではない | api.md §3 の `TimelineType` と食い違わないようにする |
| `why` の文言 | **固定文の出し分け**。プラン種別（easy/std/full）と緩和有無で数パターンを機械的に選ぶ | 納得感が目的。文生成はテストしにくい |
| `excluded.reason_top` | 除外理由ごとに集計し**最多を1つ**表示（「理由（N件）」）。同数は優先度で決定 | 実態に合い、安定・テスト可能 |
| 生成結果の保存 | **DB 保存しない。毎回再計算**。決定的なので同一条件なら同一結果。`refresh=true` は no-op | 単純・stale なし・匿名性安全（個人値保存しない） |
| `heat_risk` | **今回入れない。空配列 `[]` を返す**。timeline の `indoor` 判定まで。段4 B-402 の担当 | 段4は段3完了後。スコープを切って段4と重複させない |
| 宿フィルタの前提 | **おもてなし優先**。L0 は「送迎必須 かつ 部屋食必須 かつ 風呂距離<=40m かつ 歩行上限」。候補ゼロで順に緩和 | Constraint に shuttle/room_meal は無いため、既定として置く。緩和②③が意味を持ちデモの見せ場になる |
| 未回答メンバーの扱い | `constraint=None` は既定 `Constraint`（walk=30, stairs_ok=true, toilet=false, break=90）で畳み込み | docs/api.md 4-8 の「未回答者は制約なし（既定値）」 |
| 共通エラー形式 | `app/core/errors.py` に `{code, message, detail}` のハンドラを新設。B-202 の 422 と B-102 の 401 に適用 | api.md §6 に従う。B-102 の `{"detail": ...}` も一緒に直す |
| `members.constraint` 列 | nullable JSON で追加。Alembic migration を含める | B-201 が書き込む側。B-202 は読み込み側 |
| phase 確認 | `Room.phase == "confirmed"` のみ確認。confirm 本体は未実装のためテストで phase を直接書き換え | 4-8 は別タスク。B-202 単独で完結させる |
| `burden_score` | `breakdown` を必ず併記。単独表示しない | api.md 5-1・AGENTS.md §2「負担スコア単独表示禁止」 |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `badge_source` の口コミ由来の具体的な区分 | B-202 実装者 / デザイン担当 | /impl 時（今回は空 dict でも可） |
| spot 間の移動時間（steps.json の活用粒度） | B-202 実装者 | /impl 時（経路がなかったら推定値で可） |
| 基準スポットの選び方（カテゴリ優先度） | B-202 実装者 | /impl 時（activity に応じて選定の優先順を決める） |
| `rest` items の挿入境界（break_every_min との端数調整） | B-202 実装者 | /impl 時 |