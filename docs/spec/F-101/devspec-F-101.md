---
task_id: F-101
title: ログイン画面
layer: frontend
stage: 1
depends_on: [F-001, F-002, B-101]
target_files:
  - frontend/src/app/globals.css
  - frontend/src/app/layout.tsx
  - frontend/src/app/login/page.tsx
  - frontend/src/app/login/login-panel.tsx
  - frontend/src/components/ui/big-button.tsx
  - frontend/src/components/ui/bottom-sheet.tsx
  - frontend/src/components/ui/error-notice.tsx
  - frontend/src/lib/api.ts
  - frontend/src/app/login/login-panel.test.tsx
test_command: cd frontend && npm test
---

# devspec-F-101 — ログイン画面

## 1. 目的（なぜ作るか）

このアプリは「みんなの足並みが、そろう旅へ」という体験を、高齢の同行者を含むグループに届ける。
その入口が本画面であり、**パスワードを打たせないこと**が最優先の要件になる。
デモアカウントを選ぶだけで、個人情報を入力せずにホームを開けるようにする。

## 2. スコープ

### やること
- `/login` ルートの新規作成（PC / SP のレスポンシブ1実装）
- `GET /auth/session` によるセッション復元と、認証済みなら `/` への遷移
- `POST /auth/login` によるデモユーザー3人（`u_tanaka` / `u_suzuki` / `u_sato`）のログイン
- F-001 相当として `globals.css` の `@theme` に `ui-design.pen` の `variables` を転記
- F-002 相当として `BigButton` / `BottomSheet` / `ErrorNotice` の3点のみ作成

### やらないこと
- **外部認証（OAuth）の実装。** デモ用のアカウントを選択する。
- **電話番号 / SMS 認証の実装。** 同上
- ログアウト導線（`logout()` は `lib/api.ts` に用意するが、本画面には置かない）
- ホーム画面（`/` の中身）の作り込み — F-102 の担当
- `C / Status Bar`（pen の SP フレーム冒頭）の実装。**端末のステータスバーを模した図版であり、Webで再現しない**
- `BigInput`・人体図など F-002 / F-003 の残りコンポーネント

## 3. インターフェース

### API（backend の場合）

本タスクは frontend のため、呼ぶ側の契約のみ記す。`docs/api.md` 1-1 / 1-2 が唯一の正。

| 項目 | 内容 |
|---|---|
| メソッド / パス | `POST /auth/login` |
| 認証 | 不要 |
| リクエスト | `{ "user_id": "u_tanaka" }` |
| 成功レスポンス | 200 `{ "user_id": string, "display_name": string }` |
| エラー | 4xx / 5xx いずれも画面にエラー帯を出す（後述） |

| 項目 | 内容 |
|---|---|
| メソッド / パス | `GET /auth/session` |
| 認証 | 不要（未ログインでも 200 が返る） |
| リクエスト | なし |
| 成功レスポンス | 200 `{ "authenticated": bool, "user_id": string \| null, "display_name": string \| null, "has_profile": bool }` |
| エラー | 取得失敗時は「未認証」とみなしてログイン画面を表示する |

> `docs/api.md` が唯一の正。食い違ったら api.md を正として人間に確認する。
> **セッションクッキー方式のため、全リクエストに `credentials: "include"` が必須。**

### 画面・コンポーネント（frontend の場合）

| 項目 | 内容 |
|---|---|
| ルート | `/login` |
| Server / Client | `page.tsx` は Server Component の器。`"use client"` は `login-panel.tsx` 以下のリーフのみ |
| 呼ぶAPI | `GET /auth/session`（SWR / key = `SESSION_KEY`）、`POST /auth/login`（イベント発火） |
| 状態 | loading / error / 認証済み を出し分け（下表） |
| props | `LoginPanel` は props なし。`BigButton` は `variant: "primary" \| "secondary"`, `icon?: ReactNode`, ほか `button` の属性 |

### デザイン参照（frontend の場合・必須）

