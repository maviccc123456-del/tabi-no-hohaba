# api.md

エンドポイント仕様の**唯一の正**。コードとこのファイルが食い違ったら、このファイルを正として人間に確認する。

- タスク定義 → `docs/tasks.md`
- 全体ルール → `AGENTS.md`
- **エージェントはこのファイルを勝手に書き換えない。** 変更が必要なら人間に確認し、変更したら `docs/worklog/` に記録する

---

## 1. 実装優先順位

### 必達（20本）

この順に実装する。上から下への依存があるため、順序を守ること。

| 順 | # | メソッド | パス | 段 |
|---|---|---|---|---|
| 1 | 0-1 | GET | `/health` | 0 |
| 2 | 1-1 | POST | `/auth/login` | 1 |
| 3 | 1-2 | GET | `/auth/session` | 1 |
| 4 | 1-3 | POST | `/auth/logout` | 1 |
| 5 | 4-0 | GET | `/rooms` | 1 |
| 6 | 4-1 | POST | `/rooms` | 1 |
| 7 | 4-2 | GET | `/rooms/{id}` | 1 |
| 8 | 4-3 | GET | `/rooms/{id}/members` | 1 |
| 9 | 0-8 | GET | `/invites/{invite_token}` | 1 |
| 10 | 0-9 | GET | `/invites/by-code/{invite_code}` | 1 |
| 11 | 4-4 | POST | `/rooms/{id}/join` | 1 |
| 12 | 4-6 | PUT | `/rooms/{id}/members/me/constraint` | 2 |
| 13 | 4-8 | POST | `/rooms/{id}/confirm` | 2 |
| 14 | 4-9 | PUT | `/rooms/{id}/purpose` | 2 |
| 15 | 4-10 | PUT | `/rooms/{id}/area` | 2 |
| 16 | 5-1 | GET | `/rooms/{id}/plans` | 2 |
| 17 | 5-4 | POST | `/rooms/{id}/selection` | 2 |
| 18 | 7-1 | POST | `/_mock/steps` | 3 |
| 19 | 7-2 | POST | `/_mock/clock` | 3 |
| 20 | 7-3 | POST | `/_mock/reset` | 3 |
| 21 | 7-4 | POST | `/_mock/rest` | 3 |
| 22 | 6-1 | GET | `/rooms/{id}/live` | 3 |
| 23 | 5-2 | POST | `/rooms/{id}/plans/{pid}/rests` | 4 |

**20番まで通れば「完全」の定義を満たす。** 21番以降は加点。

### 任意（余力があれば）

| # | メソッド | パス | 備考 |
|---|---|---|---|
| 6-2 | GET | `/rooms/{id}/weather` | `/live` の `heat_warning` と連動 |
| 6-3 | POST | `/rooms/{id}/reviews` | 旅後の学習。物語が完結する |

### 保留（段6・公開領域）

**段3が完成するまで着手しない。**

| # | メソッド | パス | 判断 |
|---|---|---|---|
| 0-4 | GET | `/search/hotels` | 段6の本命。`5-1` の制約フィルタを再利用する |
| 0-5 | GET | `/hotels/{hotel_id}` | 段6 |
| 0-6 | GET | `/search/spots` | 段6 |
| 0-7 | GET | `/spots/{spot_id}` | 段6 |
| 0-2 | GET | `/meta/areas` | **不要。** エリアはフロントに定数で持つ（デモは3エリアで足りる） |
| 0-3 | GET | `/meta/questions` | **不要。** 質問セットはフロントにハードコードする |

### 実装しない

| # | 対象 | 理由 |
|---|---|---|
| 3-1 | `POST /plans/preview` | **削除決定。** ルーム前提に一本化する |
| 5-3 | `DELETE .../rests/{index}` | 追加だけで足りる。削除は使わない |
| 4-3 | `DELETE /rooms/{id}` | デモで出番がない |
| 4-5 | `DELETE /rooms/{id}/members/me` | 実運用では必須だがデモで出番がない |
| 4-7 | `POST /rooms/{id}/invites` | 招待リンクの再発行は不要 |
| 2-1〜2-10 | `/me/*` 全般 | **独立エンドポイントを作らない**（後述） |

**`/me/profile` を実装しない件について。** プロフィールは `4-6` の `use_my_profile` / `save_to_profile` の中で読み書きし、独立したエンドポイントを持たない。結果として**個人の制約を返すAPIが1本も存在しなくなる**ため、匿名性の原則1はより強い形で満たされる。

---

## 2. 共通仕様

### 認証

セッションクッキー方式。`POST /auth/login` で発行し、以後のリクエストに自動で載る。

> 実装上の統一方針（仕様の変更ではない）: Bearer トークン案は採用せず、全て
> httpOnly `session_id` セッションクッキーに統一した。

| 種別 | 対象 |
|---|---|
| 認証不要 | `0-1` `0-8` `1-1` |
| 認証必須 | それ以外すべて |
| 幹事のみ | `4-8` `5-4` |

### 共通ヘッダ

| ヘッダ | 用途 |
|---|---|
| `Content-Type: application/json` | POST / PUT |
| `Idempotency-Key` | `4-1` `5-4` に推奨。**二重タップ対策** |

### CORS

ローカル開発ではフロントエンドの `http://localhost:3000` を許可する。

---

## 3. 共通型定義

### 列挙型

