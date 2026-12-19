---
name: review
description: 実装済みのタスクを「セキュリティ / 実装 / 構成 / テスト」の4観点でレビューし、docs/spec/<タスクID>/review-<タスクID>.md を出力する。/impl のあと、マージ前に実行する。
---

# レビュー skill（4観点レビュー）

> opencode の `/review <タスクID>` から呼ばれる。呼び出し口は `.opencode/command/review.md`。

## このskillの役割

`/impl` が書いたコードを検分して `docs/spec/<タスクID>/review-<タスクID>.md` に残す。

- 出力先: `docs/spec/<タスクID>/review-<タスクID>.md`（テンプレート: `docs/spec/_templates/review.md`）

### 必ず新しいセッションで実行する

設計・実装・レビューを同じモデル（DeepSeek）が担当するため、**実装したセッションのまま
レビューすると、自分の判断を追認するだけになる。** レビューの前に必ずセッションを切る。

```
/new          ← 会話履歴を捨てる
/review B-201
```

**実装時の記憶ではなく、`git diff` と devspec / testspec の記述だけを根拠に判断する。**
「さっきこう決めたから」は根拠にならない。ファイルに書かれていないなら、書かれていないことが問題である。

## 絶対の制約：コードを一切修正しない

> **このskillであなたが書き換えてよいファイルは `docs/spec/<タスクID>/review-<タスクID>.md` の1つだけ。**

プロダクトコードを書けるのは、チームの取り決めにより
**`/impl` セッションと人間だけ**である。レビュー担当がコードに触れた時点で
このルールに抵触し、「どこまでが DeepSeek の成果か」を説明できなくなる。

したがって、次を **一切** 行わない。

- `backend/` `frontend/` 配下のファイルの作成・変更・削除
  （Write / Edit / `sed` / `patch` / heredoc / `git apply` など**手段を問わない**）
- `docs/api.md` `docs/tasks.md` `AGENTS.md` の書き換え
- `git commit` / `git revert` / `git checkout --` などツリーを動かす操作
- 「ついでに」直す、フォーマットだけ整える、`console.log` を消す、といった軽微な修正

**1文字の typo でも直さない。** 直したくなったら、それは *指摘* として review に書く。
修正案はコードブロックで review に載せてよい（**ファイルには書き込まない**）。

読み取り専用の操作は自由に行ってよい。
`git diff` / `git log` / ファイルの閲覧 / **テストや lint の実行**（`pytest`, `npm test`, `npm run lint`, `tsc --noEmit`）
はレビューに必要なので必ず行う。ビルド生成物ができるのは構わないが、ソースは触らない。

### 修正は誰がするか

| 指摘の性質 | 直す人 |
|---|---|
| 実装の誤り・不足 | **DeepSeek**（`/impl <タスクID>` を回し直す。必要なら先に testspec へ項目を追加） |
| 設計そのものの誤り | **人間 → `/spec <タスクID>`** で devspec / testspec を直してから再実装 |
| 急ぎでどうしても間に合わない | **人間が手で直す**（人間は制約の対象外） |

あなたは「誰が何を直すべきか」を review の **次のアクション** 欄に書くところまでが仕事。

---

## 手順

### 手順1: レビュー対象を確定する

```bash
git diff main...HEAD --stat        # ブランチ全体
git diff main...HEAD               # 中身
```

対象が曖昧なら人間に確認する。読むのは差分だけでなく、**差分が触れている周辺コードも**読む。

> 本リポジトリの統合先は **`develop`**（`main` は古い・運用されていない）。統合前に必ず手順2で最新 `develop` とのコンフリクトを確認する。

### 手順2: 最新 develop とのコンフリクトを確認する（統合ゲート）

**レビュー対象ブランチが最新の `develop` にそのまま統合できるか**を、マージ前に必ず確認する。ここで引っかかったら、コードの良し悪し以前に **統合不能 = PR を出せない** ので Blocker 扱いにする。

```bash
git fetch origin develop                                  # リモートの最新 develop を取得（これは read のみ・安全）
git merge-base HEAD origin/develop                        # 分岐点（base）を確認
git log --oneline origin/develop -n 5                     # develop がどこまで進んでいるか
git merge-tree --write-tree origin/develop HEAD           # ドライラン統合。exit 0=クリーン / 非0=コンフリクト
```

確認ポイント:

