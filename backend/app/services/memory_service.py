from app.database import get_collection

def get_recent_conversation(user_id: str, limit: int = 5):
    chats = get_collection("chat_history").find(
        {"user_id": user_id}
    ).sort("timestamp", -1).limit(limit)

    conversation = []

    for chat in reversed(list(chats)):
        conversation.append(f"User: {chat['message']}")
        conversation.append(f"Assistant: {chat['reply']}")

    return "\n".join(conversation)
