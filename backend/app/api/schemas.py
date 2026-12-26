import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    model_validator,
)

Email = Annotated[EmailStr, AfterValidator(str.lower)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
Password = Annotated[str, Field(min_length=10, max_length=128)]


class ApiModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page[T](ApiModel):
    items: list[T]
    total: int
    page: int
    page_size: int


class UserOut(ApiModel):
    id: uuid.UUID
    email: str
    full_name: str
    role: str
    is_active: bool
    theme: str
    notifications_enabled: bool
    created_at: datetime
    last_login_at: datetime | None


class RegisterIn(BaseModel):
    email: Email
    full_name: Name
    password: Password

    @model_validator(mode="after")
    def password_is_not_email(self) -> "RegisterIn":
        if self.password.lower() == self.email:
            raise ValueError("The password must not be your email address.")
        return self


class LoginIn(BaseModel):
    email: Email
    password: Annotated[str, Field(min_length=1, max_length=128)]


class SessionOut(ApiModel):
    access_token: str
    user: UserOut


class ProfileIn(BaseModel):
    full_name: Name | None = None
    theme: Literal["system", "light", "dark"] | None = None
    notifications_enabled: bool | None = None


class PasswordIn(BaseModel):
    current_password: Annotated[str, Field(min_length=1, max_length=128)]
    new_password: Password


class NotificationOut(ApiModel):
    id: uuid.UUID
    title: str
    body: str
    link: str | None
    read_at: datetime | None
    created_at: datetime


class NotificationPage(Page[NotificationOut]):
    unread: int


class ActorOut(ApiModel):
    id: uuid.UUID
    full_name: str


class AuditOut(ApiModel):
    id: int
    action: str
    target: str
    detail: dict
    created_at: datetime
    actor: ActorOut | None
