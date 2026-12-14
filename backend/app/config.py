from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


def to_psycopg_url(url: str) -> str:
    """Neon gives postgresql://...; SQLAlchemy needs the psycopg 3 driver name."""
    for prefix in ("postgresql+psycopg://", "postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    # Direct (non-pooled) Neon connection, used for migrations if present.
    database_url_unpooled: str | None = None
    test_database_url: str | None = None

    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24

    cors_origins: str = "http://localhost:5173"

    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""

    # AI photo analysis via OpenRouter (OpenAI-compatible). Leave the key empty to disable.
    ai_api_key: str = ""
    ai_model: str = "google/gemma-4-31b-it:free"
    # Comma-separated models OpenRouter tries if AI_MODEL is busy or down (free models often are).
    ai_fallback_models: str = "google/gemma-4-26b-a4b-it:free,nvidia/nemotron-3.5-super-vl:free"
    ai_base_url: str = "https://openrouter.ai/api/v1"
    ai_timeout_seconds: float = 25.0
    # Public URL of the frontend; sent to OpenRouter as optional app attribution.
    app_url: str = "http://localhost:5173"

    rate_limit_enabled: bool = True

    @property
    def sqlalchemy_url(self) -> str:
        return to_psycopg_url(self.database_url)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
