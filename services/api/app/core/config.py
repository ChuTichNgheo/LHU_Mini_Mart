"""Cấu hình trung tâm cho LHU Mini Mart API (đọc từ .env & biến môi trường)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEFAULT_DEV_JWT_SECRET = "change-me-local-dev-only-minimum-32-characters-long"
_API_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Cấu hình runtime được validate chặt chẽ bởi Pydantic v2."""

    model_config = SettingsConfigDict(
        env_file=(_API_ROOT / ".env", _API_ROOT / ".env.local"),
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

    # Tài khoản Super Admin riêng (idempotent qua seed_admin.py — cấm ghi mật khẩu vào repo)
    ADMIN_EMAIL: str = ""
    ADMIN_PASSWORD: str = ""
    ADMIN_FULL_NAME: str = "Super Admin LHU Mini Mart"

    # CORS & Reverse Proxy
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:5173"
    TRUST_PROXY_HEADERS: bool = False

    # Rate Limiting & Captcha (TC 8 — chống brute-force / spam)
    RATE_LIMIT_DEFAULT_PER_MIN: int = Field(default=120, ge=1, le=10000)
    RATE_LIMIT_AUTH_PER_MIN: int = Field(default=10, ge=1, le=1000)
    CAPTCHA_PROVIDER: Literal["auto", "self_hosted", "turnstile", "disabled"] = "auto"
    CAPTCHA_REQUIRED_AFTER_FAILURES: int = Field(default=3, ge=1, le=10)
    CAPTCHA_CHALLENGE_TTL_SECONDS: int = Field(default=300, ge=60, le=900)
    TURNSTILE_SECRET_KEY: str = ""

    # Tích hợp bên ngoài (chỉ giữ tên biến, giá trị nạp từ .env server)
    GOOGLE_CLIENT_ID: str = ""
    SEPAY_API_KEY: str = ""
    SEPAY_WEBHOOK_SECRET: str = ""
    # Chuẩn Google AI Studio Auth Key mới (AQ.) hoặc API key AIza...
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.1-flash-lite"
    OLLAMA_BASE_URL: str = "http://localhost:11434"

    # Hạn mức mặc định cho Trợ lý AI (Admin có thể ghi đè động trong site_settings bất cứ lúc nào)
    AI_RATE_LIMIT_PER_MIN_USER: int = Field(default=5, ge=1, le=120)
    AI_RATE_LIMIT_PER_DAY_USER: int = Field(default=30, ge=1, le=2000)
    AI_RATE_LIMIT_PER_MIN_GLOBAL: int = Field(default=30, ge=1, le=1000)
    AI_RATE_LIMIT_PER_DAY_GLOBAL: int = Field(default=500, ge=1, le=50000)

    # Media Storage Adapter (Local volume mặc định -> Cloudflare R2 khi lên Production)
    MEDIA_STORAGE_BACKEND: Literal["local", "r2"] = "local"
    MEDIA_LOCAL_DIR: str = "uploads"
    MEDIA_PUBLIC_BASE_URL: str = "http://localhost:8000/media"
    MEDIA_MAX_UPLOAD_MB: int = Field(default=10, ge=1, le=50)
    R2_ACCOUNT_ID: str = ""
    R2_BUCKET_NAME: str = ""
    R2_ACCESS_KEY_ID: str = ""
    R2_SECRET_ACCESS_KEY: str = ""
    R2_PUBLIC_URL: str = ""

    # VietQR Napas động & Giữ suất thanh toán
    VIETQR_BANK_BIN: str = "970422"
    VIETQR_BANK_CODE: str = "MB"
    VIETQR_ACCOUNT_NO: str = ""
    VIETQR_ACCOUNT_NAME: str = "LHU MINI MART"
    VIETQR_PAYMENT_TIMEOUT_MINUTES: int = Field(default=10, ge=2, le=60)

    # Cảnh báo vận hành Solo Founder (Telegram Ops Bot)
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_CHAT_ID: str = ""

    # Next.js On-Demand Revalidation SEO
    CUSTOMER_REVALIDATE_URL: str = ""
    REVALIDATE_SECRET: str = ""

    # Background Scheduler (nhả suất 10p + cảnh báo quán trễ 5p)
    ENABLE_BACKGROUND_SCHEDULER: bool = True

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
            if self.CAPTCHA_PROVIDER == "disabled":
                raise ValueError(
                    "CAPTCHA_PROVIDER='disabled' không được phép sử dụng trong staging/production"
                )
            if self.CAPTCHA_PROVIDER == "turnstile" and not self.TURNSTILE_SECRET_KEY.strip():
                raise ValueError(
                    "TURNSTILE_SECRET_KEY bắt buộc khi dùng turnstile trong production"
                )
            if self.MEDIA_STORAGE_BACKEND == "r2":
                if not self.R2_PUBLIC_URL.strip():
                    raise ValueError(
                        "R2_PUBLIC_URL bắt buộc khi dùng MEDIA_STORAGE_BACKEND='r2' ở production"
                    )
            else:
                public_base = self.MEDIA_PUBLIC_BASE_URL.strip().lower()
                if not public_base or "localhost" in public_base or "127.0.0.1" in public_base:
                    raise ValueError(
                        "MEDIA_PUBLIC_BASE_URL ở production phải là domain công khai (no localhost)"
                    )
        return self

    @property
    def effective_captcha_provider(self) -> Literal["self_hosted", "turnstile", "disabled"]:
        """Xác định nhà cung cấp Captcha thực tế theo môi trường vận hành."""
        if self.CAPTCHA_PROVIDER != "auto":
            return self.CAPTCHA_PROVIDER
        if self.APP_ENV == "test":
            return "disabled"
        if self.TURNSTILE_SECRET_KEY.strip():
            return "turnstile"
        return "self_hosted"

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
