---
task_id: B-102
title: B-102 ルーム作成 `POST /rooms`
layer: backend
stage: 1
depends_on: []
target_files:
  - backend/app/schemas/room.py
  - backend/app/models/room.py
  - backend/app/models/member.py
  - backend/app/services/room_service.py
  - backend/app/api/routes/rooms.py
  - backend/app/api/deps.py
  - backend/app/main.py
  - backend/alembic/versions/
test_command: cd backend && .venv/bin/python -m pytest -q
---

# devspec-B-102 — ルーム作成 POST /rooms

## 1. 目的（なぜ作るか）

旅行企画の「ルーム」を1つ作成し、その作成者を organizer 兼 member として登録する。招待トークンを発行して参加導線を担保する。シニア層グループ旅行のデモフロー（ログイン → ルーム作成 → 参加 → 回答 → プラン）の起点となるエンドポイント。

**B-101（認証）は未実装のため、本タスクは「現在ユーザーIDを受け取る口」`get_current_user_id` を B-102 側で定義し、単独で完成・テストできるようにする。** B-101 実装時はこの関数の内部だけを差し替えればよい（シグネチャは変えない）。

## 2. スコープ

### やること
- `POST /api/rooms` を実装する（認証必須、セッションクッキー方式）
- **現在ユーザーIDを受け取る口 `get_current_user_id` を B-102 側で定義する**（`session_id` クッキー値をユーザーIDとして扱い、無い／空なら 401）
- リクエスト（日程・人数・予算・エリア・任意項目）を検証する
- `rooms` テーブルを作成し、作成者を `members` にも1行登録する（organizer 兼 member）
- `room_id` / `invite_token` / `invite_url`（相対パス）/ `phase` / `expires_at`（作成から7日後）を返す
- `app/main.py` に rooms ルーターを登録する
- Alembic migration を追加する

### やらないこと
- プラン生成・外部API連携・決済（スコープ外）
- `GET /rooms/{id}` や join など他エンドポイントの実装（B-103 / B-104 の担当）
- 招待URLの絶対URL組み立て（相対パス `/invites/{token}` を返す）
- 記事・リッチUI（frontend の担当）
- 外部アカウント連携・パスワード検証・OAuth（モック認証で十分。B-101 以降も追加しない）
- users テーブル・デモユーザーのシード・ログインAPI（B-101 の担当。B-102 は `get_current_user_id` の受け口のみ定義する）
- 二重送信対策（`Idempotency-Key`）は**スコープ外**。一次対処はフロント側の「送信中は disabled」で足りる（api.md でも「推奨」止まり）

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `POST /api/rooms` |
| 認証 | 必須。B-102 側で定義する `get_current_user_id` 受け口を依存に使う（User は返さず、ユーザー**ID** のみ返す） |
| リクエスト | `{ "date": "2026-09-20", "headcount": 4, "budget_per_person": 20000, "area": "hakone", "activity": "onsen", "nights": 1, "title": null }` |
| 成功レスポンス | `201` `{ "room_id": "...", "invite_token": "...", "invite_url": "/invites/<invite_token>", "phase": "collecting", "expires_at": "<ISO8601 datetime>" }`（`RoomResponse` で返す） |
| エラー | 未認証 `401` / 入力不正 `422`（`detail` は日本語の平易な文言） |

> `docs/api.md` （4-1 POST /rooms）が唯一の正。食い違ったら api.md を正として人間に確認する。

### 認証の受け口（B-102 側で定義）

B-101 が未実装のため、本タスクは次を `backend/app/api/deps.py` に定義し、`/api/rooms` に依存注入する。**B-102 が持つのは「現在ユーザーIDを受け取る口」だけ**で、User モデル・users テーブル・シード・ログインAPIは持たない。B-101 完成時はこの関数の内部だけを差し替え、シグネチャは変えない。

| 項目 | 内容 |
|---|---|
| 依存関数 | `get_current_user_id(request) -> str` |
| 入力 | セッションクッキー `session_id` |
| 正常 | `session_id` クッキーの値をそのままユーザーID（例 `u_tanaka`）として返す |
| 異常 | クッキー無し・空なら `HTTPException(401)` を投げる |
| 戻り値 | User モデルではなく、ユーザーIDの `str` |

## 4. データモデル / 型

```
# rooms テーブル（新規）
id:          int PK autoincrement
room_id:     str UNIQUE nullable=False（"r_" + 短い ulid/token相当）
invite_token: str UNIQUE nullable=False（"inv_" + 短い token）
title:       str nullable=True（既定 None）
date:        date nullable=False（当日以降）
headcount:   int nullable=False（2〜8）
budget_per_person: int nullable=False（5000〜100000）
area:        str nullable=False（小文字英字コード、例 "hakone"。空文字・空白のみは不可）
activity:    str nullable=False（ActivityType: onsen / golf / sightseeing のみ。既定 "onsen"）
nights:      int nullable=False（0 以上。既定 0。0＝日帰り）
phase:       str nullable=False（既定 "collecting"）
expires_at:  datetime nullable=False（作成 + 7日）
created_at:  datetime nullable=False

# members テーブル（新規：user_id は暫定で FK なし）
id:          int PK autoincrement
user_id:     str nullable=False（B-101 完成後に users への FK 追加を検討）
room_id:     str FK -> rooms.room_id  nullable=False
is_organizer: bool nullable=False（ルーム作成者は True）
joined_at:   datetime nullable=False
```

