---
task_id: F-105
title: 招待モーダル（「メンバーを誘う」）と invite_code 取得API
layer: shared
stage: 1
depends_on: [B-105, F-106]
target_files:
  - backend/app/api/routes/rooms.py
  - backend/app/api/routes/invites.py
  - backend/app/services/room_service.py
  - backend/app/schemas/room.py
  - frontend/src/components/room/RoomHeader.tsx
  - frontend/src/components/room/InviteModal.tsx
  - frontend/src/lib/api.ts
  - frontend/src/lib/rooms.ts
test_command: cd backend && pytest -q && cd ../frontend && npm test
---

# devspec-F-105 — 招待モーダル（「メンバーを誘う」）と invite_code 取得API

## 1. 目的（なぜ作るか）

シニア層のグループ旅行で、幹事が「いっしょに行く人を誘う」ための UI を完成させる。
現状は `RoomHeader.tsx` の「メンバーをさそう」ボタンが招待 URL を直接クリップボードに
コピーするだけ（`docs/worklog/2026-09-10-plan-decided-brushup.md`）で、デザインファイル
`Modal / メンバー招待` の「6桁の参加番号を大きく表示して共有」という体験に従っていない。

また、F-106 が「参加側（6桁番号を入力して `/join` から参加）」を実装済みだが、
**「招待側が番号を表示するためのデータ源」が欠けている**。`invite_code`/`invite_url` は
`POST /rooms`（4-1）の作成時レスポンスにしか無く、画面遷移後に再取得する手段が無い
（現状は `localStorage` で保持する苦肉の策）。これを `GET /rooms/{id}`（4-2）に追加して解消する。

## 2. スコープ

### やること
- **`GET /rooms/{id}`（4-2）に `invite_code` / `invite_url` を追加**（幹事のみ返す。非幹事は `null`）。
  招待モーダルが「作成直後だけでなく、いつでも」番号と URL を表示・コピーできるようにする。
- **`Modal / メンバー招待`・`SP Modal / メンバー招待` のデザインどおりに招待モーダルを新規実装**し、
  新設コンポーネント `InviteModal` にする。
- **`RoomHeader.tsx` の「メンバーをさそう」ボタンの挙動を「URL直コピー」→「モーダルを開く」に変更**する。
- 共有方法のひとつとして「招待リンクをコピー」を表示する。
- 共有方法カード（LINE／メール／電話／リンクコピー）は**どれを押しても招待URLをコピー**し、フィードバック表示する（デモで動く最小動作）。QRコードは実装しない（人間の判断）。

### やらないこと
- 外部サービスへの直接送信は行わない。リンクは端末のクリップボードにコピーする。
- `POST /rooms/{id}/invites` などの招待トークン再発行（api.md 4-7「再発行は不要」を維持）。
- **`GET /rooms/{id}`（4-2）に `members[]` を足す**（匿名性の原則2）。
- `/join`（参加側）の変更。F-106 で実装済み。
- ルーム作成直後の自動モーダル表示（今回は RoomHeader のボタン起動のみ）。

## 3. インターフェース

### API（backend）

#### A. `GET /rooms/{room_id}` — 既存4-2を拡張

| 項目 | 内容 |
|---|---|
| メソッド / パス | `GET /rooms/{room_id}` |
| 認証 | 必要（既存どおり） |
| 追加フィールド | `invite_code: string \| null`、`invite_url: string \| null` |
| 成功レスポンス | 200。幹事なら `invite_code`（6桁）と `invite_url`、非幹事なら両方 `null` |
| エラー | 既存どおり。部屋なし/参加者でない場合は 404 `ROOM_NOT_FOUND`「このご招待は期限が過ぎています」 |

`invite_url` は既存 `POST /rooms` と同じ形式 `"/invites/{invite_token}"`。

### 画面・コンポーネント（frontend）

| 項目 | 内容 |
|---|---|
| ルート | `RoomHeader` 内（`/rooms/{id}` 決定前・決定後の両方） |
| Server / Client | **Client**（`"use client"`）。`RoomHeader.tsx` は既に client。`InviteModal.tsx` は新規コンポーネントとして client |
| 呼ぶAPI | `GET /rooms/{room_id}`（`fetchRoom` を利用。`RoomDetail` 型に `invite_code`/`invite_url` を追加） |
| 状態 | `open` で表示切替。読み込み中は、モーダル内 Code Block を「…」表示。取得失敗時は日本語の平易なエラーメッセージを表示 |
| props | `open: boolean` / `onClose: () => void` / `roomId: string` / `inviteCode: string \| null` / `inviteUrl: string \| null` |

### デザイン参照（frontend・必須）

