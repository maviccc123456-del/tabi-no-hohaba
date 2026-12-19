---
task_id: F-402
title: 振り返り画面
layer: frontend
stage: 4
depends_on: [B-403]
target_files:
  - frontend/src/app/rooms/[id]/review/page.tsx
  - frontend/src/app/rooms/[id]/review/review.tsx
  - frontend/src/app/rooms/[id]/review/review.test.tsx
  - frontend/src/lib/api.ts
  - frontend/src/lib/api.test.ts
test_command: cd frontend && npm test
---

# devspec-F-402 — 振り返り画面

## 1. 目的（なぜ作るか）

旅（当日モード）の後に、シニアが**素直に**「少しきつかった」を言える場を作る。
「評価」ではなく、**次回の旅程をその人の無理のないペースに合わせるための入力**であることを
画面に明示し、他メンバーへの不満表明に見えないようにする（AGENTS.md の匿名性・「評価に見せない」）。

この1入力がルーム領域と個人プロフィールを繋ぎ、`walk_limit_min` を調整して **「旅 → 学習 → 次回」の循環を閉じる**（`POST /rooms/{id}/reviews`）。

## 2. スコープ

### やること
- ルート `/rooms/[id]/review`（振り返り画面）を新規作成。PC / SP のレスポンシブ1実装
- 大ボタン3つの選択式（`C / Choice Tile` 相当）:
  - `ちょうど よかった`（`just_right`・smile アイコン）
  - `少し きつかった`（`a_bit_hard`・frown アイコン）
  - `楽だった`（`easy`・feather アイコン）
- タイトル「きょうの 旅は いかがでしたか？」、サブ「えらぶだけで おわります。答えは ほかの人には 見えません。」
- Note「「評価」では ありません。つぎの ご提案を あわせるために つかいます。」
- **選択 → 送信ボタン**で `POST /rooms/{id}/reviews`（body `{ feeling }`）を呼ぶ
- 送信成功で**回答完了画面**（`SP / review (回答ずみ)` 相当）へ遷移:
  - 「ありがとうございました」
  - サブ「《選択した文言》で うけとりました。」
  - Result Card（`$good-tint` 地 + `$good` チェックアイコン + **feeling 別メッセージ** + 「この答えは ほかの人には 見えません。」）
  - 「ホームへ もどる」ボタン（`/` へ戻る）
- `src/lib/api.ts` にレビュー用の型（`ReviewFeeling`）と `POST /reviews` 関数を追加
- 送信中は選択肢と送信ボタンを disabled にし、二重送信を防ぐ

### やらないこと
- **`POST /rooms/{id}/reviews` のバックエンド実装（B-403、別担当）。** 本タスクはフロントから呼ぶのみ。未実装ならエラー表示にフォールバック。**このフロントは B-403 が無くても自分のテストを green にできる**
- 回答済みの永続化・再訪判定。**回答済みは コンポーネント state でのみ保持**し、ページ更新で3択に戻る
- 設問の追加（フリーテキスト等）。`api.md` の body は `{ feeling }` のみ。設問を増やすと B-403 の契約変更が必要になるため、今回は選択式のみ（人間と合意済み）
- レスポンス `message` フィールド（B が返す static 値）は表示に使わない。**feeling からクライアント側で文言を決定**する（人間と合意済み）
- 操作卓 UI / 当日画面（F-301）への画面遷移・導線の組み込み（F-301 側の担当）
- `C / Status Bar`・`C / Tab Bar`・`C / PC Header` の再現（F-202 / F-301 と同方針で省く）
- 匿名性に反する表示（誰が回答したか、個人の feeling 対応表など）

## 3. インターフェース

### 画面・コンポーネント（frontend）

| 項目 | 内容 |
|---|---|
| ルート | `/rooms/[id]/review` |
| Server / Client | `page.tsx` は Server Component の薄い器（`params.id` を読み `<Review roomId={id} />`）。`"use client"` は `review.tsx` のみ |
| 呼ぶAPI | `POST /rooms/{id}/reviews`（body `{ feeling: ReviewFeeling }`） |
| 状態 | 未回答（3択＋送信） / 回答完了 / 送信中 / エラー の出し分け（下表） |
| props | `Review({ roomId: string })` |

### API（呼ぶ側の契約のみ）

`docs/api.md` 6-3 が唯一の正。

| 呼び出し | 内容 |
|---|---|
| `POST /rooms/{id}/reviews` | body `{ "feeling": "just_right" \| "a_bit_hard" \| "easy" }`。成功 200 `{ accepted, message, profile_updated }` |

