---
task_id: F-103-fix
title: ルーム作成画面の日付選択（自前カレンダー化）
layer: frontend
stage: 1
depends_on: [F-103]
target_files:
  - frontend/src/components/room/room-create-modal.tsx
  - frontend/src/components/room/room-create-modal.test.tsx
  - frontend/src/app/globals.css
  - frontend/package.json
  - frontend/src/components/room/date-field.tsx
  - frontend/src/components/room/date-field.test.tsx
test_command: cd frontend && npm test
---

# devspec-F-103-fix — ルーム作成画面の日付選択（自前カレンダー化）

## 1. 目的（なぜ作るか）

ルーム作成の「② だいたいの 日にち」に使っていたネイティブの `<input type="date">` は、実機で開くカレンダーが **ブラウザ/OS 生成** のため文字サイズを CSS で変更できず、タップ領域も小さく、シニア層（65〜75歳）の「読める・押せる」を満たせない。本タスクはこれを **`react-day-picker` による自前カレンダー** に置き換え、アプリ内で一貫した見た目（`DESIGN.md` トークン）の読みやすい日付選択にする。ユーザーが端末カレンダーの見知らぬUIを学ぶのではなく、既存ルーム作成画面の見た目に揃えて選べるようにする。

> **方針（人間の指示）**: `docs/design/ui-design.pen` は**無視してよい**。**現状のフロント実装を原則として正とし、datepicker（`<input type="date">`）の部分だけを `react-day-picker` にすり替える。** 他項目（①旅の名前・③人数）やモーダルのレイアウト・トークンは現状のまま変えない。

## 2. スコープ

### やること
- `react-day-picker@10.0.1` を導入する（依存追加。理由は §9 に記録）
- ②の日付欄を「トリガーボタン（日付表示）+ タップで広がるカレンダー」に置き換える
- カレンダーのセル・文字・タップ領域を既存フロントのトークン（`DESIGN.md` 準拠・18px下限・56pxタップ）に合わせて組む
- 選択した日付を `YYYY-MM-DD` 文字列に変換し、既存の `createRoom({ date })` 契約を保ったまま渡す
- ネイティブ `<input type="date">` 用の死に CSS `.date-field` を `globals.css` から削除する
- 既存テスト（`room-create-modal.test.tsx`）を通る状態に保ち、カレンダー専用テストを追加する

### やらないこと
- `docs/design/ui-design.pen` の定義（3択チップ等）に合わせる変更（**無視してよい。現状フロントを正とする**）
- 「まだ決めていない」の選択肢（APIが `date` を必須で求めるため）
- カレンダーライブラリ以外の依存追加（`date-fns` などは不要。日付フォーマットは文字列処理で足りる）
- ルーム作成の他2項目（①旅の名前・③人数）の変更
- `createRoom` / `POST /rooms` のAPI契約の変更
- サーバー側の変更

## 3. インターフェース

### 画面・コンポーネント（frontend）

| 項目 | 内容 |
|---|---|
| ルート | ルーム作成は既存のモーダル（`RoomCreateModal`）内。日付欄のみ変更 |
| Server / Client | クライアント。`RoomCreateModal` に `"use client"`（既に付与済み）。カレンダーは葉コンポーネントとしてクライアント化 |
| 呼ぶAPI | 変更なし。`createRoom({ date: "YYYY-MM-DD", ... })` |
| 状態 | loading / error / 空データ: カレンダー自体に通信は無い。日付未選択のとき送信ボタンは無効（既存の `canSubmit` を踏襲） |
| props | 変更なし。`{ open, onClose, onCreated }` を引き回す |

### 新規コンポーネント `DateField`

`frontend/src/components/room/date-field.tsx`（`"use client"`）に切り出す。

```tsx
type DateFieldProps = {
  label: string;                       // "② だいたいの 日にち"
  value: string;                       // "YYYY-MM-DD"（空文字は未選択）
  onChange: (value: string) => void;   // 選択した日付を "YYYY-MM-DD" で返す
};
```

