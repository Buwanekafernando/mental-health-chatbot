from app.config import get_settings


def _get_model():
    api_key = get_settings().gemini_api_key
    if not api_key:
        return None
    try:
        import google.generativeai as genai
    except ImportError:
        return None
    genai.configure(api_key=api_key.get_secret_value())
    return genai.GenerativeModel("gemini-1.5-flash")

def generate_supportive_reply(
    message: str,
    emotion: str,
    context: str = ""
) -> str:
    """Generate a supportive reply using Gemini API with conversation context."""
    
    model = _get_model()
    if not model:
        return "I'm here with you. Please tell me more about how you're feeling."
    
    prompt = f"""You are a supportive, empathetic mental health companion.
You are NOT a therapist or doctor.
Do NOT give medical advice.
Do NOT encourage dependency.
Keep responses brief (2-3 sentences).

User detected emotion: {emotion}

{f"Previous conversation context: {context}" if context else ""}

User message: "{message}"

Respond kindly, empathetically, and supportively to help the user feel heard and understood."""

    try:
        response = model.generate_content(prompt)
        return response.text.strip()
    except Exception:
        return "I'm here with you. Please tell me more about how you're feeling."
