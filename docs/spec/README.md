# docs/spec — 設計・実装・レビューの進め方

タスク1件を **設計 → 実装 → レビュー** の3ステップで進めるための仕組み。
実装に慣れていない人でも、この順に3つのコマンドを打てば形になるようにしてある。

**3つとも opencode（DeepSeek V4 Flash）で実行する。**

```
/spec B-201     設計する   → docs/spec/B-201/devspec-B-201.md, testspec-B-201.md
      ↓
/impl B-201     実装する   → テストが全通するまで自分で回す
      ↓
/new            ★セッションを切る（重要）
      ↓
/review B-201   レビューする → docs/spec/B-201/review-B-201.md
```

`B-201` の部分は `docs/tasks.md` のタスクIDに読み替える（`B-` backend / `F-` frontend / `S-` shared）。

## 工程ごとに書いてよいファイル

| ステップ | skill の実体 | 書けるファイル |
|---|---|---|
| `/spec` 設計 | `.opencode/skills/spec/SKILL.md` | `devspec-*.md` `testspec-*.md` のみ |
| **`/impl` 実装** | `.opencode/skills/impl/SKILL.md` | `backend/app/` `backend/tests/` `frontend/src/` ＋ `impl-log-*.md` `docs/worklog/` |
| `/review` レビュー | `.opencode/skills/review/SKILL.md` | `review-*.md` のみ |

同じモデルが3工程すべてを担当するので、**工程ごとに書いてよいファイルを絞ること**が唯一の歯止めになる。
`/spec` でコードを書き始めたり、`/review` で「ついでに直す」のを見かけたら、その場で止める。

### `/review` の前に必ず `/new`

**実装したセッションのままレビューすると、自分の判断を追認するだけになる。**
`/new` で会話履歴を捨ててから `/review` を実行する。そうすることで、レビューの根拠が
「さっきこう決めたから」ではなく `git diff` と devspec / testspec の記述だけになる。

**設計 → 実装のあいだは同じセッションで構わない**（devspec を書いた文脈がそのまま活きる）。
切るのはレビューの前だけでよい。

## 準備

**APIキーの設定作業はない。** opencode の設定（`~/.config/opencode/opencode.json`）に
利用するプロバイダが登録済みであればそれで完了。リポジトリ側に鍵や接続先は一切持たせない。

```bash
cd <リポジトリのルート>
opencode
/models           # 使用するモデルを確認
```

opencode の中では **Tab キーで build モード**に切り替える（plan モードはファイルを書き換えない）。

skill と command は `.opencode/` 配下に置いてあるので、リポジトリのルートで起動すれば
`/spec` `/impl` `/review` がそのまま使える。**インストール作業は不要。**

---

## 1. `/spec <タスクID>` — 設計する

やること: 何を作るかを**人間とAIで合意して文書に落とす**。コードはまだ書かない。

```
/spec B-201
```

- AIが `docs/tasks.md` `docs/api.md` `AGENTS.md` と既存コードを読んでから、**一度に一つずつ**質問してくる
- 各質問には推奨回答が付いている。**わからなければ「推奨で」と答えてよい**
- 質問が終わると2ファイルが出る

| ファイル | 中身 |
|---|---|
| `devspec-B-201.md` | 開発仕様。目的・スコープ・API形状・型・処理の流れ・異常系・匿名性チェック |
| `testspec-B-201.md` | テスト仕様。**最大10項目**の表（区分 / If / When / Then） |

### testspec がこの仕組みの心臓

次のステップの実装ループは、**testspec の全項目が通るまで**回り続ける。
だから Then は「機械が合否を判定できる」書き方でなければならない。

| | 例 |
|---|---|
| ✅ 良い | HTTP 401 が返り、body に `detail` が含まれる |
| ✅ 良い | `answered_count` が 3 になる |
| ❌ 悪い | 適切にエラーになる |
| ❌ 悪い | ユーザーが困らない |

区分は **正常 / 異常 / 境界値** の3種を必ず混ぜる。

### フロントエンドのタスクはデザインに従う

画面デザインの原本は **`docs/design/ui-design.pen`**。`/spec` `/impl` `/review` の3つとも、
F- / S- のタスクではこれを読む。**画面を想像で組み立てない。**

