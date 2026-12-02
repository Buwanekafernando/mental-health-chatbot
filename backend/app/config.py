"""Validated application settings loaded from environment or backend/.env."""

from functools import lru_cache
from pathlib import Path
from typing import List
import os
from urllib.parse import urlsplit

from dotenv import load_dotenv
from pydantic import BaseModel, Field, SecretStr, ValidationError, field_validator


BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")


class Settings(BaseModel):
    mongodb_url: str = Field(validation_alias="MONGODB_URL")
    database_name: str = Field(default="mental_health_db", validation_alias="DATABASE_NAME")
    secret_key: SecretStr = Field(validation_alias="SECRET_KEY")
    algorithm: str = Field(default="HS256", validation_alias="ALGORITHM")
    access_token_expire_minutes: int = Field(default=60, validation_alias="ACCESS_TOKEN_EXPIRE_MINUTES")
    allowed_origins: List[str] = Field(default_factory=lambda: ["http://localhost:5173"], validation_alias="ALLOWED_ORIGINS")
    gemini_api_key: SecretStr | None = Field(default=None, validation_alias="GEMINI_API_KEY")

    @field_validator("mongodb_url")
    @classmethod
    def validate_mongodb_url(cls, value: str) -> str:
        if not value.strip() or not value.startswith(("mongodb://", "mongodb+srv://")):
            raise ValueError("must be a MongoDB connection URL")
        return value

    @field_validator("database_name")
    @classmethod
    def validate_database_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("must not be empty")
        return value.strip()

    @field_validator("secret_key")
    @classmethod
    def validate_secret_key(cls, value: SecretStr) -> SecretStr:
        if len(value.get_secret_value()) < 32:
            raise ValueError("must contain at least 32 characters")
        return value

    @field_validator("algorithm")
    @classmethod
    def validate_algorithm(cls, value: str) -> str:
        if value != "HS256":
            raise ValueError("HS256 is the only supported signing algorithm")
        return value

    @field_validator("access_token_expire_minutes")
    @classmethod
    def validate_token_expiry(cls, value: int) -> int:
        if not 1 <= value <= 1440:
            raise ValueError("must be between 1 and 1440 minutes")
        return value

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def parse_origins(cls, value):
        if isinstance(value, str):
            value = [origin.strip() for origin in value.split(",") if origin.strip()]
        if not value:
            raise ValueError("at least one CORS origin is required")
        if "*" in value:
            raise ValueError("wildcard origins are not allowed when credentials are enabled")
        for origin in value:
            try:
                parsed = urlsplit(origin)
                valid_port = parsed.port is None or 1 <= parsed.port <= 65535
            except ValueError:
                valid_port = False
                parsed = None
            if (
                parsed is None
                or parsed.scheme not in {"http", "https"}
                or not parsed.hostname
                or parsed.path
                or parsed.query
                or parsed.fragment
                or parsed.username
                or parsed.password
                or not valid_port
            ):
                raise ValueError("origins must be valid HTTP(S) origins without paths or credentials")
        return value


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    values = {
        "MONGODB_URL": os.getenv("MONGODB_URL"),
        "DATABASE_NAME": os.getenv("DATABASE_NAME", "mental_health_db"),
        "SECRET_KEY": os.getenv("SECRET_KEY"),
        "ALGORITHM": os.getenv("ALGORITHM", "HS256"),
        "ACCESS_TOKEN_EXPIRE_MINUTES": os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"),
        "ALLOWED_ORIGINS": os.getenv("ALLOWED_ORIGINS", "http://localhost:5173"),
        "GEMINI_API_KEY": os.getenv("GEMINI_API_KEY") or None,
    }
    try:
        return Settings.model_validate(values)
    except ValidationError as exc:
        fields = ", ".join(sorted({str(error["loc"][0]) for error in exc.errors()}))
        raise RuntimeError(f"Invalid application configuration for: {fields}. Check backend/.env.example.") from None
