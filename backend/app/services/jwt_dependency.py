from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from app.config import get_settings

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

def get_current_user(token: str | None = Depends(oauth2_scheme)):
    try:
        if not token:
            raise JWTError("Missing token")
        settings = get_settings()
        payload = jwt.decode(token, settings.secret_key.get_secret_value(), algorithms=[settings.algorithm])
        subject = payload.get("sub")
        if not isinstance(subject, str) or not subject:
            raise JWTError("Invalid subject")
        return subject
    except (JWTError, RuntimeError):
        raise HTTPException(status_code=401, detail="Invalid token")
