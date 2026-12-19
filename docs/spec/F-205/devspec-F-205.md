---
task_id: F-205
title: plans レスポンス型の不整合修正（group_summary / badges）
layer: frontend
stage: 2
depends_on: [B-202]
target_files:
  - frontend/src/lib/api.ts
  - frontend/src/app/rooms/[id]/recommend/recommend.test.tsx
  - frontend/src/lib/plans.test-d.ts
  - frontend/vitest.config.mts
test_command: cd frontend && npm test
---

# devspec-F-205 — plans レスポンス型の不整合修正（group_summary / badges）

## 1. 目的（なぜ作るか）

バグ#5。`GET /rooms/{id}/plans` のバックエンド実体（`backend/app/schemas/plan.py`・`plan_service.py`）は
`docs/api.md` どおりの**完全な** `group_summary`（`max_walk_min` / `stairs_ok` / `break_every_min` /
`toilet_priority` / `based_on`、3名未満のとき `based_on` のみ）と `badges` を返しているのに、
フロントの型（`src/lib/api.ts`）は `group_summary: { based_on: string }` へ**狭め**ており、詳細値が
型で読めない。また `badges` を `string[]` に緩めているため、api.md の `BadgeType` 列挙との対応が
型で担保されない。API レスポンスは信用しない（境界で型を固める）という AGENTS.md §2・§9 の方針に反する。
型だけを api.md に合わせて直す。

## 2. スコープ

### やること
- `PlanResponse.group_summary` を api.md の `GroupSummary` 型に拡張（`based_on` 必須、詳細4項目は optional）
- `PlanHotel.badges` を `string[]` → `BadgeType[]`（リテラル union）に変更
- `badge_source` は `Record<string, unknown>` → `Partial<Record<BadgeType, unknown>>` に整合
- 型テスト検証のため `@vitest/typecheck` を導入し、`vitest run --typecheck` を `npm test` に適用
- `recommend.test.tsx` の不要な `as PlanResponse["group_summary"]` キャストを除去（型が広がるため）
- 公開する型が広がっても既存コンポーネント（`plan-card.tsx` 等）が壊れないことを確認する
- 3名未満のとき詳細値が無いことを踏まえ、詳細フィールドは optional にする

### やらないこと
- **バックエンド**の変更（`plan.py` / `plan_service.py` は既に仕様どおり。今回は触れない）
- `docs/api.md` の変更
- ランタイム挙動の変更（fetch ロジック・表示ロジックには触れない）
- プラン内部の表示UIの改修（`plan-card.tsx` の見た目は対象外）

## 3. インターフェース

### 画面・コンポーネント（frontend の場合）

| 項目 | 内容 |
|---|---|
| ルート | 変更なし（型のみ）。影響は `PlanResponse` を使う `plans` / `recommend` 関連 |
| Server / Client | 変更なし |
| 呼ぶAPI | `GET /rooms/{id}/plans`（`fetchPlans`） |
| 状態 | 変更なし（loading / error / 空 の出し分けは既存のまま） |
| props | `PlanResponse` / `Plan` / `PlanHotel`（`src/lib/api.ts`）のみ変更 |

### デザイン参照（frontend の場合・必須）

| 項目 | 内容 |
|---|---|
| 対応フレーム（PC） | 影響なし（見た目変更なし） |
| 対応フレーム（SP） | 影響なし |
| 実装する範囲 | なし（型のみ） |
| 使う共通コンポーネント | なし |
| 使うトークン | なし |
| デザインに無い状態 | loading / error / 空：既存の表示を変えない |
| デザインと AGENTS.md が食い違う点 | なし |

> 見た目を一切変えないため `docs/design/ui-design.pen` の参照は不要。

## 4. データモデル / 型

`docs/api.md` の `GroupSummary` / `BadgeType` に対応する型を `src/lib/api.ts` に追加・適用する。

