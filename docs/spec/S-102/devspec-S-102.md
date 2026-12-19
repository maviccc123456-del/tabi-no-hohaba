---
task_id: S-102
title: 自分が参加するルーム一覧 GET /rooms
layer: shared
stage: 1
depends_on: [B-101, F-102]
target_files:
  - backend/app/api/routes/rooms.py
  - backend/app/services/room_service.py
  - backend/app/schemas/room.py
  - backend/tests/test_rooms_list.py
test_command: cd backend && pytest -q
---

# devspec-S-102 — 自分が参加するルーム一覧 GET /rooms

## 1. 目的（なぜ作るか）

ホーム（`/`）で「自分が参加している旅」を一覧表示するためのエンドポイント。現在 `GET /rooms` が未実装のため、フロントの `fetchRooms`（`/rooms`を叩く）が必ず失敗し、常に localStorage フォールバック（`loadRooms`）に落ちて、**過去に別のユーザーでログインしたときに蓄積された他ユーザーのルームが混入表示される**不具合の根源になっている。

バックエンドに `GET /rooms` を実装して「認証ユーザーがメンバー（幹事含む）として参加しているルームのみ」を返すことで、他ユーザーのルームが自宅一覧に出るバグを根絶する。

## 2. スコープ

### やること
- `GET /api/rooms`（ルート・一覧）を実装する。`rooms.py` ルーターは既に `/api/rooms` にマウント済みなので、`GET ""` のルートを追加する
- 認証ユーザーが `Member` として参加しているルームのみを返す（幹事も `is_organizer=True` の `Member` として入るため、自動的に含まれる）
- 各要素のレスポンスはフロントの `RoomSummary`（frontend/src/lib/api.ts）に一致させる: `room_id` / `title` / `date` / `area_name` / `headcount` / `joined_count` / `phase`
- レスポンスは `{ "rooms": [ ... ] }` で包む（フロント `fetchRooms` が `data.rooms` を返す実装に一致）
- 並び順は `joined_at` 昇順（`GET /rooms/{id}/members` と揃える）。phase による絞り込みはしない（collecting〜done まで全phaseを返す）
- `title` は `get_room_detail` と同じロジックで「`room.title` があればそれ、無ければ `${area_name}の旅`」にフォールバックする
- テスト `backend/tests/test_rooms_list.py` を書く

### やらないこと
- フロント（`frontend/src/lib/api.ts` / `rooms.ts`）の変更。**既存 `fetchRooms` / `loadRoomsWithFallback` はすでに要件（API呼び出し＋ネットワーク断フォールバック）を満たすため、S-102では触らない**
- `docs/api.md` の書き換え（**エージェントは書き換えない。** `GET /rooms` のエンドポイント表追記は人間が行う。devspec §10 に引き継ぎ事項として明記する）
- `members[]`・個人の制約・歩数など**制約の個人対応**をレスポンスに含めない（匿名性）。参加者名簿そのものは `4-3` で共有するのが正（本タスクでルールを明確化）
- カウント系（`answered_count` / `my_answered`）や詳細系（`selected_plan_id` 等）は一覧には付けない（ホームの `RoomSummary` が出すのは `joined_count` のみ。付けないことで無駄な個人情報露出を防ぐ）

## 3. インターフェース

### API（backend の場合）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `GET /api/rooms` |
| 認証 | 必要（セッションクッキー。`get_current_user_id` 依存。B-101） |
| リクエスト | なし |
| 成功レスポンス | `200` `{ "rooms": [ { "room_id", "title", "date", "area_name", "headcount", "joined_count", "phase" } ] }` |
| エラー | 認証なし → `401 NOT_AUTHENTICATED`（既存 `get_current_user_id` が投げる） |

> このエンドポイントは `docs/api.md` に未記載。**唯一の正は `docs/api.md` だが、本タスクは「API追加」であり、エージェントは api.md を書き換えない。** レスポンス形状はフロント F-102 devspec（§3 新規APIの提案）および `frontend/src/lib/api.ts` の `RoomSummary` / `RoomsResponse` と一致させる。

### レスポンスJSON（例）

```json
{
  "rooms": [
    {
      "room_id": "r_abc",
      "title": "箱根の旅",
      "date": "2026-11-18",
      "area_name": "箱根",
      "headcount": 4,
      "joined_count": 3,
      "phase": "collecting"
    }
  ]
}
```

## 4. データモデル / 型

```python
# backend/app/schemas/room.py に追加
class RoomSummaryItem(BaseModel):
    room_id: str
    title: str
    date: date
    area_name: str
    headcount: int
    joined_count: int
    phase: str


class RoomsListResponse(BaseModel):
    rooms: list[RoomSummaryItem]
```

（フロント側の既存型 `RoomSummary` と 1 対 1 に対応させる）

## 5. 処理の流れ

`room_service` に `list_user_rooms(db, user_id) -> RoomsListResponse` を追加する。

1. 認証された `user_id` を `get_current_user_id` から取得
2. `Member.room_id` で `Room` を join し、`Member.user_id == user_id` のルームを取得
   - `joined_at` 昇順で並べる（`Member` の参加順）
3. 各 Room について `joined_count`（そのルームの `Member` 総数）を数える
4. `area_name = area_name(room.area)`、`title = room.title or f"{area_name}の旅"` で整形
5. `RoomsListResponse(rooms=[...])` を返す