| 型名 | 値 |
|---|---|
| `Phase` | `collecting` \| `confirmed` \| `planning` \| `selected` \| `traveling` \| `done` |
| `ActivityType` | `onsen` \| `golf` \| `sightseeing` |
| `PlanLabel` | `easy` \| `standard` \| `full` |
| `TimelineType` | `move` \| `spot` \| `rest` \| `hotel` |
| `BadgeType` | `elevator` \| `step_free` \| `room_meal` \| `shuttle` \| `barrier_free_toilet` |
| `BadgeSource` | `facility` \| `review` |
| `BodyPart` | `knee` \| `lower_back` \| `hip` \| `foot` \| `shoulder` \| `eye` \| `ear` \| `heart` |
| `EventType` | `rest_suggestion` \| `pace_gap` \| `heat_warning` \| `weather_change` |
| `RiskLevel` | `safe` \| `caution` \| `warning` \| `danger` |
| `Feeling` | `just_right` \| `a_bit_hard` \| `easy` |
| `ConstraintSource` | `tap` \| `steps` \| `both` \| `learned` |

### Phase の遷移

```
collecting  ルーム作成直後。参加と回答を受け付ける
    ↓ POST /rooms/{id}/confirm   ★幹事が締め切る
confirmed   メンバー確定。以後 join を受け付けない
    ↓ GET /rooms/{id}/plans
planning    3プランを提示中
    ↓ POST /rooms/{id}/selection
selected    旅程確定
    ↓ POST /_mock/clock（デモ）
traveling   当日モード。/live が有効
    ↓
done        旅後
```

### Constraint

個人の身体的条件。**このオブジェクトをレスポンスに含めてよいのは、本人向けの `4-6` リクエストのみ。**

| フィールド | 型 | 既定 | 範囲 |
|---|---|---|---|
| `walk_limit_min` | `int` | `30` | 5〜120 |
| `stairs_ok` | `bool` | `true` | — |
| `toilet_frequent` | `bool` | `false` | — |
| `hearing_support` | `bool` | `false` | — |
| `break_every_min` | `int` | `90` | 30〜180 |
| `tapped_parts` | `BodyPart[]` | `[]` | — |

### GroupSummary

全員の `Constraint` を畳み込んだ集団条件。**個人の値は含まない。**

| フィールド | 型 | 算出 |
|---|---|---|
| `max_walk_min` | `int` | `min(全員)` |
| `stairs_ok` | `bool` | `all(全員)` |
| `break_every_min` | `int` | `min(全員)` |
| `toilet_priority` | `bool` | `any(全員)` |
| `based_on` | `string` | 「参加者4名の回答」 |

**参加者が3名未満のときは詳細値を返さず `based_on` のみ返す。** 人数が少ないと個人が推測できるため。

### Relaxation

| フィールド | 型 | 説明 |
|---|---|---|
| `applied` | `bool` | — |
| `steps` | `string[]` | 緩めた条件のキー |
| `message` | `string \| null` | **`applied` が true なら必ず画面表示する** |

### Excluded

| フィールド | 型 | 説明 |
|---|---|---|
| `hotels` | `int` | 除外した宿の数 |
| `spots` | `int` | 除外したスポット数 |
| `reason_top` | `string` | 「エレベーターなし（8件）」 |

### Breakdown

| フィールド | 型 | 単位 |
|---|---|---|
| `steps` | `int` | 歩 |
| `move_min` | `int` | 分 |
| `rests` | `int` | 回 |
| `cost` | `int` | 円 |
| `stairs_count` | `int` | 箇所 |

### Hotel

| フィールド | 型 | 説明 |
|---|---|---|
| `hotel_id` | `string` | — |
| `name` | `string` | — |
| `badges` | `BadgeType[]` | **一等地に表示** |
| `badge_source` | `Record<BadgeType, BadgeSource>` | 口コミ由来を視覚的に区別する |
| `bath_distance_m` | `int \| null` | — |
| `price` | `int` | 円/人 |
| `image_url` | `string` | — |

### TimelineItem

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| `index` | `int` | ✔ | 0始まり |
| `type` | `TimelineType` | ✔ | — |
| `name` | `string` | ✔ | — |
| `start_at` | `string` (time) | ✔ | `HH:MM` |
| `duration_min` | `int` | ✔ | — |
| `steps` | `int` | — | `spot` のみ |
| `stairs` | `bool` | — | `spot` のみ |
| `toilet` | `bool` | — | `spot` のみ |
| `indoor` | `bool` | — | 気象差替の判定用 |
| `cost` | `int` | — | — |
| `source` | `string` | — | `demo_travel` / `golf` / `gurunavi` |
| `bookable` | `bool` | — | **休憩が送客ポイントになる** |
| `removable` | `bool` | — | — |

### Plan

| フィールド | 型 | 説明 |
|---|---|---|
| `plan_id` | `string` | `p_easy` / `p_std` / `p_full` |
| `label` | `PlanLabel` | — |
| `label_ja` | `string` | ゆったり / 標準 / しっかり |
| `burden_score` | `int` | 0〜100。低いほど楽 |
| `breakdown` | `Breakdown` | **単独表示禁止。必ず併記** |
| `why` | `string` | 「最も歩行の短い方に合わせています」 |
| `hotel` | `Hotel \| null` | 日帰りは `null` |
| `timeline` | `TimelineItem[]` | — |
| `heat_risk` | `HeatRisk[]` | — |

### HeatRisk

