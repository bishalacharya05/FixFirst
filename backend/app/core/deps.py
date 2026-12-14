from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db import get_db
from app.models import Role, User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")
oauth2_scheme_optional = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

DB = Annotated[Session, Depends(get_db)]


def _credentials_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(token: Annotated[str, Depends(oauth2_scheme)], db: DB) -> User:
    user_id = decode_access_token(token)
    if user_id is None:
        raise _credentials_error()
    # Loaded from the DB every request so a role change takes effect immediately.
    user = db.get(User, user_id)
    if user is None:
        raise _credentials_error()
    return user


def get_optional_user(token: Annotated[str | None, Depends(oauth2_scheme_optional)], db: DB) -> User | None:
    """For public endpoints that show extra info (e.g. "you support this") when logged in."""
    if not token:
        return None
    user_id = decode_access_token(token)
    return db.get(User, user_id) if user_id is not None else None


CurrentUser = Annotated[User, Depends(get_current_user)]
OptionalUser = Annotated[User | None, Depends(get_optional_user)]


def require_roles(*roles: Role):
    def checker(user: CurrentUser) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You don't have permission to do this")
        return user

    return checker


AdminUser = Annotated[User, Depends(require_roles(Role.admin))]
WorkerUser = Annotated[User, Depends(require_roles(Role.worker))]
ResidentUser = Annotated[User, Depends(require_roles(Role.resident))]
