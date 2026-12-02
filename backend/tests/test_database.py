import asyncio
from unittest.mock import MagicMock, Mock

import pytest

from app import database
from app.config import Settings


def settings():
    return Settings.model_validate({
        "MONGODB_URL": "mongodb://localhost:27017",
        "DATABASE_NAME": "mental_health_test",
        "SECRET_KEY": "test_secret_key_at_least_32_characters_long",
        "ALGORITHM": "HS256",
        "ACCESS_TOKEN_EXPIRE_MINUTES": "60",
        "ALLOWED_ORIGINS": "http://localhost:5173",
    })


@pytest.fixture(autouse=True)
def clean_database():
    database.close_database()
    yield
    database.close_database()


def test_database_connects_with_bounded_timeouts_and_closes(monkeypatch):
    fake = MagicMock()
    fake_database = MagicMock()
    fake.__getitem__.return_value = fake_database
    fake.admin.command.return_value = {"ok": 1}
    monkeypatch.setattr(database, "MongoClient", Mock(return_value=fake))

    database.connect_database(settings())

    database.MongoClient.assert_called_once_with(
        "mongodb://localhost:27017",
        serverSelectionTimeoutMS=5000,
        connectTimeoutMS=5000,
        socketTimeoutMS=10000,
    )
    assert database.database_is_connected()
    database.close_database()
    fake.close.assert_called_once()
    assert database.client is None


def test_database_ping_failure_closes_client_and_hides_details(monkeypatch):
    fake = MagicMock()
    fake.admin.command.side_effect = Exception("private connection details")
    monkeypatch.setattr(database, "MongoClient", Mock(return_value=fake))

    with pytest.raises(RuntimeError, match="Unable to connect to MongoDB") as error:
        database.connect_database(settings())
    assert "private connection details" not in str(error.value)
    fake.close.assert_called_once()


def test_database_unavailable_reports_not_connected():
    assert database.database_is_connected() is False


def test_application_lifespan_closes_database_on_shutdown(monkeypatch):
    from app import main

    connect = Mock()
    close = Mock()
    monkeypatch.setattr(main, "connect_database", connect)
    monkeypatch.setattr(main, "close_database", close)

    async def exercise_lifespan():
        async with main.lifespan(main.app):
            pass

    asyncio.run(exercise_lifespan())
    connect.assert_called_once()
    close.assert_called_once()
