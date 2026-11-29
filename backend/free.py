"""Free mode: works with NO AI API key.
Uses MyMemory (translation) and Wikipedia (answers), both free and keyless,
plus simple built-in rules. Only needs an internet connection."""
import os, re, ast, html, json, random, operator, datetime
import urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache


class FreeError(Exception):
    pass


CODE = {"en-IN": "en", "ta-IN": "ta", "hi-IN": "hi", "te-IN": "te",
        "ml-IN": "ml", "kn-IN": "kn", "es-ES": "es", "fr-FR": "fr"}
NAME = {"en": "English", "ta": "Tamil", "hi": "Hindi", "te": "Telugu",
        "ml": "Malayalam", "kn": "Kannada", "es": "Spanish", "fr": "French"}
BY_NAME = {v.lower(): k for k, v in NAME.items()}
SCRIPTS = [(r"[\u0B80-\u0BFF]", "ta"), (r"[\u0900-\u097F]", "hi"), (r"[\u0C00-\u0C7F]", "te"),
           (r"[\u0D00-\u0D7F]", "ml"), (r"[\u0C80-\u0CFF]", "kn")]


def script_lang(text):
    for pat, code in SCRIPTS:
        if re.search(pat, text):
            return code
    return None


def source_code(text, hint=None):
    """Language of the text: from its script, else the hint (en/es/fr), else English."""
    found = script_lang(text)
    if found:
        return found
    h = CODE.get(hint, "en")
    return h if h in ("en", "es", "fr") else "en"


# ---------- network ----------
def http_json(url, timeout=8):
    req = urllib.request.Request(url, headers={"User-Agent": "EchoBridge/1.0 (hackathon project)"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as e:
        raise FreeError("Could not reach the free translation service. Check your internet connection.") from e


@lru_cache(maxsize=2000)
def _mm(text, src, tgt):
    q = {"q": text, "langpair": f"{src}|{tgt}"}
    if os.getenv("MYMEMORY_EMAIL"):
        q["de"] = os.getenv("MYMEMORY_EMAIL")
    d = http_json("https://api.mymemory.translated.net/get?" + urllib.parse.urlencode(q))
    out = (d.get("responseData") or {}).get("translatedText", "")
    if not out or "MYMEMORY WARNING" in out.upper():
        raise FreeError("Today's free translation limit is used up. Try tomorrow, or set MYMEMORY_EMAIL in .env for a higher limit.")
    return html.unescape(out)


def _chunks(text, size=400):
    out, cur = [], ""
    for s in re.split(r"(?<=[.!?\u0964])\s+", text.strip()):
        while len(s) > size:
            out.append(s[:size]); s = s[size:]
        if len(cur) + len(s) + 1 > size and cur:
            out.append(cur); cur = s
        else:
            cur = (cur + " " + s).strip()
    if cur:
        out.append(cur)
    return out


def translate(text, src, tgt):
    if src == tgt or not text.strip():
        return text
    return " ".join(_mm(c, src, tgt) for c in _chunks(text))


def translate_text(text, hint, target_lang):
    return translate(text, source_code(text, hint), CODE.get(target_lang, "en"))


def _say(en, tgt):
    """English base text -> chosen language; falls back to English if offline."""
    try:
        return translate(en, "en", tgt)
    except FreeError:
        return en


# ---------- math ----------
_OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
        ast.Div: operator.truediv, ast.Mod: operator.mod, ast.Pow: operator.pow, ast.USub: operator.neg}


def _ev(n):
    if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)):
        return n.value
    if isinstance(n, ast.BinOp) and type(n.op) in _OPS:
        l, r = _ev(n.left), _ev(n.right)
        if isinstance(n.op, ast.Pow) and abs(r) > 10:
            raise ValueError
        return _OPS[type(n.op)](l, r)
    if isinstance(n, ast.UnaryOp) and type(n.op) in _OPS:
        return _OPS[type(n.op)](_ev(n.operand))
    raise ValueError


def try_math(text):
    s = text.lower()
    for a, b in [("multiplied by", "*"), ("divided by", "/"), ("plus", "+"), ("minus", "-"), ("times", "*")]:
        s = s.replace(a, b)
    s = re.sub(r"(?<=\d)\s*x\s*(?=\d)", "*", s).replace("^", "**")
    cands = [c.strip() for c in re.findall(r"[\d\.\s\+\-\*/%\(\)]+", s)]
    cands = [c for c in cands if re.search(r"\d", c) and re.search(r"[\+\-\*/%]", c)]
    if not cands:
        return None
    expr = max(cands, key=len)
    try:
        v = _ev(ast.parse(expr, mode="eval").body)
    except Exception:
        return None
    v = int(v) if float(v).is_integer() else round(v, 6)
    return f"{expr} = {v}"