| フィールド | 型 |
|---|---|
| `from` / `to` | `string` (time) |
| `wbgt` | `float` |
| `level` | `RiskLevel` |

### LiveEvent

| フィールド | 型 | 説明 |
|---|---|---|
| `event_id` | `string` | `ev_` + 連番 |
| `type` | `EventType` | — |
| `created_at` | `string` (datetime) | — |
| `message` | `string` | **主語を出さない文言** |
| `action` | `Action \| null` | `{label, spot_id, endpoint}` |

---

## 4. エンドポイント仕様

### 0-1. GET /health

疎通確認。**当日のトラブル切り分けに使う。**

```json
{ "status": "ok", "version": "0.1.0" }
```

---

### 0-4. GET /search/hotels

ログイン不要の宿検索。モック宿データは全日利用可能として扱い、日付は検索条件として必須入力・応答にそのまま含める。

**Query**

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| `area` | `hakone \| kawagoe \| atami` | ✔ | 検索するエリア |
| `date` | `string` (date) | ✔ | `YYYY-MM-DD` |

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `area` | `string` | 検索したエリア |
| `date` | `string` (date) | 検索した日付 |
| `hotels` | `Hotel[]` | エリアに一致する宿。`badges` を含む |

認証は不要。未対応エリア、日付形式不正、必須項目不足は `422`。

---

### 0-8. GET /invites/{invite_token}

ログイン画面をいきなり出さないための導線。**認証不要。**

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `room_id` | `string` | — |
| `date` | `string` (date) | — |
| `area_name` | `string` | 「箱根」 |
| `organizer_display_name` | `string` | 素の名前「田中」。表示時に「さん」はフロントで付ける |
| `headcount` | `int` | — |
| `valid` | `bool` | 期限切れ・締切後は `false` |
| `requires_login` | `bool` | `false`（ゲスト参加可） |

**個々のメンバーや回答状況は返さない。**

---

### 0-9. GET /invites/by-code/{invite_code}

6けたの参加番号から `invite_token` を解決する。ホームの「旅に参加する」（`/join` の6桁入力）から呼ぶ。**認証不要。**

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `invite_token` | `string` | 遷移先 `/j/{token}` で使うトークン |

期限切れ・締切後でも、番号が部屋に対応していれば `invite_token` を返す。有効性の判定は遷移先 `GET /invites/{invite_token}` が行う。

**Error 404**

| code | message |
|---|---|
| `ROOM_NOT_FOUND` | 「この番号で旅が見つかりませんでした」 |

---

### 1-1. POST /auth/login

デモ用のモック認証。**外部アカウント連携は実装しない。**

**Request**

| フィールド | 型 | 必須 |
|---|---|---|
| `user_id` | `string` | ✔ |

デモ用ユーザーは `backend/data/accounts.json` から起動時にシードする（3人＋招待用の追加アカウント）。画面では一覧を `GET /auth/users` で取得して選択させる。

**Response 200**

| フィールド | 型 |
|---|---|
| `user_id` | `string` |
| `display_name` | `string` |

> **敬称「さん」は API 側で保持しない。** `display_name` は素の名前（例「田中」）。表示時に「さん」を付けるのはフロント側の責務（挨拶「こんにちは、田中さん」、お誘いカード「田中さんからのお誘いです」等）。

---

### 1-2. GET /auth/session

**フロントの初期化で必ず叩く。これがないとリロードのたびにログイン画面に戻る。**

**Response 200**

| フィールド | 型 |
|---|---|
| `authenticated` | `bool` |
| `user_id` | `string \| null` |
| `display_name` | `string \| null` |
| `has_profile` | `bool` |

`has_profile` が `true` なら、回答画面で「前回と同じ」の1タップ導線を出す。

---

### 1-3. POST /auth/logout

**Response 200**：`{ "ok": true }`

---

### 1-4. GET /auth/users

ログイン画面に出すデモアカウント一覧を返す（**認証不要**）。`backend/data/accounts.json` が唯一のデータソースで、フロントはハードコードせずこれで取得する。

**Response 200**

| フィールド | 型 |
|---|---|
| `users` | `UserItem[]` |

| `UserItem` | 型 |
|---|---|
| `user_id` | `string` |
| `display_name` | `string` |

> `display_name` は素の名前（例「田中」）。「さん」を付けるのはフロント側の責務（`1-1` と同じ）。

---

### 4-0. GET /rooms ★ホーム（自分の参加ルーム一覧）

認証ユーザーが **メンバー（organizer 含む）として参加するルーム** を、参加順（`joined_at` 昇順）で返す。
ホーム画面の一覧表示用。phase 絞り込みはなく、collecting〜done の履歴も返す。

**認証必須。** 認証なしは `401`。

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `rooms` | `RoomSummary[]` | 参加ルーム一覧。未参加は空配列 `[]` |

**`RoomSummary`（各要素）**

| フィールド | 型 | 説明 |
|---|---|---|
| `room_id` | `string` | — |
| `title` | `string` | 未設定は `{area_name}の旅`（例: 箱根の旅）。行き先未設定なら「新しい旅」 |
| `date` | `string` (date) | — |
| `area_name` | `string \| null` | 行き先未設定は `null` |
| `headcount` | `int` | — |
| `joined_count` | `int` | **件数のみ**。名簿は返さない |
| `phase` | `Phase` | — |

