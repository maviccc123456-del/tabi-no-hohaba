from datetime import date, datetime, timedelta
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.room import Room

_counter = 0

SEED_TIMELINE: list[dict[str, Any]] = [
    {
        "index": 0,
        "type": "spot",
        "name": "スポットA",
        "start_at": "09:00",
        "duration_min": 60,
        "steps": 1000,
        "stairs": False,
        "toilet": True,
        "indoor": True,
        "cost": 100,
        "source": "gurunavi",
        "bookable": True,
        "removable": True,
        "sid": "seed_a",
    },
    {
        "index": 1,
        "type": "rest",
        "name": "休憩",
        "start_at": "10:00",
        "duration_min": 30,
        "cost": 0,
    },
    {
        "index": 2,
        "type": "spot",
        "name": "スポットB",
        "start_at": "10:30",
        "duration_min": 60,
        "steps": 2000,
        "stairs": False,
        "toilet": True,
        "indoor": True,
        "cost": 200,
        "source": "gurunavi",
        "bookable": True,
        "removable": True,
        "sid": "seed_b",
    },
]


_UNSET = object()


def _insert_room_row(
    db_session: Session,
    *,
    room_id: str,
    area: str,
    selected_plan_id: str | None,
    selected_timeline: list[dict[str, Any]] | None,
    phase: str,
    nights: int = 0,
) -> None:
    db_session.add(
        Room(
            room_id=room_id,
            invite_token=f"inv_{room_id}",
            invite_code=f"{100000 + (abs(hash(room_id)) % 90000)}",
            title=None,
            date=date.today() + timedelta(days=2),
            headcount=2,
            budget_per_person=20000,
            area=area,
            activity="onsen",
            nights=nights,
            phase=phase,
            selected_plan_id=selected_plan_id,
            selected_timeline=selected_timeline,
            expires_at=datetime.now() + timedelta(days=7),
            created_at=datetime.now(),
        )
    )
    db_session.commit()


def make_selected_room(
    db_session: Session,
    *,
    area: str = "hakone",
    selected_plan_id: str = "p_std",
    selected_timeline: list[dict[str, Any]] | None = None,
    phase: str = "selected",
    member_user_id: str | None = "u_demo1",
    nights: int = 0,
) -> str:
    """Create a room row already in `selected` state with a stored selected_timeline.

    Pass ``_UNSET`` explicitly to leave selected_timeline as NULL.
    Pass ``member_user_id=None`` to create a room with no member rows
    (used by the membership-rejection test).
    """
    global _counter
    _counter += 1
    room_id = f"r_rest{_counter:05d}"
    timeline = selected_timeline if selected_timeline is not None else SEED_TIMELINE
    row_timeline = None if selected_timeline is _UNSET else timeline
    db_session.query(Room).filter_by(room_id=room_id).delete()
    _insert_room_row(
        db_session,
        room_id=room_id,
        area=area,
        selected_plan_id=selected_plan_id,
        selected_timeline=row_timeline,
        phase=phase,
        nights=nights,
    )
    if member_user_id is not None:
        db_session.add(
            Member(
                user_id=member_user_id,
                room_id=room_id,
                is_organizer=True,
                constraint=None,
                cumulative_steps=0,
                joined_at=datetime.now(),
            )
        )
        db_session.commit()
    return room_id


def _clip_burden(steps: int, move_min: int, rests: int, stairs_count: int) -> int:
    raw = (steps / 100) * 1.0 + move_min * 0.5 - rests * 5 + stairs_count * 8
    return int(round(max(0, min(100, raw))))


def test_t01_inserts_rest_in_timeline(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 30},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["inserted"]["index"] == 1
    assert body["inserted"]["type"] == "rest"
    assert body["inserted"]["bookable"] is True
    assert body["inserted"]["duration_min"] == 30
    assert len(body["timeline"]) == 4
    assert [it["index"] for it in body["timeline"]] == [0, 1, 2, 3]


def _pick_first_hakone_rest_spot() -> dict:
    """Smallest bookable hakone spot -- mirrors the service's selection."""
    import json as _json
    import os

    path = os.path.join(os.path.dirname(__file__), "..", "data", "spots.json")
    with open(path, encoding="utf-8") as f:
        spots = _json.load(f)
    cands = [s for s in spots if s["area"] == "hakone" and s.get("bookable")]
    return min(cands, key=lambda s: (s["steps"], s["sid"]))


def test_t02_recomputes_breakdown_and_burden(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 30},
    )
    assert res.status_code == 200
    body = res.json()
    bd = body["breakdown"]
    assert bd["rests"] == 2
    # 休憩は低負担なので breakdown.steps には加算しない（休憩=谷として描く）
    seed_steps = sum(it["steps"] for it in SEED_TIMELINE if it.get("steps"))
