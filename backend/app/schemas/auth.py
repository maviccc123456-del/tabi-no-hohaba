from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    user_id: str = Field(min_length=1)


class LoginResponse(BaseModel):
    user_id: str
    display_name: str


class SessionResponse(BaseModel):
    authenticated: bool
    user_id: str | None = None
    display_name: str | None = None
    has_profile: bool = False


class LogoutResponse(BaseModel):
    ok: bool = True


class UserItem(BaseModel):
    user_id: str
    display_name: str


class UsersResponse(BaseModel):
    users: list[UserItem]