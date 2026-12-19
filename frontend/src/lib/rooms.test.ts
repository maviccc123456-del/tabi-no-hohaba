import { beforeEach, describe, expect, it } from "vitest";

import { loadRooms, saveRoom, type RoomSummary } from "@/lib/rooms";

const room: RoomSummary = {
  room_id: "r1",
  title: "秋の熱海 family旅",
  date: "2026-11-18",
  area_name: "熱海",
  headcount: 4,
  joined_count: 4,
  phase: "collecting",
};

describe("loadRooms / saveRoom", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("T-07: localStorage にルーム概要があると、保存した件数が返る", () => {
    localStorage.setItem("tabi-no-hohaba.rooms", JSON.stringify([room, { ...room, room_id: "r2" }]));

    const rooms = loadRooms();
    expect(rooms).toHaveLength(2);
  });

  it("T-08: localStorage に何もないと空配列が返る", () => {
    const rooms = loadRooms();
    expect(rooms).toEqual([]);
  });

  it("T-09: saveRoom したルームが loadRooms に含まれる", () => {
    saveRoom(room);

    const rooms = loadRooms();
    expect(rooms).toContainEqual(room);
  });
});