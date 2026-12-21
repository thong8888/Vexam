from __future__ import annotations

import os
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Database
    database_url: str = "postgresql+asyncpg://vexam:secret@postgres:5432/vexam_db"

    # Redis
    redis_url: str = "redis://redis:6379/0"

    # JWT
    jwt_secret: str = "change_me"
    jwt_algorithm: str = "HS256"
    jwt_expire_hours: int = 8

    # Security
    bcrypt_rounds: int = 12
    mfa_enc_key: str = ""
    mfa_required_roles: str = "super_admin"

    @property
    def mfa_required_roles_list(self) -> list[str]:
        return [r.strip() for r in self.mfa_required_roles.split(",") if r.strip()]

    # Uploads
    upload_dir: str = "/app/uploads"
    max_upload_mb: int = 20

    # CORS
    cors_origins: str = "http://localhost"

    # Demo mode
    demo_mode: bool = False

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
