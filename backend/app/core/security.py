from datetime import UTC, datetime, timedelta

import jwt
from jwt.exceptions import InvalidTokenError
from pwdlib import PasswordHash

from app.config import get_settings

password_hash = PasswordHash.recommended()  # Argon2id

# Shared demo logins (created by scripts/seed.py) use this domain. Their passwords are
# public, so nobody may change them, and nobody may sign up or be created with this domain.
DEMO_EMAIL_DOMAIN = "@fixfirst.demo"


def is_demo_email(email: str) -> bool:
    return email.lower().endswith(DEMO_EMAIL_DOMAIN)
# Used when the email doesn't exist, so login takes the same time either way
# (stops attackers from discovering which emails are registered).
DUMMY_HASH = password_hash.hash("dummy-password-for-timing")


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return password_hash.verify(password, hashed)


def create_access_token(user_id: int, role: str) -> str:
    s = get_settings()
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=s.jwt_expire_minutes),
    }
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm)


def decode_access_token(token: str) -> int | None:
    """Returns the user id, or None if the token is invalid or expired."""
    s = get_settings()
    try:
        payload = jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm])
        return int(payload["sub"])
    except (InvalidTokenError, KeyError, ValueError):
        return None
