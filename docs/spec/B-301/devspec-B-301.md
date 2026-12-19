---
task_id: B-301
title: B-301 操作卓 `POST /_mock/steps` `/_mock/clock` `/_mock/reset`
layer: backend
stage: 3
depends_on: [B-203]
target_files:
  - backend/app/schemas/mock.py
  - backend/app/services/mock_service.py
  - backend/app/api/routes/mock.py
  - backend/app/models/room.py
  - backend/app/models/member.py
  - backend/app/main.py
  - backend/alembic/versions/
  - backend/tests/test_mock.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# devspec-B-301 — 操作卓 POST /_mock/steps /_mock/clock /_mock/reset

## 1. 目的（なぜ作るか）

当日モード（段3）の動作確認・デモのために、**操作卓（`/_mock/*`）** を用意する。
`GET /rooms/{room_id}/live`（B-302）が動く前提の状態——歩数（`Member.cumulative_steps`）と仮想時刻（`Room.virtual_clock`）・phase（`traveling`）——を、デモ演者が外部から注入できるようにする。

**`GET /live` より先に実装する。** 操作卓が無いと、当日モードの通知（休憩提案・間隔の開き）を一度も動作確認できないため、これを `main` に置いてから B-302 に引き渡す（AGENTS.md 段3クリティカルパス）。

`_mock/reset` はリハーサル3回の投資対効果が最も高く（15分で書ける）、ルームのやり直しを即座に可能にする。

## 2. スコープ

### やること
- `POST /api/_mock/steps` を実装する（**認証不要**）
  - `cumulative_steps`（`Member` の列）に `add_steps` を加算する
  - `member_index=null` なら参加者全員、整数なら該当メンバー1人のみ
  - レスポンスは注入後全員ぶんの `cumulative_steps`（**joined_at 昇順**）と `triggered_events=[]`
- `POST /api/_mock/clock` を実装する（**認証不要**）
  - `Room.virtual_clock`（累積経過分）に `advance_min` を加算する
  - phase が `selected` なら `traveling` へ切り替える
  - レスポンスは `server_time`（`Room.date` 9:00 + virtual_clock 分）と `triggered_events=[]`
- `POST /api/_mock/reset` を実装する（**認証不要・body なし**）
  - 全 `rooms` / `members` を削除（**この2テーブルが現時点で存在するルーム領域の全テーブル**。`plans` は DB に保存せず毎回再生成（B-202）、`live_events` は B-302 が model を追加するため、B-301 では触らない）し、`users` を空にして `seed_users`（DEMO_USERS 3人）を再投入する
  - レスポンスは `{"reset": true}`
- `Room.virtual_clock`（int, default 0）と `Member.cumulative_steps`（int, default 0）をモデルと Alembic migration で追加する
- `app/services/mock_service.py`（業務処理）と `app/schemas/mock.py`（入出力型）、`app/api/routes/mock.py`（Controller）に実装をまとめる

### やらないこと
- **イベント生成・判定・クールダウンはしない。** `triggered_events` は常に `[]` を返す。実際の `rest_suggestion` / `pace_gap` / `heat_warning` / `weather_change` の生成は B-302 `GET /live` が、B-301 が更新した状態（`cumulative_steps` / `virtual_clock` / `server_time`）を読み取って行う
- `Room.selected_plan_id` の追加・phase の `selected` 移行は B-203（`POST /selection`）の担当。B-301 は phase を**読む**だけ（`selected`→`traveling` 切替のみ行う）
- `GET /rooms/{room_id}/live`（6-1）の実装（B-302 の担当）。`live_events` テーブル・model の追加も B-302 の担当
- 個人名・個人制約（`constraint`）をレスポンスへ含めること
- 認証・幹事権限チェック（`_mock/*` は認証不要）
- api.md §6 に無い新たなエラーcode（`MOCK_PHASE_INVALID` 等）は**追加しない**。操作卓のエラーも既存code（404/400/409）で表現する

## 3. インターフェース

### API（backend の場合）

`main.py` に `include_router(mock.router, prefix="/api/_mock")` を追加する。パス表記は `docs/api.md §7-1〜7-3` の `/_mock/...` に準ずる。

| 項目 | 内容 |
|---|---|
| 1. メソッド / パス | `POST /api/_mock/steps` |
| 認証 | 不要 |
| リクエスト | `{"room_id": str, "member_index": int\|null, "add_steps": int}` |
| 成功レスポンス | `200` `{"cumulative_steps": int[], "triggered_events": []}` |
| エラー | room なし→`404 ROOM_NOT_FOUND` / phase が `traveling` でない→`409 ROOM_CLOSED` / `add_steps<0`・`member_index` 範囲外→`400 INVALID_INPUT` |

| 項目 | 内容 |
|---|---|
| 2. メソッド / パス | `POST /api/_mock/clock` |
| 認証 | 不要 |
| リクエスト | `{"room_id": str, "advance_min": int}` |
| 成功レスポンス | `200` `{"server_time": str(datetime), "triggered_events": []}` |
| エラー | room なし→`404 ROOM_NOT_FOUND` / `advance_min<=0`→`400 INVALID_INPUT` |