```
// api.md GroupSummary（詳細は3名未満のとき欠落 → optional）
export type GroupSummary = {
  based_on: string;                 // 例: "参加者4名の回答"
  max_walk_min?: number;
  stairs_ok?: boolean;
  break_every_min?: number;
  toilet_priority?: boolean;
};

// api.md BadgeType
export type BadgeType =
  | "elevator"
  | "step_free"
  | "room_meal"
  | "shuttle"
  | "barrier_free_toilet";

export type PlanHotel = {
  hotel_id: string;
  name: string;
  badges: BadgeType[];
  badge_source: Partial<Record<BadgeType, unknown>>;
  bath_distance_m: number | null;
  price: number;
  image_url: string;
};

export type PlanResponse = {
  generated_at: string;
  group_summary: GroupSummary;
  relaxation: Relaxation;
  excluded: Excluded;
  plans: Plan[];
};
```

## 5. 処理の流れ

1. `src/lib/api.ts` に `GroupSummary` / `BadgeType` を追加し、`PlanResponse.group_summary`・`PlanHotel.badges`・`badge_source` に適用する
2. `recommend.test.tsx:56` の `as PlanResponse["group_summary"]` キャストを外す（型が広がり不要になる）
3. 型の不変条件を掴む型テスト `plans.test-d.ts` を追加する
4. `vitest.config.mts` の `include` に `*.test-d.ts` を追加し、`npm test` を `vitest run --typecheck` に変更する
5. package.json に `@vitest/typecheck` を devDependencies へ追加する（AGENTS.md §2：依存追加は理由あり・worklog に記録）

## 6. 異常系の扱い

| 状況 | 返すもの | 画面表示（日本語・平易に） |
|---|---|---|
| 型の不整合が生じる | `@vitest/typecheck` が失敗し `npm test` が落ちる | 開発時のテスト失敗のみ（画面挙動は変えない） |
| ランタイム | 変更なし | 変更なし |

ランタイムの表示・エラー処理は一切変更しない。型の世界だけで完結する。

## 7. 匿名性チェック（AGENTS.md §2）

| # | 原則 | このタスクでの該当 | 対応 |
|---|---|---|---|
| 1 | 個人の制約を返すのは `GET /me/profile` のみ | しない | `GroupSummary` は集団値のみ。個人名は含まない |
| 2 | `GET /rooms/{id}` に `members[]` を含めない | しない | レスポンス型に member 一覧を追加しない |
| 3 | `PUT /constraint` はエコーバックしない | しない | constraint を送らない |
| 4 | 通知に個人名を含めない | しない | 通知を作らない |

型の追加が匿名性に影響しないことを確認。

## 8. 完了条件

- [ ] `src/lib/api.ts` の型が api.md の `GroupSummary` / `BadgeType` と一致する
- [ ] `testspec-F-205.md` の全項目（型テスト含む）が通る（`cd frontend && npm test` が緑）
- [ ] `recommend.test.tsx` の不要キャストが除去され、テストが通る
- [ ] `plan-card.tsx` 等の既存コンポーネントのビルド・型検査が通る（壊れていない）
- [ ] バックエンドには変更を出していない
- [ ] `npm run build` / `npm run lint` が通る

## 9. 決めたこと / 保留

| 論点 | 決定 | 理由 |
|---|---|---|
| `group_summary` | optional な詳細4項目を追加 | 3名未満では api.md が詳細値を返さないため |
| `badges` | `BadgeType[]`（リテラル union）に絞る | 境界で型を固める方針。現バックエンドの返却値はこの組み合わせのみ |
| `badge_source` | `Partial<Record<BadgeType, unknown>>` | api.md `Record<BadgeType, BadgeSource>` に寄せるが、BadgeSource 本体は本タスクの範囲外のため値は unknown に留める |
| 型検証手段 | `@vitest/typecheck` を導入し `npm test` を `--typecheck` に | frontend に tsc/typecheck スクリプトが無いため。依存追加は理由を worklog に記す |
| バックエンド修正 | しない | 既に api.md どおりのため。型を合わせるのが本タスク |

| 保留 | 誰が決めるか | いつまでに |
|---|---|---|
| `BadgeSource` の構造の型定義 | フロント実装者が値の使われ方を確認して from `impl` で確定 | impl 内 |