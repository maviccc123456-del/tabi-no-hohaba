---
description: タスクIDの設計を対話で確定し、devspec と testspec を docs/spec/ に出力する
agent: build
---

タスク **$ARGUMENTS** の設計を行う。

まず `.opencode/skills/spec/SKILL.md` を読み、**その手順に厳密に従うこと。**

## 先に頭に入れること

**この工程ではコードを1行も書かない。** 書いてよいのは
`docs/spec/$ARGUMENTS/devspec-$ARGUMENTS.md` と `testspec-$ARGUMENTS.md` の2つだけ。
`backend/` `frontend/` には手段を問わず触らない。実装は次の `/impl $ARGUMENTS` の仕事。

1. `docs/tasks.md` に `$ARGUMENTS` が存在するか確認する。無ければ中断する
2. `AGENTS.md` / `docs/api.md` / 該当レイヤーのルール / 依存タスクの devspec / 既存コード を先に読む
   - フロントエンドなら **`docs/design/ui-design.pen`** も読む（画面デザインの唯一の正）
3. **調べれば分かることは質問せず、コードベースを調査する**
4. 共通認識に達するまで、**一度に一つずつ**、推奨回答を添えて質問する
5. `docs/spec/_templates/` の雛形どおりに2ファイルを書き出す
6. testspec は最大10項目。区分（正常/異常/境界値）と If / When / Then の4列を日本語で埋める
   - **Then は機械が合否を判定できる書き方にする。** ここが曖昧だと `/impl` のループが止まらない
7. 終わったら「次は `/impl $ARGUMENTS`」と伝える
