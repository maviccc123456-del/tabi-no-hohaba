"use client";

import { useEffect, useState } from "react";

import { loadRoomsWithFallback } from "@/lib/rooms";
import type { RoomSummary } from "@/lib/api";
import { RoomCard } from "@/components/home/room-card";

export function RoomList() {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadRoomsWithFallback().then((result) => {
      if (!cancelled) setRooms(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (rooms === null) {
    return <p className="py-8 text-center text-xl text-dink-muted">読み込み中…</p>;
  }

  if (rooms.length === 0) {
    return (
      <div className="rounded-[var(--radius-dxl)] border-2 border-dashed border-dhairline bg-dcanvas px-6 py-10 text-center">
        <p className="text-xl text-dink-muted">ここに新しい旅がならびます</p>
      </div>
    );
  }

  return (
    <ul className="space-y-4">
      {rooms.map((room) => (
        <li key={room.room_id}>
          <RoomCard room={room} />
        </li>
      ))}
    </ul>
  );
}