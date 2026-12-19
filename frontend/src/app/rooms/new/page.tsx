"use client";

import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

import { RoomCreateModal } from "@/components/room/room-create-modal";

const emptySubscribe = () => () => {};

export default function RoomNewPage() {
  const router = useRouter();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  return (
    <main className="min-h-screen bg-ground">
      <RoomCreateModal
        open={mounted}
        onClose={() => router.replace("/")}
        onCreated={(room) => router.replace(`/rooms/${room.room_id}/before`)}
      />
    </main>
  );
}