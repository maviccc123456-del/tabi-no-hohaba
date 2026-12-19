---
task_id: S-503
title: 行き先（`area`）をルーム作成後に選ぶ
layer: shared
stage: 2
depends_on: [B-202, B-204, B-205]
target_files:
  # backend
  - backend/alembic/versions/b404_rooms_area_nullable.py
  - backend/app/models/room.py
  - backend/app/core/areas.py
  - backend/app/schemas/room.py
  - backend/app/services/room_service.py
  - backend/app/services/weather_service.py
  - backend/app/api/routes/rooms.py
  - backend/app/api/routes/invites.py
  # frontend
  - frontend/src/lib/api.ts
  - frontend/src/components/room/RoomCreateModal.tsx
  - frontend/src/components/room/AreaPicker.tsx
  - frontend/src/components/room/BeforeRoom.tsx
  - frontend/src/components/room/PurposeForm.tsx
  - frontend/src/app/rooms/[id]/recommend/recommend.tsx
  - frontend/src/app/j/[token]/invite-accept-card.tsx
test_command: |
  backend : cd backend && pytest -q
  frontend: cd frontend && npm test
---

# devspec-S-503 — 行き先（`area`）をルーム作成後に選ぶ

## 1. 目的（なぜ作るか）

現在、ルーム作成時にフロントが `area: "関東"`（表示名）を固定送信している。一方、`backend/data/*.json` の `area` は **コード（`atami` / `hakone` / `kawagoe`）のみ** で、照合は完全一致。そのため一致先が無く「スポット2件＋宿あり」が満たせず、プラン生成が `422 NO_CANDIDATE` で落ちる。同時にフロントがエラーの `code` を捨てているため、無関係な文言（「メンバーを確定してから」）が出て原因が隠れていた。

本タスクは **行き先をルーム作成後に幹事が選ぶ** 導線に改め、`room.area` を未選択（NULL）許容にし、未選択のままメンバー確定・プラン取得へ進めないようガードする。再発防止として表示名をバリデータで弾く（事故の根絶）。

## 2. スコープ

### やること
- `rooms.area` を `nullable=True` にし、既存の不正値（`'関東'`）をデータ是正で NULL にする
- コードのみを許可するバリデータ（表示名は422）
- `PUT /rooms/{room_id}/area` を新設（幹事のみ・collecting の間のみ）
- 未選択（`area is None`）のまま `confirm` / `plans` を叩くと `422 AREA_NOT_SET`
- `POST /rooms` の `area` を optional 化（送らない、あるいはコードのみ）
- フロントに `AreaPicker`（単一選択・幹事のみ可）を新設し、`BeforeRoom` に配置
- `apiFetch` にエラー `code` を持たせ、`recommend` の文言を `code` で出し分け
- 招待カードの文言を行き先未定のルームでも自然に

### やらないこと
- `nights` — 生きている（宿を出すか否か）。触らない
- `title` / `headcount` — 生きている。触らない
- `activity`（`"onsen"` 固定）— **どこからも読まれていない死にデータ。今回は触らない**（`Literal` 定義とカラムは残す。画面に出さない・配線しない）
- `budget_per_person`（`10000` 固定）— 同上。**触らない**。絞り込みも実装しない
- `purpose_places` カラムと `PUT /purpose` の `places` フィールド — **残す**（他から参照されていないので壊さない）。箇所は `PurposeForm` のUIカテゴリ「行きたい場所」だけを除去する
- 作成モーダルのUI（①旅の名前／②日にち／③人数）の変更
- 退会・パスワード再設定・決済・本物の外部API呼び出し（AGENTS.md スコープ外）

> **対象外フィールドの調査済み根拠**（利用状況）：
> `area` は6箇所（plan_service 5 ＋ weather_service 1）で読まれる＝今回の対象。`activity` / `budget_per_person` は読み出し0箇所（`plan_service` / `weather_service` / `data/golf.json` すべて参照ゼロ）。`nights` は5箇所、`title` / `headcount` は複数箇所で読まれており生きている。

## 3. インターフェース

### API（backend）

#### PUT /rooms/{room_id}/area（新設）

| 項目 | 内容 |
|---|---|
| メソッド / パス | `PUT /api/rooms/{room_id}/area` |
| 認証 | 必要。幹事のみ |
| リクエスト | `{ "area": "atami" }`（`AreaPayload`） |
| 成功レスポンス | `200` `{ "area": "atami", "area_name": "熱海" }`（`AreaResponse`） |
| エラー | `404 ROOM_NOT_FOUND`（非メンバー含む）／ `403 NOT_ORGANIZER`（非幹事）／ `409 ALREADY_CONFIRMED`（`phase != "collecting"`）／ `422`（`area` が `AREA_CODES` にない＝表示名など。※表示名を送ると弾く） |

> `PUT /rooms/{room_id}/purpose`（`backend/app/api/routes/rooms.py` の `request` 付近）と同じ書き方に揃える。

#### POST /rooms（変更）

| フィールド | 変更後 |
|---|---|
| `area` | `str \| None = None`。**コードまたは `None` のみ許可**。表示名（`"関東"`）は422で弾く |

