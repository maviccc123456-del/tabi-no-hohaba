---
task_id: F-103-fix
test_files:
  - frontend/src/components/room/date-field.test.tsx
  - frontend/src/components/room/room-create-modal.test.tsx
test_command: cd frontend && npm test
---

# testspec-F-103-fix — テスト仕様

`/impl` の実装ループは **この表の全項目が通るまで** 回る。
Then は「機械が合否を判定できる」書き方にすること。「適切に動く」は不可。

> **前提（Major #3 対応）**: 「今日」「当月」など時刻に依存する判定は、テスト冒頭で **`vi.setSystemTime(new Date('2026-09-10T10:00:00'))`**（Vitest fake timers・`vi.useFakeTimers()`）でシステム時刻を固定する。これにより「今日 = 2026-09-10」がどの環境・いつ走っても再現できる。以降のケースはこの固定日時で解釈する。描写上の past-date（先月分・当月の 10日より前）と選択可能日（10日以降）の見分けは、react-day-picker が生成する日付セル（`role="button"`）の **`aria-label`（例「2026年9月11日」）または `data-*` / テキスト内容** で判定する。

## テスト項目（最大10件）

| No | 区分 | If（前提） | When（行う動作） | Then（期待値） |
|---|---|---|---|---|
| T-01 | 正常 | `RoomCreateModal` が開いて日付未選択 | 「② だいたいの 日にち」ラベルが存在し、トリガーボタンを押す | `react-day-picker` のカレンダーが DOM に現れ、`aria-expanded` が `true` になる。**`<input type="date">` が DOM に存在しない** |
| T-02 | 正常 | T-01 でカレンダーが開いた状態 | 未選択の日付セル（ボタン）を1つクリックする | `onChange` がその日付の `"YYYY-MM-DD"` 文字列で呼ばれ、カレンダーが閉じて `aria-expanded` が `false` になる |
| T-03 | 正常 | `RoomCreateModal` が開いていて、日付を1つ選択済み | 「この内容でつくる」を押す | `fetch` の `POST /rooms` body の `date` が、選択した日付の `"YYYY-MM-DD"` である（`through` は `YYYY-MM-DD`、当日以降） |
| T-04 | 正常 | `RoomCreateModal` が開いている | カレンダーを開いて**過去日**のセルを探す | 過去日セルに `disabled` 属性が付き、クリックしても `onChange` が呼ばれない |
| T-05 | 正常 | `RoomCreateModal` が開いて日付未選択 | 「この内容でつくる」の `disabled` 状態を確認する | ボタンが `disabled` である（既存 `canSubmit` を維持） |
| T-06 | 正常 | `RoomCreateModal` が開いて日付選択済み | トリガーを押して選択日を別の日付に再選択する | `onChange` が新しい `"YYYY-MM-DD"` で呼ばれ、画面上の値表示が新日付の日本語表記に変わる |
| T-07 | 異常 | カレンダーが開いた状態 | 背景スキーム or 「閉じる」操作をする | カレンダーが閉じて `aria-expanded` が `false` になり、選択日は保持される |
| T-08 | 境界値 | `vi.useFakeTimers()` で `vi.setSystemTime(new Date('2026-09-10T10:00:00'))` を実行し「今日を固定」済み | カレンダーを開いた時点の `defaultMonth` と各日付セルの disabled 状態を確認する | `defaultMonth` が当月（2026年9月）で、画面上の **2026-09-09 以前**（先月分と当月の9日まで）の日付セルは全て `disabled`、**2026-09-10 以降**は選択可能（非 disabled） |
| T-09 | 境界値 | 同上の固定時刻でカレンダーを開いた状態 | セル `aria-label="2026年9月9日"`（昨日）をクリックする | `onChange` が呼ばれず、`.date` は空のまま（`aria` と `disabled` が整合） |
| T-10 | 異常（回帰） | `RoomCreateModal` が開いていて、カレンダーを開いた状態 | カレンダーのダイアログがどこに描画されているかを確認する | **カレンダーが `document.body` 直下（`createPortal` 先）に属し、BottomSheet のメイン dialog の子孫ではない**（モーダルの `overflow-y-auto`・`max-h` でクリップされて隠れる差し戻し再発を防ぐ） |
| T-11 | 異常（回帰・レイアウト） | カレンダーを開いた状態 | 日付グリッド（`<table>`）と曜日見出し（`<th>`）のクラスを確認する | **グリッド `<table>` が `table-fixed` を持つ**（7列均等幅→右端土曜の見切れ防止）。**各曜日 `<th>` が `flex` を持たない**（flex を掛けると曜日が縦に積まれる） |
| T-12 | 異常（回帰・ビューポート） | 低いビューポート（`innerHeight=400`）で、トリガーが画面下寄り（`bottom=700`） | トリガーをクリックしてカレンダーを開く | **カレンダーの `top` が `CALENDAR_MARGIN(8)` にクランプされる**（下にも上にも完全収まらない場合、旧実装は `top=708` になり下端 1100px 超=ウィンドウ外に溢れた。`max-h-[100dvh]`＋`overflow-y-auto` で下端がビューポート内に収まる） |

## テスト対象外（このタスクでは確認しない）

- ①旅の名前・③人数・モーダルのレイアウト（既存実装を正とする。`room-create-modal.test.tsx` の既存ケースはそのまま通ることだけ保証）
- ②の送出しエラー表示（既存 `ErrorNotice` の変化なし）
- `react-day-picker` 内部のロジック（ライブラリが担保。DOM の `aria-*`・`disabled` 挙動だけを検証）
- PC と SP のレスポンシブ分岐（同一コンポーネントのため、SP前提で1系だけ検証）
- `docs/design/ui-design.pen` の定義（人間の指示で無視）