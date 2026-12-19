// バックエンドは全ルーターを `/api` 配下にマウントしているので、
// env にはオリジンだけを入れ、プレフィックスはここで足す。
// 各関数のパスは docs/api.md の表記（`/auth/login` など）と揃う。
const API_ORIGIN = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000"
).replace(/\/$/, "");
const API_BASE_URL = `${API_ORIGIN}/api`;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Call the backend and parse the JSON body, throwing ApiError on failure. */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  // The backend authenticates with a session cookie, so it has to ride along.
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });

  if (!response.ok) {
    // エラーボディは { code, message }。code が無ければ fallback で空にしておき、
    // 呼び出し側は code と status の両方で判定できるようにする。
    let code: string | undefined;
    let message = `${init?.method ?? "GET"} ${path} failed with ${response.status}`;
    try {
      const body = (await response.json()) as { code?: string; message?: string };
      code = body.code;
      if (body.message) message = body.message;
    } catch {
      // ボディが JSON でなければ status だけのエラーに落とす。
    }
    throw new ApiError(response.status, message, code);
  }

  return (await response.json()) as T;
}

/** SWR fetcher. The key is the API path, so it stays stable and readable. */
export const fetcher = <T>(path: string): Promise<T> => apiFetch<T>(path);

export type RoomPhase =
  | "collecting"
  | "confirmed"
  | "planning"
  | "selected"
  | "traveling"
  | "done";

export type RoomSummary = {
  room_id: string;
  title: string;
  date: string;
  area_name: string | null;
  headcount: number;
  joined_count: number;
  phase: RoomPhase;
};

type RoomsResponse = {
  rooms: RoomSummary[];
};

/** 自分が参加しているルームの一覧を返す。未実装ならエラーを投げる。 */
export function fetchRooms(): Promise<RoomSummary[]> {
  return apiFetch<RoomsResponse>("/rooms").then((data) => data.rooms);
}

/** この旅の目的（B-205）。ルーム単位の意向で、未入力は空配列で返る。 */
export type Purpose = {
  places: string[];
  activities: string[];
  foods: string[];
};

/** ルーム詳細。`docs/api.md` 4-2 準拠。members[] は含めない（匿名性原則2）。
 * invite_code / invite_url は幹事のみ非null（匿名性原則1,2）。 */
export type RoomDetail = {
  room_id: string;
  title: string;
  date: string;
  area: string | null;
  area_name: string | null;
  headcount: number;
  joined_count: number;
  answered_count: number;
  is_organizer: boolean;
  my_answered: boolean;
  plans_ready: boolean;
  selected_plan_id: string | null;
  phase: RoomPhase;
  purpose: Purpose;
  invite_code: string | null;
  invite_url: string | null;
};

/** B-204 メンバー確定のレスポンス。誰が未回答かは返さない（匿名性原則2）。 */
export type ConfirmResult = {
  phase: "confirmed";
  member_count: number;
  answered_count: number;
  unanswered_count: number;
};

/** 目的アンケートを保存する（幹事のみ・collecting 中のみ）。保存値をエコーバックする。 */
export function savePurpose(
  roomId: string,
  purpose: Purpose,
): Promise<Purpose> {
  return apiFetch<Purpose>(`/rooms/${roomId}/purpose`, {
    method: "PUT",
    body: JSON.stringify(purpose),
  });
}

/* ------- 行き先（S-503） ------- */

/** 行き先マスタ（frontend に持つ表示マスタ。backend の AREA_NAMES と揃える）。 */
export const AREAS: { code: string; name: string }[] = [
  { code: "atami", name: "熱海" },
  { code: "hakone", name: "箱根" },
  { code: "kawagoe", name: "川越" },
];

/** PUT /rooms/{id}/area のレスポンス。 */
export type AreaResult = {
  area: string;
  area_name: string;
};

/** 行き先を保存する（幹事のみ・collecting 中のみ）。area はコードを受付ける。 */
export function saveArea(roomId: string, area: string): Promise<AreaResult> {
  return apiFetch<AreaResult>(`/rooms/${roomId}/area`, {
    method: "PUT",
    body: JSON.stringify({ area }),
  });
}

/** メンバー確定を行う（幹事のみ）。回答が1件も無いと 422 になる。 */
export function confirmRoom(roomId: string): Promise<ConfirmResult> {
  return apiFetch<ConfirmResult>(`/rooms/${roomId}/confirm`, {
    method: "POST",
  });
}

