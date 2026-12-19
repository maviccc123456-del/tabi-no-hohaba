---
task_id: B-301
test_files:
  - backend/tests/test_mock.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# testspec-B-301 — 操作卓 POST /_mock/steps /_mock/clock /_mock/reset

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

前提ヘルパー（test_mock.py の共通フィクスチャ）:
- ルームを `POST /api/rooms` で作成し、**`Room.phase` を DB で直接 `"selected"`** に書き換えたうえで、`POST /api/_mock/clock`（`advance_min>=1`）を叩いて `traveling` へ切り替える。
- `POST /rooms/{id}/selection`（B-203）は未実装のため呼ばない。phase 書き換えで代替する（B-202 の testspec と同じ方針、`dependency_overrides` は不要。`_mock/*` は認証不要のため）。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | 参加者3人の room がある。phase を DB で `selected` にし、`_mock/clock`（advance_min=10）で `traveling` に切替済み | `POST /api/_mock/steps` を body `{room_id, member_index: 1, add_steps: 600}` で叩く | ステータス 200 が返る。`cumulative_steps[1]` が 600 になり、他の要素は 0 のまま（`[0,600,0]`）。`triggered_events` が空配列 `[]` である。DB 上も該当 member の `cumulative_steps == 600` |
| T-02 | 正常 | 参加者3人の room が `traveling` | `POST /api/_mock/steps` を body `{room_id, member_index: null, add_steps: 300}` で叩く | ステータス 200。`cumulative_steps` の全要素が 300（`[300,300,300]`）。`triggered_events` が `[]` |
| T-03 | 正常 | 参加者3人の room。phase を DB で `selected` にしている | `POST /api/_mock/clock` を body `{room_id, advance_min: 30}` で叩く | ステータス 200。`server_time` が `Room.date` の 09:30 を表す datetime文字列である。phase が DB 上 `traveling` に変わる。`triggered_events` が `[]` |
| T-04 | 正常 | room が `traveling` で virtual_clock が 0 | 続けて `POST /api/_mock/clock` を `{room_id, advance_min: 30}` → `{room_id, advance_min: 45}` の順に叩く | 2回目レスポンスの `server_time` が 1回目より 45分 後の時刻を表す。DB 上 `room.virtual_clock == 75` |
| T-05 | 異常 | 存在しない room_id | `POST /api/_mock/steps` を `{room_id: "r_xxxx", member_index: null, add_steps: 100}` で叩く | ステータス 404。body の `code` が `ROOM_NOT_FOUND`、`message` が空でない |
| T-06 | 異常 | room の phase が `traveling` でない（例 `selected` のまま） | `POST /api/_mock/steps` を `{room_id, member_index: null, add_steps: 100}` で叩く | ステータス 409。body の `code` が `ROOM_CLOSED` |
| T-07 | 異常 | room が `traveling` | `POST /api/_mock/steps` を body `{room_id, member_index: null, add_steps: -10}` で叩く | ステータス 400。body の `code` が `INVALID_INPUT` |
| T-08 | 境界値 | room が `traveling`、参加者3人 | `POST /api/_mock/steps` を body `{room_id, member_index: 3, add_steps: 100}`（参加者数3の範囲外）で叩く | ステータス 400。body の `code` が `INVALID_INPUT`。DB 上どの member の `cumulative_steps` も増えていない |
| T-09 | 正常 | 作成済みの room が1つ以上ある（`rooms` 1件・`members` 1件） | `POST /api/_mock/reset` を叩く | ステータス 200。body が `{"reset": true}`。DB 上 `rooms` が0件、`members` が0件、`users` が DEMO_USERS（`u_tanaka`/`u_suzuki`/`u_sato`）のちょうど3件になる |
| T-10 | 境界値 | room の phase が `selected` | `POST /api/_mock/clock` を body `{room_id, advance_min: 0}` で叩く | ステータス 400。body の `code` が `INVALID_INPUT`。phase は `selected` のまま（`traveling` に変わらない） |

> **区分は「正常」「異常」「境界値」のいずれか。3種すべてを1つ以上含めること。**

## 匿名性の検証（該当する場合は必須）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-11 | 正常 | 参加者3人の room が `traveling` | `POST /api/_mock/steps` を `{room_id, member_index: null, add_steps: 100}` で叩く | レスポンスの JSON に `user_id` / `display_name` / `constraint` キーが一切存在しない。レスポンスの配列要素は `int` のみ |

## テスト対象外（このタスクでは確認しない）

- `GET /rooms/{room_id}/live`（6-1）の実体・イベント生成（B-302 の担当。`triggered_events` は空 `[]` のみ）
- クールダウン・複数イベント発火の抑制・優先度順（B-302 で検証）
- `Room.selected_plan_id` の設定・phase の `selected` 移行（B-203 の `POST /selection` で検証）
- `_mock/reset` による `plans` / `live_events` の削除（この2つは現時点で DB テーブルが存在しない。plans は非永続・B-202、live_events は B-302 担当）
- 認証・幹事権限（`_mock/*` は認証不要であることを確認するのみ）