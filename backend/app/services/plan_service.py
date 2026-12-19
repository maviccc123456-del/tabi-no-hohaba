import json
import os
from datetime import date, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.phases import PHASE_DONE, PHASE_SELECTED, PHASE_TRAVELING
from app.core.plans import (
    DAY_START_TIME,
    PLAN_ID_EASY,
    PLAN_ID_FULL,
    PLAN_ID_STD,
)
from app.models.member import Member
from app.models.room import Room

# 歩行許容時間（分）を「1日の歩行総量（歩）」に換算する係数。
# walk_limit_min は「連続して歩ける時間」だが、休憩を挟んで1日を巡るため、
# 1分あたりの歩数を実歩行情報よりやや大きめに取り、1日の観光量を埋める。
STEPS_PER_MIN = 150
START_TIME = DAY_START_TIME
REST_DURATION = 30

# 宿選定のバス距離しきい値（m）
BATH_CLOSE_M = 40
BATH_FAR_M = 80
# 未知区間の移動時間の既定値（分）
DEFAULT_MOVE_MIN = 5
# 緩和段階4での歩行上限の上乗せ（分）
RELAX_WALK_EXTRA_MIN = 5
# 昼食（お昼ごはん）の時間（分）と挿入時刻（午前0時からの分数）
LUNCH_DURATION_MIN = 60
LUNCH_TIME_MIN = 11 * 60 + 30
# 宿のチェックイン・チェックアウトに要する時間（分）
HOTEL_ARRIVE_MIN = 20
HOTEL_LEAVE_MIN = 20

DEFAULT_CONSTRAINT = {
    "walk_limit_min": 30,
    "stairs_ok": True,
    "toilet_frequent": False,
    "hearing_support": False,
    "break_every_min": 90,
    "tapped_parts": [],
}

REL_EASY_COEF = 0.70
REL_STD_COEF = 0.85
REL_FULL_COEF = 1.00

PLAN_DEFS = [
    (PLAN_ID_EASY, "easy", "ゆったり", REL_EASY_COEF, "最も歩行の短い方に合わせています"),
    (PLAN_ID_STD, "standard", "標準", REL_STD_COEF, "全員が無理なく楽しめる標準のペースです"),
    (PLAN_ID_FULL, "full", "しっかり", REL_FULL_COEF, "しっかり観光したい方向けです"),
]

RELAX_KEYS: dict[int, str] = {
    1: "shuttle_required",
    2: "room_meal",
    3: "bath_distance",
    4: "walk_limit",
}

RELAX_MESSAGES = {
    "shuttle_required": "条件に合う宿が少なかったため、送迎なしの宿も含めています。",
    "room_meal": "条件に合う宿が少なかったため、部屋食なしの宿も含めています。",
    "bath_distance": "条件に合う宿が少なかったため、お風呂が少し遠くても含めています。",
    "walk_limit": "希望の歩数では回れないため、少し歩数を広げています。",
}

# 休憩挿入（insert_rest）を許可するフェーズ
REST_INSERTABLE_PHASES = frozenset({PHASE_SELECTED, PHASE_TRAVELING, PHASE_DONE})

REASON_PRIORITY = ["階段あり", "風呂距離", "送迎なし", "部屋食なし", "予算", "時間枠"]


def _load_json(name: str) -> list[dict]:
    path = os.path.join(os.path.dirname(__file__), "..", "..", "data", name)
    with open(path, encoding="utf-8") as f:
        return json.load(f)


SPOTS = _load_json("spots.json")
HOTELS = _load_json("hotels.json")
DISTANCES: dict[tuple[str, str], int] = {}
for row in _load_json("steps.json"):
    DISTANCES[(row["from"], row["to"])] = row["distance_minutes"]
    DISTANCES[(row["to"], row["from"])] = row["distance_minutes"]


def _constraint_of(member: Member) -> dict:
    return member.constraint or DEFAULT_CONSTRAINT