- トリガー: `value` が空 → 「日にちをえらぶ」のプレースホルダー文言。値あり → 選んだ日付を日本語表示（例「11月18日」）
- タップで `react-day-picker` のカレンダーを下方向に展開（ポップオーバー）
- 日付を1つ選ぶと `onChange("YYYY-MM-DD")` が呼ばれ、カレンダーが閉じる
- `aria-expanded` / `role="button"` で開閉状態と選択肢をスクリーンリーダーに伝える

**閉じる導線（Minor #5 対応・開閉の仕様を具体化）** — カレンダーは三者で必ず閉じる。
1. **日付を1つ選択したとき**（選択確定で閉じる）
2. **背景のスキーム（オーバーレイ）をタップしたとき**
3. **Esc キー**（キーボード操作、フォーカストラップからの脱出）

開いている間の `aria-expanded=true` は `role="dialog"`（`aria-modal` 併用）で開閉が価値を持つ旨を明示する。開閉状態は `DateField` 内部の state（`boolean`）で持ち、トリガーの `aria-expanded` に反映する。

### デザイン参照（frontend・必須）

原本は `docs/design/ui-design.pen` だが、**人間の指示で現状のフロント実装（`room-create-modal.tsx`・`DESIGN.md`）を正とする。** 本タスクは datepicker 部分のすり替えのみ。

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | **参照しない**（ui-design.pen は無視。人間の指示） |
| 対応フレーム（SP） | **参照しない**（同） |
| 実装する範囲 | 両方（同一コンポーネントで出し分け） |
| 使う共通コンポーネント | 既存のラベル・フィールド色を踏襲。トリガーは `room-create-modal.tsx` の日付欄と同義の見た目（`min-h-14 w-full rounded-[14px] border-[3px] border-frame bg-surface-2 px-4 py-3 text-[23px] text-ink` 相当） |
| 使うトークン | `$primary`(#173f6e)・`$primary-soft`(#e3ecf7)・`$accent`(#8e3413)・`$surface`(#f5f3ef)・`$surface-2`(#faf7f0)・`$canvas`(#ffffff)・`$ink`(#1b1a18)・`$ink-soft`(#5e574a)・`$disabled-ink`(#8f8a82)・`$hairline-strong`(#8f8a82)・`$focus-ring`(#1b1a18)・`$r-md`(12)・`$r-lg`(16)・`$r-xl`(24)。Tailwind クラスは既存の `cn` ユーティリティで |
| デザインに無い状態 | 選択中（selected）・今日（today）・過去日（disabled）・開閉（`aria-expanded`）は既存コードに無いため本 devspec で定義（下記） |
| デザインと AGENTS.md が食い違う点 | なし（現状フロントを正として datepicker 部分のみ変更） |

#### カレンダーの見た目（本 devspec が正・既存フロント・`DESIGN.md` トークンに揃える）

`./style.css` を import せず、`classNames` と CSS 変数で上書きする（react-day-picker の素のスタイルに頼らない）。

> **実装時の注意（Minor #4 対応）**: `react-day-picker` **v10 は v9 までとスタイル API が大きく異なる**（`classNames` のキー構成、`DayButton` 化、デフォルト CSS の読み込み規約、CSS 変数名）。本 devspec は方針（`style.css` を import せず自前スタイル）だけを定め、**具体的な `classNames` キー・CSS 変数名・コンポーネント組立は `/impl` 時に実物の v10 の型定義を確認して決め、`impl-log-F-103-fix.md` に記録する**。v9 以前の記事・サンプルの props を鵜呑みにしない。

| 要素 | 仕様 |
|---|---|
| カレンダー枠 | 背景 `$canvas`、角丸 `$r-xl`、枠線 `2px solid $hairline-strong` |
| 月見出し（年・月） | 文字 `text-18px` 以上・`font-bold`・`$ink`。month 切替ボタンは `size-11`（44px）以上・アイコン＋ラベル |
| 曜日ヘッダー | 文字 `text-18px`・`font-bold`・`$ink-soft` |
| 日付セル | **`size-14`（56px）以上**、角丸 `$r-lg`、文字 `text-18px`・`$ink` |
| 選択日 | 背景 `$primary`・文字 `$on-primary`（白）・角丸 `$r-lg` |
| 今日 | `$primary` の枠線 `2px` で示す（色だけでなく線で伝える） |
| 過去日・禁用 | 文字 `$disabled-ink`、`disabled` 属性（スクリーンリーダーにも通知） |
| フォーカスリング | `3px solid $focus-ring` + `2px offset` |
| 隣接ターゲット間隔 | `16px` 以上（`gap` 指定） |
| タップ領域 | セル・ボタンすべて `56px` 以上 |

### 補足・未定義状態の見せ方

カレンダーの状態（選択・今日・禁用・開閉）は現状のフロントに絵が無いため、本 devspec で確定する。

- **loading / error / 空**: カレンダーはオフラインで完結するため通信状態・エラー・空データの概念は無い。日付未選択のみが対象で、そのとき「この内容でつくる」を無効にする（既存 `canSubmit`）。
- **デフォルト**: 初回は未選択。`min={当日}`（既存 `todayDate()`）で過去日を禁じ、`defaultMonth={当月}` で開く。

## 4. データモデル / 型

バックエンドのデータモデルは変更しない。フロントの型は下記。

```ts
// 日付の規約（不変）
// - 状態は "YYYY-MM-DD" 文字列で持つ。
// - POST /rooms の date は "YYYY-MM-DD"（当日以降）。docs/api.md §4-1 と一致させる。
// - 表示は "YYYY-MM-DD" を日本語に整形する（既存 formatRoomDate / formatDate に合わせる）。

// DateField の props（§3）
type DateFieldProps = {
  label: string;
  value: string;                       // "YYYY-MM-DD"
  onChange: (date: string) => void;    // 選択日を "YYYY-MM-DD" で返す
};
```

## 5. 処理の流れ

1. `RoomCreateModal` が `DateField` を表示（label=`"② だいたいの 日にち"`、value=`date`、onChange=`setDate`）。
2. ユーザーがトリガーボタンをタップ → `react-day-picker` のカレンダーが下方向に開き、`defaultMonth` に選択日（無ければ当月）を表示、`min` で過去日を無効化。
3. 日付を1つ選択 → `DateField` が選択日を `"YYYY-MM-DD"` に整形し `onChange` を呼ぶ。カレンダーを閉じ、トリガーに日本語日付を表示。
4. トリガーへの再フォーカスでカレンダーを開き直し、選択日を変更できる。
5. 既存の先の流れは変更なし: `canSubmit = !submitting && date.length > 0` で送信判定 → `createRoom({ date, ... })`。

### hydration 対策（必須・frontend/AGENTS.md §3）

`DateField` は **`"use client"`** の葉コンポーネントだが、`min`（当日）と `defaultMonth`（当月）は **`new Date()` から算出するとサーバーレンダーとクライアントで出力が食い違う**（hydration error）。SSR と一致させるため以下を守る。

- `min` / `defaultMonth` / 日本語日付表示は **マウント後に `useState` + `useEffect`（または同値の state 初期化）で確定** する。
- サーバーレンダー（初回）ではカレンダー未確定の状態で描画し、`mounted===false` の間は日付セルの算出に進まない（カレンダーは「開いたとき」に初めてレンダーされる性質なので、開く動作がユーザーのタップ後に起こる＝既にマウント後であることを UX の前提としてよい）。
- トリガーに現す日付は、選択済みなら値文字列 `value` から整形する（`new Date()` に依存しない）。
- マウント後の確定値で `todayDate()` / `toLocaleDateString` を使う。SSR 中に `Date.now()` / `new Date()` をレンダー内で呼ばない。

## 6. 異常系の扱い

| 状況 | 対応 | 画面表示（日本語・平易に） |
|---|---|---|
| 日付が未選択 | 送信ボタン `disabled`（既存） | —（「この内容でつくる」が押せない） |
| 過去日を選ぼうとする | `react-day-picker` の `disabled`（`min` 制約） | 選べない（disabled 属性でスクリーンリーダーにも通知） |
| 送出しエラー | 既存の `ErrorNotice`（変更なし） | 「作成できませんでした」等、既存文言のまま |
| カレンダーUIのフォーカストラップ | `aria-expanded` と「外の背景タップか X で閉じる」 | 閉じる導線を必ず用意 |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | 日付選択は個人を特定しない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | ルーム作成の日付欄の話のみ |
| 3 | `PUT /constraint` はエコーバックしない | しない | — |
| 4 | 通知に個人名を含めない | しない | — |

日付選択はあくまで行程の入力であり、制約・歩数・個人対応を一切扱わない。匿名性への影響なし。

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件（作成後、招待URLが表示される）を満たす
- [ ] 日付選択が自前カレンダー（`react-day-picker`）になり、`DESIGN.md` の18px下限・56pxタップ・コントラスト7:1を満たす
- [ ] ネイティブ `<input type="date">` と `.date-field` CSS が取り除かれている
- [ ] 選択日が必ず `"YYYY-MM-DD"`（当日以降）として `createRoom` に渡る
- [ ] `testspec-F-103-fix.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] `npm run lint && npm run typecheck && npm run build` が通る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| カレンダーライブラリ | **`react-day-picker@10.0.1`** | worklog に既存候補として記載あり。peer が `react >=16.8` のみ（React 19 対応）。`tailwind-datepicker-react` は Tailwind v4 非対応で不可。素のカレンダーロジック＋自分で `classNames`/CSS変数で組めるため、既存フロントのトークン（`DESIGN.md`）を反映できる。`date-fns` 等は不要（日付フォーマットは文字列処理で足りる） |
| 開き方 | トリガーボタンをタップ → 下方向に広がるポップオーバー | 人間の回答。一般的で予測しやすい。ボトムシート内を長くしない |
| 正とするソース | **現状のフロント実装（`room-create-modal.tsx`・`DESIGN.md`）** | **人間の指示で `docs/design/ui-design.pen` は無視**。datepicker 部分だけを `react-day-picker` にすり替える |
| 依存の追加 | `react-day-picker` のみ追加 | AGENTS.md「勝手に依存追加しない」。理由を本 worklog に記録済み |
| 「まだ決めていない」 | **実装しない** | API が `date` を必須で要求（docs/api.md §4-1）。カレンダーは実日付を選ぶUI。実装すると必須日付との整合が取れない |
| hydration 対策 | `min` / `defaultMonth` は **マウント後に `useState` + `useEffect` で確定**。SSR 中は `new Date()` をレンダーに呼ばない | frontend/AGENTS.md §3。§5 に追記 |
| 閉じる導線（Minor #5） | 日付選択時・背景タップ・Esc の3経路。開閉は `role="dialog"` + `aria-expanded` / `aria-modal` | §3 に追記 |
| react-day-picker v10 の組立 | 方針のみ定め、具体的 `classNames` キー・CSS変数・`DayButton` は `/impl` で v10 の実物を確認して決め **impl-log に記録** | v9 以前の API と異なるため（Minor #4） |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| react-day-picker v10 の具体的 `classNames` / CSS変数名 / `DayButton` 組立 | `/impl F-103-fix`（実物の型で確認） | 実装時。impl-log に記録 |
| なし（`ui-design.pen` は無視・現状フロントを正として datepicker 部分のみ変更） | — | — |