**`members[]` を含めない。** 自分の参加ルームの一覧表示に名簿は不要。参加者一覧の表示名が必要な場合は専用の `4-3 GET /rooms/{id}/members` を使う。個人の制約・`user_id` はもちろん、`joined_at` も返さない（匿名性原則#2）。

---

### 4-1. POST /rooms

**Header**：`Idempotency-Key` 推奨

**Request**

| フィールド | 型 | 必須 | 既定 | 制約 |
|---|---|---|---|---|
| `date` | `string` (date) | ✔ | — | 当日以降 |
| `headcount` | `int` | ✔ | — | 2〜8 |
| `budget_per_person` | `int` | ✔ | — | 5000〜100000 |
| `area` | `string` | — | `null` | 地区コード。**省略可**（行き先は作成後に `4-10 /area` で選ぶ） |
| `activity` | `ActivityType` | — | `onsen` | — |
| `nights` | `int` | — | `0` | 0＝日帰り |
| `title` | `string \| null` | — | `null` | 「秋の箱根」 |

**Response 201**

| フィールド | 型 |
|---|---|
| `room_id` | `string` |
| `invite_token` | `string` |
| `invite_url` | `string` |
| `invite_code` | `string` (6桁) | 幹事が家族へ共有する参加番号 |
| `phase` | `Phase` (`collecting`) |
| `expires_at` | `string` (datetime) |

作成者は自動的に `organizer` かつ `member` として登録される。

---

### 4-2. GET /rooms/{room_id} ★匿名性の要

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `room_id` | `string` | — |
| `title` | `string` | — |
| `date` | `string` (date) | — |
| `area` | `string \| null` | 地区コード。行き先未設定は `null` |
| `area_name` | `string \| null` | 表示名。行き先未設定は `null` |
| `headcount` | `int` | — |
| `joined_count` | `int` | 参加済み人数 |
| `answered_count` | `int` | **件数のみ** |
| `is_organizer` | `bool` | — |
| `my_answered` | `bool` | **自分の分だけ** |
| `plans_ready` | `bool` | — |
| `selected_plan_id` | `string \| null` | — |
| `selected_timeline` | `TimelineItem[] \| null` | **休憩挿入反映済みの確定行程**。未確定は `null`（B-401） |
| `phase` | `Phase` | — |
| `purpose` | `{ places: string[], activities: string[], foods: string[] }` | この旅の目的。未入力は空配列 `{places:[],activities:[],foods:[]}`（null は返さない） |

**`members[]` を含めない。** ここに足したくなったら「どなたの事情かは非表示」という体験が壊れるサイン。参加者一覧の表示名が欲しくなったら、**専用の `4-3 GET /rooms/{id}/members` を使う**（下記）。なお `members[]` を返さないのは匿名性原則#2（制約の個人対応を隠す）を防ぐためで、参加者名簿そのものは `4-3` で共有してよい。

---

### 4-3. GET /rooms/{room_id}/members ★会員一覧（参加者名簿）

ヘッダー右側に「参加者全員のイニシャルを重ねて表示」するための専用エンドポイント。

**認証必須。部屋の参加メンバーのみ取得可。** 部屋が無い・参加者でない場合は `404`（部屋の存在を漏らさない）。

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `members` | `{ display_name: string }[]` | 表示名のみ。`joined_at` 昇順 |

```json
{ "members": [ { "display_name": "田中さん" }, { "display_name": "鈴木さん" } ] }
```

**返すのは `display_name` のみ。** 回答・制約・歩数などは一切含めない。イニシャル表示はクライアント側で `display_name[0]` を使う。

> **これは匿名性原則#2の正規の対応である。** 「参加者一覧の名前」は会員間で共有される参加者リストであり、**誰が何を回答したか**（原則の保護対象）とは別。ここを広げすぎないこと：`constraint` / `user_id` / `joined_at` / 歩数を足さない。

---

### 4-4. POST /rooms/{room_id}/join

**Request**

| フィールド | 型 | 必須 |
|---|---|---|
| `invite_token` | `string` | ✔ |

**Response 200**

| フィールド | 型 |
|---|---|
| `joined` | `bool` |
| `room_id` | `string` |
| `my_answered` | `bool` |

`phase` が `collecting` 以外のときは `409 ROOM_CLOSED` を返す。

---

### 4-6. PUT /rooms/{room_id}/members/me/constraint

**Request**

| フィールド | 型 | 必須 | 既定 | 説明 |
|---|---|---|---|---|
| `use_my_profile` | `bool` | — | `false` | **`true` なら以下は不要** |
| `source` | `ConstraintSource` | — | `tap` | — |
| `tapped_parts` | `BodyPart[]` | — | `[]` | 人体図 |
| `answers` | `Constraint` | — | — | 部分指定可 |
| `save_to_profile` | `bool` | — | `true` | **次回から回答不要になる** |

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `accepted` | `bool` | — |
| `answered_count` | `int` | — |
| `message` | `string` | 「回答をお預かりしました。内容は誰にも表示されません。」 |

**送信内容をエコーバックしない。** 端末を覗かれても漏れないようにする。

**`use_my_profile: true` が2回目以降の体験の核。** ログイン済みならボタン1つで回答完了し、人体図すら出ない。

#### 集団条件への畳み込み（サーバ内部・返さない）

```python
group = {
    "max_walk_min":    min(m.walk_limit_min  for m in members),
    "stairs_ok":       all(m.stairs_ok       for m in members),
    "break_every_min": min(m.break_every_min for m in members),
    "toilet_priority": any(m.toilet_frequent for m in members),
}
```