#### その他変更
- POST /rooms が201を返す（`area` 省略可）
- `GET /rooms/{room_id}`（`RoomDetailResponse`）に **`area: string \| null` を追加**（`area_name` は既存のまま残す）。フロントが選択済み行き先を復元するため
- `GET /invites/{invite_token}`（`InviteResponse`）の `area_name` を `str \| null` に
- `POST /rooms/{room_id}/confirm`：`area` 未設定なら `422 AREA_NOT_SET`（`message: 行き先を決めてください`）を、`answered_count == 0` チェックの**手前**に追加
- `GET /rooms/{room_id}/plans`：phase チェックの**手前に**、`room.area` 未設定なら `422 AREA_NOT_SET`（URL直叩き対策）

### 画面・コンポーネント（frontend）

| 項目 | 内容 |
|---|---|
| ルート | `BeforeRoom`（`/rooms/[id]` 配下）に `AreaPicker` を組み込み |
| Server / Client | `AreaPicker.tsx` は `"use client"`。`BeforeRoom` の既存パターンに合わせる |
| 呼ぶAPI | `PUT /rooms/{id}/area`（新設 `saveArea(roomId, area)`） |
| 状態 | loading / error / 未選択（下記） |
| props | `AreaPicker` は `area: string \| null`, `disabled: boolean`, `onSelect: (area: string) => void`（`PurposeForm` の `disabled` prop 受容形式を踏襲） |

### デザイン参照（frontend の場合・必須）

原本は `docs/design/ui-design.pen`。**本タスクで使う行き先選択のフレームは存在しない**（収録フレームは `PC / SP` の `login` `home` `room` `recommend` `question` と、`Modal / ルーム作成・ルーム参加・メンバー招待・プラン変更反映・休憩提案` のみ。行き先ピッカーは無い）。

| 項目 | 内容 |
|---|---|
| 対応フレーム | **無し（行き先選択フレームは未収録）** |
| 見た目の正 | **既存の `frontend/src/components/room/PurposeForm.tsx` の選択ボタン群に準拠**する。独自のスタイル体系・新しい値を持ち込まない（`frontend/DESIGN.md` ＆ `PurposeForm` のトークン／マークアップを使用） |
| 使う共通コンポーネント | 新規には作らない。`PurposeForm` の選択ボタン（`button` ＋ `aria-pressed` ＋ 選択時 `border-3 border-primary bg-primary-tint text-primary`）に倣う |
| 使うトークン | `PurposeForm` / `frontend/DESIGN.md` の既存トークン（選択状態 `primary` / `primary-tint`、非選択 `line` / `surface` / `ink`、文字サイズは DESIGN.md 基準=最小16px以上） |
| デザインに無い状態 | loading: 既存の `BeforeRoom` の送信中処理に合わせ `disabled` ＋既存文言。error: `saveArea` 失敗時は既存の `ErrorNotice`（`frontend/src/components/ErrorNotice.tsx` 相当）で平易な日本語を表示。未選択: 「行き先を えらんでください」の案内表示＋CTA `disabled`（`answeredHint` と同型のヒント表示） |

> **設計上の注意**: `docs/design/ui-design.pen` は「絵」。実装に使う値の正は `frontend/DESIGN.md`（frontend/AGENTS.md §11）。`text-sm`(14) / `text-xs`(12) は禁止。

## 4. データモデル / 型

```python
# backend/app/models/room.py
area: Mapped[str | None] = mapped_column(String, nullable=True)

# backend/app/core/areas.py に追加
AREA_CODES: set[str] = {"atami", "hakone", "kawagoe"}  # AREA_NAMES のキーと一致させる
# area_name は None を受理 → None を返す（"未定" などを返さない）

# backend/app/schemas/room.py
class RoomCreate(BaseModel):
    ...
    area: str | None = None            # コード or None のみ許可
    @field_validator("area")
    def area_must_be_code(cls, v):      # None は許可 / AREA_CODES に無ければ ValueError（表示名を弾く）

class AreaPayload(BaseModel):
    area: str                           # この層で AREA_CODES を検証（表示名422）

class AreaResponse(BaseModel):
    area: str
    area_name: str

class RoomDetailResponse(BaseModel):
    ...
    area: str | None    # 追加（area_name はそのまま残す）

class InviteResponse(BaseModel):
    area_name: str | None
```

```ts
// frontend/src/lib/api.ts
export class ApiError extends Error {
  code?: string;          // 追加（バックエンドの {code, message} を拾う。無ければ undefined）
  ...
}
// エリア選択肢マスタ（AREA_NAMES と一致）
export const AREAS = { atami: "熱海", hakone: "箱根", kawagoe: "川越" } as const;
export function saveArea(roomId: string, area: string): Promise<AreaPayload>; // savePurpose と同型
```

## 5. 処理の流れ

