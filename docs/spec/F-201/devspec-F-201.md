---
task_id: F-201
title: 制約回答画面
layer: frontend
stage: 2
depends_on: [F-003, B-201, B-103]
target_files:
  - frontend/src/app/rooms/[id]/constraint/page.tsx
  - frontend/src/app/rooms/[id]/constraint/constraint-form.tsx
  - frontend/src/app/rooms/[id]/constraint/constraint-form.test.tsx
  - frontend/src/components/question/choice-tile.tsx
  - frontend/src/components/question/body-figure.tsx
  - frontend/src/components/question/body-figure.test.tsx
  - frontend/src/lib/api.ts
test_command: cd frontend && npm test
---

# devspec-F-201 — 制約回答画面

## 1. 目的（なぜ作るか）

シニア層が旅行を諦めるのは「階段はきつい」「トイレが近い」を**言い出せない**から。本画面は、身体の制約を
**匿名で**収集し、誰が何を答えたかを一切出さずに、集団の旅程づくりにつなげる入口である。
「言わせなくても、図を押すだけで伝わる」体験を、人体図タップと大ボタン選択で実現するのが本タスクの狙い。

## 2. スコープ

### やること
- ルート `/rooms/[id]/constraint`（制約回答画面）の新規作成。PC / SP のレスポンシブ1実装
- 人体図タップ（**本タスク内で実装**。F-003 を兼ねる）。部位5種（目・かた・こし・ひざ・あし）
- 「えらんだところ」カード: 選択部位の一覧（×削除 ＋ すこし/ときどき/ずっと の強度選択）
- 大ボタン選択式質問（ChoiceTile）: 歩行時間 / 階段 / トイレ頻度 / 聴力 / 休憩間隔
- ログイン済み（`has_profile`）かつ未回答なら「前回と同じで回答する」主ボタンを最上部に表示
- `PUT /rooms/{id}/members/me/constraint` による送信
- 送信後／既回答済みは「完了表示」（api message＋「ホームへもどる」）へ置換
- 送信内容は**エコーバックしない**。完了表示にはユーザー回答を出さない

### やらないこと
- ヘルパー・F-003 以外のデザインフレーム（`PC / home` 等）の実装
- ルーム作成・招待受け取り（F-103 / F-104 の担当）
- 回答待ち画面 `/rooms/[id]/waiting`（F-202 の担当。本タスクの完了表示は「ホームへもどる」）
- `C / Status Bar` の実装（端末ステータスバー模造品・Webで再現しない）
- スワイプ等のジェスチャー操作（タップのみ）— F-002 規定
- **2ページ目（トイレ・聴力・休憩間隔を別画面に分ける）は作らない。** 1画面に集約する（後述の決定）

## 3. インターフェース

### 画面・コンポーネント（frontend）

| 項目 | 内容 |
|---|---|
| ルート | `/rooms/[id]/constraint` |
| Server / Client | `page.tsx` は Server Component の器（`params.id` を読んで props に渡す）。`"use client"` は `constraint-form.tsx` 配下のリーフのみ |
| 呼ぶAPI | `GET /auth/session`（SWR / key = `SESSION_KEY`）<br>`GET /rooms/{id}`（`my_answered` / `phase` の取得）<br>`PUT /rooms/{id}/members/me/constraint`（送信） |
| 状態 | loading（なし・フォーム即描画）/ error / 完了 を出し分け（下表） |
| props | `ConstraintForm{ roomId: string }`。`ChoiceTile` は `{ value, label, icon?, selected, onSelect }`。`BodyFigure` は `{ selected: BodyPart[], onToggle(part): void }` |

### API（呼ぶ側の契約のみ）

`docs/api.md` 4-6 / 1-2 / 4-2 が唯一の正。session はクッキー方式のため全リクエスト `credentials: "include"`（`apiFetch` で一元済み）。

| 呼び出し | 内容 |
|---|---|
| `GET /auth/session` | `{ authenticated, user_id, display_name, has_profile }`。`has_profile=true` で「前回と同じ」導線を出す |
| `GET /rooms/{id}` | `{ room_id, ..., answered_count, my_answered, phase }`。`my_answered=true` なら完了表示 |
| `PUT /rooms/{id}/members/me/constraint` | 送信。RESULT: `{ accepted, answered_count, message }`。**message「回答をお預かりしました。内容は誰にも表示されません。」を完了表示として出す** |

**送信ボディ**（現行 api.md 4-6 準拠。強度は保留・後述）:

```json
{
  "source": "tap",
  "tapped_parts": ["knee"],
  "answers": {
    "walk_limit_min": 30,
    "stairs_ok": true,
    "toilet_frequent": false,
    "hearing_support": false,
    "break_every_min": 90
  },
  "save_to_profile": true
}
```

`use_my_profile: true` 時のボディ: `{ "use_my_profile": true }`（answers / tapped_parts を送らない）。

### デザイン参照（必読）

