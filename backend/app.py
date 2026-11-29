from dotenv import load_dotenv
load_dotenv()

import os, re, json
from flask import Flask, request, jsonify
from flask_cors import CORS
from openai import OpenAI, RateLimitError, AuthenticationError, APIConnectionError
import free

app = Flask(__name__)
CORS(app)

MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
LANG_NAMES = {
    "en-IN": "English", "ta-IN": "Tamil", "hi-IN": "Hindi", "te-IN": "Telugu",
    "ml-IN": "Malayalam", "kn-IN": "Kannada", "es-ES": "Spanish", "fr-FR": "French",
}
PERSONAS = {
    "general": "",
    "health": ("You are a health information helper. Give general guidance only, never diagnose, and tell them "
               "to see a doctor or call emergency services (112 in India) for serious symptoms."),
    "farmer": "You help farmers with crops, weather decisions, pests, soil and market tips, in practical steps.",
    "student": "You are a patient tutor. Explain step by step with one small example, then ask one short check question.",
    "govt": ("You help people understand government services, documents and forms in India, in simple steps. "
             "Remind them to verify details on the official website."),
}
SCENARIOS = {
    k: (f"Role-play: you are {v}. Stay in character, speak in 1-2 short sentences and wait for the user. "
        "If the user makes a language mistake, add a new line starting with 'Tip:' and one short correction.")
    for k, v in {
        "market": "a vegetable seller in a busy local market", "hospital": "a receptionist at a hospital front desk",
        "bank": "a bank clerk at the counter", "interview": "an interviewer in a friendly job interview",
        "hotel": "a hotel receptionist handling a check-in",
    }.items()
}


def ai_on():
    return bool(os.getenv("OPENAI_API_KEY")) and os.getenv("EB_FREE") != "1"


def try_ai(system, messages):
    """Returns the AI reply, or None if there is no key or the call fails (then free mode is used)."""
    if not ai_on():
        return None
    try:
        res = OpenAI().chat.completions.create(
            model=MODEL, messages=[{"role": "system", "content": system}] + messages)
        return res.choices[0].message.content.strip()
    except (RateLimitError, AuthenticationError, APIConnectionError, Exception):
        return None


def extract_json(text):
    m = re.search(r"\{.*\}", text or "", re.S)
    return json.loads(m.group(0)) if m else {}


def run_free(fn, *args):
    try:
        return jsonify(reply=fn(*args), source="free")
    except free.FreeError as e:
        return jsonify(error=str(e)), 502


@app.get("/api/health")
def health():
    return jsonify(ok=True, key_set=ai_on())


@app.post("/api/chat")
def chat():
    data = request.get_json(silent=True) or {}
    messages = data.get("messages") or []
    if not messages:
        return jsonify(error="Send at least one message."), 400
    lang = LANG_NAMES.get(data.get("language"), "English")
    style = ("Keep answers short (1-3 sentences), plain text, no markdown, since they are read aloud."
             if data.get("mode") == "voice" else "Be clear and helpful. Light formatting is fine.")
    simple = " Use very simple words and short sentences." if data.get("simple") else ""
    system = (f"You are EchoBridge, a friendly multilingual assistant. Reply in {lang}, unless the user "
              f"clearly writes in another language. {PERSONAS.get(data.get('persona'), '')} "
              f"{SCENARIOS.get(data.get('scenario'), '')} {style}{simple}")
    clean = [{"role": m["role"], "content": str(m["content"])[:4000]}
             for m in messages[-12:] if m.get("role") in ("user", "assistant")]
    reply = try_ai(system, clean)
    if reply:
        return jsonify(reply=reply, source="ai")
    return run_free(free.chat, clean, data.get("language"), data.get("persona", "general"), data.get("scenario", ""))


@app.post("/api/translate")
def translate():
    data = request.get_json(silent=True) or {}
    text = str(data.get("text", "")).strip()[:2000]
    if not text:
        return jsonify(error="Enter some text to translate."), 400
    target = LANG_NAMES.get(data.get("target"), "English")
    reply = try_ai(f"Translate the user's text into {target}. Output only the translation, nothing else.",
                   [{"role": "user", "content": text}])
    if reply:
        return jsonify(reply=reply, source="ai")
    return run_free(free.translate_text, text, data.get("source"), data.get("target"))


@app.post("/api/analyze")
def analyze():
    data = request.get_json(silent=True) or {}
    text = str(data.get("text", "")).strip()[:500]
    if not text:
        return jsonify(error="No text."), 400
    return jsonify(free.analyze(text))


@app.post("/api/summarize")
def summarize():
    data = request.get_json(silent=True) or {}
    text = str(data.get("text", "")).strip()[:8000]
    if not text:
        return jsonify(error="Paste or upload some text first."), 400
    lang = LANG_NAMES.get(data.get("language"), "English")
    reply = try_ai(f"Summarize the user's text in {lang} as 3 to 5 short bullet points, each starting with '- '. Plain text only.",
                   [{"role": "user", "content": text}])
    if reply:
        return jsonify(reply=reply, source="ai")
    return run_free(free.summarize, text, data.get("source"), data.get("language"))


@app.post("/api/lesson")
def lesson():
    data = request.get_json(silent=True) or {}
    topic = str(data.get("topic", "Greetings"))[:40]
    target, known = LANG_NAMES.get(data.get("target"), "English"), LANG_NAMES.get(data.get("known"), "English")
    system = (f"You are a language teacher. Teach {target} to a speaker of {known}. Topic: {topic}. "
              'Return ONLY JSON: {"words":[{"word":"<in ' + target + '>","meaning":"<in ' + known + '>",'
              '"example":"<short sentence in ' + target + '>"}],"quiz":[{"q":"<question in ' + known + '>",'
              '"options":["a","b","c","d"],"answer":0}]} with exactly 5 words and 3 quiz questions. '
              "answer is the index (0-3) of the correct option.")
    reply = try_ai(system, [{"role": "user", "content": "Create the lesson."}])
    if reply:
        try:
            d = extract_json(reply)
            words = [w for w in d.get("words", []) if w.get("word") and w.get("meaning")]
            quiz = [q for q in d.get("quiz", []) if isinstance(q.get("options"), list) and len(q["options"]) >= 2
                    and isinstance(q.get("answer"), int) and 0 <= q["answer"] < len(q["options"])]
            if words:
                return jsonify(words=words, quiz=quiz)
        except Exception:
            pass
    try:
        return jsonify(free.lesson(data.get("target"), data.get("known"), topic))
    except free.FreeError as e:
        return jsonify(error=str(e)), 502


if __name__ == "__main__":
    app.run(port=5000, debug=True)