def _fold(constraints: list[dict]) -> dict:
    return {
        "max_walk_min": min(c["walk_limit_min"] for c in constraints),
        "stairs_ok": all(c["stairs_ok"] for c in constraints),
        "break_every_min": min(c["break_every_min"] for c in constraints),
        "toilet_priority": any(c["toilet_frequent"] for c in constraints),
    }


def _eligible_spots(area: str, group: dict) -> list[dict]:
    result = []
    for s in SPOTS:
        if s["area"] != area:
            continue
        if (not group["stairs_ok"]) and s["stairs"]:
            continue
        if group["toilet_priority"] and (not s["toilet_available"]):
            continue
        result.append(s)
    return result


def suggest_rest_spot(area: str, members: list[Member]) -> dict | None:
    """休憩案表示用に、指定エリアの「休める場所」を1件選ぶ。

    カフェ・甘味処・足湯など（dining / onsen）から、集団条件（段差・トイレ）に合い、
    最も歩行負荷（steps）の低い1件を返す。見つからなければ None。
    """
    constraints = [{**DEFAULT_CONSTRAINT, **(m.constraint or {})} for m in members]
    group = _fold(constraints) if constraints else DEFAULT_CONSTRAINT
    eligible = [
        s
        for s in _eligible_spots(area, group)
        if s["category"] in ("dining", "onsen")
    ]
    if not eligible:
        return None
    best = min(eligible, key=lambda s: (s["steps"], s["sid"]))
    return {
        "label": best["name"],
        "spot_id": best["sid"],
        "endpoint": None,
    }


def _greedy_pick(spots: list[dict], budget_steps: int) -> list[dict]:
    ordered = sorted(spots, key=lambda s: (s["steps"], s["sid"]))
    chosen: list[dict] = []
    acc = 0
    for s in ordered:
        if acc + s["steps"] <= budget_steps:
            chosen.append(s)
            acc += s["steps"]
    return chosen


def _hotel_ok_level(h: dict, level: int) -> bool:
    bath = h.get("bath_distance_m") or 999
    if level == 0:
        return h.get("shuttle_available") and h.get("room_meal") and bath <= BATH_CLOSE_M
    if level == 1:
        return h.get("room_meal") and bath <= BATH_CLOSE_M
    if level == 2:
        return bath <= BATH_CLOSE_M
    return bath <= BATH_FAR_M


def filter_hotels(area: str, level: int | None = None) -> list[dict]:
    """Return hotels matching the B-202 relaxation level.

    ``level=None`` applies no personal constraints and is used by the public
    B-601 search. Keeping both paths here prevents the hotel rules from being
    duplicated by the search endpoint.
    """
    area_hotels = [h for h in HOTELS if h["area"] == area]
    if level is None:
        return area_hotels
    return [h for h in area_hotels if _hotel_ok_level(h, level)]


def _pick_hotel(area: str, level: int) -> dict | None:
    candidates = filter_hotels(area, level)
    if not candidates:
        return None
    return min(candidates, key=lambda h: (h["price"], h["hotel_id"]))


def _hotels_for_plans(area: str, level: int) -> list[dict]:
    """3プランそれぞれに「別の宿の写真」を出すため、エリア内の宿を安い順に返す。

    まず表示にふさわしい宿（当該段階で選べる宿）を優先し、3枚の別写真が確保できるまで
    段階的に緩和する。最低でもエリア内の全宿を返すので、3プランが同じ写真になることはない。
    """
    area_hotels = filter_hotels(area)
    chosen = filter_hotels(area, level)
    if len(chosen) < 3:
        for h in area_hotels:
            if h not in chosen:
                chosen.append(h)
    return sorted(chosen, key=lambda h: (h["price"], h["hotel_id"]))


def _minutes_from(clock_hm: str, add: int) -> str:
    hh, mm = clock_hm.split(":")
    total = (int(hh) * 60 + int(mm) + add) % (24 * 60)
    return f"{total // 60:02d}:{total % 60:02d}"


