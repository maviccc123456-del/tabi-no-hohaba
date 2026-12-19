<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# CLAUDE.md — フロント実装の心得（Next.js App Router）

このリポジトリでフロントエンドを実装するときに **必ず守る / 気をつけること** をまとめる。
迷ったら「ユーザーに見える挙動」と「壊れないこと」を最優先する。

---

## 0. 大前提

- **勝手に技術選定・大改造をしない。** ライブラリ追加や構成変更は、必要理由を一言添えて先に確認する。
- **既存コードの流儀に合わせる。** 命名・ディレクトリ構成・コメント量・フォーマットは周囲のコードを真似る。独自ルールを持ち込まない。
- **推測でAPIやprops名を作らない。** 実在するかコードを見て確認する。曖昧なら聞く。
- 変更後は**必ず型チェック・lint・ビルドを通す**（`npm run typecheck` / `lint` / `build`。スクリプト名は package.json を確認）。

---

## 1. Server Components / Client Components（App Router最重要）

App Router では**デフォルトが Server Component**。ここの取り違えが一番事故る。

- `"use client"` は **本当にブラウザ機能が要るファイルだけ**に付ける。付けたら配下も全部クライアント化する意識を持つ。
  - クライアントが必要 = `useState`/`useEffect`/イベントハンドラ/`onClick`/ブラウザAPI(`window`,`localStorage`)/多くのUIライブラリ。
- **`"use client"` は葉（リーフ）に寄せる。** ページ全体に付けず、インタラクティブな小コンポーネントだけをクライアントにする。
- **Server Component に `onClick` などのハンドラを渡さない**（渡すとエラー）。
- **Server → Client に渡す props はシリアライズ可能なものだけ**。関数・クラスインスタンス・Dateの扱いに注意。
- Server Component で `useState` 等の Hook を使わない。逆に Client Component で `async` コンポーネントにしない。
- サーバー専用の秘密（APIキー等）は **Server Component / Route Handler 内だけ**で使う。Client に漏らさない。
  - `NEXT_PUBLIC_` を付けた env は**ブラウザに露出する**。秘密情報に付けない。

## 2. データ取得（別バックエンドAPIを叩く）

**このプロジェクトのバックエンドは Next では実装しない。** Next はフロントに徹し、データは**別APIサーバー**から取る。業務ロジック（DBアクセス・認可判定・複雑な集計）を Next 側に書かない。

### 基本方針: クライアントから SWR で直叩き
- 別APIの取得・更新（ポーリング、フォーカス時再検証、操作に応じた再取得）は **SWR** を使う。素の `useEffect + fetch` を手書きしない。
- **API のベースURLは env で管理**（例 `NEXT_PUBLIC_API_BASE_URL`）。URLをコードに直書きしない。
- **key は安定させる。** 条件付き取得は key に `null` を返す（conditional fetching）。叩く URL / 引数をそのまま key にするのが基本。
- `isLoading` / `error` / データ無しを**必ず出し分ける**（握りつぶさない）。
- グローバル挙動（`revalidateOnFocus` 等）を変えるなら `SWRConfig` で意図を明示。更新は `mutate()`。楽観的更新をするなら**失敗時のロールバックまで書く**。

### Next の Route Handler は「薄い中継」だけ
- **秘密トークンをブラウザに出したくない / CORS を回避したい場合のみ**、`app/api/**/route.ts` を**素通しのプロキシ**として置く。ここにも業務ロジックは書かない（別APIへ流すだけ）。
- 秘密キーは**サーバー側（Route Handler / 環境変数）だけ**で使う。`NEXT_PUBLIC_` を付けた env は**ブラウザに露出する**ので秘密情報に付けない。
- CORS 的に直叩きできるなら、無理に中継を挟まずクライアント直叩きでよい。

### 認証・CORS の注意
- トークンを **`localStorage` に置くと XSS で盗まれる**。可能なら **httpOnly Cookie**（別API側で発行）。`fetch` は `credentials: 'include'`。
- APIレスポンスは信用しない。**境界で型 or スキーマ検証（zod 等）**してから使う。

### 共通
- 初期表示の Suspense/`loading.tsx`、`error.tsx` を用意し、**失敗・空データを握りつぶさない**。
- Server Component でも取得は可能だが、**秘密情報を使う一部を除き、動的データは基本クライアント SWR に寄せる**（バックを Next に持たない方針と整合させる）。同じデータをサーバーとクライアントで二重取得しない。

## 3. Hydration（画面のちらつき・崩れの原因No.1）

- **サーバーとクライアントで出力が食い違うと hydration error になる。** 以下を避ける:
  - レンダー中に `Date.now()` / `Math.random()` / `window` / `localStorage` を直接使う → `useEffect` 内かマウント後に。
  - `typeof window !== 'undefined'` による分岐でJSXの中身を変える。
- 初期描画に依存する値（テーマ、時刻表示など）は**マウント後に確定**させるか、SSRと一致させる。

## 4. 状態管理

- **状態は最小限・最も近い場所に置く。** URL/サーバーで持てるものを無理にクライアント state にしない（フィルタや検索条件は URL query が◎）。
- `useEffect` を安易に使わない。**「レンダー中に計算できる派生値」は state にしない**（そのまま計算する / `useMemo`）。
- `useEffect` を使うときは**依存配列を正しく**。ESLintの exhaustive-deps 警告を握りつぶさない。
- グローバル state を入れる前に「本当に必要か」を問う。propバケツリレーが辛い程度なら Context か、まず設計を疑う。