/** ルーム詳細を取得する。件数のみで、メンバー情報は返さない。 */
export function fetchRoom(roomId: string): Promise<RoomDetail> {
  return apiFetch<RoomDetail>(`/rooms/${roomId}`);
}

/** 参加者一覧の表示名。`GET /rooms/{id}/members`（合意済みの匿名性緩和）。 */
export type MemberItem = {
  display_name: string;
};

export type MembersResponse = {
  members: MemberItem[];
};

/** 参加者一覧を取得する。表示名のみ（制約・歩数は返らない）。 */
export function fetchRoomMembers(roomId: string): Promise<MemberItem[]> {
  return apiFetch<MembersResponse>(`/rooms/${roomId}/members`).then(
    (data) => data.members,
  );
}

export type Session = {
  authenticated: boolean;
  user_id: string | null;
  display_name: string | null;
  has_profile: boolean;
};

export type LoginResult = {
  user_id: string;
  display_name: string;
};

/** SWR key for the session. The front-end initialisation always reads this. */
export const SESSION_KEY = "/auth/session";

export function login(userId: string): Promise<LoginResult> {
  return apiFetch<LoginResult>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ user_id: userId }),
  });
}

export function logout(): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>("/auth/logout", { method: "POST" });
}

export type DemoUser = {
  user_id: string;
  display_name: string;
};

export type UsersResponse = {
  users: DemoUser[];
};

/** SWR key for the demo account list shown on the login screen. */
export const USERS_KEY = "/auth/users";

/** 回答に使う人体部位。`BodyPart`（api.md）のうち画面で出す5種のみ。 */
export type BodyPart =
  | "eye"
  | "shoulder"
  | "lower_back"
  | "knee"
  | "foot";

export type ConstraintAnswers = {
  walk_limit_min: number;
  stairs_ok: boolean;
  toilet_frequent: boolean;
  hearing_support: boolean;
  break_every_min: number;
};

export type ConstraintResult = {
  accepted: boolean;
  answered_count: number;
  message: string;
};

export type PutConstraintBody =
  | { use_my_profile: true }
  | {
      source: "tap";
      tapped_parts: BodyPart[];
      answers: ConstraintAnswers;
      save_to_profile: boolean;
    };

/** 制約回答を送信する。レスポンスはエコーバックせず、messageのみ完了表示に使う。 */
export function putConstraint(
  roomId: string,
  body: PutConstraintBody,
): Promise<ConstraintResult> {
  return apiFetch<ConstraintResult>(
    `/rooms/${roomId}/members/me/constraint`,
    { method: "PUT", body: JSON.stringify(body) },
  );
}

/** 生成済みルーム。作成者がレスポンスで受け取る。 */
export type Room = {
  room_id: string;
  invite_token: string;
  invite_url: string;
  invite_code: string;
  phase: "collecting";
  expires_at: string;
};

/**
 * POST /rooms のペイロード。
 * area / budget / activity / nights はモックデータが無い間のフォールバック値。
 * モックが定義されたら backend/data に合わせて差し替える。
 */
export type CreateRoomPayload = {
  title?: string | null;
  date: string;
  headcount: number;
  budget_per_person: number;
  area?: string;
  activity?: "onsen";
  nights?: number;
};

/** ルームを作成する。二重押下に備え Idempotency-Key を付ける。 */
export function createRoom(
  payload: CreateRoomPayload,
): Promise<Room> {
  return apiFetch<Room>("/rooms", {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify(payload),
  });
}

/* ------- 参加導線 /join（F-106） ------- */

/** GET /invites/by-code/{code} のレスポンス。6桁番号 → invite_token を解決する。 */
export type InviteResolveResponse = {
  invite_token: string;
};

/** 6桁の参加番号を invite_token に解決する（`/j/{token}` へ遷移するために使う）。 */
export function resolveInviteByCode(code: string): Promise<InviteResolveResponse> {
  return apiFetch<InviteResolveResponse>(`/invites/by-code/${code}`);
}

/* ------- プラン比較（F-203） ------- */

export type PlanLabel = "easy" | "standard" | "full";

export type Breakdown = {
  steps: number; // 歩
  move_min: number; // 分
  rests: number; // 回
  cost: number; // 円
  stairs_count: number; // 箇所（画面では表示しない）
};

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

