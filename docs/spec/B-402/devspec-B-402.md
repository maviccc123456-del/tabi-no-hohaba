---
task_id: B-402
title: 気象リスク GET /rooms/{id}/weather
layer: backend
stage: 4
depends_on: [S-001]
target_files:
  - backend/app/services/weather_service.py
  - backend/app/schemas/weather.py
  - backend/app/api/routes/rooms.py
  - backend/tests/test_weather.py
test_command: cd backend && pytest -q
---

# devspec-B-402 — 気象リスク `GET /rooms/{id}/weather`

## 1. 目的（なぜ作るか）

グループ旅行の当日、暑さで体調を崩すリスクを未然に知らせたい。「疲れた」と言い出せないシニアが主役なので、環境情報（暑さ指数）を時間帯別に提示し、休息の判断材料を先に渡す。`AGENTS.md` の「環境情報の提示に限定」に従い、医療判断はしない。

## 2. スコープ

### やること
- `GET /api/rooms/{room_id}/weather` を実装する
- ルームの `area` と `date` に一致する `backend/data/weather.json` の行を返す
- `hourly[].level` を WBGT から閾値判定で付与する
- `disclaimer` を必ずレスポンスに含める

### やらないこと
- `/live` の `heat_warning` との連動（推奨: heat_warningと閾値28で整合のみ。イベント発火は実装しない）
- 本物の天気API呼び出し（3日間はモックのみ）
- 医療判断・診断・助言（環境情報の提示のみ）
- フロントエンド画面

## 3. インターフェース

### API

| 項目 | 内容 |
|---|---|
| メソッド / パス | `GET /api/rooms/{room_id}/weather` |
| 認証 | 必要（`get_current_user_id`） |
| リクエスト | なし |
| 成功レスポンス | 200 + `WeatherResponse` |
| エラー | 401 認証なし / 404 ルーム非存在 / 404 気象データなし |

> `docs/api.md` 6-2 が唯一の正。レスポンス形状はこれに従う。

## 4. データモデル / 型

```python
class RiskLevel: Literal["safe", "caution", "warning", "danger"]

class WeatherHourly(BaseModel):
    hour: int
    temp_c: float
    humidity: int
    wbgt: float
    level: RiskLevel

class WeatherResponse(BaseModel):
    date: date
    hourly: list[WeatherHourly]
    disclaimer: str
```

WBGT 閾値（`weather_service.py` の定数 `W_BGT_LEVELS`）:

| level | 条件 |
|---|---|
| `safe` | wbgt < 24 |
| `caution` | 24 <= wbgt < 28 |
| `warning` | 28 <= wbgt < 31 |
| `danger` | 31 <= wbgt |

> `warning` の下限 28 は `/live` の `heat_warning`（WBGT ≥ 28）と一致させる。

## 5. 処理の流れ

1. Controller は `room_id` を受け、`weather_service.get_weather(db, room_id)` を呼ぶ
2. `weather_service` は room を取得 → 無ければ404 (`ROOM_NOT_FOUND`,「このご招待は期限が過ぎています」)
3. `data/weather.json` から `area == room.area` かつ `date == room.date` の行を探す
4. 無ければ404 (`WEATHER_NOT_FOUND`,「このエリアの気象情報はまだ用意されていません」)
5. 各行の `hourly` に対し wbgt から `level` を算出し、`disclaimer` を素通しで返す

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 認証なし | 401 | ログインしてください |
| ルーム非存在 | 404 | このご招待は期限が過ぎています |
| area+date が weather.json に無い | 404 | このエリアの気象情報はまだ用意されていません |

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | 個人データを扱わない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | members を返さない |
| 3 | `PUT /constraint` はエコーバックしない | しない | 本タスクは受信なし |
| 4 | 通知に個人名を含めない | しない | 通知を出さない |

## 8. 完了条件

- [ ] `docs/tasks.md` の完了条件「`disclaimer` が必ず含まれる」を満たす
- [ ] `testspec-B-402.md` の全項目が通る
- [ ] 匿名性の4原則に違反していない
- [ ] エラー時に日本語の平易なメッセージが返る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| 認証 | 必須（`get_current_user_id`） | 既存ルーム系エンドポイントと揃える |
| データ検索条件 | `area` と `date` の両方一致 | weather.json が area×date の構造 |
| 一致しない場合 | 404 | テスト機判定が容易 |
| WBGT閾値 | safe<24, caution<28, warning<31, danger>=31 | `warning` 下限28を heat_warning と整合 |
| level の算出場所 | Service (`weather_service`) で算出 | Controller に業務ロジックを置かない |
| `/live` heat_warning 連動 | しない | 本タスクは単体の weather 取得に限定 |
| Service 配置 | `weather_service.py` を新設 | live/plan に混ぜず単一責務 |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| なし | — | — |