def _split_spots_for_days(spots: list[dict], nights: int) -> list[list[dict]]:
    """観光スポットを旅程の日数分に分割する。

    ``nights=0`` なら日帰り（1回）。``nights=1`` なら「午前〜昼〜夕方（1日目）」と
    「朝→帰路（2日目）」の2日に分ける。歩行負荷が偏らないよう市松に配り、
    1日目のほうが観光量が多くなるよう大きめの前半へ寄せる。
    """
    if nights <= 0:
        return [spots]
    days: list[list[dict]] = [[], []]
    # 小さい歩数（= 軽いスポット）から順に、前半7割は1日目、後半は2日目へ。
    split = max(1, int(len(spots) * 0.6))
    days[0] = spots[:split]
    days[1] = spots[split:]
    return days


def _build_day_timeline(
    group: dict,
    spots: list[dict],
    day: int,
    *,
    hotel_leave: bool = False,
    hotel_checkin: bool = False,
) -> list[dict]:
    """1日分のタイムラインを生成する。

    ``day`` はタイムライン上の「◯日目」ラベル。各日は ``START_TIME`` から始まり、
    体力に応じた休憩（``break_every_min``）とお昼ごはんを挟みながら昼過ぎ〜夕方まで
    回る。宿泊時は ``hotel_leave``（朝のチェックアウト）と ``hotel_checkin``（夕方の
    チェックイン）を日の端に置く。
    """
    items: list[dict] = []
    clock = START_TIME
    elapsed = 0
    break_every = group["break_every_min"]
    lunch_inserted = False

    if hotel_leave:
        items.append(
            {
                "type": "hotel",
                "name": "宿を出発（チェックアウト）",
                "start_at": clock,
                "duration_min": HOTEL_LEAVE_MIN,
                "day": day,
            }
        )
        clock = _minutes_from(clock, HOTEL_LEAVE_MIN)

    for idx, s in enumerate(spots):
        # 休憩：一定時間つづけて動いたら挟む
        if idx > 0 and break_every and elapsed >= break_every:
            items.append(
                {
                    "type": "rest",
                    "name": "休憩",
                    "start_at": clock,
                    "duration_min": REST_DURATION,
                    "day": day,
                }
            )
            clock = _minutes_from(clock, REST_DURATION)
            elapsed = 0
        # 昼食：お昼の時間帯に入る手前で1回挟む（スポットが少なくても旅程を一日に感じさせる）
        if (
            not lunch_inserted
            and _hm_to_min(clock) + s["stay_min"] >= LUNCH_TIME_MIN
            and _hm_to_min(clock) < LUNCH_TIME_MIN + 90
        ):
            items.append(
                {
                    "type": "rest",
                    "name": "お昼ごはん",
                    "start_at": clock,
                    "duration_min": LUNCH_DURATION_MIN,
                    "day": day,
                }
            )
            clock = _minutes_from(clock, LUNCH_DURATION_MIN)
            lunch_inserted = True
        items.append(
            {
                "type": "spot",
                "name": s["name"],
                "start_at": clock,
                "duration_min": s["stay_min"],
                "steps": s["steps"],
                "stairs": s["stairs"],
                "toilet": s["toilet_available"],
                "indoor": s["indoor"],
                "cost": s["cost"],
                "source": s["source"],
                "bookable": s["bookable"],
                "removable": True,
                "sid": s["sid"],
                "day": day,
            }
        )
        clock = _minutes_from(clock, s["stay_min"])
        elapsed += s["stay_min"]

    if hotel_checkin:
        items.append(
            {
                "type": "hotel",
                "name": "宿へ（チェックイン）",
                "start_at": clock,
                "duration_min": HOTEL_ARRIVE_MIN,
                "day": day,
            }
        )
    return items


def _move_min(spots: list[dict]) -> int:
    if len(spots) <= 1:
        return 0
    total = 0
    for a, b in zip(spots, spots[1:]):
        if a.get("sid") and a.get("sid") == b.get("sid"):
            continue
        total += DISTANCES.get((a["sid"], b["sid"]), DEFAULT_MOVE_MIN)
    return total


