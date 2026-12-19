---
task_id: S-503
test_files:
  - backend/tests/test_rooms.py
  - backend/tests/test_plans.py
  - backend/tests/test_weather.py
  - frontend/src/components/room/BeforeRoom.test.tsx
  - frontend/src/app/rooms/[id]/recommend/recommend.test.tsx
  - frontend/src/app/j/[token]/page.test.tsx
test_command: |
  backend : cd backend && pytest -q
  frontend: cd frontend && npm test
---

# testspec-S-503 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | 未ログインでなく、`POST /api/rooms` に `area` を含めずにリクエストを送る | `POST /api/rooms` に `date`・`headcount`・`budget_per_person` のみ（`area` 省略）で送る | HTTP 201 が返り、その後の `GET /api/rooms/{id}` の JSON に `"area": null` が含まれる |
| T-02 | 正常 | 幹事としてルームを所有している（phase=`collecting`） | `PUT /api/rooms/{id}/area` に `{"area":"atami"}` を送る | HTTP 200 が返り、body が `{"area":"atami","area_name":"熱海"}` である |
| T-03 | 正常 | T-02 で行き先 `atami` を設定済み、ルームに2人が制約回答済み | 幹事が `POST /api/rooms/{id}/confirm` を送る | HTTP 200 で `phase:"confirmed"` が返り、続けて `GET /api/rooms/{id}/plans` が HTTP 200 を返し、body のプラン配列の要素数が `3` である |
| T-04 | 異常 | 幹事としてルームを所有しているが `area` が未設定（`null`） | `POST /api/rooms/{id}/confirm` を送る | HTTP 422 が返り、body の `code` が `"AREA_NOT_SET"` である |
| T-05 | 異常 | ルームの `area` が未設定（`null`）、phase が confirmed 以降 | `GET /api/rooms/{id}/plans` をリクエストする | HTTP 422 が返り、body の `code` が `"AREA_NOT_SET"` である |
| T-06 | 異常 | ルームが存在し phase=`collecting` かつ `area` 設定済み | 非幹事メンバーが `PUT /api/rooms/{id}/area` を送る → HTTP 403 が返る。次に、ルームに参加していないユーザーが同じく `PUT /api/rooms/{id}/area` を送る | 非幹事メンバーは HTTP 403（`code=NOT_ORGANIZER`）、非参加者は HTTP 404（`code=ROOM_NOT_FOUND`）である |
| T-07 | 異常 | ルームの phase が `confirmed`（`collecting` 以外）で行き先設定済み | 幹事が `PUT /api/rooms/{id}/area` を送る | HTTP 409 が返り、body の `code` が `"ALREADY_CONFIRMED"` である |
| T-08 | 境界値 | ログイン済み | `POST /api/rooms` の `area` に表示名 `"関東"` 、および `PUT /api/rooms/{id}/area` に `{"area":"関東"}` を送る | それぞれ HTTP 422 が返り、`area` にコード以外の値（表示名）が保存されない |
| T-09 | 正常 | `BeforeRoom` を描画し、ルームの行き先が未設定（`area: null`） | 幹事がプランへ進むCTA（ボタン）を確認する | CTAの `disabled` 属性が `true` である（`frontend/src/components/room/BeforeRoom.test.tsx`） |
| T-10 | 異常 | `recommend` が読み込みエラーで、`ApiError` の `code` が `"AREA_NOT_SET"` である | `loadErrorMessage` を呼ぶ | 返る文字列が「メンバーを確定してから」を含ま**ず**、「行き先を決めてから」を含む（`frontend/src/app/rooms/[id]/recommend/recommend.test.tsx`） |
| T-11 | 正常 | `apiFetch` が `{ area_name: null, valid: true, ... }` を返す | 招待ページ `/j/{token}`（`page.tsx`）を描画する | 招待カードが表示され「このご招待は期限が過ぎています」が表示**されない**。「旅に誘われています」「行き先: 未定」を示す（`frontend/src/app/j/[token]/page.test.tsx`） |

## 匿名性の検証（該当する場合は必須）

本タスクは制約・歩数・answer対応のエンドポイントを変更しない。`RoomDetailResponse` への追加は `area` のみであり、`members` や個人回答の対応を公開しない。下記で確認する。

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-AN1 | 正常 | `GET /api/rooms/{id}` を叩ける状態 | `GET /api/rooms/{id}` を送る | レスポンス JSON のトップレベルに `members` キーが含まれない（`area` はあるが `members` は無い） |

## テスト対象外（このタスクでは確認しない）

- `area` を設定済みルームの天気取得の正常値（`GET /rooms/{id}/weather` は有効エリアで200を返し結果が空でないこと）— マイグレーション後の手動確認（devspec §10-4）で担保し、単体テストでは対象外とする
- `nights` / `title` / `headcount` の挙動（スコープ外・既存仕様のまま）
- `activity` / `budget_per_person` の保存値（スコープ外・死にデータ）
- `purpose_places` カラムと `PUT /purpose.places`（UI から除去してもフィールドは残す・破壊しない）
- 認証なし（401）での `PUT /area`（既存の認証チェックに従う）