from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "local"
    api_token: str = ""
    # Where the scheduled crawl publishes the index. Local folder wins when set.
    index_url: str = "https://github.com/oceankumar/Internship-Intelligence-Platform/releases/download/job-index"
    index_dir: str = ""
    seed_dir: str = str(BACKEND / "seed")
    refresh_seconds: int = 900
    max_upload_bytes: int = 4_000_000
    live_search: bool = True
    rate_limits: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