- room_id / invite_token は容易に推測できない短いランダム文字列とする（UUID の先頭12桁など）
- 作成時 phase は必ず `collecting`
- Pydantic の `RoomCreate` で入力検証する
- `RoomCreate` は `activity` を `Literal["onsen", "golf", "sightseeing"]` で縛り、
  `nights` に `ge=0`、`area` は前後の空白を除いた長さが1以上であることを検証する
  （docs/api.md §3 の `ActivityType` と 4-1 の制約に従う）
- レスポンスは `RoomResponse` で返し、公開する項目を限定する（ORM オブジェクトをそのまま JSON 化しない）

## 5. 処理の流れ

1. `get_current_user_id(request)` から現在ユーザーIDを解決する（`session_id` クッキー無し・空なら 401）
2. リクエストを `RoomCreate` で検証する（型・範囲・必須）。不正なら 422
3. Controller は `Depends(get_db)` のセッションを `room_service.create_room` に渡す
4. Service が `rooms` に1行 insert（room_id, invite_token, phase="collecting", expires_at=now+7日）
5. Service が `members` に1行 insert（現在ユーザーID, is_organizer=True）
6. Service が同一関数内で commit する。失敗したら rollback して例外を伝える
7. `RoomResponse` に変換して 201 で返す（`response_model` で公開項目を限定）
8. room_id / invite_token は推測しやすい連番にしない
9. ルート関数・Service 関数はいずれも `async def` ではなく `def` で書く（現在の同期SQLAlchemy構成に合わせる。backend/AGENTS.md §3）

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| ログインしていない（`session_id` クッキーなし） | 401 | もう一度リンクを開いてください |
| 必須フィールド欠落・型不一致・範囲外 | 422 | 入力内容を確認してください |
| `date` が過去日 | 422 | 日程を確認してください |
| `activity` が `ActivityType` 以外 / `nights` が負 / `area` が空白のみ | 422 | 入力内容を確認してください |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | 制約データは扱わない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当しない | このタスクは POST /rooms のみ |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | — |
| 4 | 通知に個人名を含めない | 該当しない | — |

※ `members` テーブルは匿名性を保つため「誰が回答したか」を画面へ返す用途には使わない。`is_organizer` は幹事判定のみに使う。

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件（日程・人数・予算・エリアを受けて room_id と invite_token を発行、招待URLが返る、DB保存）を満たす
- [ ] `testspec-B-102.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 認証方式 | `session_id` クッキーの値をそのままユーザーIDとする受け口 `get_current_user_id(request) -> str` を定義し単独完結する | docs/api.md §2 が正（AGENTS.md §7-2）。B-101 完成時はこの関数の中身だけを差し替える |
| Idempotency-Key | スコープ外 | api.md 4-1 でも「推奨」止まり。段1は土台。一次対処はフロント側の「送信中は disabled」で足りる |
| invite_url | 相対パス `/invites/<token>` | トンネルURL未確定でも変わらない。B-104 の導線と揃う |
| area の値 | 小文字英字コード（hakone 等） | 表記ゆれを防ぐ。日本語名変換はフロント定数で行う |
| expires_at | 作成から7日後 | B-103/B-104 の招待 valid 判定に使える |
| room_id / invite_token | 短いランダム文字列（連番にしない） | 推測不可・同一性担保 |
| 作成者の登録 | rooms に加え members に is_organizer=True で1行 | api.md の「作成者は organizer かつ member」に従う |
| 層構成とファイル名 | `routes/rooms.py`（Controller）→ `services/room_service.py`（Service）→ `models/`（Model）、Schema は `RoomCreate` / `RoomResponse` | backend/AGENTS.md §1〜§3 に従う |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| エリアの日本語名リスト（箱根 等のコード→名称対応） | フロント担当 | F-102 / F-103 着手まで |
| 招待URLの絶対ホスト | インフラ担当 | B-003 トンネル公開時 |
| `title` の自動生成（「秋の箱根」等） | 未定（今回は null で可） | 必要時のみ |
| `members.user_id` への users FK 追加 | B-101 | B-101 で users テーブルができた後 |
| 日時のタイムゾーン方針（現状は naive なローカル時刻。`expires_at` と過去日判定に影響） | B-301 の仮想時計と合わせて決める | 段3 着手時 |