- **textual コンフリクト**: `git merge-tree` が非0を返したら、衝突ファイルを明記して Blocker にする（`git merge-tree -z` の出力を読む）。
- **textual には衝突しなくても統合リスク**: 分岐点が古い、または `merge-tree` はクリーンでも **同じファイルを双方が変更**（特に認証・DB・conftest・共有JSON）していて意味的に噛み合わない場合は、Major で指摘し「develop をマージ/リベースしてから再レビュー」を求める。例: `deps.py`・`alembic/versions/`・`tests/conftest.py`・`docs/api.md`。
- 自分で `git merge` / `rebase` は**実行しない**（コード・ツリーを動かすため）。確認と指摘までがこのskillの仕事。

### 手順3: 基準となる文書を読む

- `docs/spec/<タスクID>/devspec-<タスクID>.md` — 何を作るはずだったか
- `docs/spec/<タスクID>/testspec-<タスクID>.md` — 何が通るはずだったか
- `AGENTS.md` §2（匿名性の4原則・触ってはいけない領域）、§9（完了の定義）
- `docs/api.md` の該当エンドポイント（**唯一の正**）
- `backend/AGENTS.md`（B-/S- の場合）— 層の責務・ファイル名・命名・commit の位置
- `frontend/AGENTS.md` と `docs/design/ui-design.pen`（F-/S- の場合）

### 手順4: テストを実際に走らせる

**「通っているはず」で書かない。走らせて確認する。**

```bash
cd backend && .venv/bin/python -m pytest -q          # backend
cd frontend && npm test && npm run lint && npx tsc --noEmit   # frontend
```

結果はそのまま review に貼る。

### 手順5: 4観点で見る

#### 観点1: セキュリティ

このプロジェクトでは **匿名性の破壊が最大のセキュリティ事故**。ここを最優先で見る。

- [ ] 個人の制約が `GET /me/profile` 以外から漏れていないか
- [ ] `GET /rooms/{id}` のレスポンスに `members[]` が含まれていないか
- [ ] `PUT /constraint` が送信内容をエコーバックしていないか
- [ ] 通知・ログ・エラーメッセージに個人名が入っていないか
- [ ] `Member` モデルに `name` フィールドを足していないか
- [ ] 参加者3名未満のとき `group_summary` の詳細値を返していないか
- [ ] 認証が必要なAPIで、トークンなし・他人のトークンが 401/403 になるか
- [ ] 他ルームの非メンバーが回答・プラン取得・確定・live取得をできないか
- [ ] 秘密情報が `NEXT_PUBLIC_` やクライアントバンドルに漏れていないか
- [ ] 入力値を検証せずに DB クエリ・`dangerouslySetInnerHTML` に流していないか
- [ ] トークンを `localStorage` に置いていないか（置くなら理由が worklog にあるか）

#### 観点2: 実装

- [ ] devspec の「やること」を満たしているか
- [ ] devspec の「やらないこと」を**実装していないか**（先回り実装はスコープ外として指摘）
- [ ] `docs/api.md` のレスポンス形状と一致しているか（キー名・型・ステータスコード）
- [ ] 異常系が握りつぶされていないか（`try/except: pass`、`catch` して無視）
- [ ] エラーメッセージが**平易な日本語**か（「認証エラー」は不合格）
- [ ] 境界（0件・1件・上限・空）で壊れないか
- [ ] frontend: Server/Client 境界（`"use client"` の位置）、loading/error/空の出し分け、`key` に index を使っていないか、`text-sm` `text-xs` を使っていないか
- [ ] frontend: **`docs/design/ui-design.pen` のデザインどおりか。** devspec が指定したフレームを
      `python3 -c "import json;d=json.load(open('docs/design/ui-design.pen'));print(json.dumps(next(c for c in d['children'] if c['name']=='SP / login'),ensure_ascii=False,indent=1))"`
      で抽出して突き合わせる。色がトークンの値（`$primary` = `#16425B` 等）か、`C / ...` が共通コンポーネントとして実装されているか、
      デザインに無いUI（検索窓・追加ボタン等）が足されていないか
- [ ] backend: 冪等性が必要な処理（join・constraint の upsert）が冪等か、WALモードなど既存の前提を壊していないか
- [ ] backend: **`backend/AGENTS.md` の層の責務どおりか。** ルートに業務処理やDB操作が漏れていないか、
      Service が Request オブジェクトを触っていないか、Service から Controller を import していないか