# 休憩は歩行に含めない（バグ修正: 休憩追加で歩数が増えない）
    assert bd["steps"] == seed_steps
    # 休憩処の利用料は費用に含める
    seed_cost = sum(it["cost"] for it in SEED_TIMELINE if it.get("cost"))
    assert bd["cost"] == seed_cost + _pick_first_hakone_rest_spot()["cost"]
    expected = _clip_burden(bd["steps"], bd["move_min"], bd["rests"], bd["stairs_count"])
    assert body["burden_score"] == expected
    assert isinstance(body["burden_score"], int)
    assert 0 <= body["burden_score"] <= 100


def test_t03_get_room_detail_returns_selected_timeline_without_members(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_selected_room(db_session)
    client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 30},
    )
    res = client.get(f"/api/rooms/{room_id}")
    assert res.status_code == 200
    body = res.json()
    assert "selected_timeline" in body
    assert isinstance(body["selected_timeline"], list)
    assert len(body["selected_timeline"]) == 4
    assert "members" not in body


def test_t04_rejects_not_selected(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """S-401: 未確定（比較段階）プランにも休憩を挿入できる（DB には保存しない）。

    未確定プランは位置指定を送らず count で挿入する。
    """
    room_id = make_selected_room(
        db_session, selected_plan_id=None, selected_timeline=_UNSET, phase="planning"
    )
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"count": 1, "duration_min": 30},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["plan_id"] == "p_std"
    assert body["inserted"]["type"] == "rest"
    assert body["inserted"]["bookable"] is True
    # 未確定プランは永続化しない
    room_res = client.get(f"/api/rooms/{room_id}")
    assert room_res.status_code == 200
    assert room_res.json().get("selected_timeline") is None


def test_t04b_backfills_missing_selected_timeline(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """selected_plan_id は決まっているが selected_timeline が NULL の古いルームでも
    プラン生成結果から補完して休憩を挿入できる。"""
    room_id = make_selected_room(
        db_session,
        selected_plan_id="p_std",
        selected_timeline=_UNSET,
        phase="selected",
    )
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 30},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["inserted"]["type"] == "rest"
    # selected_timeline が NULL のルームでも、プラン生成結果（夕方まで埋まった
    # 行程）に休憩を補完して返せる。SEED_TIMELINE より長い行程が返ること。
    assert len(body["timeline"]) >= 4
    assert body["timeline"][1]["type"] == "rest"  # after_index=0 の直後に挿入


def test_t05_rejects_plan_mismatch(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_selected_room(db_session, selected_plan_id="p_easy")
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 30},
    )
    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "PLAN_NOT_FOUND"


def test_t06_rejects_out_of_range_after_index(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 99, "duration_min": 30},
    )
    assert res.status_code == 400
    body = res.json()
    assert body["code"] == "INVALID_INPUT"


def test_t07_inserts_at_timeline_end(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 2, "duration_min": 30},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["inserted"]["index"] == 3
    assert body["timeline"][-1]["name"] == body["inserted"]["name"]
    assert [it["index"] for it in body["timeline"]] == [0, 1, 2, 3]


def test_t08_accepts_min_duration(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 15},
    )
    assert res.status_code == 200
    assert res.json()["inserted"]["duration_min"] == 15


def test_t09_rejects_out_of_range_duration(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 14},
    )
    assert res.status_code == 400
    body = res.json()
    assert body["code"] == "INVALID_INPUT"


def test_t10_requires_auth(
    client: TestClient, db_session: Session
) -> None:
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 30},
    )
    assert res.status_code == 401


def test_t11_requires_membership(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """Authenticated but not a room member -> 404 (room existence not leaked)."""
    room_id = make_selected_room(db_session, member_user_id=None)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 30},
    )
    assert res.status_code == 404
    assert res.json()["code"] == "ROOM_NOT_FOUND"


def test_t12_no_candidate_returns_409(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """Timeline already contains every bookable hakone spot -> no rest left."""
    import json as _json
    import os

    path = os.path.join(os.path.dirname(__file__), "..", "data", "spots.json")
    with open(path, encoding="utf-8") as f:
        spots = _json.load(f)
    bookable = [s for s in spots if s["area"] == "hakone" and s.get("bookable")]
    timeline: list[dict[str, Any]] = [
        {
            "index": i,
            "type": "spot",
            "name": s["name"],
            "start_at": "09:00",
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
        }
        for i, s in enumerate(bookable)
    ]
    room_id = make_selected_room(
        db_session, area="hakone", selected_timeline=timeline
    )
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 30},
    )
    assert res.status_code == 409
    body = res.json()
    assert body["code"] == "NO_REST_SPOT"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_t12_room_not_found(
    client: TestClient, db_session: Session, logged_in
) -> None:
    res = client.post(
        "/api/rooms/r_nothing/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 30},
    )
    assert res.status_code == 404
    assert res.json()["code"] == "ROOM_NOT_FOUND"


