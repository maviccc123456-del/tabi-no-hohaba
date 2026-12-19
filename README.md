# 旅の歩幅（たびのほはば）

**「階段はつらい」とみんなの前で言わなくても、一緒に楽しめる旅を。**

「旅の歩幅」は、シニアのグループ旅行を支援するアプリのプロトタイプです。夏季インターンシップ中に、AI の支援を受けながらチームで開発しました。

参加者が「続けて歩ける時間」や「階段を避けたいか」を個別に回答すると、みんなの条件に合わせた旅程を提案します。誰がどう答えたかは、ほかの参加者には表示されません。

## できること

- **仲間を招待する**　幹事が旅のルームを作り、招待リンクや6桁の番号を共有します。
- **3つのプランを比べる**　「ゆったり」「標準」「しっかり」の歩数・移動時間・休憩回数・費用を見比べ、休憩を追加してから旅程を決められます。
- **旅行中にひと休みする**　歩数や前回の休憩からの経過時間に応じて、グループ全員に「そろそろ休憩しませんか」と知らせます。

## デモを試す

ログイン、宿泊情報、歩数にはデモ用のデータを使っています。個人情報の入力は不要で、予約や決済も発生しません。

1. [アプリを起動](#技術構成と起動方法)し、[ログイン画面](http://localhost:3000/login)で「デモではじめる」→「田中さん」を選びます。
2. 「参加中の旅」から「川越 歴史散策の旅（確定前）」を開き、「プランを見る」を押します。
3. 「標準」で「休憩を 1つ ふやす」を押すと、休憩が **3回から4回** に増え、行程表にも反映されます。

## 技術構成と起動方法

[フロントエンド](frontend/) は Next.js・TypeScript・Tailwind CSS、[バックエンド](backend/) は FastAPI・SQLAlchemy・SQLite を使用しています。

Python 3.12 と Node.js 22 以上を用意し、プロジェクトのルートでターミナルを2つ開きます。初回起動時にデータベースとデモデータが自動で作成されます。

**1. バックエンド（Windows PowerShell）**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

<details>
<summary>macOS / Linux の場合</summary>

```bash
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --reload
```

</details>

**2. フロントエンド（もう一方のターミナル）**

```sh
cd frontend
npm install
npm run dev
```

[アプリを開く](http://localhost:3000/login) · [起動中の API を試す](http://localhost:8000/docs) · [API 仕様書](docs/api.md) · [画面デザイン](docs/design/ui-design.pen)