原本は `docs/design/ui-design.pen`。**ここに書いたフレーム名を `/impl` と `/review` が読む。**

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `PC / login` |
| 対応フレーム（SP） | `SP / login` |
| 実装する範囲 | **両方**（SP 390px を基準に組み、`md` 以上で PC の2カラムへ切り替える） |
| 使う共通コンポーネント | `C / Button Primary` / `C / Button Secondary` → `src/components/ui/big-button.tsx`<br>`SP Modal / ルーム参加` のシート形状 → `src/components/ui/bottom-sheet.tsx` |
| 使うトークン | `$ground`(#F4F1E9) / `$surface`(#FFFFFF) / `$surface-2`(#FAF7F0) / `$line`(#E4DDCB) / `$frame`(#D8CFBC) / `$ink`(#211D17) / `$ink-soft`(#5E574A) / `$primary`(#16425B) / `$on-primary`(#FFFFFF) / `$accent`(#D9532E) / `$high`(#C0432B) / `$high-tint`(#F7E3DE) / `$r-lg`(20) / `$r-xl`(28) / `$font-head`(Zen Maru Gothic) / `$font-body`(Zen Kaku Gothic New) |
| デザインに無い状態 | **loading**: セッション確認中は画面全体を `$ground` で塗り、ロゴ「旅の歩幅」と `$ink-soft` の「確認中…」だけを中央に出す。ログインUIは描画しない<br>**error**: ログイン失敗時はシート内の見出し直下に `$high-tint` 背景・`$high` 文字・`alert-circle` アイコン付きの帯を `role="alert"` で表示。シートは閉じず、ボタンは再度押せる<br>**空**: デモユーザーは3人固定のため空状態は発生しない |
| 認証方法 | 「デモではじめる」でユーザー選択シートを開く。「電話番号ではじめる」は入力例の画面を経由する。実際の SMS 送信は行わない。 |

## 4. データモデル / 型

```ts
// frontend/src/lib/api.ts （実装済み）
export type Session = {
  authenticated: boolean;
  user_id: string | null;
  display_name: string | null;
  has_profile: boolean;
};

export type LoginResult = {
  user_id: string;
  display_name: string;
};

export const SESSION_KEY = "/auth/session";
export function login(userId: string): Promise<LoginResult>;
export function logout(): Promise<{ ok: boolean }>;
export const fetcher: <T>(path: string) => Promise<T>;

// frontend/src/app/login/login-panel.tsx
// 表示名を返すAPIが存在しないため、フロントに定数で持つ。
// user_id は docs/api.md 1-1 が定める3件と完全一致させること。
type DemoUser = { id: string; name: string };
const DEMO_USERS: readonly DemoUser[] = [
  { id: "u_tanaka", name: "田中さん" },
  { id: "u_suzuki", name: "鈴木さん" },
  { id: "u_sato", name: "佐藤さん" },
];
```

> **注意**: 表示名「田中さん / 鈴木さん / 佐藤さん」は `docs/api.md` に定義がなく、`user_id` から補った値。
> バックエンド（B-101）のシード値が確定したら合わせること。

## 5. 処理の流れ

1. `/login` へアクセス。`page.tsx`（Server Component）が `<LoginPanel />` を描画するだけの器を返す
2. `LoginPanel`（Client）が `useSWR<Session>(SESSION_KEY, fetcher)` でセッションを取得する
3. `isLoading` のあいだはロゴ＋「確認中…」のみ描画する
4. `data.authenticated === true` なら `router.replace("/")` を呼び、ログインUIを描画しない
5. 未認証（またはセッション取得失敗）ならログイン画面本体を描画する
   - SP: 縦1カラム（ロゴ → ヒーロー画像 → コンセプト → リード → 2ボタン → 招待メモ → 電話番号）
   - PC（`md` 以上）: 左に `$primary` 86% を重ねたブランドパネル、右に幅 560px のログインカード
6. 「デモではじめる」を押すとデモユーザー選択シートを開く。「電話番号ではじめる」からはデモ用の入力画面を経由する。
   - SP: 下からのボトムシート（上角 28px・`$line` 3px・grabber 56×6px・48px の閉じるボタン）
   - PC: 中央のダイアログ（同じ中身、角丸 `$r-xl`）
7. 3人のいずれかを押すと `login(id)` を実行する。実行中は3ボタンすべてを `disabled` にする（二重送信防止）
8. 成功したら `mutate(SESSION_KEY)` でセッションを再検証し、`router.replace("/")` でホームへ遷移する
9. 失敗したらシート内にエラー帯を出し、ボタンの `disabled` を解除して再試行できるようにする

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `POST /auth/login` が 4xx / 5xx | `ApiError` | ログインできませんでした。もう一度お試しください。 |
| `POST /auth/login` が通信断 | `TypeError` | つながりませんでした。電波の良い場所でお試しください。 |
| `GET /auth/session` が失敗 | — | 画面表示は続行し、未認証として扱う（エラー帯は出さない） |
| 送信中に同じボタンを再度押す | — | ボタンが `disabled` のため何も起きない（リクエストは1回のみ） |

> `AGENTS.md` の方針に従い「認証エラー」「500」などの専門用語を画面に出さない。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当しない | 本画面は制約を一切扱わない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当しない | ルームAPIを呼ばない |
| 3 | `PUT /constraint` はエコーバックしない | 該当しない | 制約APIを呼ばない |
| 4 | 通知に個人名を含めない | 該当しない | 通知を扱わない。ログイン画面に出る氏名は**自分が選ぶデモユーザー名のみ**で、他メンバーの情報は表示しない |

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件（選択でログインし、ホームへ遷移する）を満たす
- [ ] `testspec-F-101.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] `npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` がすべて通る
- [ ] スマホ幅（390px）で横スクロールが出ない

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| pen の2ボタンと api.md の3人固定の整合 | pen通り2ボタンを表示し、どちらを押しても3人選択シートを開く | 見た目を pen に完全一致させたうえで、押して行き止まりになる導線を無くすため |
| 「電話番号ではじめる」の挙動 | 入力例の画面からデモユーザーを選ぶ | 実際の SMS 認証を使わずに画面を試せるようにするため |
| PC / SP の範囲 | 両方（レスポンシブ1実装） | pen に両方あり、`md` ブレークポイント1つで切り替えられるため |
| フォント・文字サイズの正 | `ui-design.pen`（DESIGN.md ではなく） | 人間の判断。`frontend/AGENTS.md` §11 と食い違うため、同§の更新が必要 |
| loading の見せ方 | セッション確認中は全体ローディング | ログインUIを出してから消すとちらつくため |
| error の見せ方 | シート内に `$high-tint` の帯（`role="alert"`） | 押した場所の近くに出し、再試行を同じ場所で完結させるため |
| データ取得方式 | SWR（`swr@2.5.1` を追加） | `frontend/AGENTS.md` §2 の指定。F-202 のポーリングでも使うため |
| デモユーザーの表示名 | フロントの定数で保持 | 一覧APIが `docs/api.md` に存在しないため |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| デモユーザーの表示名の正式値 | B-101 担当（バックエンドのシード値） | B-101 完了時 |
| `frontend/AGENTS.md` §11（DESIGN.md を正とする規定）の扱い | 岩崎匠 ＋ チーム | pen を正とする判断に合わせて §11 を更新するか、判断を撤回するか |
| ヒーロー画像（Unsplash 直リンク）の扱い | 岩崎匠 | 実装時。`next/image` の `remotePatterns` 設定が必要 |
