"""Kết nối cơ sở dữ liệu Async SQLAlchemy 2.0 & Base ORM cho LHU Mini Mart."""

from __future__ import annotations

import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime

from sqlalchemy import DateTime, MetaData, Uuid, func, text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.core.config import Settings, get_settings

# Quy ước đặt tên constraint chuẩn để Alembic autogenerate & rollback sạch sẽ
NAMING_CONVENTION: dict[str, str] = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    """Lớp cơ sở duy nhất cho mọi bảng ORM của toàn bộ Backend."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class UUIDPrimaryKeyMixin:
    """Mixin khóa chính UUID v4 tương thích cả PostgreSQL và SQLite test."""

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )


class TimestampMixin:
    """Mixin dấu thời gian chuẩn UTC cho các bảng nghiệp vụ."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )


class DatabaseManager:
    """Quản lý vòng đời AsyncEngine và async_sessionmaker an toàn."""

    def __init__(self) -> None:
        self._engine: AsyncEngine | None = None
        self._session_factory: async_sessionmaker[AsyncSession] | None = None

    def init(self, settings: Settings | None = None) -> None:
        cfg = settings or get_settings()
        if self._engine is not None:
            return

        engine_kwargs: dict[str, object] = {
            "echo": cfg.DB_ECHO,
            "pool_pre_ping": True,
        }
        # SQLite (aiosqlite) dùng StaticPool/NullPool, không nhận pool_size/max_overflow
        if not cfg.DATABASE_URL.startswith("sqlite"):
            engine_kwargs["pool_size"] = cfg.DB_POOL_SIZE
            engine_kwargs["max_overflow"] = cfg.DB_MAX_OVERFLOW

        self._engine = create_async_engine(cfg.DATABASE_URL, **engine_kwargs)
        self._session_factory = async_sessionmaker(
            bind=self._engine,
            class_=AsyncSession,
            expire_on_commit=False,
            autoflush=False,
        )

    async def close(self) -> None:
        if self._engine is not None:
            await self._engine.dispose()
            self._engine = None
            self._session_factory = None

    @property
    def engine(self) -> AsyncEngine:
        if self._engine is None:
            self.init()
        assert self._engine is not None
        return self._engine

    @property
    def session_factory(self) -> async_sessionmaker[AsyncSession]:
        if self._session_factory is None:
            self.init()
        assert self._session_factory is not None
        return self._session_factory

    async def check_health(self) -> tuple[bool, str]:
        try:
            async with self.engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            return True, "ok"
        except Exception as exc:  # noqa: BLE001
            return False, type(exc).__name__


db_manager = DatabaseManager()


async def get_db() -> AsyncIterator[AsyncSession]:
    """Dependency cung cấp AsyncSession cho từng request (tự đóng & rollback khi lỗi)."""
    async with db_manager.session_factory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