`min` / `all` / `any` が minimax の実体。**最も制約の強い人に全体が合う。**

---

### 4-8. POST /rooms/{room_id}/confirm ★メンバー確定

幹事が締め切る。以後 `join` を受け付けない。**「いつ回答を待つのをやめるか」を明示的に決める操作。**

**権限**：幹事のみ

**Request**：なし

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `phase` | `Phase` (`confirmed`) | — |
| `member_count` | `int` | 確定した人数 |
| `answered_count` | `int` | — |
| `unanswered_count` | `int` | **未回答者の人数のみ。誰かは返さない** |

未回答者がいても確定できる。その場合、未回答者は制約なし（既定値）として扱う。

**エラー**：
- 回答が1件もなければ `422 NOT_ENOUGH_ANSWERS`（message: まだ回答がありません）
- 行き先（`4-10 /area`）が未設定なら `422 AREA_NOT_SET`（message: 行き先を決めてください）
- すでに `confirmed` 以降（`phase != collecting`）の再確定は `409 ALREADY_CONFIRMED`（message: すでにメンバーが確定されています）
- 非メンバーは `404 ROOM_NOT_FOUND`、非幹事は `403 NOT_ORGANIZER`

---

### 4-9. PUT /rooms/{room_id}/purpose ★目的アンケート

「この旅の目的」をルーム単位の意向として保存・随時編集する。**個人の制約回答（constraint）とは別物。**

- 後から何度でも上書き可（**collecting と confirmed 中のみ**＝プランを選ぶ前まで。`selected` 以降は変更不可）
- 目的はルーム全体の意向であり、個人には紐づけない（匿名性4原則に触れない）
- 選択肢マスタはバックエンドで提供しない（フロントにハードコード）

**権限**：幹事のみ

**Request**

| フィールド | 型 | 説明 |
|---|---|---|
| `places` | `string[]` | 行きたい場所。未入力は `[]` |
| `activities` | `string[]` | やりたいこと。未入力は `[]` |
| `foods` | `string[]` | 食べたいもの。未入力は `[]` |

**Response 200**（保存値をそのままエコーバック）

| フィールド | 型 | 説明 |
|---|---|---|
| `places` | `string[]` | — |
| `activities` | `string[]` | — |
| `foods` | `string[]` | — |

**エラー**：
- 非メンバーは `404 ROOM_NOT_FOUND`、非幹事は `403 NOT_ORGANIZER`
- `phase` が `collecting` と `confirmed`（プラン選択前）以外の編集は `409 ALREADY_CONFIRMED`（message: すでにメンバーが確定されています）

> `GET /rooms/{id}`（4-2）の Response にも `purpose`（`{places, activities, foods}`）を含める。未入力でも**空配列**で常に返す（null は返さない）。

---

### 4-10. PUT /rooms/{room_id}/area ★行き先

行き先（エリア）をルーム単位で設定・変更する。

- **ルーム作成後に幹事が選ぶ**（作成時 `POST /rooms` の `area` は省略可・未設定は `null`）
- 後から何度でも上書き可（**collecting と confirmed 中のみ**＝プランを選ぶ前まで。`selected` 以降は変更不可）
- **`area` は地区コードのみ受け付ける。表示名（例 `"関東"`）は `422` で拒否**（過去に表示名が混入して候補ゼロになる事故の再発防止）
- 選択肢マスタはバックエンドで提供しない。フロントに `AREAS` 定数を持つ（`0-2 /meta/areas` は不要）

**権限**：幹事のみ

**Request**

| フィールド | 型 | 説明 |
|---|---|---|
| `area` | `string` | 地区コード（`atami`/`hakone`/`kawagoe`） |

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `area` | `string` | 保存した地区コード |
| `area_name` | `string` | 表示名（例「箱根」） |

**エラー**：
- 非メンバーは `404 ROOM_NOT_FOUND`、非幹事は `403 NOT_ORGANIZER`
- 地区コード以外（表示名など）は `422`（`detail[0].loc == ["body","area"]`）
- `phase` が `collecting` と `confirmed`（プラン選択前）以外の編集は `409 ALREADY_CONFIRMED`（message: すでにメンバーが確定されています）

> `GET /rooms/{id}`（4-2）の Response にも `area`（code）と `area_name`（表示名）を含める。`area` 未設定なら `area: null`・`area_name: null`。`title` は未設定時 `{area_name}の旅`（area 未設定なら「新しい旅」）。

---

### 5-1. GET /rooms/{room_id}/plans ★最難関

**Query**

| 名前 | 型 | 既定 | 説明 |
|---|---|---|---|
| `refresh` | `bool` | `false` | `true` で再生成 |

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `generated_at` | `string` (datetime) | — |
| `group_summary` | `GroupSummary` | **個人は含めない** |
| `relaxation` | `Relaxation` | **緩和したら必ず画面表示** |
| `excluded` | `Excluded` | — |
| `plans` | `Plan[3]` | **必ず3件。4件以上は禁止** |

`phase` が `collecting` のときは `422 NOT_CONFIRMED`。**先に `4-8` で締め切る。**

行き先（`4-10 /area`）が未設定のときは `422 AREA_NOT_SET`（message: 行き先を決めてください）。**先に `4-10` で行き先を選ぶ。**

#### 負担スコア

