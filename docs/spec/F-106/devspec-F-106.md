---
task_id: F-106
title: 参加導線 `/join`
layer: shared
stage: 1
depends_on: [B-104, F-102]
target_files:                  # /impl が書き換えを許可するファイル
  - backend/app/models/room.py
  - backend/app/services/room_service.py
  - backend/app/schemas/room.py
  - backend/app/api/routes/invites.py
  - backend/app/api/routes/rooms.py
  - backend/alembic/versions/s101_invite_code.py
  - backend/tests/test_rooms.py
  - backend/tests/test_invites.py
  - frontend/src/app/join/page.tsx
  - frontend/src/app/join/join-form.tsx
  - frontend/src/lib/api.ts
  - frontend/src/app/page.test.tsx
  - frontend/src/app/join/join-form.test.tsx
# review Minor#5 反映：実際に編集したファイルを追記（invite_code 追加に伴う必要変更。開発時は未宣言だった）
  - backend/tests/test_confirm.py
  - backend/tests/test_live.py
  - backend/tests/test_plans.py
  - backend/tests/test_selection.py
  # join.module.css は Tailwind 統一（F-106 追加対応）に伴い削除済みのため target から除外
test_command: "backend: cd backend && pytest -q / frontend: cd frontend && npm test"
---

# devspec-F-106 — 参加導線 `/join`

## 1. 目的（なぜ作るか）

ホームの「旅に参加する」が存在しない `/join` へのリンクで **404** になっている問題を解消する。
招待はURLのほかに、**家族から届いた 6けたの番号**でも参加できるようにする（シニアの実機では
URL貼り付けよりキーパッド入力の方が確実に叩けるため）。入力した番号で招待を解決し、
既存の `/j/{token}` と同じ画面・同じ結果に導くことで、参加導線を2つ成立させる。

> **タスクのスコープ拡大（決めたこと）**: 元々フロント専用（F-106）だったが、6けた番号の入力方式を
> 採ったことで backend に6桁→token を解決するAPIと `rooms.invite_code` 列の追加が必要になった。
> このため `layer: shared` として扱う。タスクIDは引き継ぎのため F-106 のままとする。

## 2. スコープ

### やること
- `rooms` に6桁の `invite_code` 列（unique）を追加し、ルーム作成時に生成する（migration 含む）
- `POST /rooms` のレスポンスに `invite_code` を追加（幹事が家族へ共有するため）
- 新API `GET /invites/by-code/{invite_code}` を追加（6桁→ `invite_token` を解決する。認証不要）
- フロント `/join` ページを新設（6けたのキーパッド入力 → 解決 → `/j/{token}` へ遷移）
- ホームの「旅に参加する」の 404 を解消する

### やらないこと
- 通知や「誰が回答済みか」の表示、`GET /rooms` 等の既存スコープ変更
- 6けた番号の変更・再発行・取り下げAPI（作成時固定。バックエンドは保存時に発番のみ）
- 番号をメール/LINEで実際に送る機能（幹事がコピーして共有する想定。通知はAPI化しない）
- `POST /rooms/{id}/join` の変更（番号→ `/j/{token}` に遷移してから既存の参加フローを利用）
- 招待URLそのもの（`/j/{invite_token}`）の挙動変更

## 3. インターフェース

### API（backend の場合）

**新API: 6桁→token 解決**

| 項目 | 内容 |
|---|---|
| メソッド / パス | `GET /invites/by-code/{invite_code}` |
| 認証 | 不要（`GET /invites/{invite_token}` と同様） |
| リクエスト | パスパラメータ `invite_code`（6桁数字、`^\\d{6}$`） |
| 成功レスポンス | `200` `{ "invite_token": "inv_xxxx" }` |
| エラー | `404` コードに一致する部屋が無いとき。`{ "code": "ROOM_NOT_FOUND", "message": "この番号で旅が見つかりませんでした" }` |

> 期限切れ・締切でも、コードが部屋に対応していれば `invite_token` は返す。
> 有効性（`valid`）の判定は遷移先 `/j/{token}` が既に行うため、ここでは「コード→token」の解決のみに徹し、二重判定をしない。

**変更: `POST /rooms` レスポンスに `invite_code` を追加**

| フィールド | 型 | 説明 |
|---|---|---|
| `invite_code` | `string` (6桁) | 幹事が家族へ共有する番号 |

### 画面・コンポーネント（frontend の場合）

| 項目 | 内容 |
|---|---|
| ルート | `/join` |
| Server / Client | `page.tsx` は Server。入力・送信ロジックを持つ `join-form.tsx` のみ Client（`"use client"`） |
| 呼ぶAPI | `GET /invites/by-code/{code}` → 成功で `router.replace('/j/' + invite_token)` |
| 状態 | 入力中 / 照会中（ボタン disabled） / エラー表示 / 成功（遷移） |
| props | `JoinForm` は props 不要（自前で state を持つ）。`page.tsx` は metadata のみ |

