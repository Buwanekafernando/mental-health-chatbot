import os

os.environ.setdefault("MONGODB_URL", "mongodb://localhost:27017")
os.environ.setdefault("DATABASE_NAME", "mental_health_test")
os.environ.setdefault("SECRET_KEY", "test_secret_key_at_least_32_characters_long")
os.environ.setdefault("ALGORITHM", "HS256")
os.environ.setdefault("ACCESS_TOKEN_EXPIRE_MINUTES", "60")
os.environ.setdefault("ALLOWED_ORIGINS", "http://localhost:5173")

import pytest
from fastapi.testclient import TestClient

from app import database
from app.main import app


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(database, "connect_database", lambda settings: None)
    monkeypatch.setattr(database, "database_is_connected", lambda: True)
    class FakeUsers:
        def __init__(self):
            self.records = {}

        def find_one(self, query):
            return self.records.get(query["email"])

        def insert_one(self, record):
            self.records[record["email"]] = record

    fake_users = FakeUsers()
    monkeypatch.setattr(database, "get_collection", lambda name: fake_users if name == "users" else None)
    with TestClient(app) as test_client:
        yield test_client