def _build_breakdown(spots: list[dict], timeline: list[dict], hotel: dict | None) -> dict:
    steps = sum(s["steps"] for s in spots)
    rests = sum(1 for it in timeline if it["type"] == "rest")
    stairs_count = sum(1 for s in spots if s["stairs"])
    # 費用は timeline 上の cost を持った要素（スポット＋休憩処など）を合算する。
    # 通常生成の休憩／宿アイテムは cost を持たないため、これまで通りスポット分のみになる。
    spot_cost = sum(it["cost"] for it in timeline if it.get("cost"))
    hotel_cost = hotel["price"] if hotel else 0
    return {
        "steps": steps,
        "move_min": _move_min(spots),
        "rests": rests,
        "cost": spot_cost + hotel_cost,
        "stairs_count": stairs_count,
    }


def _burden(breakdown: dict) -> int:
    raw = (
        (breakdown["steps"] / 100) * 1.0
        + breakdown["move_min"] * 0.5
        - breakdown["rests"] * 5
        + breakdown["stairs_count"] * 8
    )
    clipped = max(0, min(100, raw))
    return int(round(clipped))


def _build_hotel_payload(hotel: dict | None) -> dict | None:
    if hotel is None:
        return None
    return {
        "hotel_id": hotel["hotel_id"],
        "name": hotel["name"],
        "badges": hotel.get("badges", []),
        "badge_source": {},
        "bath_distance_m": hotel.get("bath_distance_m"),
        "price": hotel["price"],
        "image_url": hotel["image_url"],
    }


def search_hotels(area: str, travel_date: date) -> dict:
    """Search public mock hotels without applying a personal profile."""
    hotels = [
        payload
        for hotel in filter_hotels(area)
        if (payload := _build_hotel_payload(hotel)) is not None
    ]
    return {"area": area, "date": travel_date, "hotels": hotels}


def _excluded(area: str, group: dict, std_spot_count: int, nights: int) -> dict:
    area_spots = [s for s in SPOTS if s["area"] == area]
    area_hotels = [h for h in HOTELS if h["area"] == area]
    hotels = (len(area_hotels) - 1) if nights > 0 else 0
    spots = max(0, len(area_spots) - std_spot_count)

    reasons: dict[str, int] = {}
    if group["stairs_ok"] is not None and not group["stairs_ok"]:
        reasons["階段あり"] = sum(1 for s in area_spots if s["stairs"])
    if group["toilet_priority"]:
        reasons["トイレなし"] = sum(1 for s in area_spots if not s["toilet_available"])
    if nights > 0:
        reasons["送迎なし"] = sum(1 for h in area_hotels if not h.get("shuttle_available"))
        reasons["部屋食なし"] = sum(1 for h in area_hotels if not h.get("room_meal"))
    if reasons:
        max_count = max(reasons.values())
        top = next(
            r for r in REASON_PRIORITY + list(reasons) if reasons.get(r) == max_count
        )
        reason_top = f"{top}（{reasons[top]}件）"
    else:
        reason_top = "条件に合う候補があります（0件）"
    return {"hotels": hotels, "spots": spots, "reason_top": reason_top}


