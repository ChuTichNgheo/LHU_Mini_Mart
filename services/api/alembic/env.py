"""Alembic Async environment cho LHU Mini Mart API."""

from __future__ import annotations

import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

# Import Base & toàn bộ ORM models để Alembic autogenerate nhận diện metadata
import app.core.audit  # noqa: F401
import app.modules.ai_assistant.models  # noqa: F401
import app.modules.allocation.models  # noqa: F401
import app.modules.auth.models  # noqa: F401
import app.modules.blog.models  # noqa: F401
import app.modules.campuses.models  # noqa: F401
import app.modules.catalog.models  # noqa: F401
import app.modules.deliveries.models  # noqa: F401
import app.modules.inventory.models  # noqa: F401
import app.modules.notifications.models  # noqa: F401
import app.modules.ops.models  # noqa: F401
import app.modules.orders.models  # noqa: F401
import app.modules.payments.models  # noqa: F401
import app.modules.promotions.models  # noqa: F401
import app.modules.reviews.models  # noqa: F401
import app.modules.vendors.models  # noqa: F401
from app.core.config import get_settings
from app.core.database import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _get_database_url() -> str:
    return get_settings().DATABASE_URL


def run_migrations_offline() -> None:
    """Chạy migration ở chế độ offline (xuất SQL script)."""
    url = _get_database_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """Chạy migration bất đồng bộ qua AsyncEngine."""
    configuration = config.get_section(config.config_ini_section, {})
    configuration["sqlalchemy.url"] = _get_database_url()

    connectable = async_engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    """Entrypoint cho chế độ online."""
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
