# Backend コーディングルール

FastAPI のコード配置と責務を定める。API の仕様は `../docs/api.md`、全体方針は `../AGENTS.md` に従う。実装する機能の範囲は、この文書では変更しない。

## 1. 最小の構成

FastAPI では `api/routes/` が Controller に相当する。`controllers/` は別に作らない。
以下は追加時の配置例。必要になったファイルだけ作る。

```text
app/
  main.py                # アプリ作成・ルーター登録・CORS
  api/
    deps.py              # DBセッション・認証ユーザーの取得
    routes/rooms.py      # Controller：HTTPの入出力
  services/room_service.py # Service：業務処理
  models/room.py         # Model：DBテーブル
  schemas/room.py        # Schema：リクエスト・レスポンスの型
  db/                   # 既存のBase・engine・session
  core/config.py        # 環境変数・設定
```

## 2. 各層の責務

| 層 | 担当する処理 | 置かない処理 |
| --- | --- | --- |
| Controller (`api/routes`) | パス・HTTPメソッド、入力受付、依存注入、Service呼び出し、レスポンス変換 | 集団条件の計算、プラン生成、業務用のDB操作 |
| Service (`services`) | 参加・幹事権限の確認、業務ルール、条件集約、DB検索・更新 | ルート定義、HTTPのRequestオブジェクト操作 |
| Model (`models`) | SQLAlchemyのテーブル・列・制約。既存の`Base`を継承 | APIレスポンス定義、業務処理 |
| Schema (`schemas`) | Pydanticの入力検証・公開する出力項目 | DB検索、認証、業務処理 |

呼び出しは `Controller → Service → Model / DB` の方向にする。Service から Controller を import しない。

例：ルーム作成では `routes/rooms.py` が `RoomCreate` を受け取り、`room_service.create_room(db, current_user, request)` を呼び、`RoomResponse` を返す。

## 3. 書き方

- 機能ごとにファイルを分ける。まず関数で実装し、ServiceクラスやRepository層は必須にしない。
- 関数・変数・ファイル名は `snake_case`、クラス名は `PascalCase`、定数は `UPPER_SNAKE_CASE`。
- 関数の引数と戻り値に型を付ける。コードの識別子は英語、画面向けメッセージは日本語にする。
- 入出力は `RoomCreate` / `RoomResponse` のように分け、ルートに `response_model` を指定する。
- API の共通プレフィックス `/api` は `main.py` のルーター登録時に付ける。
- 現在の同期SQLAlchemy構成に合わせて `def` を使う。
- 認証とDBセッション取得は `api/deps.py` にまとめ、各ルートで重複実装しない。
- エラーのHTTPステータス・本文は `../docs/api.md` に合わせ、例外を握りつぶして成功を返さない。

## 4. DB・データの扱い

- Controller は `Depends(get_db)` で受けたセッションを Service に渡す。Service 内で新しいセッションを作らない。
- 1つの更新操作を担当する Service 関数でまとめて `commit` し、DB処理に失敗したら `rollback` して例外を伝える。内部の補助関数では `commit` しない。
- セッションの終了は既存の `get_db` に任せる。ORMオブジェクトの全項目をそのままJSON化しない。
- 公開用Schemaで返却項目を限定する。ルーム情報に `members`・個人回答を含めず、回答のエコーバックもしない。
- 3名未満の `group_summary` は詳細値を返さない。トークン・個人の体調回答をログに残さない。
- モックデータは `backend/data/` に置く。共有JSONのスキーマ変更はチームで合わせる。
- 設定値は `core/config.py` と環境変数にまとめる。

既存の `/health` のような小さな疎通処理はそのまま維持する。必要な機能からこの構成を適用し、形式を揃えるためだけの分割や抽象化はしない。