def generate_plans(db: Session, room: Room) -> dict:
    members = (
        db.query(Member).filter_by(room_id=room.room_id).order_by(Member.id).all()
    )
    constraints = [_constraint_of(m) for m in members]
    group_full = _fold(constraints)
    under_three = len(constraints) < 3

    max_walk = group_full["max_walk_min"]
    adopted_level = None
    for level in range(0, 5):
        walk = max_walk + (RELAX_WALK_EXTRA_MIN if level == 4 else 0)
        std_budget = int(walk * STEPS_PER_MIN * REL_STD_COEF)
        spots = _greedy_pick(_eligible_spots(room.area, group_full), std_budget)
        hotel_ok = _pick_hotel(room.area, level) is not None if room.nights > 0 else True
        if hotel_ok and len(spots) >= 3:
            adopted_level = level
            break
    if adopted_level is None:
        raise AppError(
            422,
            "NO_CANDIDATE",
            "条件に合う旅程が見つかりませんでした。日程を変えてお試しください",
        )

    applied = adopted_level > 0
    steps = [RELAX_KEYS[i] for i in range(1, adopted_level + 1)]
    first = steps[0] if steps else None
    message = RELAX_MESSAGES.get(first) if applied else None

    adopted_walk = max_walk + (RELAX_WALK_EXTRA_MIN if adopted_level == 4 else 0)
    # 3プランそれぞれに「別の宿」を持たせ、宿泊のときは写真を3枚とも違える。
    # easy→いちばん安い宿、full→少し手の込んだ宿 となるよう安い順に割り当てる。
    plan_hotels = _hotels_for_plans(room.area, adopted_level)

    plans = []
    std_spot_count = 0
    for plan_idx, (plan_id, label, label_ja, coef, why) in enumerate(PLAN_DEFS):
        budget = int(adopted_walk * STEPS_PER_MIN * coef)
        spots = _greedy_pick(_eligible_spots(room.area, group_full), budget)
        if plan_id == PLAN_ID_STD:
            std_spot_count = len(spots)

        # 複数日（宿泊）なら観光地を日ごとに分割し、1日目にチェックイン・2日目に
        # チェックアウトを置いて「1日目 / 2日目」の旅程にする。
        day_spots = _split_spots_for_days(spots, room.nights)
        day_items = []
        for day_index, day_spots_list in enumerate(day_spots, start=1):
            is_first_day = day_index == 1
            day_items.extend(
                _build_day_timeline(
                    group_full,
                    day_spots_list,
                    day_index,
                    hotel_leave=room.nights > 0 and not is_first_day,
                    # 1日目の終わりに宿へチェックイン。2日目はチェックアウトから始まるので入れない。
                    hotel_checkin=room.nights > 0 and is_first_day,
                )
            )

        items = []
        for it in day_items:
            item = dict(it)
            item["index"] = len(items)
            items.append(item)

        hotel = plan_hotels[plan_idx] if room.nights > 0 and plan_hotels else None
        breakdown = _build_breakdown(spots, items, _build_hotel_payload(hotel))
        plans.append(
            {
                "plan_id": plan_id,
                "label": label,
                "label_ja": label_ja,
                "burden_score": _burden(breakdown),
                "breakdown": breakdown,
                "why": why,
                "hotel": _build_hotel_payload(hotel),
                "timeline": items,
                "heat_risk": [],
            }
        )

    # 休憩追加（insert_rest）が保存した確定プランのタイムラインがあれば、
    # 再生成結果を上書きしてリロード後も休憩が残るようにする。
    if room.selected_plan_id and room.selected_timeline:
        for p in plans:
            if p["plan_id"] == room.selected_plan_id:
                p["timeline"] = [dict(it) for it in room.selected_timeline]
                breakdown = _breakdown_from_timeline(p["timeline"], p["hotel"])
                p["breakdown"] = breakdown
                p["burden_score"] = _burden(breakdown)
                break

    group_summary = {"based_on": f"参加者{len(constraints)}名の回答"}
    if not under_three:
        group_summary.update(
            {
                "max_walk_min": group_full["max_walk_min"],
                "stairs_ok": group_full["stairs_ok"],
                "break_every_min": group_full["break_every_min"],
                "toilet_priority": group_full["toilet_priority"],
            }
        )

    excluded = _excluded(room.area, group_full, std_spot_count, room.nights)

    return {
        "generated_at": datetime.now().isoformat(),
        "group_summary": group_summary,
        "relaxation": {"applied": applied, "steps": steps, "message": message},
        "excluded": excluded,
        "plans": plans,
    }


