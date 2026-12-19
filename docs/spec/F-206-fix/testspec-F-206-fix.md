---
task_id: F-206-fix
test_files:
  - frontend/src/components/room/BeforeRoom.test.tsx
  - frontend/src/app/rooms/[id]/recommend/recommend.test.tsx
  - backend/tests/test_rooms.py
  - backend/tests/test_rooms_list.py
test_command: >-
  cd frontend && npm test; cd ../backend && source .venv/bin/activate && pytest -q
---

# testspec-F-206-fix — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

## テスト項目（最大10件）

| 実装先 | No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|---|
| `frontend/src/components/room/BeforeRoom.test.tsx` | T-01 | 正常 | 部屋の `phase` が `collecting` で、幹事が目的フォームを編集して CTA（「えらんだ内容で プランを見る」）を押す | `savePurpose` が該当ルームの目的で呼ばれ、`answered_count >= 1` のとき `confirmRoom` も呼ばれる | `savePurpose` と `confirmRoom` が各1回呼ばれ、`router.push` が `/rooms/{id}/recommend` に対して呼ばれる |
| `frontend/src/components/room/BeforeRoom.test.tsx` | T-02 | 正常 | 部屋の `phase` が `confirmed` で幹事が目的フォーム編集して CTA を押す | CTA クリック | `savePurpose` が**呼ばれない**こと、`confirmRoom` も呼ばれないこと、`router.push` が `/rooms/{id}/recommend` に呼ばれること |
| `frontend/src/app/rooms/[id]/recommend/recommend.test.tsx` | T-03 | 正常（回帰） | confirm 済み（`phase=confirmed`）の部屋へ遷移する | recommend がマウントし `GET /rooms/{id}/plans` を叩く（recommend は**変更対象外**。現行の無条件 fetch のまま） | `GET /rooms/{id}/plans` が HTTP `200` を返す。`confirmed ∈ PLAN_ACCESSIBLE_PHASES`（phases.py:24-30）により既存で 200 になる回帰ガード。再実装の検証ではない |
| `frontend/src/app/rooms/[id]/recommend/recommend.test.tsx` | T-04 | 正常（回帰） | confirm 済みの部屋で `GET /plans` の応答に `relaxation.applied=true` かつ `relaxation.message` が非空 | recommend を描画する | `relaxation.message` の文言を含む要素が画面に表示される。既存挙動の回帰担保（recommend 変更なしで成立する） |
| `frontend/src/components/room/BeforeRoom.test.tsx` | T-05 | 異常 | `phase` が `confirmed` | 目的フォームで選択肢を変更しようとする | 変更が反映されない（`onSubmit` / 状態更新が発火しない、または選択肢が disabled 化されている）こと |
| `frontend/src/components/room/BeforeRoom.test.tsx` | T-06 | 境界値 | `phase` が `collecting` で `answered_count >= 1`（1件は境界の最小値） | CTA を押す | `savePurpose` → `confirmRoom` と進み、recommend へ遷移する（`answered >= 1` の分岐で確定できる） |
| `backend/tests/test_plans.py` | T-07 | 異常 | 部屋の `phase` が `confirmed` | `PUT /rooms/{id}/purpose` を直接叩く | HTTP `409` と code `ALREADY_CONFIRMED` が返る（backend B-205 の既存挙動を回帰確認。フロントからは呼ばれないことを担保する） |
| `frontend/src/components/room/BeforeRoom.test.tsx` | T-08 | 正常 | `phase` が `collecting` で幹事が CTA を押すが `answered_count` が 0 | CTA クリック | `savePurpose` は呼ばれるが `confirmRoom` は呼ばれず、recommend へ**遷移しない**（回答待ちヒントを表示）こと |

> 区分は「正常」「異常」「境界値」のいずれか。T-01〜T-08 で3種すべてを満たす。

## 匿名性の検証（該当する場合は必須）

| 実装先 | No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|---|
| `backend/tests/test_rooms_list.py` | T-09 | 正常 | ルームに3人が参加している | `GET /api/rooms/{id}` を叩く | レスポンスの JSON に `members` キーが存在しない（匿名性の原則2。backend 回帰として配置） |

> 本タスクで新たな匿名性リスクを導入しないことを T-09 で担保。フロント側に置かず backend 回帰へ置く（Minor 指摘反映）。

## テスト対象外（このタスクでは確認しない）

- backend の `save_purpose` / `confirm_room` の phase 制約そのもの（B-205 / B-204 で設計済み・変更しない）
- `GET /live` / 当日モード（段3）の挙動
- F-207 の全面改修（confirmed の表示先を変える等）
- `docs/api.md` の API 形状変更