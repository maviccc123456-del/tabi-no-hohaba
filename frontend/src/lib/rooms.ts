import type { RoomSummary } from "@/lib/api";

export type { RoomSummary } from "@/lib/api";

const ROOMS_KEY = "tabi-no-hohaba.rooms";

/** localStorage からルーム一覧を読み込む。破損・空なら空配列を返す。 */
export function loadRooms(): RoomSummary[] {
  try {
    const raw = localStorage.getItem(ROOMS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as RoomSummary[];
  } catch {
    return [];
  }
}

/** ルーム概要を localStorage に追記する（既存は残す）。 */
export function saveRoom(room: RoomSummary): void {
  const rooms = loadRooms();
  const next = rooms.some((r) => r.room_id === room.room_id)
    ? rooms.map((r) => (r.room_id === room.room_id ? room : r))
    : [...rooms, room];
  localStorage.setItem(ROOMS_KEY, JSON.stringify(next));
}

const INVITES_KEY = "tabi-no-hohaba.room-invites";

/** 作成直後に受け取った invite_url を room_id で保持する。ヘッダーの「さそう」で使う。 */
export function saveRoomInvite(roomId: string, inviteUrl: string): void {
  try {
    const raw = localStorage.getItem(INVITES_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    map[roomId] = inviteUrl;
    localStorage.setItem(INVITES_KEY, JSON.stringify(map));
  } catch {
    /* localStorage が使えなくてもヘッダーは描画できる */
  }
}

/** GET /rooms に失敗したとき、ローカル保持のルームで代替する。 */
export async function loadRoomsWithFallback(): Promise<RoomSummary[]> {
  try {
    const { fetchRooms } = await import("@/lib/api");
    return await fetchRooms();
  } catch {
    return loadRooms();
  }
}