export type TimelineItem = {
  index: number;
  day?: number;
  type: string;
  name: string;
  start_at: string;
  duration_min: number;
  steps?: number;
  stairs?: boolean;
  toilet?: boolean;
  indoor?: boolean;
  cost?: number;
  source?: string;
  bookable?: boolean;
  removable?: boolean;
};

export type HeatRisk = {
  from: string;
  to: string;
  wbgt: number;
  level: string;
};

export type Plan = {
  plan_id: string;
  label: PlanLabel;
  label_ja: string;
  burden_score: number;
  breakdown: Breakdown;
  why: string;
  hotel: PlanHotel | null;
  timeline: TimelineItem[];
  heat_risk: HeatRisk[];
};

export type Relaxation = {
  applied: boolean;
  steps: string[];
  message: string | null;
};

export type Excluded = {
  hotels: number;
  spots: number;
  reason_top: string;
};

export type GroupSummary = {
  based_on: string; // 例: "参加者4名の回答"
  max_walk_min?: number;
  stairs_ok?: boolean;
  break_every_min?: number;
  toilet_priority?: boolean;
};

export type PlanResponse = {
  generated_at: string;
  group_summary: GroupSummary;
  relaxation: Relaxation;
  excluded: Excluded;
  plans: Plan[];
};

export type SelectionResult = {
  selected_plan_id: string;
  phase: "selected";
  booking: { status: "mock"; message: string };
};

export type RestInsertResponse = {
  plan_id: string;
  burden_score: number;
  breakdown: Breakdown;
  inserted: TimelineItem;
  timeline: TimelineItem[];
};

/** GET /rooms/{id}/plans。SWR の fetcher 経由では `/rooms/{id}/plans` を key にする。 */
export function fetchPlans(roomId: string): Promise<PlanResponse> {
  return apiFetch<PlanResponse>(`/rooms/${roomId}/plans`);
}

/** POST /rooms/{id}/selection。幹事のみ許可（誤って権限が無ければ backend が 403）。二重送信防止のため Idempotency-Key を付ける。 */
export function selectPlan(
  roomId: string,
  planId: string,
  addRestCount = 0,
): Promise<SelectionResult> {
  return apiFetch<SelectionResult>(`/rooms/${roomId}/selection`, {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ plan_id: planId, add_rest_count: addRestCount }),
  });
}

/** POST /rooms/{id}/plans/{pid}/rests の挿入位置。after_index か insert_at（HH:MM）のどちらか。 */
export type RestInsertPosition = { afterIndex: number } | { insertAt: string };

/** 確定した旅程へ休憩を追加する。afterIndex なら区間後に、insertAt なら時刻の位置（途中なら2分割）に挿入。
 *  position を省略すると、バックエンドが負担スコア最小になるスポットの境目へ自動挿入する。
 *  未確定プラン（比較段階の3案）は position を渡さず count を渡す。count は「最初の検索結果に
 *  何回ぶん休憩を足すか（累積）」で、使った実在スポットは除外される。 */
