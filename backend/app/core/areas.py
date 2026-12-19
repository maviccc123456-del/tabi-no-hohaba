"""Area code to Japanese display name mapping."""

AREA_NAMES: dict[str, str] = {
    "hakone": "箱根",
    "atami": "熱海",
    "kawagoe": "川越",
}

AREA_CODES: set[str] = set(AREA_NAMES.keys())


def area_name(code: str | None) -> str | None:
    """Return the display name for an area code, or None when unset."""
    if code is None:
        return None
    return AREA_NAMES.get(code, code)