```python
burden = (steps / 100) * 1.0 + move_min * 0.5 - rests * 5 + stairs_count * 8
```

**`breakdown` を必ず併記する。** 総合点だけを出すと数値が独り歩きし、「健康診断」に見えてしまう。

#### 段階的緩和（候補ゼロ対策）

**プラン生成と同時に実装する。後から足すと全体の書き直しになる。**

```
① そのまま検索
② 送迎必須を外す
③ 部屋食必須を外す
④ 風呂までの距離 40m → 80m
⑤ 歩行上限 +5分
```

緩めたら `relaxation.steps` に記録し、`message` を返す。

```json
{
  "relaxation": {
    "applied": true,
    "steps": ["shuttle_required"],
    "message": "条件に合う宿が少なかったため、送迎なしの宿も含めています。"
  }
}
```

**黙って緩めない。** 当日トラブルの原因になる。⑤まで緩めても候補ゼロなら `422 NO_CANDIDATE`。

---

### 5-2. POST /rooms/{room_id}/plans/{plan_id}/rests

**権限**：認証必須（**全メンバー可**）。対象は**確定プラン**と**未確定（比較段階の3案）**の両方。
- **確定プラン**（`rooms.selected_plan_id` と一致）＝既存動作。位置指定（`after_index` / `insert_at`）で `rooms.selected_timeline` に挿入・保存。
- **未確定プラン**（比較段階の3案）＝`count` で**累積**して挿入。保存はしない（毎回ゼロから再生成）。

**Request**

| フィールド | 型 | 必須 | 既定 | 範囲 |
|---|---|---|---|---|
| `after_index` | `int` | △ | — | — |
| `insert_at` | `string` (`HH:MM`) | △ | — | — |
| `duration_min` | `int` | — | `30` | 15〜60 |
| `count` | `int` | — | `1` | 1〜 |

- **確定プラン**では従来どおり `after_index` と `insert_at` の**どちらか一方**を指定（両方欠落は `400 INVALID_INPUT`）。
  - `after_index`：指定 index の直後に挿入。
  - `insert_at`：その時刻位置に挿入。**時刻が行程（`spot`）の途中なら、その行程を「前半・休憩・後半」の2分割にして間に休憩を挟む**。後半は同一名称の `spot` で `steps=0`（歩数は前半に1回分のみ計上）。時刻が行程の境界と一致していれば単純挿入になる。
- **未確定プラン**では位置指定を送らず、**`count` だけを送る**。バックエンドは毎回 `generate_plans` で正規の3案をゼロから作り、**最初の検索結果に対して count 回ぶん挿入を繰り返す**。挿入する実在スポットは**一度使ったものは除外**（`used_names`）し、指定位置は自動（負担スコア最小の境目）。
  - **クライアントは行程データを送らない**。送るのは数字（`count`）のみで、行程は全てバックエンド内で生成・検証されるため改ざんできない。
  - 「最初のプランに count 回足す」のは、未確定プランが保存されずステートレスなため。位置指定（`after_index` / `insert_at`）と `count` の同時送信は `400 INVALID_INPUT`。

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `plan_id` | `string` | — |
| `burden_score` | `int` | **再計算後** |
| `breakdown` | `Breakdown` | — |
| `inserted` | `TimelineItem` | 挿入された実在スポット。`count` 指定時は**最後に挿入された**もの（`type: "rest"`） |
| `timeline` | `TimelineItem[]` | index 振り直し済み |

挿入されるのは `bookable: true` の実在スポット。**休憩が原価ゼロの余白ではなく送客ポイントになる**のが要点。挿入後 `breakdown.rests` が増え `burden_score` が下がる。確定プランでは `rooms.selected_timeline` に保存される。`insert_at` 分割時も歩数は二重計上しない。

**Errors**