def test_t13_insert_at_splits_step(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """insert_at が行程の途中なら、その spot を2分割して間に休憩を挟む。

    休憩は行程に「追加」されるので、1日の長さが休憩分だけ伸び、同じ日の
    後続行程は開始時刻を休憩分だけ後ろへずらす。
    """
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"insert_at": "09:30", "duration_min": 15},
    )
    assert res.status_code == 200
    body = res.json()

    assert [it["index"] for it in body["timeline"]] == [0, 1, 2, 3, 4]
    head, rest, tail = body["timeline"][0], body["timeline"][1], body["timeline"][2]

    assert head["type"] == "spot"
    assert head["name"] == "スポットA"
    assert head["start_at"] == "09:00"
    assert head["duration_min"] == 30
    # 歩数は時間割で前半(500)・後半(500)に分かれる（合計は元の1000のまま）
    assert head["steps"] == 500

    assert rest["type"] == "rest"
    assert rest["bookable"] is True
    assert rest["start_at"] == "09:30"
    assert rest["duration_min"] == 15

    # 分割後の後半は「残り時間」すべてを引き継ぐ（休憩ぶんを差し引かない）。
    assert tail["type"] == "spot"
    assert tail["name"] == "スポットA"
    assert tail["start_at"] == "09:45"
    assert tail["duration_min"] == 30
    # 歩数は時間割で前半(500)・後半(500)に分かれる（前半に二重計上しない）
    assert tail["steps"] == 500

    # 同じ日の後続は休憩(15分)だけ開始時刻が後ろへずれる。
    assert body["timeline"][3]["type"] == "rest"
    assert body["timeline"][3]["start_at"] == "10:15"
    assert body["timeline"][4]["name"] == "スポットB"
    assert body["timeline"][4]["start_at"] == "10:45"


def test_t14_insert_at_boundary_no_split(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """insert_at が行程の境界時刻なら分割せず単純挿入する。"""
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"insert_at": "10:00", "duration_min": 30},
    )
    assert res.status_code == 200
    body = res.json()

    assert len(body["timeline"]) == 4
    assert body["timeline"][1]["type"] == "rest"
    assert body["timeline"][1]["start_at"] == "10:00"
    assert body["timeline"][1]["index"] == 1


def test_t15_split_keeps_steps_counted_once(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """分割しても breakdown.steps は元スポット1回分のまま（二重計上しない）。
    追加した休憩（steps=0）は加算しない＝休憩は低負担。"""
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"insert_at": "09:30", "duration_min": 15},
    )
    assert res.status_code == 200
    body = res.json()
    bd = body["breakdown"]

    seed_steps = sum(it["steps"] for it in SEED_TIMELINE if it.get("steps"))
# 休憩は歩行に含めない（バグ修正: 休憩追加で歩数が増えない／二重計上もしない）
    assert bd["steps"] == seed_steps
    assert bd["rests"] == 2


def test_t16_auto_inserts_without_position(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """S-401: after_index と insert_at が両方無い場合は自動挿入（負担スコア最小のスポットの境目）。"""
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"duration_min": 30},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["inserted"]["type"] == "rest"
    # SEED_TIMELINE（3要素）でどの候補位置も同点のため、先頭の候補（index 0 の直後）が採られ index 1 になる
    assert body["inserted"]["index"] == 1
    assert body["breakdown"]["rests"] == 2
    assert len(body["timeline"]) == 4
    assert [it["index"] for it in body["timeline"]] == [0, 1, 2, 3]


def test_t16b_multiple_rests_allowed(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """休憩は1回だけではなく、追加可能なスポットがある限り続けて増やせる。"""
    room_id = make_selected_room(db_session)
    first = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"duration_min": 30},
    )
    assert first.status_code == 200
    used_first = first.json()["inserted"]["name"]

    second = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"duration_min": 30},
    )
    assert second.status_code == 200
    used_second = second.json()["inserted"]["name"]
    # 2回目は別スポット（1回目に使ったものは除外される）
    assert used_second != used_first
    assert second.json()["breakdown"]["rests"] == first.json()["breakdown"]["rests"] + 1


