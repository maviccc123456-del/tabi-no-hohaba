---
task_id: F-102
title: ホーム画面
layer: frontend
stage: 1
depends_on: [F-101]
target_files:
  - frontend/src/app/page.tsx
  - frontend/src/app/globals.css
  - frontend/src/components/home/*
  - frontend/src/lib/api.ts
  - frontend/src/lib/rooms.ts
  - frontend/src/app/page.test.tsx
  - frontend/src/lib/rooms.test.ts
test_command: cd frontend && npm test
---

# devspec-F-102 — ホーム画面

## 1. 目的（なぜ作るか）

アプリの入口。参加中のルームを一覧し、旅をつくる（作成）・さそわれた旅に参加する（参加）の2導線を提示する。
「こんにちは」の挨拶で自分がログインしていることを実感させ、ルーム一覧で「自分が招かれている旅」を俯瞰できるようにする。
デモの流れ ①ログイン → ②ルーム作成 をつなぐ最初の画面。

## 2. スコープ

### やること
- ホーム画面（`/`）を実装する。既存の `page.tsx`（B-001疎通確認用）を差し替える
- 挨拶文・「旅をつくる」「旅に参加する」の2導線・「あなたの旅」（ルーム一覧）を表示
- ルーム一覧は `GET /rooms` を叩き、**APIが未実装の場合は localStorage のローカル保持にフォールバックする**（両対応）
- 空のときは「Empty Slot（ここに新しい旅がならびます）」を表示し、作成/参加ボタンは残す
- PC / SP 両対応（レスポンシブ1ページ）
- 「旅をつくる」→ `/rooms/new`（F-103）、「旅に参加する」→ `/join`（F-104）へのリンク
- ヘッダー（PC）/ アプリバー（SP）とタブバーを表示する

### やらないこと
- `GET /rooms` のバックエンド実装（**別backendタスク**。PR時にissueを提起する。ドキュメント反映もここで行う）
- `docs/api.md` の書き換え（エージェントは書き換えない。変更は人間が行う）
- F-101 のログイン処理・セッション確立。挨拶のユーザー名はセッションが取れるまで**省略**する
- F-103 ルーム作成画面 / F-104 招待受け取り画面の中身
- ヘッダー/アプリバー・タブバー内の「文字」「ヘルプ」「ログアウト」の動作（表示のみ）
- ルーム詳細画面 `/rooms/{id}`
- 外部サービス連携・外部API呼び出し

## 3. インターフェース

### 画面・コンポーネント（frontend の場合）

| 項目 | 内容 |
|---|---|
| ルート | `/` |
| Server / Client | Client Component（`"use client"`）。`page.tsx` は挨拶等の状態がない Server Component にし、インタラクティブな一覧・ナビは葉のクライアントコンポーネントに寄せる |
| 呼ぶAPI | `GET /rooms`（認証必須）。未実装なら catch して localStorage へフォールバック |
| 状態 | loading: 「読み込み中…」 / error: alert（日本語・平易） / 空: Empty Slot |
| props | ルーム概要の型 `RoomSummary` |

### 新規APIの提案（`GET /rooms`）※実装・ドキュメントは別タスク

`docs/api.md` にはルーム一覧APIが無いため、ホームの一覧表示用に追加を提案する。
**このdevspecでは提案のみ。`docs/api.md` の書き換えは人間/backendタスクが行う。**

| 項目 | 内容 |
|---|---|
| メソッド / パス | `GET /rooms` |
| 認証 | 必須（セッション。B-101依存） |
| 趣旨 | **自分がmemberであるルーム**の概要一覧を返す |
| レスポンス | 各要素: `room_id` / `title` / `date` / `area_name` / `headcount` / `joined_count` / `phase` |
| 匿名性 | **`members[]` を含めない**（原則2）。personalな制約を含めない |

> PR作成時はこのAPI追加をissueとして提起すべき、とREADME/worklogに明記し、人間に引き継ぐ。

### デザイン参照（frontend の場合・必須）

原本は `docs/design/ui-design.pen`。**ただし数値の正は `frontend/DESIGN.md`。**

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `PC / home` |
| 対応フレーム（SP） | `SP / home` |
| 実装する範囲 | 両方（レスポンシブ1ページ） |
| 使う共通コンポーネント | `C / Button Primary`（旅をつくる）`C / Button Secondary`（旅に参加する）`C / Room Card`（一覧）`C / PC Header` / `C / Tab Bar` / `C / Badge`。既存の `src/components/ui/button.tsx` を基にデザイントークンへ合わせる |
| 使うトークン | `$primary`(#173f6e) `$primary-tint` `$ink`(#1b1a18) `$ink-soft` `$surface`(#f5f3ef) `$ground` `$line` `$on-primary` / DESIGN.mdの `button-lg`(22px) `heading-1`(28px) `body-lg`(20px) `caption`(16px) `rounded.xl`(24px) `spacing.xl`(24px) |
| デザインに無い状態 | loading: 「読み込み中…」本文表示 / error: DESIGN.mdの `alert-error`相当（日本語・平易） / 空: PC / home の Empty Slot（「ここに新しい旅がならびます」）をSPにも適用 |
| デザインと食い違う点 | `frontend/AGENTS.md §11` により**数値の正は `frontend/DESIGN.md`**。`ui-design.pen` の 27pxカードタイトル・26pxボタン・15pxタブ / 3px枠線 はDESIGN.mdのトークン（`heading-2`24px / `button-lg`22px / `icon-label`16px / 枠線2px）に合わせる。タブバーラベル15pxはDESIGN.mdの16px下限に繰り上げる |

## 4. データモデル / 型

```ts
// frontend/src/lib/api.ts に追加（提案）
export type RoomPhase =
  | "collecting" | "confirmed" | "planning" | "selected" | "traveling" | "done";

export type RoomSummary = {
  room_id: string;
  title: string;
  date: string;        // "2026-11-18" 表示は日本語化
  area_name: string;
  headcount: number;
  joined_count: number;
  phase: RoomPhase;
};

// ローカル保持用（API未実装時のフォールバック）
// frontend/src/lib/rooms.ts
// localStorage key: "tabi-no-hohaba.rooms"  中身は RoomSummary[]
export function loadRooms(): RoomSummary[];
export function saveRoom(room: RoomSummary): void;
```

## 5. 処理の流れ

1. ホームを開く（`/`）
2. `GET /rooms` を SWR で叩く（認証クッキー想定。まだ未実装なら失敗する）
3. 成功 → API のルーム一覧を表示
4. 失敗（未実装 / 401 以外）→ `loadRooms()` で localStorage のルームを表示
5. 0件なら Empty Slot を表示し、作成・参加ボタンは上部に残す
6. 「旅をつくる」→ `/rooms/new`、「旅に参加する」→ `/join` に遷移

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| API未実装・ネットワーク失敗 | catch | ローカル保持のルームへフォールバック。フォールバック先も0件ならEmpty Slot |
| `GET /rooms` が 401 | catch | 未ログインとみなし、挨拶を省きルーム一覧は空（Empty Slot）。ログイン導線はF-101のスコープ |
| ローカルデータ破損 | catch | 空として扱いEmpty Slot |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | ルーム一覧に個人の制約・名前を出さない。`RoomSummary` に個別メンバー情報を持たない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | **該当（一覧APIを提案するため）** | 提案した `GET /rooms` のレスポンスにも `members[]` を含めない設計にする。一覧は `joined_count` のみ |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | — |
| 4 | 通知に個人名を含めない | 該当しない | — |

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件を満たす（ルームがあれば一覧表示、なければ作成導線のみ）
- [ ] `testspec-F-102.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない（一覧に`members[]`を含めない）
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] 挨拶のユーザー名はセッション確定（F-101）まで省略する
- [ ] `GET /rooms` の追加は `docs/api.md` の修正＋issue提起として人間/backendに引き継ぐ

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 実装範囲 | 画面全体（挨拶・2導線・一覧） | デザインの home フレームどおり |
| PC / SP | 両方（レスポンシブ） | デザインに両方ある |
| 挨拶のユーザー名 | セッション確定まで省略 | F-101未実装。名前をハードコードしない |
| ルーム一覧のデータ源 | `GET /rooms` → localStorage フォールバック | api.mdに一覧APIが無いため両対応 |
| `GET /rooms` の backend | 別backendタスク。F-102はフロントのみ | 責務分離。PR時にissue提起 |
| 空件数表示 | Empty Slot（「ここに新しい旅がならびます」） | PCデザインの実装。SPにも適用 |
| ボタン遷移先 | `/rooms/new`（F-103）・`/join`（F-104） | 後続タスクへの導線定義 |
| ヘッダー/タブバー | 表示のみ（文字・ヘルプ・ログアウトは動作なし） | 各機能は後続のスコープ |
| 数値の正 | `frontend/DESIGN.md`（.penの数値はDesign規約に合わせる） | `frontend/AGENTS.md §11` |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `GET /rooms` のレスポンス詳細形 | backend担当＋人間 | F-102実装前に `docs/api.md` へ反映されること |
| 挨拶のセッション接続 | F-101 | デモリハーサル（S-501）まで |