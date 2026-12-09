"""Cấu hình trung tâm cho LHU Mini Mart API (đọc từ .env & biến môi trường)."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEFAULT_DEV_JWT_SECRET = "change-me-local-dev-only-minimum-32-characters-long"


class Settings(BaseSettings):
    """Cấu hình runtime được validate chặt chẽ bởi Pydantic v2."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # Thông tin ứng dụng
    APP_NAME: str = "LHU Mini Mart API"
    APP_VERSION: str = "0.1.0"
    APP_ENV: Literal["development", "test", "staging", "production"] = "development"
    APP_MODE: Literal["SANDBOX", "LIVE"] = "SANDBOX"

    # Cơ sở dữ liệu PostgreSQL (asyncpg)
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/lhu_mini_mart"
    DB_POOL_SIZE: int = Field(default=10, ge=1, le=100)
    DB_MAX_OVERFLOW: int = Field(default=20, ge=0, le=100)
    DB_ECHO: bool = False

    # Redis (Rate-Limit, giữ suất tạm, cache)
    REDIS_URL: str = "redis://localhost:6379/0"

    # Bảo mật JWT
    JWT_SECRET: str = Field(default=_DEFAULT_DEV_JWT_SECRET, min_length=32)
    JWT_ALGORITHM: Literal["HS256", "HS384", "HS512"] = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=60, ge=5, le=1440)

    # CORS & Reverse Proxy
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:5173"
    TRUST_PROXY_HEADERS: bool = False

    # Rate Limiting
    RATE_LIMIT_DEFAULT_PER_MIN: int = Field(default=120, ge=1, le=10000)
    RATE_LIMIT_AUTH_PER_MIN: int = Field(default=10, ge=1, le=1000)

    # Tích hợp bên ngoài (chỉ giữ tên biến, giá trị nạp từ .env server)
    GOOGLE_CLIENT_ID: str = ""
    SEPAY_API_KEY: str = ""
    SEPAY_WEBHOOK_SECRET: str = ""
    GEMINI_API_KEY: str = ""
    OLLAMA_BASE_URL: str = "http://localhost:11434"

    @field_validator("DATABASE_URL")
    @classmethod
    def validate_database_url(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("DATABASE_URL không được để trống")
        return stripped

    @model_validator(mode="after")
    def validate_production_security(self) -> Settings:
        if self.APP_ENV in ("staging", "production"):
            if self.JWT_SECRET == _DEFAULT_DEV_JWT_SECRET:
                raise ValueError(
                    "JWT_SECRET mặc định không được phép sử dụng trong staging/production"
                )
            if "*" in self.cors_origin_list:
                raise ValueError("CORS_ORIGINS không được chứa wildcard '*' trong production")
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.APP_ENV == "production"

    @property
    def allow_in_memory_fallback(self) -> bool:
        return self.APP_ENV in ("development", "test")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Trả về instance Settings được cache; xóa cache trong test khi đổi env."""
    return Settings()