> 依存 **B-403 は未実装**。本タスクは api.md の契約に沿って型・UI・テストを書き、実際の返却は B-403 の完了後に結線する（Vitest は mock で動かす）。

### デザイン参照（必読）

原本は **`docs/design/ui-design-v2.pen`**。対応フレームは `SP / review`・`SP / review (回答ずみ)`・`PC / review`。
`ui-design.pen`（旧）には振り返りフレームが無いため使用しない。F-301 と同方針。

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | `PC / review` |
| 対応フレーム（SP） | `SP / review` / `SP / review (回答ずみ)` |
| 実装する範囲 | **両方**（SP 390px 基準に組み、`md` 以上で PC の中央パネルへ。F-301 / F-204 と同方針）|
| 使う共通コンポーネント | 選択肢 `C / Choice Tile`（`e7V2G7`）→ 既存 `src/components/question/choice-tile.tsx` を**アイコン＋縦積みのレビュー専用で使う or レビュー専用の `<ReviewChoice>` を新規実装**（フォント 23 ・アイコン $primary ・枠線 3px `$line` / 選択時 `$primary` 枠）<br>送信・ホームボタン → 既存 `src/components/ui/big-button.tsx`（`BigButton variant="primary"`）<br>チェックアイコン → `lucide-react` の `CircleCheckBig` |
| 使うトークン | `$ground`(#F4F1E9)→`bg-ground` / `$surface`(#FFFFFF)→`bg-surface` / `$line`(#E4DDCB)→`border-line` / `$ink`(#211D17)→`text-ink` / `$ink-soft`(#5E574A)→`text-ink-soft` / `$primary`(#16425B)→`text-primary`+`border-primary` / `$primary-tint`(#E2EBF0)→`bg-primary-tint` / `$good`(#2E7D5B)→`text-good` / `$good-tint`(#E3F0E9)→`bg-good-tint` / `$r-lg`(20)→`rounded-[20px]`・`rounded-[28px]` / `font-head` `font-body` は既存 `@theme` で定義済み |
| デザインに無い状態 | **送信ボタン**: 選択前は disabled・選択後に有効化（デザインには無いため `BigButton primary` を画面下部に置く）<br>**loading**: 送信中は選択肢とボタンを disabled にし、ボタンラベルを「送っています…」に変更<br>**error**: 送信失敗時は既存 `src/components/ui/error-notice.tsx`（`ErrorNotice`・`role="alert"`）に「おくり方を みなおして もう一度 おためしください。」を表示。カードはいったん閉じない（選択状態を保持）<br>**空**: 該当なし（対象は単一ルームのレビュー） |
| デザインと AGENTS.md が食い違う点 | 回答ずみ Result Card のメッセージを feeling 別に文言を変える（デザインは固定「つぎは もう少し 短めに ご提案します。」のみ）。**feeling ごとの文言は §4 の表を正とする**（人間と合意済み）。「評価」という語を一切出さない |

### 回答ずみ／文言の決定

**送信成功後の文言は、コンポーネントがローカルに保持した `feeling` からクライアント側で決定する。**
`POST /reviews` レスポンスの `message` フィールド（api.md では「次回はもう少し短めにご提案します」の固定値）は**表示に使わない**。

| feeling | 選択肢ラベル | アイコン | サブ「〜で うけとりました。」 | Result Card メッセージ |
|---|---|---|---|---|
| `just_right` | ちょうど よかった | `Smile` | ちょうど よかった で | つぎも この ぺースで ご提案します。 |
| `a_bit_hard` | 少し きつかった | `Frown` | 少し きつかった で | つぎは もう少し 短めに ご提案します。 |
| `easy` | 楽だった | `Feather` | 楽だった で | つぎは もう少し 長めに ご提案します。 |

> Result Card のサブ固定文「この答えは ほかの人には 見えません。」は全 feeling 共通。

## 4. データモデル / 型

```ts
// frontend/src/lib/api.ts に追加
// docs/api.md 6-3 準拠。body は feeling のみ（設問追加はしない）。
export type ReviewFeeling = "just_right" | "a_bit_hard" | "easy";

export type ReviewResult = {
  accepted: boolean;
  message: string;         // api.md では固定「次回はもう少し短めにご提案します」。画面では使わない（feeling から文言決定）
  profile_updated: boolean;
};

/** POST /rooms/{id}/reviews。二重送信防止のため Idempotency-Key を付ける。 */
export function submitReview(
  roomId: string,
  feeling: ReviewFeeling,
): Promise<ReviewResult> {
  return apiFetch<ReviewResult>(`/rooms/${roomId}/reviews`, {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ feeling }),
  });
}
```

## 5. 処理の流れ

1. `/rooms/[id]/review` へアクセス。`page.tsx`（Server）が `params.id` を読み `<Review roomId={id} />` を描画
2. `Review`（Client）は `useState` で `selection: ReviewFeeling | null` / `submitted: boolean` / `submitting: boolean` / `error: string | null` を保持
3. 未提出画面を表示:
   - App Bar: 戻る（`router.back()`）+ タイトル「旅の ふりかえり」
   - H1「きょうの 旅は いかがでしたか？」+ サブ
   - 選択肢3つ（`C / Choice Tile`）。どれかを押すと `selection` を更新（この時点では**送信しない**）
   - Note「「評価」では ありません。…」
   - 「おくる」`BigButton primary`。`selection === null` の間は disabled
4. 「おくる」押下 → `submitReview(roomId, selection)` を呼ぶ。送信中は `submitting=true` で選択肢・ボタンを disabled
5. 成功 → `submitted=true` にし、回答完了画面を表示（`SP / review (回答ずみ)` 準拠・feeling 別文言）
6. 失敗 → `error` をセットし `ErrorNotice` を表示。選択状態は保持し、送信可能のまま
7. 「ホームへ もどる」押下 → `router.push("/")`

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| `POST /reviews` が 4xx/5xx（B 未実装を含む） | `ApiError` | 「おくることが できませんでした。もう一度 おためしください。」（`ErrorNotice`・選択状態保持） |
| `POST /reviews` が通信断 | `TypeError` | 「つながりませんでした。電波の良い場所でお試しください。」 |
| 認証なし | `ApiError(401)` | 上記 4xx と同じ文言で表示 |

> `AGENTS.md` §8 の通り「認証エラー」「500」など専門用語は画面に出さない。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | 制約 API を呼ばない。レビューは本人の feeling のみ |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | メンバー情報を扱わない |
| 3 | `PUT /constraint` はエコーバックしない | しない | constraint API を呼ばない |
| 4 | 通知に個人名を含めない | **する** | 回答完了画面・入力画面に、回答者名・「誰が何と答えたか」を一切出さない。「この答えは ほかの人には 見えません。」で匿名性を明示 |

> tasks.md F-402 注意「「評価」に見せない。他メンバーへの不満表明に見えると正直に答えてもらえない」を、Note「「評価」では ありません。」＋サブ「答えは ほかの人には 見えません。」で満たす。

## 8. 完了条件

- [ ] `docs/tasks.md` F-402 の完了条件「大ボタン3つ（ちょうどよかった/少しきつかった/楽だった）」「回答後『次回はもう少し短めにご提案します』と出る」を満たす
- [ ] 送信成功後に回答完了画面（feeling 別メッセージ + ホームへ戻る）が表示される
- [ ] `testspec-F-402.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない（§7）
- [ ] エラー時に日本語の平易なメッセージが返る
- [ ] `cd frontend && npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` がすべて通る
- [ ] スマホ幅（390px）で横スクロールが出ない

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| ルート | `/rooms/[id]/review` を新規作成（phase ガードなし） | F-301（`/live`）と並ぶ専用画面。B-403 が phase 制御しないためガードしない（人間と合意済み） |
| デザイン原本 | `docs/design/ui-design-v2.pen` の `SP / review` `SP / review (回答ずみ)` `PC / review` を正とする | 振り返りフレームは v2 にのみ存在 |
| 質問内容 | 選択式のみ（feeling）。追加設問なし | `api.md` の body が `{ feeling }` のみ。設問追加は B-403 の契約変更が必要（人間と合意済み） |
| 送信 UX | **選択 → 送信ボタン**（taps that submit-on-tap はとらない） | 人間と合意済み。「おくる」ボタンはデザインに無いため `BigButton primary` を追加 |
| メッセージ決定 | **クライアント側で feeling から文言を決定**。B の `message` フィールドは使わない | api.md の `message` は固定「次回はもう少し短め…」で easy/just_right が無いため。文言表は devspec §3 を正とする（人間と合意済み） |
| 回答済み保持 | コンポーネント state のみ（更新で3択に戻る） | api.md に「回答済みか」の GET が無い。デモでは問題なし（人間と合意済み） |
| 二重送信 | 送信中 disabled + `Idempotency-Key` | frontend/AGENTS.md §8 |
| 設問追加の判断 | API を変えたくないため今回は選択式のみに留める | 人間と合意済み |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `POST /rooms/{id}/reviews` の実レスポンス確認（`profile_updated` の実在・phase 制約） | backend（B-403） | F-402 /impl 後の実結線。Vitest は api.md 契約の mock で先行 |
| 振り返り画面への導線（どこから /review に遷移するか） | F-301 / 操作卓側 | 段4 F-301 整備時 |