## 5. パフォーマンス

- **`key` にindexを使わない**（並び替え・追加削除で壊れる）。安定したIDを使う。
- 画像は `next/image`、フォントは `next/font` を使う（レイアウトシフト / 最適化）。
- 重いコンポーネントは `dynamic(() => import(...))` で遅延、必要なら `ssr: false`。
- `useMemo` / `useCallback` は**測ってから**。むやみに全部包まない。

## 6. アクセシビリティ / セマンティクス（最低ライン）

- クリックできる要素は `<button>` / `<a>`。`<div onClick>` で済ませない（キーボード操作・スクリーンリーダー対応）。
- 画像に `alt`、フォーム要素に `label`（またはaria）。
- 色だけで情報を伝えない。フォーカスリングを消さない。
- 見出し階層（h1→h2…）を飛ばさない。

## 7. スタイリング

- プロジェクトのスタイル手法（Tailwind / CSS Modules / etc）に**統一**する。混ぜない。
- マジックナンバーの直書きを避け、既存のデザイントークン（色・余白）を使う。
- レスポンシブ前提。**横スクロールが出ない**こと。長いテキスト・テーブル・コードはコンテナ内で折返し/スクロールさせる。
- ダーク/ライト両対応が必要なら、色は片方だけで定義しない。

## 8. フォーム / 入力

- 送信・削除など**不可逆な操作は確認**を挟む。二重送信を防ぐ（送信中は disabled）。
- バリデーションはクライアント表示＋**サーバー側でも必ず検証**（クライアントは信用しない）。
- 入力値をそのまま `dangerouslySetInnerHTML` に入れない（XSS）。使うならサニタイズ必須。

## 9. TypeScript

- `any` を避ける。外部データ（APIレスポンス）は型 or スキーマ（zod等）で境界を固める。
- `as` での強制キャストは最終手段。`!`（non-null assertion）も安易に使わない。
- props は明示的に型付け。省略可能・必須を正しく分ける。

## 10. コミット / push 前チェックリスト

> **【絶対厳守】commit / push する前には、必ず lint・型チェック・build を全部通すこと。**
> 1つでも失敗・警告が残っている状態で commit / push しない。「あとで直す」で push しない。
> CI 任せにせず、手元で通してから上げる。
>
> ```bash
> npm run lint && npm run typecheck && npm run build
> ```
> （スクリプト名は package.json を確認。無ければ `next lint` / `tsc --noEmit` / `next build`）

- [ ] `lint` / `typecheck` / `build` が**すべて**通る（エラー・警告ゼロ）
- [ ] Server/Client の境界（`"use client"`）が正しい
- [ ] ローディング・エラー・空データの表示がある
- [ ] hydration error / console のエラー・警告が出ていない
- [ ] キーボード操作・alt/label など最低限のa11y
- [ ] スマホ幅で崩れない（横スクロールなし）
- [ ] 秘密情報を `NEXT_PUBLIC_` やクライアントに漏らしていない

---

### やらないこと

- 指示のない大規模リファクタ / 依存追加
- `console.log` の消し忘れ、コメントアウトした死にコードの放置
- 「とりあえず動く」ための `any` / `@ts-ignore` / `eslint-disable` の乱用
- エラーの握りつぶし（`catch` して無視）

---

## 11. デザイン参照ドキュメントの使い分け（迷わないためのルール）

UI を実装するとき、参照するドキュメントが2つあるが、**役割と優先順位を固定する**。

| ファイル | 役割 | 何を見るべきか |
|---|---|---|
| `frontend/DESIGN.md` | **デザインのルール（憲法）**。色・文字サイズ・余白・タップ領域などの数値と「なぜ」 | 実装時に値を決める・確認する |
| `docs/design/ui-design.pen` | **画面の絵（カンプ）**。各画面の具体的な見た目・レイアウト | ある画面のレイアウト構成を参考にする |

### 優先順位（裁判のルール）

**DESIGN.md を唯一の正とする。** この2つで数値・仕様が食い違ったら、**必ず `frontend/DESIGN.md` に合わせる**。`ui-design.pen` の方を直して揃える。

その理由: `DESIGN.md` は一貫したルールと理由付きの値を持っており、画面ごと（`ui-design.pen`）は図面ごとにバラつきやすいため。ルールの一貫性とアクセシビリティ（安全性）は `DESIGN.md` が担保する。

### 迷ったときの流れ

1. 実装中に色・文字サイズ・余白・タップ領域の値を決める → **`DESIGN.md` のトークンを使う**（生の px 直書きをしない）。実在のトークン名は `DESIGN.md` で確認する
2. 特定画面のレイアウトだけ把握したい → **`ui-design.pen`** を参考にする
3. 2つのドキュメントが矛盾する → **`DESIGN.md` を正として実装**し、`ui-design.pen` の修正を申し出る（勝手に編集しない）

> 特に注意: `ui-design.pen` には `DESIGN.md` の「16px 絶対下限」「枠線 2px」と食い違う箇所（タブバーラベル 15px、枠線 3px など）がある。**これを実装に持ち込まない。**

### 原則

- 実装に使う値は常に `DESIGN.md` のトークンから取る
- `ui-design.pen` は「絵」を描くために存在するツールファイルであり、実装時の数値の正としては扱わない