`.pen` は UTF-8 の JSON（約640KB）なので、エージェントは必要なフレームだけ抽出して読む。
人間が目で見たいときは [pen.dev](https://pen.dev) のアプリか VS Code 拡張で開く。

```bash
# 収録フレームの一覧
python3 -c "import json;print('\n'.join(c['name'] for c in json.load(open('docs/design/ui-design.pen'))['children']))"
```

`/spec` が devspec に **対応フレーム名・使う共通コンポーネント・使うトークン**を書き、
それを `/impl` が読んで実装し、`/review` が突き合わせる、という流れになる。

**デザインに無い状態**（loading / error / 空データ）は設計時に決める。ここを決めずに実装に流すと、
DeepSeek が勝手に画面を発明する。

### 出来上がった2ファイルは必ず自分で読む

**AIが書いた設計をそのまま実装に流さない。** 特に見るのは3点。

1. 作る範囲が `docs/tasks.md` の完了条件と一致しているか
2. レスポンスの形が `docs/api.md` と一致しているか
3. testspec に異常系と境界値が入っているか

---

## 2. `/impl <タスクID>` — 実装する

やること: DeepSeek がテストと実装を書き、**テストが全部通るまで自分で回す**。

```bash
git switch -c feat/b-201-constraint   # main で作業しない
```

```
/impl B-201
```

### 中で何が起きるか

```
devspec / testspec / AGENTS.md / api.md / 既存コード を読む
   ↓
テストコードを書く（testspec の全項目 = テスト全関数）
   ↓
┌→ 実装を書く / 直す
│     ↓
│  テストコマンドを自分で実行（pytest / vitest）
│     ↓
└─ 失敗 ── 出力を読んで原因を特定 ──┘   ※目安8周
      ↓
     成功 → lint / 型 / ビルド → impl-log と worklog → コミット
```

**人間に「次はどうしますか」と聞きに戻らない設計にしてある。** 赤いテストを見たら自分で直して回す。

### あなた（人間）が見るところ

チャットに全部流れるので、次の3点だけ目で追えばよい。

1. **テストが testspec どおりか。** No（T-01…）が全部あり、期待値が緩められていないか
2. **触ってはいけないファイルを触っていないか。** `docs/api.md` `AGENTS.md` `backend/data/` は禁止
3. **何周かかったか。** 5周を超えたら、設計が曖昧だったサイン

**テストを緩めて通していたら、その時点で止める。** これが一番起きやすい事故で、しかも
「テストが緑になった」という報告だけ見ると気づけない。

### 実装が終わったら

`git diff` を読んで、**仕様にないファイルや機能が増えていないか**を見る。

```bash
# backend
cd backend && .venv/bin/python -m pytest -q
# frontend
cd frontend && npm test && npm run lint && npx tsc --noEmit && npm run build
```

### 詰まったとき

| 症状 | 対処 |
|---|---|
| 何周してもテストが赤い | testspec の Then が曖昧。数値・キー名に書き直して `/impl` をやり直す |
| テストを緩めて通そうとする | その場で止める。「期待値を変えずに実装を直して」と伝える |
| 触ってはいけないファイルを触る | 止めて、`.opencode/skills/impl/SKILL.md` の「やってはいけないこと」を読ませる |
| 8周で力尽きた | タスクが大きすぎる。`/spec` に戻って分割する |

**3周しても方向が改善しないなら、止めて人間が引き取るほうが速い。**

---

## 3. `/review <タスクID>` — レビューする

やること: 実装を4観点で検分し、`review-B-201.md` に残す。

```
/review B-201
```

**実行前に `/new` でセッションを切る。** 実装の記憶を持ったままだと、自分の判断を追認するだけになる。

| 観点 | 主に見るもの |
|---|---|
| **セキュリティ** | 匿名性の4原則、認証・権限、秘密情報の露出、入力検証 |
| **実装** | devspec との一致、`docs/api.md` との一致、異常系、日本語のエラー、境界 |
| **構成** | 担当外への変更、共有資産の変更、依存追加、重複ロジック、死にコード |
| **テスト** | testspec 全項目の実装、期待値の骨抜き、正常/異常/境界の網羅 |

### 判定

| 判定 | 条件 | 次にすること |
|---|---|---|
| **承認** | Blocker 0 / Major 0 | マージしてよい |
| **条件付き承認** | Blocker 0 / Major あり | 直す約束をして先へ進む |
| **差し戻し** | Blocker 1件以上 | 直してから `/review` をやり直す |

**常に Blocker になるもの**: 匿名性の4原則違反 / testspec の期待値を緩めた / `docs/api.md` と違う形を返す / テストが赤 / `backend/data/` の変更。

### レビューはコードを一切直さない

`/review` の工程で書き換えてよいのは **`review-B-201.md` の1ファイルだけ**。
`backend/` `frontend/` には手段を問わず触らず、コミットや revert もしない。1文字の typo も直さず、指摘として書く。

指摘と修正が同じ工程で混ざると、何が問題だったのか記録に残らなくなるため。

指摘が出たあと、直すのは次のとおり。

| 指摘の性質 | 直す人 |
|---|---|
| 実装の誤り・不足 | `/impl B-201` を回し直す（必要なら先に testspec へ項目を追加） |
| 設計そのものの誤り | `/spec B-201` で devspec / testspec を直してから再実装 |
| 急ぎで間に合わない | **人間が手で直す**（人間は制約の対象外） |

---

## 4. 出来上がるファイル

```
docs/spec/
├── README.md                このファイル
├── _templates/
│   ├── devspec.md           開発仕様の雛形
│   ├── testspec.md          テスト仕様の雛形
│   └── review.md            レビュー結果の雛形
└── B-201/
    ├── devspec-B-201.md     /spec の出力
    ├── testspec-B-201.md    /spec の出力
    ├── impl-log-B-201.md    /impl の出力（何周かかったか・カバレッジ・最後のテスト出力）
    └── review-B-201.md      /review の出力
```

skill の定義そのものは次の場所にある。

```
.opencode/
├── command/                    スラッシュコマンド（薄い呼び出し口）
│   ├── spec.md                 /spec
│   ├── impl.md                 /impl
│   └── review.md               /review
└── skills/                     手順書の実体
    ├── spec/SKILL.md
    ├── impl/SKILL.md
    └── review/SKILL.md
```

パスは opencode の仕様に合わせてある（Project commands = `.opencode/command/<name>.md`、
Project skills = `.opencode/skill(s)/<name>/SKILL.md`）。**別の場所に置くと読まれない。**

**`_templates/` の見出しと表の列を削らない。** `/impl` と `/review` がこの構造を前提に読む。

---

## 5. よくある質問

**Q. 設計の質問が多くてつらい**
A. 「推奨で」と答えてよい。ただし *データの形* と *異常系* の2つだけは自分で決めること。ここが後で一番揉める。

**Q. `/spec` を飛ばして `/impl` したい**
A. できない。devspec と testspec が無いとループの入力が無い。急ぐなら testspec を3項目（正常1・異常1・境界1）に絞る。

**Q. 実装したコードを直していい？**
A. **人間は直してよい**（直したらテストを走らせ直すこと）。
`/review` の工程では直さない。「惜しい1行」を見つけたら、指摘として書いたうえで
testspec に項目を足して `/impl` を回し直す。

**Q. `/review` の前に `/new` を忘れた**
A. その時点で `/new` して `/review` をやり直す。実装の記憶が残ったレビューは、
自分の判断を追認するだけで検出力がない。

**Q. `/spec` と `/impl` のあいだも `/new` する？**
A. しなくてよい。devspec を書いた文脈がそのまま実装に活きる。切るのはレビューの前だけ。

**Q. APIキーはどこに置く？**
A. **リポジトリには置かない。** opencode の設定（`~/.config/opencode/opencode.json`）にあるものを
opencode が使う。`.env` もキーを読むスクリプトも用意していない。

**Q. 2人が同時に `/impl` を回せる？**
A. 回せる。APIキーは1人1本なのでメンバー間で競合しない。

**Q. タスクIDが `docs/tasks.md` に無い**
A. 勝手に作らない。人間に確認する。`docs/tasks.md` はエージェントが書き換えない決まり（`AGENTS.md` §5）。