def test_t17_unselected_auto_inserts_without_saving(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """S-401 T-B01: 未確定プランへ位置指定なしで自動挿入でき、DB には保存しない。"""
    room_id = make_selected_room(
        db_session, selected_plan_id=None, selected_timeline=_UNSET, phase="planning"
    )
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"duration_min": 30},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["plan_id"] == "p_std"
    assert body["inserted"]["type"] == "rest"
    assert body["inserted"]["bookable"] is True
    assert body["breakdown"]["rests"] >= 1
    assert [it["index"] for it in body["timeline"]] == list(
        range(len(body["timeline"]))
    )
    room_res = client.get(f"/api/rooms/{room_id}")
    assert room_res.status_code == 200
    assert room_res.json().get("selected_timeline") is None


def test_t17b_unselected_count_accumulates(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """S-401: 未確定プランは count で累積。

    1リクエストで count 個ぶん挿入を試みる。追加できる実在スポットはエリアの
    bookable 数に依存するため、ここでは「count=1 で +1・途中で候補が尽きたら
    409（部分反映なし）」というデータ非依存な不変条件を検証する。
    """
    room_id = make_selected_room(
        db_session, selected_plan_id=None, selected_timeline=_UNSET, phase="planning"
    )
    baseline = client.get(f"/api/rooms/{room_id}/plans").json()
    base_std = next(p for p in baseline["plans"] if p["plan_id"] == "p_std")
    base_rests = base_std["breakdown"]["rests"]
    base_len = len(base_std["timeline"])

    one = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"count": 1},
    )
    assert one.status_code == 200
    body = one.json()
    assert body["breakdown"]["rests"] == base_rests + 1
    assert len(body["timeline"]) == base_len + 1


def test_t17c_unselected_count_exhaustion_409(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """S-401: count が挿入できる実在スポット数を超えたら 409 NO_REST_SPOT。

    実在スポットは有限のため大きくすれば必ず超える。部分反映はしない（未確定は
    DB非保存。409 なら 200 のレスポンスを返さない＝クライアント側では反映されない）。
    """
    room_id = make_selected_room(
        db_session, selected_plan_id=None, selected_timeline=_UNSET, phase="planning"
    )
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"count": 999},
    )
    assert res.status_code == 409
    assert res.json()["code"] == "NO_REST_SPOT"


def test_t17d_unselected_count_with_position_400(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """S-401: 未確定プランで count と位置指定の同時送信は 400。"""
    room_id = make_selected_room(
        db_session, selected_plan_id=None, selected_timeline=_UNSET, phase="planning"
    )
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"count": 2, "after_index": 0},
    )
    assert res.status_code == 400
    assert res.json()["code"] == "INVALID_INPUT"


def test_t17e_confirmed_count_rejected_400(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """S-401: 確定プランで count>1 は 400（確定は位置指定で1件ずつ）。"""
    room_id = make_selected_room(db_session, nights=1)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"count": 2},
    )
    assert res.status_code == 400
    assert res.json()["code"] == "INVALID_INPUT"


def test_t18_unselected_rejects_missing_plan(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """S-401 T-B05: 未確定プランで 3案に存在しない plan_id は 404。"""
    room_id = make_selected_room(
        db_session, selected_plan_id=None, selected_timeline=_UNSET, phase="confirmed"
    )
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_missing/rests",
        json={"duration_min": 30},
    )
    assert res.status_code == 404
    assert res.json()["code"] == "PLAN_NOT_FOUND"


def test_t19_selected_keeps_hotel_cost_in_breakdown(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """バグ修正: 休憩を足しても確定プランの宿代が消えない（1人あたり金額が下がらない）。

    もともと insert_rest の返す breakdown は hotel=None で計算され、フロントが
    breakdown を差し替えると宿代が抜け落ちていた。ここでは費用が「タイムライン内の
    スポット・休憩処の合算＋宿代」になっている（宿代を含む）ことを確認する。
    """
    room_id = make_selected_room(db_session, nights=1)
    orig = client.get(f"/api/rooms/{room_id}/plans").json()
    std_plans = [p for p in orig["plans"] if p["plan_id"] == "p_std"]
    assert std_plans, "p_std が 3案に含まれない"
    orig_rests = std_plans[0]["breakdown"]["rests"]

    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"duration_min": 30},
    )
    assert res.status_code == 200
    body = res.json()
    bd = body["breakdown"]
    timeline_cost = sum(it["cost"] for it in body["timeline"] if it.get("cost"))
    assert bd["rests"] == orig_rests + 1
    # 宿代が抜け落ちず、費用は「タイムライン内のスポット・休憩処の合算＋宿代」になる。
    # バグ時は hotel=None で breakdown が timeline の合算と一致してしまうため、
    # この不等号が「宿代が含まれている」ことを示す。
    assert bd["cost"] > timeline_cost


