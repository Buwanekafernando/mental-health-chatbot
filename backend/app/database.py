"""MongoDB lifecycle and shared collection access."""

from typing import Optional

from pymongo import MongoClient

from app.config import Settings


client: Optional[MongoClient] = None
db = None
chat_collection = None
face_emotion_collection = None
users_collection = None


def connect_database(settings: Settings) -> None:
    global client, db, chat_collection, face_emotion_collection, users_collection
    if client is not None:
        return
    try:
        candidate = MongoClient(
            settings.mongodb_url,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=5000,
            socketTimeoutMS=10000,
        )
    except Exception:
        raise RuntimeError("Unable to initialize MongoDB client. Check MONGODB_URL format.") from None
    try:
        candidate.admin.command("ping")
    except Exception:
        candidate.close()
        raise RuntimeError("Unable to connect to MongoDB. Check database availability and MONGODB_URL.") from None
    client = candidate
    db = candidate[settings.database_name]
    chat_collection = db["chat_history"]
    face_emotion_collection = db["face_emotions"]
    users_collection = db["users"]


def close_database() -> None:
    global client, db, chat_collection, face_emotion_collection, users_collection
    active_client = client
    client = db = chat_collection = face_emotion_collection = users_collection = None
    if active_client is not None:
        active_client.close()


def database_is_connected() -> bool:
    if client is None:
        return False
    try:
        client.admin.command("ping")
        return True
    except Exception:
        return False


def get_database():
    if db is None:
        raise RuntimeError("Database is not initialized")
    return db


def get_collection(name: str):
    return get_database()[name]


def __getattr__(name: str):
    """Keep legacy collection imports working while lifecycle owns initialization."""
    if name in {"chat_collection", "face_emotion_collection", "users_collection"}:
        if db is None:
            raise RuntimeError("Database is not initialized")
        return db[name]
    raise AttributeError(name)