原本は `docs/design/ui-design.pen`。**対応フレームは `PC / question` と `SP / question`。**

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `PC / question` |
| 対応フレーム（SP） | `SP / question` |
| 実装する範囲 | **両方**（SP 390px を基準に組み、`md` 以上で PC の2カラム［左:人体図 / 右:回答カラム］へ） |
| 使う共通コンポーネント | `C / Button Primary`（`wys5y`）→ `src/components/ui/big-button.tsx`<br>`C / Button Secondary`（`ji3a4`）→ 同上<br>`C / Choice Tile`（`e7V2G7`）→ `src/components/question/choice-tile.tsx`（新規）<br>`ErrorNotice` → `src/components/ui/error-notice.tsx` |
| 使うトークン | `$ground`(#F4F1E9) / `$surface`(#FFFFFF) / `$line`(#E4DDCB) / `$frame`(#D8CFBC) / `$ink`(#211D17) / `$ink-soft`(#5E574A) / `$primary`(#16425B) / `$on-primary`(#FFFFFF) / `$primary-tint` / `$accent`(#D9532E) / `$on-accent` / `$accent-tint` / `$r-md`(14) / `$r-lg`(20) / `$font-head`(Zen Maru Gothic) / `$font-body`(Zen Kaku Gothic New) |
| デザインに無い状態 | **loading**: フォームを即描画して待たせない（セッション/ルーム取得はフォームの非表示要素とし、取得中はそれらを使った導線だけ非表示）。全体スピナーは置かない<br>**error（送信失敗）**: 送信ボタン直上に `$high-tint` 帯・`$high` 文字・`role="alert"` の `ErrorNotice`。ボタンは再度押せる<br>**完了**: フォームを `message` 表示＋チェックアイコン＋「ホームへもどる」主ボタンに置換。ユーザー回答は出さない |

### デザインと api.md / AGENTS.md が食い違う点（合意済み・保存）

| 食い違い | 判断 | 根拠 |
|---|---|---|
| フレームが「1 / 2 ページ」だが2ページ目が無い | **1画面に集約**し「1/2ページ」表示は外す。トイレ・聴力・休憩間隔も同じ画面の ChoiceTile で収集 | 人間の判断。デザインに2ページ目が存在しないため |
| 部位がデザインでは6種（目・かた・**おなか**・こし・ひざ・あし）だが `BodyPart` 列挙に `stomach` が無い | **おなか含む6種→画面は5種**（目・かた・こし・ひざ・あし）に縮退。`lower_back`=こし等にマップ | `BodyPart`（api.md）が唯一の正。おなかは backend バリデーションに落ちるため出さない |
| 「えらんだところ」の強度選択（すこし/ときどき/ずっと）を送るフィールドが無い | **UIはデザイン通り保持**。現行 api.md 契約では `tapped_parts` の入り（部位集合）だけを送る。強度送信は api.md 変更の**保留**として記録 | api.md が唯一の正。変更は要合意（§9 保留参照） |
| 「前回と同じで回答する」・完了表示がデザインに無い | `has_profile && !my_answered` のとき最上部に主ボタン。完了時は message 表示へ置換 | tasks.md / api.md 1-2, 4-6 の要件 |

## 4. データモデル / 型

```ts
// frontend/src/lib/api.ts に追加
export type BodyPart =
  | "eye" | "shoulder" | "lower_back" | "knee" | "foot"; // 画面で出す5種のみ
  // api.md 列挙（knee/lower_back/hip/foot/shoulder/eye/ear/heart）のうち画面対象外(おなか/耳/心臓/hip)は使わない

export type ConstraintAnswers = {
  walk_limit_min: number;      // 5〜120
  stairs_ok: boolean;
  toilet_frequent: boolean;
  hearing_support: boolean;
  break_every_min: number;     // 30〜180
};

export type ConstraintResult = {
  accepted: boolean;
  answered_count: number;
  message: string;
};

export type RoomDetail = {
  room_id: string;
  answered_count: number;
  my_answered: boolean;
  phase: RoomPhase;
  // members[] を含めない（匿名性・原則2）
};

export function putConstraint(
  roomId: string,
  body: { use_my_profile: true } | {
    source: "tap";
    tapped_parts: BodyPart[];
    answers: ConstraintAnswers;
    save_to_profile: boolean;
  },
): Promise<ConstraintResult>;
```

**部位ラベル**（設計ラベルと列挙の対応）：

| 画面ラベル | `BodyPart` |
|---|---|
| 目 | `eye` |
| かた | `shoulder` |
| こし | `lower_back` |
| ひざ | `knee` |
| あし | `foot` |

**歩行時間→`walk_limit_min`**：

| 画面ラベル | 値 |
|---|---|
| 10分ぐらい | 10 |
| 30分ぐらい | 30 |
| 1時間以上 | 60 |

**休憩間隔→`break_every_min`**（デザインに無いため、範囲30〜180内で決める）：
30分ごと＝30 / 60分ごと＝60 / 90分ごと＝90 / その都度＝180

## 5. 処理の流れ

1. `/rooms/[id]/constraint` へアクセス。`page.tsx`（Server）が `params.id` を読み `<ConstraintForm roomId={id} />` を描画
2. `ConstraintForm`（Client）は初回に `GET /auth/session`（`SESSION_KEY`）と `GET /rooms/{id}`（SWR）を取得
3. `GET /rooms/{id}` の `my_answered === true` → **完了表示**を描画し、フォームを出さない（戻ってきても再表示しない）
4. 未回答ならフォームを描画:
   - `has_profile === true` なら最上部に「前回と同じで回答する」**主ボタン**
   - 人体図（5部位タップ・トグル選択）
   - 「えらんだところ」カード（選択部位 ×削除＋ 強度セグメント／保存は保留）
   - ChoiceTile: 歩行時間 / 階段 / トイレ / 聴力 / 休憩間隔
   - 送信（つぎへ）/ とばす（skip）/ 匿名性フッター
5. 「前回と同じで回答する」タップ → `putConstraint(roomId, { use_my_profile: true })` → 成功で完了表示。実行中は disabled
6. 「つぎへ」タップ → 選択内容を集約して `putConstraint(roomId, {...})` → 成功（`accepted`）で完了表示。実行中は disabled（二重送信防止）
   - 併せて `save_to_profile: true` を送り、**このときユーザー回答を画面上に残さず、エコーバックしない**（原則3）
7. 完了表示: 「チェックアイコン＋ `message` ＋ ホームへもどる主ボタン」。タップで `router.push("/")`
8. 失敗したら ErrorNotice を出し、フォームを残して再送信できるようにする

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `GET /auth/session` 失敗 | 未認証扱い | 「前回と同じ」導線を出さず、フォームは表示続行（エラー帯は出さない） |
| `GET /rooms/{id}` 失敗 | `ApiError` | `my_answered` が不明のためフォームを描画（未回答扱い）。エラー帯は出さない |
| `PUT /constraint` が 4xx / 5xx | `ApiError` | ErrorNotice（`role="alert"`）「回答を送れませんでした。もう一度お試しください。」ボタンは再度押せる |
| `PUT /constraint` が通信断 | `TypeError` | ErrorNotice「つながりませんでした。電波の良い場所でお試しください。」 |
| 送信中に同じボタンを再度押す | — | ボタンが `disabled` のため何も起きない（リクエスト1回） |

> 専門用語（認証エラー / 500 等）を画面に出さない。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | 該当する | 本画面は送信のみで、送信後に本人の制約を取得・表示しない。完了表示に回答内容を出さない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | 該当しない | 取得する `RoomDetail` 型に `members[]` を持たない。他人の回答状況は `answered_count`（件数）のみ |
| 3 | `PUT /constraint` はエコーバックしない | **該当する** | 送信レスポンスから回答内容を再表示しない。「えらんだところ」は送信中にだけ見え、完了表示には含めない |
| 4 | 通知に個人名を含めない | 該当しない | 通知を扱わない |

> tasks.md F-201 注意「回答内容を画面に残さない。戻るボタンで再表示もしない」を §5-3/§5-6 で満たす。

## 8. 完了条件

- [ ] `docs/tasks.md` F-201 の完了条件（人体図タップ＋大ボタン、ログイン済みなら「前回と同じ」1タップ、回答後「内容は誰にも表示されません」が出る）を満たす
- [ ] `testspec-F-201.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない（§7）
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] `npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` がすべて通る
- [ ] スマホ幅（390px）で横スクロールが出ない

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 2ページ構成 | **1画面に集約**。トイレ・聴力・休憩間隔も ChoiceTile で追加。「1/2ページ」表示は外す | pen に2ページ目フレームが無いため |
| 「前回と同じ」導線 | `has_profile && !my_answered` のとき**最上部に主ボタン**。`use_my_profile:true` を送信 | ログイン済みの2回目以降体験（api.md 4-6） |
| 人体図の実装元 | **F-201 内で自前実装**（F-003 を兼ねる） | F-003 に devspec が無く未実装のため |
| 回答後の表示 | 送信後・既回答とも**完了表示へ置換**（message＋ホームへもどる）。回答内容は出さない（原則3） | tasks.md / api.md 4-6 |
| 部位の数 | **5種**（目・かた・こし・ひざ・あし）。おなかは `BodyPart` に無いので出さない | `BodyPart`（api.md）を正とする |
| PC / SP | 両方（レスポンシブ1実装） | pen に両方あり |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| **「えらんだところ」の強度（すこし/ときどき/ずっと）を送る api.md フィールド追加**。追加されればこの値も送信する。**現行契約では `tapped_parts` の部加入りだけ送る**（強度はUI上は選択可能・送信せず） | backend ＋ 人間 | F-201 /impl 前、または B-201 実装時 |
| `GET /rooms/{id}` のレスポンス形（`my_answered` / `phase`）確定 | backend（B-103） | F-201 /impl 前 |
| 部位「こし」の `BodyPart` マッピングを `lower_back` としてよいか | backend（`BodyPart` 定義者） | B-201 実装時 |