### デザイン参照（frontend の場合・必須）

原本は `docs/design/ui-design.pen`。**6桁入力の絵は `Modal / ルーム参加`・`SP Modal / ルーム参加`**
（pen に `SP / join` フレームは存在しない。本文の tasks.md 記述はデザイン無しのため、pen の該当画面を正とする）。

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `Modal / ルーム参加`（キーパッド + 6桁セミナー） |
| 対応フレーム（SP） | `SP Modal / ルーム参加`（キーパッド + 6桁セミナー） |
| 実装する範囲 | 両方（モーダルではなく `/join` 単独ページに展開・中央寄せ content-max 600px） |
| 使う共通コンポーネント | `C / Button Primary`（参加する）・`C / Button Secondary`（やめる）→ `src/components/ui/button.tsx` |
| 使うトークン | `$primary` / `$primary-tint` / `$surface` / `$surface-2` / `$frame` / `$ink` / `$ink-soft`、キー高さ72px、角丸 `$r-md`(12px)。**実装時の実値は `frontend/DESIGN.md` を正とする** |
| デザインに無い状態 | loading: 照会中は「参加する」ボタンを disabled＋文言変更 / error: エラー欄（`alert-error`）に日本語で1文 / 空: 入力0桁ではボタン disabled |
| デザインと AGENTS.md が食い違う点 | 特になし |

## 4. データモデル / 型

```python
# backend/app/models/room.py に追加
invite_code: Mapped[str] = mapped_column(String, unique=True, nullable=False)
```

```python
# backend/app/schemas/room.py に追加
class InviteResolveResponse(BaseModel):
    invite_token: str

# RoomResponse に invite_code を追加
invite_code: str
```

```ts
// frontend 側の型
type InviteResolveResponse = { invite_token: string };
```

## 5. 処理の流れ

1. ルーム作成時、`create_room` が6桁の `invite_code` を生成して保存（重複時は再発番）
2. フロント `/join`（Server）がレンダリング。`join-form.tsx`（Client）でキーパッドを表示
3. 参加者が6桁を入力 →「参加する」を押す
4. `join-form.tsx` が `GET /invites/by-code/{code}` を呼ぶ
5. 成功 → `invite_token` を受け取り `router.replace('/j/' + invite_token)` へ遷移
6. 以後は既存 `/j/{token}` の画面・参加フローがそのまま動く（F-104再利用）

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `invite_code` が6桁でない | フロントが送信前にブロック（ボタン disabled） | — |
| 番号が見つからない（404） | `{ code: "ROOM_NOT_FOUND", ... }` | 「この番号で旅が見つかりませんでした。番号をご確認ください」 |
| 通信失敗 | — | 「少し時間をおいてお試しください」 |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | — |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当しない | — |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | — |
| 4 | 通知に個人名を含めない | 該当しない | — |

6桁番号は部屋を特定するだけの公開値で、個人の制約・体調とは紐づかない。番号から個人名や回答状況が漏れることはない。

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件「ホームの『旅に参加する』が 404 にならず、招待URLを貼れば `/j/{token}`」— **本タスクでは入力が6桁だが「6桁入力 ⇒ `/j/{token}` と同じ画面へ」。** /impl 時に人間と確認する（元完了条件のURL文面は番号入力に読み替え）
- [ ] `POST /rooms` が `invite_code` を返す
- [ ] `GET /invites/by-code/{invite_code}` が正しく解決・404 を返す
- [ ] `/join` で6桁入力 → `/j/{token}` へ遷移
- [ ] `testspec-F-106.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 入力方法 | 6けた番号（キーパッド） | pen デザイン `Modal / ルーム参加` を採った |
| デザイン参照 | `Modal / ルーム参加` `SP Modal / ルーム参加` | pen に `SP / join` フレームは存在しない |
| 6桁→token の解決 | backend に `GET /invites/by-code/{code}` を追加 | フロントだけで完結できず、共有(S-)化を決めた |
| 6桁の保存場所 | `rooms.invite_code` 列（unique） | 作成時に発番・固定 |
| B-105 への影響 | `POST /rooms` に `invite_code` を追加返却 | 幹事が家族へ共有するため |
| 期限切れの扱い | `by-code` は token を返す。有効判定は遷移先 `/j/{token}` に委ねる | 二重判定を避け「同じ結果」を担保 |
| タスク区分 | F-106 のまま `layer: shared` で扱う | backend 変更を伴うが、引き継ぎは F-106 のまま |
| モーダルかページか | `/join` 単独ページ（中央寄せ）として実装 | F-106 はホームから遷移する1ページ。モーダル化はしない |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `docs/api.md` への `GET /invites/by-code` と `POST /rooms` の `invite_code` 反映 | 人間（エージェントは api.md を編集しない） | /impl 着手前 |
| 完了条件の文面（URL→6桁への読み替え） | 人間 | /impl 着手前 |