| HTTP | code | message |
|---|---|---|
| 401 | `NOT_AUTHENTICATED` | ログインしてください |
| 404 | `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| 422 | `NOT_SELECTED` | 先に旅程を確定してください |
| 404 | `PLAN_NOT_FOUND` | この旅程は見つかりませんでした |
| 400 | `INVALID_INPUT` | 入力内容をご確認ください |
| 409 | `NO_REST_SPOT` | 休憩にできるスポットがありませんでした |

- **説明**：`count` 回挿入している途中で候補（`bookable` かつ未使用の実在スポット）が尽きた場合も `409 NO_REST_SPOT` を返す。**その場合 `breakdown` / `timeline` は挿入0回＝最初の検索結果のまま**（部分反映しない）。

---

### 5-4. POST /rooms/{room_id}/selection

**権限**：幹事のみ ／ **Header**：`Idempotency-Key` 推奨

確定したプランの行程を `rooms.selected_timeline` に保存する（休憩挿入の土台。B-401）。

**何度でも変更（再選択）可能**（`selected` を含む。幹事が確定前〜確定後いつでも選び直せる）。旅の開始後（`traveling`/`done`）は変更不可。

**Request**：

```json
{
  "plan_id": "p_std",
  "add_rest_count": 0
}
```

| フィールド | 型 | 説明 |
|---|---|---|
| `plan_id` | `string` | 選ぶプラン |
| `add_rest_count` | `int` | （任意・既定 `0`）`/recommend` で休憩を足した回数。>0 のとき、`GET /plans` の未確定ロジック（`apply_rest_count`：`generate_plans` の素のタイムラインへ自動挿入を count 回）を確定時に再適用し、`selected_timeline` へ反映する。範囲 `0..20` |

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `selected_plan_id` | `string` | — |
| `phase` | `Phase` (`selected`) | — |
| `booking.status` | `string` | `"mock"` |
| `booking.message` | `string` | 「デモのため、実際の予約や支払いは行われません。」 |

---

### 6-1. GET /rooms/{room_id}/live

**2秒ポーリング。`since` で差分のみ取得。**

**Query**：`since`（直前の `next_since`。初回は省略）

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `server_time` | `string` (datetime) | 仮想時刻 |
| `events` | `LiveEvent[]` | **60秒に1件まで** |
| `next_since` | `string` | 次回に渡す |
| `state.cumulative_steps` | `int` | 本人の累積歩数 |
| `state.since_last_rest_min` | `int` | 最終休憩からの経過 |

#### 発火条件

| type | 条件 | メッセージ |
|---|---|---|
| `rest_suggestion` | 累積歩数 > 集団しきい値、または `break_every_min` 経過 | そろそろ休憩しませんか |
| `pace_gap` | メンバー間の歩数差 > 800歩 | **少し間隔が開いています** |
| `heat_warning` | WBGT ≥ 28 の30分前 | 暑さ指数が高くなります |
| `weather_change` | 降水確率の急変 | 屋内プランに差し替えますか |

**`pace_gap` に個人名を含めない。** 「○○さんが遅れています」ではない。

#### 通知の総量制御

**最初から実装する。後から足すとイベント生成ロジック全体の書き直しになる。**

```python
COOLDOWN_SEC = 60      # 1ルーム60秒に1通まで
PRIORITY = ["heat_warning", "pace_gap", "rest_suggestion", "weather_change"]
```

同時発火時は優先度順に1件だけ返す。**これがないとデモが通知だらけになる。**

---

### 6-2. GET /rooms/{room_id}/weather（任意）

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `date` | `string` (date) | — |
| `hourly[].hour` | `int` | 0〜23 |
| `hourly[].temp_c` | `float` | — |
| `hourly[].humidity` | `int` | % |
| `hourly[].wbgt` | `float` | 簡易近似 |
| `hourly[].level` | `RiskLevel` | — |
| `disclaimer` | `string` | **必須** |

`disclaimer` は「暑さ指数（環境情報）です。健康状態の診断は行いません。」

**医療判断・診断・助言を行わない。** 環境情報の提示に限定する。

---

### 6-3. POST /rooms/{room_id}/reviews（任意）

**Request**：`{ "feeling": "just_right" | "a_bit_hard" | "easy" }`

**Response 200**

| フィールド | 型 | 説明 |
|---|---|---|
| `accepted` | `bool` | — |
| `message` | `string` | 「次回はもう少し短めにご提案します」 |
| `profile_updated` | `bool` | — |

内部処理：`a_bit_hard` → `walk_limit_min ×= 0.85` ／ `easy` → `×= 1.1` ／ `trip_count += 1`

**個人の回答を他メンバーに見せない。** 「きつかった」が不満表明に見えると正直に答えてもらえない。

**この1本がルーム領域と個人プロフィールを繋いで循環を閉じる。**

---

### 7-1. POST /_mock/steps

**デモ専用。`6-1` より先に実装する。**

**Request**

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| `room_id` | `string` | ✔ | — |
| `member_index` | `int \| null` | — | `null` で全員 |
| `add_steps` | `int` | ✔ | — |

**Response 200**

| フィールド | 型 |
|---|---|
| `cumulative_steps` | `int[]` |
| `triggered_events` | `EventType[]` |

---

### 7-2. POST /_mock/clock

**Request**

| フィールド | 型 | 必須 |
|---|---|---|
| `room_id` | `string` | ✔ |
| `advance_min` | `int` | ✔ |

**Response 200**：`server_time`, `triggered_events`

`phase` を `traveling` に切り替える用途も兼ねる。

---

### 7-3. POST /_mock/reset

**Request**：なし

デモデータを初期状態に戻し、`backend/data/accounts.json` のアカウントと `backend/data/rooms.json` のシードルーム（全フェーズ1件ずつ）を再投入する。**リハーサル3回に必須。15分で書けて投資対効果が最も高い。**

**Response 200**：`{ "reset": true }`

---

### 7-4. POST /_mock/rest

**デモ専用・操作卓。** 休憩案内（`rest_suggestion`）イベントを**何度でも**強制発火する。通常の自動判定（6-1）は `rest_suggestion` を1ルームにつき1回しか出さないが、本エンドポイントはその制約を無視して毎回新しいイベントを作る。デモで任意のタイミングにバナーを出したいときに使う。

**Request**

| フィールド | 型 | 必須 |
|---|---|---|
| `room_id` | `string` | ✔ |

**Response 200**

| フィールド | 型 |
|---|---|
| `event_type` | `string`（常に `rest_suggestion`） |
| `message` | `string`（`そろそろ休憩しませんか`） |
| `action` | `LiveAction \| null`（休憩先提案。下記） |
| `triggered` | `bool`（常に `true`） |

**必須**：ルームの `phase` が `traveling` のときのみ成功。それ以外は `409 ROOM_CLOSED`。

### LiveAction（休憩先の提案）

`rest_suggestion` イベント（自動判定 / `/_mock/rest` の両方）は、ルームと同じエリアの「休める場所」を **集団条件（段差・トイレ）** に合い、**最も歩行負荷が低い1件**を `action` に載せる。

| フィールド | 型 | 説明 |
|---|---|---|
| `label` | `string` | 施設名（例 `Cafe R（箱根湯本）`） |
| `spot_id` | `string \| null` | `spots.json` の `sid` |
| `endpoint` | `string \| null` | 今は常に `null`（将来の詳細遷移用） |

選定の素材は `backend/data/spots.json` の `category` が `dining` / `onsen` のもの。該当が無ければ `action` は `null`。

---

## 5. データモデル

```python
User:      id, display_name, created_at
           # プロフィールは同テーブルに平坦に持つ（独立エンドポイントを作らないため）
           walk_limit_min, stairs_ok, toilet_frequent, hearing_support,
           break_every_min, tapped_parts[], source, trip_count, profile_updated_at