`routes/rooms.py` に `@router.get("", response_model=RoomsListResponse)` を追加。

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 認証なし（セッション無効・未ログイン） | `401 NOT_AUTHENTICATED`（message「ログインしてください」） | 既存 `get_current_user_id` が投げる。フロントは未ログイン扱い |

一覧は「自分が参加しているルーム」を返すエンドポイントのため、404・403 は出ない（他ユーザーのルームは単に一覧に現れないだけで、エラーにしない）。

## 7. 匿名性チェック（AGENTS.md §2）

> **本タスクで匿名性の解釈を明確化した（人間と合意済み）。** 匿名にしたいのは「身体制限アンケート（制約）の個人対応＝誰が何を回答したか」のみ。**「誰がルームに参加しているか」は参加者間で共有する**（専用 `4-3 GET /rooms/{id}/members` が表示名を返す）。ルール文書である `AGENTS.md §2` と `api.md §7 / 4-2 / 4-3` をこの解釈に整合させた。

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 制約の個人対応を返すAPIを作らない | 該当しない | 一覧に個人の制約・制約中身を一切出さない |
| 2 | `GET /rooms/{id}` に制約・歩数・回答対応を含めない。参加者名簿（表示名）は `4-3` で返す | 該当（一覧APIを追加するため） | 一覧APIは**自分が参加するルームの概要**を返すのが目的で、`joined_count`（件数）のみ返す。**参加者名簿は `joined_count` では足りないため、必要な画面（詳細）は `4-3` を使う**。一覧APIには `members[]` を入れない（ホームが使わないため、他ユーザーの表示名を無駄に返さない） |
| 3 | `PUT /constraint` は送信内容をエコーバックしない | 該当しない | — |
| 4 | 通知に個人名を含めない | 該当しない | — |

> 注: 一覧APIに `members[]` を入れないのは「匿名だから」ではなく「ホーム画面が参加者名簿を必要としないため」である。参加者名簿そのものは `4-3` で共有してよい（本タスクでルールを明確化）。

## 8. 完了条件

- [ ] `GET /api/rooms` が自分がメンバー（幹事含む）として参加するルームのみを返す
- [ ] 他ユーザーが作った・自分が未参加のルームが一覧に表示されない（tasks.md 完了条件）
- [ ] `testspec-S-102.md` の全項目が通る
- [ ] 匿名性に違反していない（制約の個人対応を返さない。一覧は `joined_count` のみ。参加者名簿が必要なら `4-3` を使う）
- [ ] エラー時に日本語の平易なメッセージが返る（未認証=「ログインしてください」）

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 実装範囲 | バックエンドのみ | フロント `fetchRooms`/`loadRoomsWithFallback` は既に要件を満たすため触らない |
| レスポンス形状 | `{ "rooms": [ {room_id,title,date,area_name,headcount,joined_count,phase} ] }` | フロント `RoomSummary` に一致。F-102 devspec §3 の提案どおり |
| 並び順 | `Member.joined_at` 昇順 | `GET /rooms/{id}/members` と揃え、参加順を再現 |
| 表示対象 | 全 phase（collecting〜done） | 旅の履歴として過去も含めて表示する |
| `title` フォールバック | `room.title` が無ければ `${area_name}の旅` | `get_room_detail`（4-2）と同じ挙動に統一 |
| 個人情報 | 一覧は `joined_count` のみ。`members[]`・制約・user_id を出さない | ホームが参加者名簿を使わないため。名簿は詳細で `4-3` を使う |
| **匿名性の解釈を明確化（ルール改訂）** | **匿名対象=制約の個人対応（誰が何を答えたか）のみ。参加者名簿は共有可** | 人間のご指摘。`AGENTS.md §2` / `api.md §7・4-2・4-3` を新解釈に整合させた。`4-3 /members` は「合意済み緩和」ではなく「正規の対応」になった |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `docs/api.md` 4-x への `GET /rooms` エンドポイント表の追記 | 人間（エージェントは api.md を書き換えない） | S-102 の `/impl` 完了後 |

## 10. 次の人へ（実装担当者）

- **`docs/api.md` に `GET /rooms` のエンドポイント表を追加すること**（エージェントは api.md を書き換えないため、人間または人間の承認を得た操作で行う）。`/impl` の完了条件は api.md の編集を必要としない点に注意
- フロント側の変更は不要。バックエンドの `GET /api/rooms` が生えれば既存 `fetchRooms` がそのまま動く
- ルーターの既存 `GET /{room_id}` と `GET ""` は共存する。FastAPI は `/rooms` と `/rooms/{room_id}` を別ルートとして解決するため紛れない。`GET ""` を `POST ""`（create_room）の上に追加してもよい
- **ルール改訂（匿名性の解釈明確化）は本devspecで実施済み**: `AGENTS.md §2` / `api.md §7・4-2・4-3` を「匿名対象=制約回答の個人対応のみ。参加者名簿（表示名）は `4-3` で共有可」に整合修正した。実装者は新旧ルールの混同を避けること
- **`docs/tasks.md` の S-102 注意（L191）に「ルーム一覧に `members[]` を含めない。匿名性の原則」とあるが、これは本タスクの解釈明確化で「一覧APIは `joined_count` のみ（ホームが名簿を要さないため）。名簿は `4-3`」に読み替えるべき。`tasks.md` はエージェントが編集しないため、文言の更新は人間に依頼する**