1. `POST /rooms` は `area` を必須にしない。既存データ是正で `area NOT IN (AREA_CODES)` は `NULL` 化する
2. `PUT /rooms/{room_id}/area`：controller が `AreaPayload` を受ける → `room_service.save_area()` が権限（404/403/409）確認 → `room.area` を更新して `AreaResponse` を返す
3. `save_area()` は `save_purpose()`（`room_service.py` 現在の `request` 付近）の実装「非メンバー404／非幹事403／`phase != "collecting"` は409」を**そのまま踏襲**する。新たにロジックを発明しない
4. `confirm_room()` は `answered_count == 0` チェックの手前に、`room.area` 未設定なら `422 AREA_NOT_SET` を返す
5. `get_plans` は phase チェックの手前に、`room.area` 未設定なら `422 AREA_NOT_SET`
6. `weather_service` は `room.area` が `None` のとき既存のレスポンス形を保ったまま空を返す（落ちない）
7. `room_service` の `title` フォールバック `f"{display_area}の旅"` は、`display_area` が `None` のとき「Noneの旅」にならないよう分岐（未定ならタイトル未定の扱い）
8. `AreaPicker` は選択されたら即 `saveArea` を呼ぶ。`BeforeRoom` は行き先未選択の間 CTA を `disabled` にし、進もうとすると既存 `answeredHint` と同じ出し方で「行き先を えらんでください」を表示
9. `PurposeForm` から `PLACES`（"行きたい場所" カテゴリ）を除去し、行き先は `AreaPicker` に一本化
10. `recommend` の `loadErrorMessage` は `error.code` で出し分け（下記）

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `area` 未設定で `POST /confirm` | `422 AREA_NOT_SET` | 行き先を決めてから もう一度お試しください |
| `area` 未設定で `GET /plans` | `422 AREA_NOT_SET` | 行き先を決めてから もう一度お試しください |
| `PUT /area` を非メンバー | `404 ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| `PUT /area` を非幹事 | `403 NOT_ORGANIZER` | この操作は幹事の方のみ行えます |
| `PUT /area` が `phase != collecting` | `409 ALREADY_CONFIRMED` | すでにメンバーが確定されています |
| `POST /rooms` / `PUT /area` に表示名（`"関東"`） | `422`（validation） | 入力内容を確認してください |
| `GET /plans` が失敗（frontend） | — | `code` で出し分け：`AREA_NOT_SET`→「行き先を決めてから もう一度お試しください。」／`NOT_CONFIRMED`→既存文言／`NO_CANDIDATE`→「条件に合う旅程が 見つかりませんでした。」／その他は既存フォールバック |

`frontend/src/lib/api.ts` の `apiFetch`（現在の `request` 付近）: `!response.ok` 分岐でレスポンスボディを読み `{code, message}` を拾い `ApiError` に持たせる。**ボディが空／非JSONでも落ちないよう `try/catch` でフォールバック**。既存の `ApiError` の `message` の使われ方を壊さない。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | 制約・歩数・answer対応は本タスクで触らない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | `RoomDetailResponse` への追加は `area: str \| null` のみ。`members` は返さない |
| 3 | `PUT /constraint` はエコーバックしない | しない | 本タスクは制約エンドポイントを触らない |
| 4 | 通知に個人名を含めない | しない | 通知処理は対象外 |

## 8. 完了条件

- [ ] `docs/tasks.md` の S-503 完了条件を満たす
- [ ] `testspec-S-503.md` の全項目が通る（test_command が定義どおり）
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] `docs/api.md` へ `PUT /rooms/{room_id}/area` と `AREA_NOT_SET` の追記が必要（**本 /spec タスクでは書き換えない**。別途人間が追記する）

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 行き先を選ぶタイミング | **ルーム作成後・幹事のみ** | 作成モーダルの「3つ答えるだけ」のコピーを崩さない／招待を先に配って行き先は後から決められる／今後エリア増設前提 |
| `room.area` の型 | `str \| None`（未選択NULL許容） | 未選択のまま確認・プラン取得しない前提でガードする |
| 表示名が来たら | **422で弾く** | `"関東"` 事故の再発防止。`area` はコードのみ |
| 行き先ピッカーの見た目 | 既存 `PurposeForm` の選択ボタン群に準拠 | デザインにフレームが無いため。画面を新発明しない |
| `area_name()` が `None` を受けたら | `None` を返す（"未定" を返さない） | 招待カードが「未定への旅に誘われています」になるのを避ける |
| `purpose_places` / `PUT /purpose.places` | 残す（UIのみ除去） | 他から参照されていないため破壊しない |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `docs/api.md` への `PUT /area` / `AREA_NOT_SET` 追記 | 人間 | 本タスクの before 実装 |

---

## 10. 完了の絵（/impl 後に人間が手で確認する内容）

1. **新規ルーム作成 → 行き先「熱海」を選ぶ → 2人が回答 → 「えらんだ内容で プランを見る」→ プランが3つ表示される**
2. **行き先未選択のまま進もうとすると「行き先を決めてください」が出る**（CTAが `disabled`）
3. **既存の `area='関東'` のルームも、マイグレーション後に行き先を選べば復帰する**
4. **`GET /rooms/{id}/weather` が有効なエリアで結果を返す**