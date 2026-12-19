import { expectTypeOf, test } from "vitest";

import type {
  BadgeType,
  GroupSummary,
  PlanHotel,
  PlanResponse,
} from "@/lib/api";

const fullGroup: GroupSummary = {
  based_on: "参加者4名の回答",
  max_walk_min: 30,
  stairs_ok: false,
  break_every_min: 60,
  toilet_priority: true,
};

test("T-01: based_on だけで許容（詳細は全 optional）", () => {
  expectTypeOf<{ based_on: string }>().toMatchTypeOf<GroupSummary>();
});

test("T-02: 詳細4項目を含めても許容", () => {
  expectTypeOf(fullGroup).toMatchTypeOf<GroupSummary>();
  expectTypeOf<{
    based_on: string;
    max_walk_min: number;
    stairs_ok: boolean;
    break_every_min: number;
    toilet_priority: boolean;
  }>().toMatchTypeOf<GroupSummary>();
});

test("T-03: 3名未満で詳細が欠落していても許容（optional）", () => {
  expectTypeOf<{ based_on: string }>().toMatchTypeOf<GroupSummary>();
});

test("T-04: based_on が無いオブジェクトは型エラー", () => {
  // @ts-expect-error based_on は必須
  expectTypeOf<{ max_walk_min: number }>().toMatchTypeOf<GroupSummary>();
});

test("T-05: 既知のバッジのみ許容", () => {
  expectTypeOf<["elevator", "step_free", "barrier_free_toilet"]>().toMatchTypeOf<
    BadgeType[]
  >();
  expectTypeOf<PlanHotel["badges"]>().toMatchTypeOf<BadgeType[]>();
});

test("T-06: 未知の文字列は型エラー", () => {
  // @ts-expect-error 未知のバッジは許容しない
  expectTypeOf<["pool"]>().toMatchTypeOf<BadgeType[]>();
});

test("T-07: based_on は string", () => {
  expectTypeOf<PlanResponse["group_summary"]["based_on"]>().toEqualTypeOf<string>();
});

test("T-08: 詳細値は optional → number | undefined", () => {
  expectTypeOf<PlanResponse["group_summary"]["max_walk_min"]>().toEqualTypeOf<
    number | undefined
  >();
});