# ---------- Wikipedia ----------
def wiki_answer(text, tgt):
    q = re.sub(r"^(please\s+)?(tell me about|explain|define|describe|meaning of)\s+", "", text.strip(), flags=re.I)
    q = re.sub(r"^(please\s+)?(what|who)\s+(is|are|was|were)\s+", "", q, flags=re.I)
    q = re.sub(r"^(an?|the)\s+", "", q, flags=re.I).strip(" ?.!\u0964")
    if not q or len(q) > 120:
        return None
    src = script_lang(q) or "en"
    base = f"https://{src}.wikipedia.org"
    s = http_json(base + "/w/api.php?" + urllib.parse.urlencode(
        {"action": "query", "list": "search", "srsearch": q, "srlimit": 1, "format": "json", "utf8": 1}))
    hits = (s.get("query") or {}).get("search") or []
    if not hits:
        return None
    title = hits[0]["title"].replace(" ", "_")
    d = http_json(base + "/api/rest_v1/page/summary/" + urllib.parse.quote(title))
    if d.get("type") == "disambiguation" or not d.get("extract"):
        return None
    sents = re.split(r"(?<=[.!?\u0964])\s+", d["extract"])
    out = " ".join(sents[:3])[:600]
    return translate(out, src, tgt) if src != tgt else out


# ---------- chat ----------
RP = {
    "market": ["Welcome! What would you like to buy today?", "Good choice. How many kilos do you need?",
               "That will be fifty rupees. Is that okay?", "Here you go. Anything else?", "Thank you! Have a nice day."],
    "hospital": ["Hello, how can I help you?", "May I have your name, please?", "What problem are you facing?",
                 "Please take a seat. The doctor will see you soon."],
    "bank": ["Good morning. How can I help you today?", "Do you have your account number?",
             "Please sign here.", "Your request is done. Anything else?"],
    "interview": ["Welcome. Please tell me about yourself.", "What are your strengths?", "Why do you want this job?",
                  "Do you have any questions for us?", "Thank you. We will contact you soon."],
    "hotel": ["Welcome to our hotel. Do you have a booking?", "May I see your ID, please?",
              "How many nights will you stay?", "Here is your key. Breakfast starts at seven.", "Enjoy your stay!"],
}


def _roleplay(messages, scene, tgt):
    users = [m for m in messages if m["role"] == "user"]
    idx = len(users) - 1
    lines = RP[scene]
    line = lines[idx] if idx < len(lines) else "Well done! The scene is complete. Pick another scene to keep practising."
    out = _say(line, tgt)
    last = users[-1]["content"].strip() if users else ""
    if idx > 0 and len(last.split()) < 2:
        out += "\nTip: " + _say("Try answering in a full sentence.", tgt)
    return out


HELP = ("I can answer 'what is...' or 'who is...' questions from Wikipedia, do maths like 12 times 7, "
        "and translate, for example 'translate good morning to Tamil'.")


def chat(messages, lang, persona="general", scenario=""):
    tgt = CODE.get(lang, "en")
    if scenario in RP:
        return _roleplay(messages, scenario, tgt)
    text = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "").strip()
    low = text.lower()

    m = re.match(r"^(?:please\s+)?(?:translate|say)\s+(.+?)\s+(?:in|to|into)\s+(english|tamil|hindi|telugu|malayalam|kannada|spanish|french)\b", text, re.I)
    if m:
        return translate(m.group(1), source_code(m.group(1), lang), BY_NAME[m.group(2).lower()])
    r = try_math(text)
    if r:
        return r
    if re.match(r"^(hi|hello|hey|hola|bonjour|vanakkam|namaste)\b", low) or re.search("வணக்கம்|नमस्ते|నమస్కారం|നമസ്കാരം|ನಮಸ್ಕಾರ", text):
        return _say("Hello! I am EchoBridge. Ask me a question, a calculation, or say 'translate good morning to Tamil'.", tgt)
    if re.search(r"\b(thanks|thank you|nandri|dhanyavad)\b", low) or re.search("நன்றி|धन्यवाद", text):
        return _say("You're welcome!", tgt)
    now = datetime.datetime.now()
    if re.search(r"\bwhat('s| is)? the time\b|\btime now\b|\bcurrent time\b", low):
        return _say("It is " + now.strftime("%I:%M %p"), tgt)
    if re.search(r"\b(today'?s? date|what day|what is the date)\b", low):
        return _say("Today is " + now.strftime("%A, %d %B %Y"), tgt)
    if re.search(r"\bwhat can you do\b|\bhow do you work\b", low) or low in ("help", "help me"):
        return _say(HELP, tgt)

    try:
        ans = wiki_answer(text, tgt)
    except FreeError:
        ans = None
    if ans:
        if persona == "health":
            ans += "\n" + _say("This is general information, not medical advice. For serious symptoms call 112.", tgt)
        return ans
    return _say("I could not find that in free mode. Try 'what is photosynthesis', a calculation, or "
                "'translate thank you to Hindi'. Add an OpenAI key in .env for open-ended chat.", tgt)