原本は `docs/design/ui-design.pen`。

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `Modal / メンバー招待` |
| 対応フレーム（SP） | `SP Modal / メンバー招待` |
| 実装する範囲 | **両方**（`BottomSheet` が PC=中央ダイアログ / SP=ボトムシートを自動出し分け） |
| 使う共通コンポーネント | `BottomSheet`（`src/components/ui/bottom-sheet.tsx`）を利用し、`title="いっしょに行く人を さそう"`、`lead="おくる方法を えらんでください。"`。共通ボタン `BigButton` は利用しない |
| 新設コンポーネント | `src/components/room/InviteModal.tsx` |
| 使うトークン | `$surface`(#FFFFFF) / `$primary`(#16425B) / `$primary-tint`(#E2EBF0) / `$ink`(#211D17) / `$ink-soft`(#5E574A) / `$surface-2`(#FAF7F0) / `$frame`(#D8CFBC) / `$r-xl`(28px モーダル) / `$r-lg`(20px コード枠) / `$r-md`(14px 方法カード) |
| サイズ | Title 32(PC)/26(SP)、Lead 21/18、Code 58（罫線間隔 8）、方法カード Title 24、Sub 18、枠線 3px |
| デザインに無い状態 | loading: Code Block を `…` 表示 / error: モーダル内に日本語エラーメッセージ + 再試行 / 空: `invite_code` が `null` のとき「招待リンクを取得できません」 |
| デザインとの差分 | LINE、メール、電話に加えて「招待リンクをコピー」を用意する。 |

## 4. データモデル / 型

### 成功レスポンス（既存 `RoomDetailResponse` に追加）

```json
{
  "room_id": "r_abc...",
  "invite_code": "482917",
  "invite_url": "/invites/inv_...",
  "...": "既存フィールド",
  "is_organizer": true
}
```

後方互換性のため `invite_code` / `invite_url` は常にキーを返す。**幹事以外は `null`。**

### `frontend/src/lib/api.ts` の `RoomDetail` 型に追加

```ts
invite_code: string | null;
invite_url: string | null;
```

## 5. 処理の流れ

1. ユーザーが `RoomHeader` の「メンバーをさそう」ボタンを押す → `open=true` で `InviteModal` を開く。
2. `InviteModal` は `fetchRoom(roomId)` から `invite_code` / `invite_url` を表示する。
   - 幹事で `invite_code` が得られれば6桁番号を大きく表示し、「番号をコピー」ボタンでコードをコピー。
   - `invite_url` は共有方法カード（LINE／メール／電話／リンクコピー）の押下時にコピー。
3. いずれかの共有方法カード押下 → `navigator.clipboard.writeText(inviteUrl)`、押したカードに「コピーしました」表示（2秒で戻す）。
4. 「とじる」ボタン or 背景クリック or `X` で閉じる。

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 部屋なし・参加者でない | 404 `ROOM_NOT_FOUND` | このご招待は期限が過ぎています |
| `GET /rooms/{id}` 取得失敗 | — | 招待リンクを取得できません。しばらくしてからお試しください |
| 非幹事で `invite_code` が `null` | 200（キーはnull） | 招待リンクを取得できません |
| クリップボード不可 | — | コピーに失敗しました（ヘッダーは壊さない） |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | `invite_code`/`invite_url` は部屋単位の招待情報で個人制約ではない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | **しない** | `members[]` は追加しない |
| 3 | `PUT /constraint` はエコーバックしない | しない | 対象外 |
| 4 | 通知に個人名を含めない | しない | 対象外 |

**招待情報（番号・URL）は部屋集合全体の共有情報であり個人を特定しない。** ただし **幹事のみに返す**（非幹事にまで広げない）。これにより`members[]`を足さずに招待の再取得を解消する。

## 8. 完了条件

- [ ] `docs/api.md`（4-2）の仕様どおり、幹事にのみ `invite_code`/`invite_url` を返す
- [ ] `testspec-F-105.md` の全項目が通る
- [ ] 「メンバーをさそう」を押すと `Modal / メンバー招待` デザインのモーダルが開く（PC/SP 両方）
- [ ] 6桁番号の表示・コピー、共有方法カード（LINE/メール/電話/リンクコピー）で URL コピーができる
- [ ] 匿名性の4原則に違反していない（`members[]` を足していない）
- [ ] エラー時に日本語の平易なメッセージが返る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| モーダル起動元 | `RoomHeader` の「メンバーをさそう」ボタンのみ | 人間の回答。作成直後の自動表示は対象外（F-103 の完了条件は他のタスクで担保） |
| 招待リンクをコピー | 招待URLをクリップボードにコピー | 任意のアプリから共有できるようにする |
| 共有方法カードの押下 | 全カードで招待URLをコピー | 人間の回答。外部シェアはデモで叩けないため最小動作 |
| 6桁番号の生成 | F-106 が `invite_code` カラムを実装済み（再利用） | F-106 マージ済み（`feat/f106-join`） |
| 番号で参加 | F-106 の `/join`＋`GET /invites/by-code/{code}` を再利用 | F-106 マージ済み |
| 追加API | `GET /rooms/{id}` に `invite_code`/`invite_url`（幹事のみ） | 人間の回答（B-105 相当）。招待側の再取得を解消 |
| 招待メソッドAPI | 追加しない | URL は既存のルーム情報から取得できるため |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `Modal / メンバー招待` に「招待リンクをコピー」カードを pen へ反映するか | 人間 | 実装後 |