export function insertRest(
  roomId: string,
  planId: string,
  position?: RestInsertPosition,
  durationMin = 30,
  count?: number,
): Promise<RestInsertResponse> {
  const body: Record<string, unknown> = { duration_min: durationMin };
  if (count !== undefined && count >= 1) {
    body.count = count;
  }
  if (position && "afterIndex" in position) {
    body.after_index = position.afterIndex;
  } else if (position) {
    body.insert_at = position.insertAt;
  }
  return apiFetch<RestInsertResponse>(
    `/rooms/${roomId}/plans/${planId}/rests`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
}

/* ------- 当日画面（F-301） ------- */

/** GET /rooms/{id}/live のイベント種別。`docs/api.md` §schema EventType のうち live で使う4種。 */
export type LiveEventType =
  | "rest_suggestion"
  | "pace_gap"
  | "heat_warning"
  | "weather_change";

/** 当日のリアルタイム通知。`GET /live` の events[]. 最新1件を画面に出す。 */
export type LiveEventAction = {
  label: string;
  spot_id?: string | null;
  endpoint?: string | null;
};

/** 当日のリアルタイム通知。`GET /live` の events[]. 最新1件を画面に出す。 */
export type LiveEvent = {
  event_id: string;
  type: LiveEventType;
  created_at: string;
  message: string;
  action: LiveEventAction | null;
};

/** 本人の状態。api.md の値（他人とは共有しない）。 */
export type LiveState = {
  cumulative_steps: number;
  since_last_rest_min: number;
};

/** GET /rooms/{id}/live のレスポンス。`next_since` を次回の ?since= に渡す。 */
export type LiveResponse = {
  server_time: string;
  events: LiveEvent[];
  next_since: string;
  state: LiveState;
};

/** 当日の「きょうのながれ」で各行程を塗る状態。 */
export type TodayStepState = "past" | "current" | "future";

// 時間演算の純関数は src/lib/time.ts に分離。ここでは API 利用者向けに再 export する。
// 型（TimelineItem / TodayStepState）は api.ts に残し、time.ts が api.ts から import する（循環を防ぐ）。
export { nameToTodayStepState } from "./time";

/** GET /rooms/{id}/live。since が null なら ?since を付けない（初回）。 */
export function fetchLive(roomId: string, since: string | null): Promise<LiveResponse> {
  const path = since ? `/rooms/${roomId}/live?since=${since}` : `/rooms/${roomId}/live`;
  return apiFetch<LiveResponse>(path);
}

/* ------- 操作卓（F-302 / _mock） ------- */

/** 当日通知イベント種別（docs/api.md §7 準拠）。画面表示は個人名を含まない文字列。 */
export type MockEventType =
  | "rest_suggestion"
  | "pace_gap"
  | "heat_warning"
  | "weather_change";

/** POST /_mock/steps のリクエスト。`member_index` が null なら全員に加算する。 */
export type MockStepsBody = {
  room_id: string;
  member_index?: number | null; // null で全員
  add_steps: number;
};

/** POST /_mock/clock のリクエスト。`advance_min` で仮想時刻を前進させる。 */
export type MockClockBody = {
  room_id: string;
  advance_min: number;
};

/** POST /_mock/reset のレスポンス。デモデータを初期状態に戻す。 */
export type MockResetResult = { reset: boolean };

/** POST /_mock/rest のリクエスト。休憩案内イベントを強制発火する（デモ用・何度でも発火）。 */
export type MockRestBody = {
  room_id: string;
};

export type MockRestResult = {
  event_type: MockEventType;
  message: string;
  action?: LiveEventAction | null;
  triggered: boolean;
};

export type MockStepsResult = {
  cumulative_steps: number[];
  triggered_events: MockEventType[];
};

export type MockClockResult = {
  server_time: string;
  triggered_events: MockEventType[];
};

/** POST /_mock/steps。デモ用の歩数注入。 */
export function addMockSteps(body: MockStepsBody): Promise<MockStepsResult> {
  return apiFetch<MockStepsResult>("/_mock/steps", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** POST /_mock/clock。デモ用の仮想時刻を前進させる（phase を traveling に切り替える用途も兼ねる）。 */
export function advanceMockClock(body: MockClockBody): Promise<MockClockResult> {
  return apiFetch<MockClockResult>("/_mock/clock", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** POST /_mock/reset。デモデータを初期状態に戻す。 */
export function resetMock(): Promise<MockResetResult> {
  return apiFetch<MockResetResult>("/_mock/reset", { method: "POST" });
}

/** POST /_mock/rest。デモ用に休憩案内イベントを強制発火する（操作卓）。 */
export function forceRest(body: MockRestBody): Promise<MockRestResult> {
  return apiFetch<MockRestResult>("/_mock/rest", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/* ------- 振り返り（F-402） ------- */

/** 旅後のフィードバック。`docs/api.md` 6-3 準拠。body は feeling のみ（設問追加はしない）。 */
export type ReviewFeeling = "just_right" | "a_bit_hard" | "easy";

export type ReviewResult = {
  accepted: boolean;
  // api.md では固定「次回はもう少し短めにご提案します」。画面では使わない（feeling から文言決定）。
  message: string;
  profile_updated: boolean;
};

/** POST /rooms/{id}/reviews。二重送信防止のため Idempotency-Key を付ける。 */
export function submitReview(
  roomId: string,
  feeling: ReviewFeeling,
): Promise<ReviewResult> {
  return apiFetch<ReviewResult>(`/rooms/${roomId}/reviews`, {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ feeling }),
  });
}