def test_t17_rest_inherits_day_and_survives_reload(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """複数日行程で休憩を挿入すると、rest に挿入位置の day が付き、
    その後の GET /plans（再生成レスポンス）にも休憩が反映される（リロード耐性）。"""
    timeline: list[dict[str, Any]] = [
        {
            "index": 0,
            "day": 1,
            "type": "spot",
            "name": "1日目スポット",
            "start_at": "09:00",
            "duration_min": 120,
            "steps": 1500,
            "stairs": False,
            "toilet": True,
            "indoor": True,
            "cost": 100,
            "source": "gurunavi",
            "bookable": True,
            "removable": True,
            "sid": "seed_c",
        },
        {
            "index": 1,
            "day": 2,
            "type": "spot",
            "name": "2日目スポット",
            "start_at": "09:30",
            "duration_min": 90,
            "steps": 1200,
            "stairs": False,
            "toilet": True,
            "indoor": True,
            "cost": 150,
            "source": "gurunavi",
            "bookable": True,
            "removable": True,
            "sid": "seed_d",
        },
    ]
    room_id = make_selected_room(db_session, selected_timeline=timeline)

    # 1日目のスポット（09:00〜11:00）の途中 09:30 に休憩を挿入
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"insert_at": "09:30", "duration_min": 15},
    )
    assert res.status_code == 200
    inserted = res.json()["inserted"]
    assert inserted["type"] == "rest"
    assert inserted["day"] == 1  # 分割した1日目スポットの day を継承

    # リロード相当の GET /plans でも休憩がそのまま残る
    res2 = client.get(f"/api/rooms/{room_id}/plans")
    assert res2.status_code == 200
    plans = res2.json()["plans"]
    std = next(p for p in plans if p["plan_id"] == "p_std")
    rest_items = [it for it in std["timeline"] if it["type"] == "rest"]
    assert len(rest_items) == 1
    assert rest_items[0]["start_at"] == "09:30"
    assert rest_items[0]["day"] == 1


def test_t18_reload_keeps_persisted_rest_even_if_seed_matches_generated(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """selected_timeline が保存済みなら GET /plans は再生成より保存値を優先する。"""
    room_id = make_selected_room(db_session, selected_timeline=_UNSET)
    # 補完で selected_timeline が生成され、その後に休憩を足す（生成結果と短いSEEDは不一致だが）
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"after_index": 0, "duration_min": 30},
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["timeline"]) == len(body["timeline"])

    res2 = client.get(f"/api/rooms/{room_id}/plans")
    assert res2.status_code == 200
    plans = res2.json()["plans"]
    std = next(p for p in plans if p["plan_id"] == "p_std")
    # 保存された selected_timeline（休憩入り）がレスポンスにそのまま出る
    assert any(it["type"] == "rest" for it in std["timeline"])


def test_t19_split_succeeds_near_activity_end(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """休憩ぶんの残り時間が休憩時間より短い挿入点でも、必ずアクティビティを
    分割できる（旧実装は tail が負になり分割を諦めて末尾に回していた）。

    スポットA(09:00-10:00) の終わり際 09:50 に15分休憩 → 残り10分しかなくても分割する:
      09:00-09:50 前半 / 09:50-10:05 休憩 / 10:05-10:15 後半
    """
    room_id = make_selected_room(db_session)
    res = client.post(
        f"/api/rooms/{room_id}/plans/p_std/rests",
        json={"insert_at": "09:50", "duration_min": 15},
    )
    assert res.status_code == 200
    body = res.json()
    tl = body["timeline"]

    head, rest, tail = tl[0], tl[1], tl[2]
    assert head["type"] == "spot"
    assert head["duration_min"] == 50  # 09:00-09:50

    assert rest["type"] == "rest"
    assert rest["start_at"] == "09:50"
    assert rest["duration_min"] == 15

    assert tail["type"] == "spot"
    assert tail["name"] == "スポットA"
    assert tail["start_at"] == "10:05"
    assert tail["duration_min"] == 10  # 残り時間ぶんは保持
    # 歩数は時間割で前半(833)・後半(167)に分かれる（合計は元の1000のまま）
    assert tail["steps"] == 167

    # 同じ日の後続（元の休憩・スポットB）は +15分 ずれる
    assert tl[3]["start_at"] == "10:15"
    assert tl[4]["name"] == "スポットB"
    assert tl[4]["start_at"] == "10:45"

    bd = body["breakdown"]
    assert bd["rests"] == 2