| 項目 | 内容 |
|---|---|
| 3. メソッド / パス | `POST /api/_mock/reset` |
| 認証 | 不要 |
| リクエスト | なし |
| 成功レスポンス | `200` `{"reset": true}` |
| エラー | なし |

> `docs/api.md §7-1〜7-3` が唯一の正。`triggered_events` は B-302 との責務分担により常に `[]` を返す（api.md の `EventType[]` 型は満たす）。

### エラーの方針（新規codeを追加しない）

- 既存の `AppError(status_code, code, message, detail)` をそのまま使う。共通ハンドラ（`app/core/errors.py` の `app_error_handler`）が `{code, message, detail}` に整形する。
- **api.md §6 の既存 code のみを使う**。phase 不一致は `ROOM_CLOSED`（409）を操作卓向けの文脈で流用する。新code `MOCK_PHASE_INVALID` は追加しない（コミット済み spec 群 B-102 / B-202 が「既存codeのみ」を採用しているのと整合）。

## 4. データモデル / 型

### Model 追加（B-301 で migration）

```
# rooms テーブル
virtual_clock: int, default=0, nullable=False   # 累積経過分（分）。初期 0

# members テーブル
cumulative_steps: int, default=0, nullable=False  # 当日の累積歩数。初期 0
```

- Alembic migration `b301_mock_state.py` を追加。`down_revision` を `b202_members_constraint` にする。
- SQLAlchemy の `Integer`、`default=0`。

### Schema（`app/schemas/mock.py`）

```
StepsRequest:
  room_id: str
  member_index: int | None = None
  add_steps: int

StepsResponse:
  cumulative_steps: list[int]
  triggered_events: list[str]   # 常に []

ClockRequest:
  room_id: str
  advance_min: int

ClockResponse:
  server_time: datetime
  triggered_events: list[str]   # 常に []

ResetResponse:
  reset: bool                   # 常に True
```

### server_time の算出

```
server_time = datetime.combine(room.date, time(9, 0)) + timedelta(minutes=room.virtual_clock)
```

- `Room.date` 9:00 を当日開始とし、`virtual_clock`（累積分）を加算する。**テストが決定的**（固定 `Room.date` から一意に決まる）。
- **タイムゾーンは naive なローカル時刻**とする。既存の `created_at` / `expires_at`（`datetime.now()` naive）と整合（B-101 レビュー #1 の「既存スキーマに合わせるなら現状のままで可」）。B-102 の保留「日時のタイムゾーン方針」を B-301 で **naive に確定**する。

## 5. 処理の流れ

### POST /api/_mock/steps
1. `room_id` で `Room` を取得（無ければ `404 ROOM_NOT_FOUND`）
2. `room.phase` が `traveling` でなければ `409 ROOM_CLOSED`
3. `add_steps < 0` なら `400 INVALID_INPUT`。`member_index` が指定された場合、それが参加者数以上または負なら `400 INVALID_INPUT`
4. `Member` を `joined_at` 昇順で取得
5. `member_index` が `null` なら全員、整数ならその1人の `cumulative_steps += add_steps`
6. `commit` し、全員の `cumulative_steps` を `joined_at` 昇順の配列で `StepsResponse` に組んで返す (`triggered_events=[]`)

### POST /api/_mock/clock
1. `room_id` で `Room` を取得（無ければ `404 ROOM_NOT_FOUND`）
2. `advance_min <= 0` なら `400 INVALID_INPUT`
3. `room.virtual_clock += advance_min`
4. phase が `selected` なら `traveling` へ変更（`selected` 以外なら変更しない）
5. `commit` し、`server_time` を算出して `ClockResponse` に組んで返す (`triggered_events=[]`)