def _pick_rest_spot(area: str, timeline: list[dict]) -> dict:
    used_names = {
        it["name"] for it in timeline if it.get("type") in ("spot", "rest")
    }
    candidates = [
        s
        for s in SPOTS
        if s["area"] == area and s.get("bookable") and s["name"] not in used_names
    ]
    if not candidates:
        raise AppError(409, "NO_REST_SPOT", "休憩にできるスポットがありませんでした")
    return min(candidates, key=lambda s: (s["steps"], s["sid"]))


def _insert_at_index(
    timeline: list[dict], after_index: int, duration_min: int, spot: dict
) -> tuple[list[dict], dict]:
    """指定 index の直後に休憩を挿入し、index を振り直して (新timeline, 挿入rest) を返す。"""
    timeline = [dict(it) for it in timeline]
    inserted = _rest_item(
        spot,
        timeline[after_index]["start_at"],
        duration_min,
        timeline[after_index].get("day"),
    )
    timeline.insert(after_index + 1, inserted)
    for idx, it in enumerate(timeline):
        it["index"] = idx
    return timeline, inserted


def _auto_rest_index(
    timeline: list[dict], duration_min: int, spot: dict
) -> int:
    """自動挿入位置を決める。スポットの境目（0..len-1）それぞれに休憩を置いた
    負担スコアを比較し、最小になる index（同点なら最小 index）を返す。"""
    best_index = 0
    best_burden = None
    for candidate in range(len(timeline)):
        trial, _ = _insert_at_index(timeline, candidate, duration_min, spot)
        bd = _breakdown_from_timeline(trial, None)
        burden = _burden(bd)
        if best_burden is None or burden < best_burden:
            best_burden = burden
            best_index = candidate
    return best_index


def _breakdown_from_timeline(timeline: list[dict], hotel: dict | None) -> dict:
    spots = [dict(it) for it in timeline if it.get("steps")]
    return _build_breakdown(spots, timeline, hotel)


def _hm_to_min(hhmm: str) -> int:
    hh, mm = hhmm.split(":")
    return int(hh) * 60 + int(mm)


