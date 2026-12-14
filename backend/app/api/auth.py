from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select

from app.core.deps import DB, CurrentUser
from app.core.rate_limit import limiter
from app.core.security import DUMMY_HASH, create_access_token, hash_password, verify_password
from app.models import Role, User
from app.schemas.user import RegisterIn, TokenOut, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _token_for(user: User) -> TokenOut:
    return TokenOut(access_token=create_access_token(user.id, user.role.value), user=UserOut.model_validate(user))


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
def register(request: Request, body: RegisterIn, db: DB) -> TokenOut:
    if db.scalar(select(User).where(User.email == body.email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    # Public sign-up always creates a resident. Admins and workers are created by the seed script.
    user = User(email=body.email, password_hash=hash_password(body.password), full_name=body.full_name, role=Role.resident)
    db.add(user)
    db.commit()
    db.refresh(user)
    return _token_for(user)


@router.post("/login", response_model=TokenOut)
@limiter.limit("10/minute")
def login(request: Request, form: Annotated[OAuth2PasswordRequestForm, Depends()], db: DB) -> TokenOut:
    """OAuth2 form fields: `username` is the email."""
    user = db.scalar(select(User).where(User.email == form.username.strip().lower()))
    if user is None:
        verify_password(form.password, DUMMY_HASH)
        ok = False
    else:
        ok = verify_password(form.password, user.password_hash)
    if not ok:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Incorrect email or password", headers={"WWW-Authenticate": "Bearer"}
        )
    return _token_for(user)  # type: ignore[arg-type]


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> User:
    return user