- [ ] backend: ファイル名・命名が `backend/AGENTS.md` どおりか（`services/<名前>_service.py`、
      入出力 Schema を `XxxCreate` / `XxxResponse` に分ける、`snake_case` / `PascalCase`）
- [ ] backend: ルートに `response_model` が指定され、**公開項目が Schema で限定されている**か
      （ORM オブジェクトをそのまま JSON 化していないか）
- [ ] backend: `commit` が Service の1関数にまとまり、失敗時に `rollback` して例外を伝えているか。
      補助関数で `commit` していないか。Service 内で新しいセッションを作っていないか
- [ ] backend: 同期構成に合わせて `def` を使っているか（`async def` にしていないか）
- [ ] backend: トークン・個人の体調回答をログに出していないか

#### 観点3: 構成

- [ ] 担当ディレクトリの外を勝手に変更していないか
- [ ] `backend/data/*.json`（共有資産）を変更していないか
- [ ] 依存パッケージが増えていないか（増えているなら worklog に理由があるか）
- [ ] 既存コードの命名・配置・書き方に沿っているか
- [ ] 同じロジックが二重に書かれていないか（例: 制約フィルタは B-202 のものを再利用する）
- [ ] 目的のないリファクタで差分が膨らんでいないか
- [ ] 死にコード・`console.log`・コメントアウトされたコードが残っていないか

#### 観点4: テスト

- [ ] **testspec の全項目にテストが存在するか**（No で照合する。review の照合表に全行書く）
- [ ] 期待値が testspec より緩められていないか（**「骨抜き」を必ず見つける**）
- [ ] 正常 / 異常 / 境界値 が揃っているか
- [ ] 匿名性を検証するテストがあるか
- [ ] テストが実装の写経になっていないか（実装を貼っただけの assert は無価値）
- [ ] 既存のテストを壊していないか

### 手順6: review-<タスクID>.md を書く

`docs/spec/_templates/review.md` の構造をそのまま使う。**見出しと表の列を削らない。**

判定の基準:

| 判定 | 条件 |
|---|---|
| **承認** | Blocker 0件、Major 0件。testspec 全項目が実装され、テストが緑 |
| **条件付き承認** | Blocker 0件、Major あり。デモは通るので、直す約束をして先に進む |
| **差し戻し** | Blocker が1件でもある。匿名性違反・テスト骨抜き・api.md との不一致・**最新 develop への統合不能**は**常に Blocker** |

重大度の目安:

| 重大度 | 例 |
|---|---|
| **Blocker** | 匿名性の4原則違反 / testspec の期待値を緩めた / `docs/api.md` と違う形を返す / テストが赤 / `backend/data/` を変更した / **最新 develop と textual コンフリクト** |
| **Major** | 異常系の握りつぶし / 日本語になっていないエラー / 境界値で落ちる / スコープ外の先回り実装 / **textual はクリーンでも、分岐点が古く同一ファイル（認証・DB・conftest・共有JSON）を双方が変更して統合リスク** |
| **Minor** | 命名のゆれ / 重複ロジック / 不要な `any` |
| **Nit** | 好みの範囲。直さなくてよい |

**良かった点を必ず1つ以上書く。** 差し戻しでも書く。7人で3日走るチームで、指摘だけの文書は読まれなくなる。

### 手順7: 報告する

口頭では **判定 + Blocker/Major の件数 + 最優先の1件** だけ伝える。詳細はファイルに書いてある。
`docs/worklog/` にも1行残す。

報告に **「直しました」「修正済みです」は絶対に書かない**（実際に直していないため）。
書くのは「どこを、誰が、どう直すべきか」だけ。

---

## やってはいけないこと

- **コードを修正する**（このskill最大の禁止事項。1文字でも触らない。上の「絶対の制約」を参照）
- **コミット・revert・checkout でツリーを動かす**
- **`git merge` / `git rebase` を実行する**（手順2では `fetch` とドライラン `merge-tree` のみ。統合は人間の仕事）
- 指摘を書かずに「直しておきました」と報告する
- テストを走らせずに「通っている」と書く
- 全部 Minor にして体裁を整える。**Blocker を見つけるのがこのskillの存在理由**
- `docs/api.md` や `docs/tasks.md` を「実装に合わせて」書き換える
- 100点を求める。基準は「デモが通り、匿名性が守られているか」
