"""Plan IDs, the default plan, and the day start time.

プランIDと旅程生成の開始時刻。同じ値の重複定義を避けるための唯一の定義元。
"""

PLAN_ID_EASY = "p_easy"
PLAN_ID_STD = "p_std"
PLAN_ID_FULL = "p_full"
DEFAULT_PLAN_ID = PLAN_ID_STD
VALID_PLAN_IDS = frozenset({PLAN_ID_EASY, PLAN_ID_STD, PLAN_ID_FULL})

# 旅程生成・モック操作卓が共通で使う「当日の開始時刻」。
# mock_service はこの文字列 "HH:MM" を time に変換して使う。
DAY_START_TIME = "09:00"
