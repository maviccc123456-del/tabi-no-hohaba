---
task_id: F-501
title: 「文字サイズ」「つかいかた」ボタンのモーダル化
layer: frontend
stage: 5
depends_on: [F-102]
target_files:
  - frontend/src/components/home/TopBar.tsx
  - frontend/src/components/home/FontScaleModal.tsx
  - frontend/src/components/home/HowToModal.tsx
  - frontend/src/components/FontScaler.tsx
  - frontend/src/app/layout.tsx
  - frontend/src/app/globals.css
test_command: cd frontend && npm test
---

# devspec-F-501 — 「文字サイズ」「つかいかた」ボタンのモーダル化

## 1. 目的（なぜ作るか）

シニア層（65〜75歳）を主ターゲットにする本アプリでは、字が小さく読めない・操作が分からず離脱することを防ぐ必要がある。
ホーム TopBar に既に「文字サイズ」「つかいかた」ボタンは存在するが、どちらも機能していない（クリックしても何も起きず、「つかいかた」は `<span>` のためそもそも押せない）。
これを機能使させ、**誰にでも読める字サイズ**と**迷わせない導線説明**を提供する。

## 2. スコープ

### やること
- 「文字サイズ」ボタンを押すとモーダルを開き、「標準 / 大 / 特大」の3択を選択できるようにする
- 選んだ文字サイズを `localStorage` に保存し、`<html>` に class を付けて `zoom` で全画面の文字（UI全体）を拡大反映する
- 「つかいかた」ボタンを押すとモーダルを開き、デモ動線の簡単な案内（日本語・平易）を表示する
- 既存 `BottomSheet` コンポーネントを両モーダルに使う
- 文字サイズの反映はクライアント側で行い、SSR 中は何も足さない（hydration 一致を保つ）

### やらないこと
- 「つかいかた」や「文字サイズ」ボタンのホーム以外の画面への追加（既存 TopBar 内のみ。他画面には追加しない）
- 文字サイズ選択肢の数を3択以外に増やさない（デザインの文字サイズ最小15px の原則を崩さない）
- モーダル外に専用デザインフレームを新規作成しない（デザインに該当フレームが無いため BottomSheet の標準スタイルで統一する）
- ログイン状態やサーバーとの通信は一切行わない（フロントローカルだけで完結）

## 3. インターフェース

### 画面・コンポーネント（frontend）

| 項目 | 内容 |
|---|---|
| ルート | ホーム `/`（TopBar 内のボタン） |
| Server / Client | TopBar・両モーダル・FontScaler は `"use client"`。追加のモーダルは TopBar 内に閉じる |
| 呼ぶAPI | なし（ローカル完結） |
| 状態 | モーダル open/close、選択中の文字サイズ、保存値の読込（モーダルのみ） |
| props | `TopBar`（変更なし引数） / `FontScaleModal`(`open`,`onClose`,`onSelect`) / `HowToModal`(`open`,`onClose`) |

#### TopBar の変更
- 「文字サイズ」ボタン（`aria-label="文字を大きくする"`）に `onClick` を追加し `FontScaleModal` を開く
- 「つかいかた」`<span>` を `<button>` に変更し `onClick` で `HowToModal` を開く（a11y 対応）
- 両モーダルの open 状態は `useState` で管理

#### 文字サイズ適用の仕組み（FontScaler / グローバル）
- ルート `layout.tsx` の `<body>` 直下にクライアントコンポーネント `FontScaler` を置く
- `FontScaler` は `useEffect` で `localStorage` のキー `font-scale` を読み、`<html>` に以下の class を付与する
  - `standard` → class なし（デフォルト、必ず上書き）
  - `large` → `font-scale-large`
  - `xl` → `font-scale-xl`
- `useEffect` はマウント後に実行するため、SSR の初期 HTML には class を付けない（hydration 一致を保つ）
- `globals.css` に以下を追加する。`zoom` は全ブラウザ（Safari 17.4+ 含む）で全UIを拡大できる

