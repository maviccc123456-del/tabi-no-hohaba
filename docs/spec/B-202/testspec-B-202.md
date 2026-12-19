---
task_id: B-202
test_files:
  - backend/tests/test_plans.py
  - backend/tests/test_rooms.py
test_command: cd backend && .venv/bin/python -m pytest -q
---

# testspec-B-202 — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

> 「ログイン済み」とは、`app.dependency_overrides[get_current_user_id]` を差し替えて
> 任意のユーザーID（例 `"u_demo1"`）を返す状態にすることを指す。
> **B-101 のログインAPIは一度も呼ばない。**

> **前提の準備**（test_plans.py に共通フィクスチャを用意する）:
> - ルームを `POST /api/rooms` で作成し、`Room.phase` を DB で **直接 `"confirmed"`** に書き換え、`members` に `constraint` を書き込んで、`GET /api/rooms/{id}/plans` を叩く。
> - `POST /rooms/{id}/confirm`（4-8）は未実装のため呼ばない。phase 書き換えで代替する。
> - 制約・緩和が起きやすくなるよう、`constraint` の値は必要に応じて調整する。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | ルームに3人のメンバーがおり、phase を `confirmed` にし、全員に緩い constraint（steps_ok=true 等）を書いた | `GET /api/rooms/{id}/plans` を叩く | HTTP 200。`plans` の配列長が**ちょうど3**、各 `plan.plan_id` が `p_easy`/`p_std`/`p_full` の集合に一致 |
| T-02 | 正常 | T-01 と同じ状態 | `GET /api/rooms/{id}/plans` を叩く | HTTP 200。`group_summary` が `max_walk_min`/`stairs_ok`/`break_every_min`/`toilet_priority`/`based_on` の5キーを持ち、各 `plan` が `breakdown`（steps/move_min/rests/cost/stairs_count）を併記し `burden_score` だけを返していない |
| T-03 | 正常 | 3名の constraint のうち1名だけが `stairs_ok=false` にした | phase を `confirmed` にして `GET /api/rooms/{id}/plans` を叩く | HTTP 200。`group_summary.stairs_ok` が `false`、`based_on` が `"参加者3名の回答"` |
| T-04 | 正常 | **宿泊ルーム（`nights=1`）・`area=kawagoe`**。全員に緩い constraint（既定値/未回答）を設定。kawagoe の宿は L0（送迎必須）で全滅（kawagoe1/2/3 すべて `shuttle_available=false`）だが、L1（送迎外す）で kawagoe2（部屋食あり・風呂25m）が成立する状況 | phase を `confirmed` にして `GET /api/rooms/{id}/plans` を叩く | HTTP 200。`relaxation.applied` が `true`、`relaxation.steps` が `["shuttle_required"]` を含み、`relaxation.message` が空でない文字列 |
| T-05 | 異常 | 全員に **`walk_limit_min` を 1（最小5を下回る）** を直接 `members.constraint` に書き込む。B-202 は格納済み JSON を再検証しないため範囲外値が通り、`候補あり=最低2スポット` の判定により歩数上限＝標準プラン（L4で+5分→6分）×80＝480 steps で、hakone で**最小の2つの bookable spot（cafe_r=300 + 食道(或いは次小)=400 → 計700 steps）を収められない**状況 | phase を `confirmed` にして `GET /api/rooms/{id}/plans` を叩く | HTTP 422。body の `code` が `"NO_CANDIDATE"`、`message` が空でない。**5段階緩和しても候補ゼロ**（=どのプラン・どの緩和レベルでも最低2スポットを歩数上限（最大 walk_limit_min+5分）×80 に収められない） |
| T-06 | 異常 | ルームの `phase` が `collecting` のまま（confirm していない） | 任意の `constraint` を書いて `GET /api/rooms/{id}/plans` を叩く | HTTP 422。body の `code` が `"NOT_CONFIRMED"` |
| T-07 | 異常 | `session_id` クッキーなし・依存も差し替えていない | `GET /api/rooms/{id}/plans` を叩く | HTTP 401。body の `code` が `"NOT_AUTHENTICATED"`、`message` が空でない |
| T-08 | 境界値 | ルームに参加者が**2名**だけ | phase を `confirmed` にして `GET /api/rooms/{id}/plans` を叩く | HTTP 200。`group_summary` に `max_walk_min`/`stairs_ok`/`break_every_min`/`toilet_priority` のキーが**存在せず**、`based_on` のみ |
| T-09 | 異常 | ログイン済み（依存を `"u_demo1"` に差し替え）、存在しない `room_id` | `GET /api/rooms/{id}/plans` を叩く | HTTP 404。body の `code` が `"ROOM_NOT_FOUND"` |
| T-10 | 異常 | 3名参加・phase confirmed の状態 | `GET /api/rooms/{id}/plans` を叩く | HTTP 200。レスポンス JSON 全体のキーに `user_id` と `constraint`（トップレベル or plan.timeline.item 内）が**いずれも存在しない** |

## テスト対象外（このタスクでは確認しない）

- `POST /rooms/{id}/confirm`（4-8）の実装・テスト（別タスク。B-202 は phase を DB で直接書き換える）
- `PUT /constraint`（4-6）の書き込み側（B-201 の担当）
- `heat_risk` の内容（段4 B-402）。B-202 は `plan.heat_risk == []` であることだけ目視で確認可
- `POST /plans/{id}/rests` / `POST /selection` / `GET /live` など他エンドポイント
- `backend/data/*.json` の内容変更（共有資産のため変更しない）

> 注意: `test_rooms.py` の T-03（`res.json()["detail"]`）は、共通エラー形式導入（`{code, message, detail}`）により
> 形が変わるため**更新する**。`:detail` が空でないことの検証は、`code == "NOT_AUTHENTICATED"` かつ `message` が空でないこと、に置き換える。