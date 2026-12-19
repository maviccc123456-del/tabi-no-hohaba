class AppError(Exception):
    """Application-level error that maps to the common ``{code, message, detail}`` body.

    Fields mirror the api.md error table:
      - ``status_code``: HTTP status
      - ``code``: machine-readable string
      - ``message``: plain Japanese shown to the user
      - ``detail``: optional log-only string
    """

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        detail: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.detail = detail