### POST /api/_mock/reset
1. 同一セッションで、`members` → `rooms` の順に `DELETE` を実行（`members.room_id` の FK 依存を避ける）。**`plans` / `live_events` はまだ実在しないため削除しない**（plans は DB 非永続・B-202、live_events は B-302 が model を追加）
2. `users` を全削除し、`auth_service.seed_users(db)` で DEMO_USERS 3人を再投入
3. `commit` し、`{"reset": true}` を返す

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| steps/clock の room が存在しない | 404 `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| steps で phase が `traveling` でない | 409 `ROOM_CLOSED` | 先に当日モードに切り替えてください |
| `add_steps < 0` / `advance_min <= 0` / `member_index` 範囲外 | 400 `INVALID_INPUT` | 入力内容をご確認ください |

- HTTP ステータス・`code` は `docs/api.md §6` の既存コードのみを使う（新codeは追加しない）。
- 例外は握りつぶさず、`AppError` を投げて共通ハンドラで整形する。

## 7. 匿名性チェック（AGENTS.md §2）

**操作卓（`/_mock/*`）は審査員に見せない演者・開発者専用ツール（F-302）。** アプリ画面に露出しないため、原則そのまま当てはまらないが、下記を保証する。

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | `_mock/steps` は `cumulative_steps` のみ返し、**`constraint` を一切返さない**。`member_index` は「何番目の参加者」という添字で、個人の制約情報に紐づかない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当する | B-301 の追加が `get_room_detail`（B-102）のレスポンスに `members` を足さないこと。操作卓のレスポンスは配列だが名前を伴わない「歩数列」であり、ルーム領域の公開 API には触れない |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | B-301 は制約に触れない |
| 4 | 通知に個人名を含めない | 該当しない | B-301 は通知を生成しない（`triggered_events=[]`）。B-302 が生成時に満たす |

補足:
- レスポンスに `user_id`・`display_name`・個人 `constraint` を**含めない**。
- `_mock/reset` が返すのは `{"reset": true}` のみ。個人情報を返さない。

## 8. 完了条件

- [ ] `docs/api.md §7-1〜7-3` のレスポンス形状どおりに動く（`triggered_events` は本 devspec の責務分担により `[]`）
- [ ] `docs/tasks.md` の完了条件（歩数を注入すると `cumulative_steps` が増え、リセットで初期状態に戻る）を満たす
- [ ] `testspec-B-301.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない（個人 `constraint`・`user_id`・名前をレスポンスに含めない）
- [ ] エラー時に `AppError` の `{code, message, detail}` + 日本語の平易なメッセージが返る
- [ ] B-302 が、B-301 が更新した状態（`cumulative_steps` / `virtual_clock` / `server_time`）を読み取ってイベント生成できる土台になっている

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| `triggered_events` の担当 | **B-301 は常に `[]` を返す（状態更新のみ）。イベント生成は B-302 が B-301 の状態を読んで行う** | B-302 担当者が B-301 で作る状態に合わせる方針。判定・クールダウン・複数発火の抑制を1箇所に保ち、APIで返す実値を揃えやすい |
| 認証 | **`_mock/*` は認証不要** | 操作卓（F-302）は審査員に見せないデモ専用ツール。幹事ログインを挟まず実機をまわせる。room は `room_id` で特定 |
| phase 条件 | **`_mock/clock` が `selected`→`traveling` へ切替。`_mock/steps` は `traveling` 必須** | api.md §Phase 遷移どおり。B-302（live）が `traveling` 前提なので、state が揃ってから歩数を注入させる |
| `cumulative_steps` の順序 | **`joined_at` 昇順**の配列で返す。`member_index=null` は全員分 | 決定的。B-302 の本人値取得も同じ順序基準を使える |
| 新規カラム・migration | **B-301 で `Room.virtual_clock`（int,0）と `Member.cumulative_steps`（int,0）を追加**。`selected_plan_id` は B-203 の担当 | B-301 の関心事（時計・歩数）だけを B-301 が持つ。B-203 は phase の `selected` 側を担当 |
| `virtual_clock` の形 | **累積経過分（分）の整数**。初期 0 | 加算が単純・タイムゾーンや日付跨ぎに依存しない |
| `server_time` の基準 | **`Room.date` 9:00 + virtual_clock 分** | デモ当日を `Room.date` に揃え、テストを決定的にする |
| `_mock/reset` の範囲 | **`members` → `rooms` のみ削除 + `users` 再シード（DEMO_USERS 3人）**。`plans` / `live_events` は現時点でテーブルが存在しない（plans は DB 非永続・B-202、live_events は B-302 担当）ため削除しない。DB再作成も行わない | 現存テーブルのみを対象にし、未存在テーブルを参照してクラッシュしない。B-302 が `live_events` を追加した際に reset を拡張する |
| 異常系の厳格さ | 主要ケースのみ。**既存codeのみ**を流用する。404 `ROOM_NOT_FOUND` / 400 `INVALID_INPUT` / 409 `ROOM_CLOSED`（phase 不一致） | デモ専用。既存 api.md §6 の code だけで表現し、コミット済み spec 群（B-102/B-202）と整合。新codeを増やさない |
| タイムゾーン方針 | **naive なローカル時刻で統一**。`server_time` も `Room.date` 9:00（tzなし）+ virtual_clock 分 | B-102 の保留「日時のタイムゾーン方針」を B-301 で確定。既存 `created_at` / `expires_at` と整合（B-101 レビュー #1） |
| 実装配置 | `schemas/mock.py` / `services/mock_service.py` / `routes/mock.py` + `main.py` に `/api/_mock` を追加 | backend/AGENTS.md §1 の構成に従う |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `_mock/reset` が副作用として返すもの（`reset: true` 以外に messages 等を含めるか） | B-302 実装者 / デモ脚本 | /impl 時（現状 `{"reset": true}` のみで十分） |
| `advance_min` の上限値（過剰送りによる不正時刻の防止） | B-302 実装者 | /impl 時（現状は `<=0` のみ拒否） |