from fastapi import APIRouter, Depends
from pydantic import BaseModel
from datetime import datetime, timezone

from app.database import get_collection
from app.services.jwt_dependency import get_current_user

router = APIRouter(prefix="/api/observations", tags=["Facial Observations"])


def face_emotion_collection():
    return get_collection("face_emotions")

class FaceEmotionRequest(BaseModel):
    emotion: str


@router.post("/face-expression")
def store_face_emotion(
    data: FaceEmotionRequest,
    user_email: str = Depends(get_current_user)
):
    face_emotion_collection().insert_one({
        "user_id": user_email,
        "emotion": data.emotion,
        "timestamp": datetime.now(timezone.utc)
    })

    return {
        "status": "saved",
        "emotion": data.emotion
    }