```css
html.font-scale-large { zoom: 1.15; }
html.font-scale-xl   { zoom: 1.3; }
```

### デザイン参照（frontend）

原本は `docs/design/ui-design.pen`。ただし本タスクの2モーダルに対応する専用フレームは存在しない。

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | なし（専用フレーム無し） |
| 対応フレーム（SP） | なし（専用フレーム無し） |
| 実装する範囲 | PC / SP 両方（`BottomSheet` が `md:` で自動的にダイアログ/ボトムシートに切替） |
| 使う共通コンポーネント | `BottomSheet` → `src/components/ui/bottom-sheet.tsx`（既存） |
| 使うトークン | `BottomSheet` 既定の `$surface`(#fff) / `$ink`(#211D17) / `$frame` / `$primary`(var(--primary))。選択状態は `bg-primary-tint` 相当で強調 |
| デザインに無い状態 | なし（文字サイズ未保存の場合は「標準」を選択済み扱い） |
| デザインと AGENTS.md が食い違う点 | なし |

## 4. データモデル / 型

```
type FontScale = "standard" | "large" | "xl";

// localStorage
//   key:   "font-scale"
//   value: FontScale（不正値は "standard" とみなす）
```

## 5. 処理の流れ

### 「文字サイズ」モーダル
1. ホーム TopBar の「文字サイズ」ボタンをクリック → `FontScaleModal` を `open=true` で表示
2. モーダル内に「標準 / 大 / 特大」の3択を表示。現在保存済みの値（無ければ「標準」）を選択済みとして強調
3. いずれかをクリック → `localStorage["font-scale"]` に保存し、モーダルを閉じる
4. 全画面の `FontScaler` が `useEffect` で保存値を読み、`<html>` に zoom class を付与して全UIを拡大

### 「つかいかた」モーダル
1. ホーム TopBar の「つかいかた」ボタン（`<span>`→`<button>`）をクリック → `HowToModal` を表示
2. 以下の手順を平易な日本語で表示する（専門用語を使わない）

```
① ルームを作り、メンバーを さそう
② メンバーが ひとの絵を タップして からだの 都合を こたえる
③ みんなに あわせた 3つの 予定が 出るので えらぶ
④ 旅の 当日は 休憩や 間隔の お知らせが 届く
```

3. 閉じるボタンまたは背景クリックで閉じる

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `localStorage` に不正な値が入っている | デフォルト扱い | 「標準」で表示し、値も「標準」に読替 |
| `localStorage` が使えない環境 | 無視して続行 | モーダルは動かすが、リロードで設定は消える（エラー表示しない） |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | — |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | — |
| 3 | `PUT /constraint` はエコーバックしない | しない | — |
| 4 | 通知に個人名を含めない | しない | つかいかた説明文に個人名・回答対応は出さない |

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件を満たす
- [ ] `testspec-F-501.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る（本タスクに外部通信は無し）

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| タスクID | F-501（段5 仕上げ） | ヘッダーのUIポリッシュで段3までのコアには属さないため |
| 対象 | ホーム TopBar の2ボタンのみ | 現状そこにしか存在しない（他画面はスコープ外） |
| 文字サイズ方式 | モーダル3択 + localStorage 保存 + `<html>` class で `zoom` 拡大 | 全画面が固定pxで組まれているため rem化は過大工事。zoom が最も軽く全画面一律反映できる |
| 段階 | 標準(1.0) / 大(1.15) / 特大(1.3) | 最小15px 原則を維持しつつ読みやすさを段階的に上げる |
| 保存キー | `font-scale`（値 standard / large / xl） | 簡潔で一意 |
| つかいかた内容 | デモ動線の簡単な案内（平易な日本語） | モーダルは既存 BottomSheet で統一 |
| hydration | 文字サイズ反映はクライアント `useEffect` に限定 | SSR 初期 HTML と食い違わせない |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| なし | — | — |