Room:      id, title, date, area, headcount, budget_per_person, activity, nights,
           organizer_id, invite_token, phase, selected_plan_id,
           virtual_clock, created_at, expires_at

Member:    id, room_id, user_id, constraint(JSON), cumulative_steps, joined_at
           # ★ name を持たない。匿名性をデータ構造で担保する

Plan:      id, room_id, label, burden_score, breakdown(JSON),
           why, hotel(JSON), timeline(JSON), version

LiveEvent: id(autoincrement), room_id, type, message, action(JSON), created_at
           # ★ id を整数の自動採番にする。since での差分取得が1クエリで済む

Booking:   id, room_id, plan_id, hotel_id, status("mock"), participants[]
           # ★ 定義のみ。実装しない。構成図の穴を埋めるため
```

`constraint` `breakdown` `timeline` `hotel` は**JSON型で持つ。正規化しない。** 3日間で構造が何度も変わるため、変更に強い形を優先する。

---

## 6. エラー

**Response**

| フィールド | 型 | 説明 |
|---|---|---|
| `code` | `string` | 機械可読 |
| `message` | `string` | **画面にそのまま出す平易な日本語** |
| `detail` | `string \| null` | ログ用 |

| HTTP | code | message |
|---|---|---|
| 400 | `INVALID_INPUT` | 入力内容をご確認ください |
| 401 | `NOT_AUTHENTICATED` | ログインしてください |
| 403 | `NOT_ORGANIZER` | この操作は幹事の方のみ行えます |
| 404 | `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| 409 | `ROOM_FULL` | 定員に達しています |
| 409 | `ROOM_CLOSED` | すでに参加を締め切っています |
| 409 | `ALREADY_SELECTED` | すでに旅程が決まっています |
| 409 | `ALREADY_CONFIRMED` | すでにメンバーが確定されています |
| 422 | `NOT_CONFIRMED` | 先にメンバーを確定してください |
| 422 | `NOT_ENOUGH_ANSWERS` | まだ回答がありません |
| 422 | `NO_CANDIDATE` | 条件に合う旅程が見つかりませんでした。日程を変えてお試しください |
| 500 | `INTERNAL_ERROR` | 少し時間をおいてお試しください |

**専門用語を使わない。** 「認証エラー」ではなく「ログインしてください」。

> 実装上の統一方針（仕様の変更ではない）: 全エラーを自作例外 `AppError` で投げ、
> 共通ハンドラが本節の `{code, message, detail}` に整形する（`HTTPException` は使わない）。

---

## 7. 匿名性の4原則（実装レビューの基準）

**これに反する実装は、動作していても差し戻す。**

> **匿名にしたいのは「身体制限アンケート」のみ。誰が何を回答したか（制約の個人対応）を特定できないことが絶対条件。反対に「誰がルームに参加しているか」の名簿（表示名）は参加者間で共有してよい。** この2つを混同しない。

| # | 原則 | 実装 |
|---|---|---|
| 1 | **制約の個人対応を返すAPIを作らない** | `/me/profile` を実装しないため、どのAPIからも返らない |
| 2 | `GET /rooms/{id}` に**制約・歩数・answer対応**を含めない | `answered_count` `my_answered` `unanswered_count` のみ。参加者名簿（表示名のみ）は専用 `4-3 /members` で返す |
| 3 | `PUT /constraint` は送信内容をエコーバックしない | 端末を覗かれても漏れない |
| 4 | 通知に個人名を含めない | 「少し間隔が開いています」 |

補足：

- `Member` モデルに `name` フィールドを**定義しない**。表示名は `User.display_name` を参照する（`4-3` は表示名のみを join して返す）
- 参加者3名未満では `group_summary` の詳細値を返さない
- **「誰が何を回答したか」の対応表が欲しい、という要望が来ても実装しない**（名簿表示と体調回答の突合は禁止）
- **参加者名簿（表示名のみ）は `4-3 /members` で返す。** これは「誰が参加しているか」の共有であり、制約の個人対応とは別物。`4-3` に `constraint` / 歩数 / `joined_at` / `user_id` を**足さない**こと（足したら匿名性の破壊）

---

## 8. 実装順の注意（再掲）

| # | 注意 |
|---|---|
| 1 | **`5-1` の段階的緩和をプラン生成と同時に書く。** 後回しにすると候補ゼロで詰む |
| 2 | **`6-1` のクールダウンを最初から入れる。** 後から足すと書き直しになる |
| 3 | **`7-1` を `6-1` より先に作る。** 操作卓がないと当日モードを一度も動作確認できない |
| 4 | **`7-3` を軽視しない。** これがないとリハーサル3回が回らない |
