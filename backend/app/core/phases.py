"""Room phase strings and their sets.

phase はルームの状態遷移を表す定数文字列。同じ意味の値を複数ファイルが
別々に持たないよう、ここが唯一の定義元になる。
"""

# 単体の phase 値
PHASE_COLLECTING = "collecting"
PHASE_CONFIRMED = "confirmed"
PHASE_PLANNING = "planning"
PHASE_SELECTED = "selected"
PHASE_TRAVELING = "traveling"
PHASE_DONE = "done"

# Phase 集合（参照元の意味を保つ）
#
# PLANS_READY_PHASES : "GET /rooms/{id}" の plans_ready フィールド用（計画済み = confirmed より後）。
#                      4要素。confirmed（未プラン）は含めない。
PLANS_READY_PHASES = frozenset(
    {PHASE_PLANNING, PHASE_SELECTED, PHASE_TRAVELING, PHASE_DONE}
)
# PLAN_ACCESSIBLE_PHASES : GET /plans を許可するフェーズ。confirmed（member確定・未プラン）も含む。
#                          plans_ready 用の PLANS_READY_PHASES とは異なる概念なので分離する。
PLAN_ACCESSIBLE_PHASES = frozenset(
    {
        PHASE_CONFIRMED,
        PHASE_PLANNING,
        PHASE_SELECTED,
        PHASE_TRAVELING,
        PHASE_DONE,
    }
)
# SELECTABLE_PHASES : 旅程を確定（selection）できるフェーズ。
# selected（プラン確定済み）も含め、確定後のプラン変更（再選択）を許可する。
# 旅の開始後（traveling / done）は変更できない。
SELECTABLE_PHASES = frozenset(
    {PHASE_CONFIRMED, PHASE_PLANNING, PHASE_SELECTED}
)
# PURPOSE_EDITABLE_PHASES : 目的・行き先（purpose / area）を編集できるフェーズ。
# collecting（回答収集）に加え confirmed（メンバー確定済み・プラン未選択）も許可する。
# プランを選ぶ（selected）と旅程が確定するため、以後は変更できない。
PURPOSE_EDITABLE_PHASES = frozenset({PHASE_COLLECTING, PHASE_CONFIRMED})
