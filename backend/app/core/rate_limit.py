from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import get_settings

# In-memory storage: fine for one Render instance. Behind Render's proxy, uvicorn
# runs with --proxy-headers so get_remote_address sees the real client IP.
limiter = Limiter(key_func=get_remote_address, enabled=get_settings().rate_limit_enabled)
