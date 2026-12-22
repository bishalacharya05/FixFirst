from slowapi import Limiter
from slowapi.util import get_remote_address
from starlette.requests import Request

from app.config import get_settings
from app.core.security import decode_access_token


def user_or_ip(request: Request) -> str:
    """Rate-limit logged-in users per account (so a shared IP like a campus
    network isn't punished), and anonymous requests per IP."""
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        user_id = decode_access_token(auth[7:])
        if user_id is not None:
            return f"user:{user_id}"
    return f"ip:{get_remote_address(request)}"


# In-memory storage: fine for one Render instance. Behind Render's proxy, uvicorn
# runs with --proxy-headers so get_remote_address sees the real client IP.
limiter = Limiter(key_func=get_remote_address, enabled=get_settings().rate_limit_enabled)

REPORT_LIMIT = "10/hour"
AI_LIMIT = "20/hour"
COMMENT_LIMIT = "30/hour"
