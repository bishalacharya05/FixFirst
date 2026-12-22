from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from app.models import Role


def _lower(v: str) -> str:
    return v.lower()


Email = Annotated[EmailStr, AfterValidator(_lower)]
Password = Annotated[str, Field(min_length=8, max_length=128)]
FullName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]


class RegisterIn(BaseModel):
    email: Email
    password: Password
    full_name: FullName


class WorkerCreateIn(BaseModel):
    """An admin creates a field-worker account and hands over the temporary password."""

    email: Email
    full_name: FullName
    password: Password


class ChangePasswordIn(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: Password


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: Role
    created_at: datetime


class UserPublic(BaseModel):
    """What other users may see (no email)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    role: Role  # lets the UI mark official replies from admins and field workers


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