def _min_to_hm(total_min: int) -> str:
    hh = (total_min // 60) % 24
    mm = total_min % 60
    return f"{hh:02d}:{mm:02d}"


def _item_end_min(it: dict) -> int:
    return _hm_to_min(it["start_at"]) + it["duration_min"]


def _rest_item(
    spot: dict, start_at: str, duration_min: int, day: int | None = None
) -> dict:
    item = {
        "type": "rest",
        "name": spot["name"],
        "start_at": start_at,
        "duration_min": duration_min,
        # 休憩は低負担。グラフでは「谷」になり、breakdown.steps にも数えない（歩行0）。
        # 料金（休憩処の利用料）は費用に含めるため cost は残す。
        "steps": 0,
        "stairs": spot["stairs"],
        "toilet": spot["toilet_available"],
        "indoor": spot["indoor"],
        "cost": spot["cost"],
        "source": spot["source"],
        "bookable": True,
        "removable": True,
        "sid": spot["sid"],
    }
    if day is not None:
        item["day"] = day
    return item


def _insert_at_time(
    timeline: list[dict], insert_at: str, duration_min: int, spot: dict
) -> tuple[int, list[dict], dict]:
    """insert_at（HH:MM）をもとに休憩を挿入する。

    返り値は (rest を置く index, 分割・挿入後の timeline, 挿入する rest item)。
    行程の途中ならその spot を「前半・休憩・後半」の3つに分割する。休憩は
    **行程に追加**される（1日の長さが休憩分だけ伸びる）ため、以降の同日程の
    項目は開始時刻を休憩分だけ後ろへずらす。時刻が行程の境界と一致していれば
    単純挿入になる。
    """
    target_min = _hm_to_min(insert_at)

    for i, it in enumerate(timeline):
        start = _hm_to_min(it["start_at"])
        end = start + it["duration_min"]
        if it["type"] != "spot":
            continue
        if not (start < target_min < end):
            continue

        split_day = it.get("day")
        head_min = target_min - start
        tail_dur = end - target_min
        if tail_dur <= 0:
            continue

        rest = _rest_item(spot, insert_at, duration_min, split_day)
        head = dict(it)
        head["duration_min"] = head_min
        tail = dict(it)
        tail["start_at"] = _min_to_hm(target_min + duration_min)
        tail["duration_min"] = tail_dur

        # 元スポットの歩数を前半・後半で時間割にして分ける。合計は元のまま
        # （breakdown.steps への二重計上なし）で、後半も休憩で途切れず負担として描かせる。
        total_steps = it.get("steps") or 0
        total_dur = head_min + tail_dur
        if total_steps > 0 and total_dur > 0:
            head["steps"] = round(total_steps * head_min / total_dur)
            tail["steps"] = total_steps - head["steps"]
        else:
            head["steps"] = 0
            tail["steps"] = 0

        new_timeline: list[dict] = timeline[:i] + [head, rest, tail]
        # 同日の後続行程は休憩分だけ後ろへずらす（別日は時刻が独立なのでそのまま）。
        for after in timeline[i + 1 :]:
            item = dict(after)
            if item.get("day") == split_day:
                item["start_at"] = _min_to_hm(
                    _hm_to_min(after["start_at"]) + duration_min
                )
            new_timeline.append(item)
        return i + 1, new_timeline, rest

    # どの行程の途中にも入らない（時刻が境界 or 範囲外）場合は、
    # 直前の行程の直後に insert_at の時刻で単純挿入する。
    before_index = 0
    for i, it in enumerate(timeline):
        if _item_end_min(it) <= target_min:
            before_index = i
    day = timeline[before_index].get("day") if timeline else None
    rest = _rest_item(spot, insert_at, duration_min, day)
    rest["start_at"] = insert_at
    timeline.insert(before_index + 1, rest)
    return before_index + 1, timeline, rest


def _backfill_selected_timeline(db: Session, room: Room, plan_id: str) -> None:
    """selected_timeline が NULL の古いデータを、プラン生成結果から補完する。

    selection 実装より前に確定されたルームは selected_plan_id / phase は
    設定済みでも selected_timeline が NULL のまま残っている。この状態だと
    休憩挿入が NOT_SELECTED で拒否されるため、確定プランのタイムラインを
    再生成して DB に保存する。新しい selection 経由のルームには影響しない。
    """
    plans_data = generate_plans(db, room)
    selected_plan = next(
        (p for p in plans_data["plans"] if p["plan_id"] == plan_id), None
    )
    if selected_plan is None or selected_plan["timeline"] is None:
        raise AppError(422, "NOT_SELECTED", "先に旅程を確定してください")
    room.selected_timeline = selected_plan["timeline"]
    db.commit()
    db.refresh(room)


def apply_rest_count(
    room: Room, timeline: list[dict], duration_min: int = 30, count: int = 1
) -> tuple[list[dict], dict | None]:
    """未確定プランの素のタイムラインへ、自動挿入で休憩を count 回重ねる。

    使ったスポット（spot / rest）を除外しながら `_auto_rest_index` で負担最小の
    境目を選び、`_insert_at_index` で挿入する。候補が尽きたら `_pick_rest_spot`
    が 409 NO_REST_SPOT を上げる（DB非保存のため部分反映は発生しない）。
    返すのは (挿入後タイムライン, 最後に挿入した休憩)。count=0 は無変換。
    """
    current = [dict(it) for it in timeline]
    inserted: dict | None = None
    for _ in range(count):
        spot = _pick_rest_spot(room.area, current)
        after_index = _auto_rest_index(current, duration_min, spot)
        current, inserted = _insert_at_index(current, after_index, duration_min, spot)
    return current, inserted


def _selected_hotel(db: Session, room: Room, plan_id: str) -> dict | None:
    """確定プランの宿情報（料金を含むペイロード）を再生成から引く。

    確定時の宿代はタイムラインに載らないため、休憩追加後の費用に宿代を
    含め直すために使う。GET /plans でも同じ再生成結果が返るため表示と一致する。
    """
    plans_data = generate_plans(db, room)
    target = next(
        (p for p in plans_data["plans"] if p["plan_id"] == plan_id), None
    )
    return target["hotel"] if target else None


def insert_rest(
    db: Session, room: Room, plan_id: str, user_id: str,
    after_index: int | None = None, insert_at: str | None = None,
    duration_min: int = 30, count: int = 1,
) -> dict:
    membership = db.scalar(
        select(Member).where(Member.room_id == room.room_id, Member.user_id == user_id)
    )
    if membership is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")

    if not (15 <= duration_min <= 60):
        raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください")

    if after_index is not None and insert_at is not None:
        raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください")

    persist = room.selected_plan_id is not None and room.phase in REST_INSERTABLE_PHASES
    if persist:
        if count != 1:
            # count（累積）は未確定プラン向け。確定プランは位置指定で1件ずつ挿入する。
            raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください")
        if room.selected_timeline is None:
            _backfill_selected_timeline(db, room, room.selected_plan_id)
        if plan_id != room.selected_plan_id:
            raise AppError(404, "PLAN_NOT_FOUND", "この旅程は見つかりませんでした")

        timeline = [dict(it) for it in room.selected_timeline]
        # 確定プランの宿代はタイムラインには載っていないため、再生成から宿情報を引いて足す。
        hotel = _selected_hotel(db, room, room.selected_plan_id)

        spot = _pick_rest_spot(room.area, timeline)

        if after_index is None and insert_at is None:
            after_index = _auto_rest_index(timeline, duration_min, spot)

        if after_index is not None:
            if not (0 <= after_index <= len(timeline) - 1):
                raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください")
            reindexed, inserted = _insert_at_index(
                timeline, after_index, duration_min, spot
            )
        else:
            _, reindexed, inserted = _insert_at_time(
                timeline, insert_at, duration_min, spot
            )
            reindexed = [dict(it) for it in reindexed]
            for idx, it in enumerate(reindexed):
                it["index"] = idx
            # inserted は reindexed 内の当該 rest を参照して index を反映する
            for it in reindexed:
                if (
                    it["type"] == "rest"
                    and it["name"] == inserted["name"]
                    and it["start_at"] == inserted["start_at"]
                ):
                    inserted = it
                    break

        breakdown = _breakdown_from_timeline(reindexed, hotel)
        burden = _burden(breakdown)

        room.selected_timeline = reindexed
        try:
            db.commit()
        except Exception:
            db.rollback()
            raise
        db.refresh(room)

        return {
            "plan_id": plan_id,
            "burden_score": burden,
            "breakdown": breakdown,
            "inserted": inserted,
            "timeline": reindexed,
        }

    # --- 未確定プラン（比較段階の3案）: count で累積 ---
    if after_index is not None or insert_at is not None:
        # 未確定は位置指定を送らず count だけ渡す。
        raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください")

    plans_data = generate_plans(db, room)
    target = next(
        (p for p in plans_data["plans"] if p["plan_id"] == plan_id), None
    )
    if target is None or target["timeline"] is None:
        raise AppError(404, "PLAN_NOT_FOUND", "この旅程は見つかりませんでした")
    timeline = [dict(it) for it in target["timeline"]]
    hotel = target["hotel"]

    # count 回、「使ったスポットを除外しながら」自動挿入を繰り返す。
    timeline, inserted = apply_rest_count(room, timeline, duration_min, count)

    breakdown = _breakdown_from_timeline(timeline, hotel)
    burden = _burden(breakdown)

    return {
        "plan_id": plan_id,
        "burden_score": burden,
        "breakdown": breakdown,
        "inserted": inserted,
        "timeline": timeline,
    }