# ---------- analyze ----------
ROMAN = {
    "Tamil": {"enna", "epdi", "irukku", "vanakkam", "nandri", "illai", "venum", "panna", "poga", "sapadu", "machan"},
    "Hindi": {"kya", "hai", "nahi", "kaise", "aap", "mujhe", "chahiye", "kahan", "bhai", "acha", "hain"},
    "Telugu": {"ela", "nenu", "meeru", "undi", "ledu", "cheppandi"},
    "Malayalam": {"entha", "sukham", "ente", "njan"},
    "Kannada": {"hegiddira", "naanu", "beku"},
}
EMERGENCY = re.compile(r"\b(emergency|ambulance|police|fire|accident|bleeding|heart attack|drowning|help me|i need a doctor)\b"
                       r"|உதவி|ஆம்புலன்ஸ்|मदद|बचाओ|एम्बुलेंस", re.I)


def analyze(text):
    code = script_lang(text)
    latin = bool(re.search(r"[A-Za-z]", text))
    mixed = bool(code and latin)
    if code:
        language = NAME[code]
    else:
        toks = set(re.findall(r"[a-z]+", text.lower()))
        hit = next((n for n, w in ROMAN.items() if toks & w), None)
        language = f"{hit} (romanized)" if hit else "English"
        mixed = bool(hit and (toks - ROMAN[hit]))
    low = text.lower().strip()
    if EMERGENCY.search(text):
        intent = "emergency"
    elif re.match(r"^(translate|say)\b", low):
        intent = "translation"
    elif low.endswith("?") or re.match(r"^(what|who|why|how|when|where|is|can|do|does)\b", low):
        intent = "question"
    elif re.match(r"^(hi|hello|hey|thanks|thank you)\b", low):
        intent = "chitchat"
    else:
        intent = "command"
    return {"language": language, "code_mixed": mixed, "intent": intent}


# ---------- summarize (extractive) ----------
STOP = set("the a an and or but of to in on for with is are was were be this that it as at by from not have has had you your we they he she i".split())


def summarize(text, source, out_lang):
    sents = [s.strip() for s in re.split(r"(?<=[.!?\u0964])\s+|\n+", text) if len(s.strip()) > 20]
    if not sents:
        sents = [text.strip()[:300]]
    words = [w for w in re.findall(r"\w+", text.lower()) if w not in STOP and len(w) > 2]
    freq = {}
    for w in words:
        freq[w] = freq.get(w, 0) + 1

    def score(s):
        ws = [w for w in re.findall(r"\w+", s.lower()) if w not in STOP and len(w) > 2]
        return sum(freq.get(w, 0) for w in ws) / (len(ws) ** 0.5 + 1)

    n = min(4, len(sents))
    top = sorted(sorted(range(len(sents)), key=lambda i: -score(sents[i]))[:n])
    picks = [sents[i][:300] for i in top]
    src, tgt = source_code(text, source), CODE.get(out_lang, "en")
    if src != tgt:
        try:
            picks = [translate(p, src, tgt) for p in picks]
        except FreeError:
            pass
    return "\n".join("- " + p for p in picks)


# ---------- lessons (translated word lists + generated quiz) ----------
TOPIC_WORDS = {
    "Greetings": ["hello", "thank you", "goodbye", "please", "sorry", "good morning"],
    "Food": ["water", "rice", "tea", "milk", "bread", "fruit"],
    "Travel": ["bus", "train", "ticket", "road", "hotel", "airport"],
    "Shopping": ["price", "money", "cheap", "market", "shirt", "bag"],
    "Health": ["doctor", "medicine", "hospital", "pain", "fever", "help"],
    "Numbers": ["one", "two", "three", "four", "five", "ten"],
}


def lesson(target_lang, known_lang, topic):
    tgt, known = CODE.get(target_lang, "en"), CODE.get(known_lang, "en")
    words = TOPIC_WORDS.get(topic, TOPIC_WORDS["Greetings"])

    def one(w):
        return {"word": translate(w, "en", tgt), "meaning": translate(w, "en", known), "example": ""}

    with ThreadPoolExecutor(max_workers=6) as ex:
        items = list(ex.map(one, words))
    quiz = []
    for it in random.sample(items, 3):
        others = [x["word"] for x in items if x is not it]
        opts = random.sample(others, 3) + [it["word"]]
        random.shuffle(opts)
        quiz.append({"q": f"How do you say “{it['meaning']}” in {NAME[tgt]}?", "options": opts, "answer": opts.index(it["word"])})
    return {"words": items[:5], "quiz": quiz}