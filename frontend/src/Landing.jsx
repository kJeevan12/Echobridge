import { useState, useEffect, useRef } from "react";
import { speak } from "./lib.jsx";
import "./landing.css";

const GREETINGS = [
  ["தமிழ்", "காலை வணக்கம்", "ta-IN"],
  ["हिन्दी", "सुप्रभात", "hi-IN"],
  ["తెలుగు", "శుభోదయం", "te-IN"],
  ["മലയാളം", "സുപ്രഭാതം", "ml-IN"],
  ["ಕನ್ನಡ", "ಶುಭೋದಯ", "kn-IN"],
  ["Español", "Buenos días", "es-ES"],
  ["Français", "Bonjour", "fr-FR"],
];

const STATS = [["8", "languages"], ["10", "built-in tools"], ["5", "assistant modes"], ["5", "role-play scenes"]];

/* key, name, summary, points, sample [side, text] */
const MODULES = [
  ["assistant", "Assistant", "Voice and text in one conversation.",
    ["Replies in your chosen language", "Detects mixed-language speech by voice", "Conversation history you can export"],
    [["me", "What is photosynthesis?"], ["ai", "It is how plants use sunlight to make their food."]]],
  ["talk", "Live Interpreter", "A two-way conversation between two languages.",
    ["One mic button for each person", "Translation is spoken aloud", "Recent turns stay on screen"],
    [["me", "Where is the bus stop?"], ["ai", "பேருந்து நிறுத்தம் எங்கே?"]]],
  ["roleplay", "Role-play", "Rehearse real situations before they happen.",
    ["Market, hospital, bank, hotel and interview", "Speak or type your line", "Tips when you can do better"],
    [["ai", "Welcome! What would you like to buy?"], ["me", "One kilo of tomatoes, please."]]],
  ["translate", "Translator", "Type or dictate, then listen to the result.",
    ["Eight languages", "Copy or play the translation", "Recent translations at hand"],
    [["me", "Thank you very much"], ["ai", "बहुत बहुत धन्यवाद"]]],
  ["reader", "Reader", "Long text, read aloud or shortened.",
    ["Paste, dictate or upload a .txt file", "Summary in your language", "Adjustable speaking speed"],
    [["me", "A long notice about water supply timings…"], ["ai", "A few short points with the key facts."]]],
  ["phrases", "Phrasebook", "Keep the sentences you need most.",
    ["Add your own phrases", "One tap for travel basics", "Star assistant replies to save them"],
    [["me", "How much does this cost?"], ["ai", "Saved. Tap Play to hear it."]]],
  ["sos", "SOS", "Ask for help in the local language.",
    ["Ready-made emergency phrases", "Large text to show a helper", "India emergency numbers listed"],
    [["me", "I need a doctor"], ["ai", "मुझे डॉक्टर की ज़रूरत है"]]],
  ["learn", "Lessons", "Pick a topic and learn its words.",
    ["Greetings, food, travel, shopping, health, numbers", "Audio for each word", "Short quiz with a score"],
    [["me", "Topic: Food"], ["ai", "தண்ணீர் (water)"]]],
  ["practice", "Pronunciation", "Say it back and see how close you are.",
    ["Practise your saved phrases", "Percentage match score", "Shows what was heard"],
    [["me", "Please speak slowly"], ["ai", "You get a match score and what was heard."]]],
  ["insights", "Insights", "See your progress over time.",
    ["Seven-day activity chart", "Day streak", "Languages you use most"],
    [["me", "How was my week?"], ["ai", "Your chart and streak, at a glance."]]],
];

/* Same colours and icons as the dashboard menu: [colour, icon path] */
const LOOK = {
  assistant: ["#3cc4b5", "M4 5h16v11H9l-5 4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"],
  talk: ["#f2a900", "M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"],
  roleplay: ["#ff8a5c", "M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM22 20v-2a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8"],
  translate: ["#7c9cff", "M4 5h9M8.5 3v2M6 5c0 4 3 7 6 8M12 5c-1 4-3 7-7 9M14 21l4-9 4 9M15.5 18h5"],
  reader: ["#b48cff", "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM6 19h13"],
  phrases: ["#ff6fa8", "M6 3h12v18l-6-4-6 4z"],
  sos: ["#ff5d5d", "M12 3 2.5 20h19zM12 10v4m0 3h.01"],
  learn: ["#5fd48a", "M2 9l10-5 10 5-10 5zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5"],
  practice: ["#ffd166", "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4"],
  insights: ["#4dd0e1", "M5 20V10M12 20V4M19 20v-7"],
};

const PERSONAS = [
  ["General", "Everyday questions and conversation."],
  ["Health", "General guidance only, not a diagnosis. See a doctor for serious symptoms."],
  ["Farmer", "Crops, pests, soil, weather decisions and market tips."],
  ["Student", "Step-by-step tutoring with a quick check question."],
  ["Govt services", "Simple steps for documents and forms. Verify on official sites."],
];

const COMMANDS = [
  ["“Switch to Tamil”", "Changes your language"],
  ["“New chat”", "Starts a fresh conversation"],
  ["“Stop”", "Stops speech and hands-free mode"],
];

const ACCESS = [
  ["Large text", "Bigger text in chats and tools."],
  ["High contrast", "Black and white with strong borders."],
  ["History export", "Download your conversations as a text file."],
  ["Hands-free", "Keeps listening after each reply."],
  ["Speaking speed", "Slow it down or speed it up."],
  ["Read aloud", "Hear answers instead of reading them."],
];

/* topic, colour, [question, answer] */
const FAQ = [
  ["Getting started", "#d9f99d", [
    ["Which browser should I use?", "Chrome or Edge for voice input. Typing works without it."],
    ["Does it work offline?", "No. Translation and answers need an internet connection."],
  ]],
  ["Languages and voice", "#bbf7d0", [
    ["Which languages are supported?", "English, Tamil, Hindi, Telugu, Malayalam, Kannada, Spanish and French."],
    ["Can I change the speaking speed?", "Yes. Open Settings in the dashboard and move the speaking speed slider."],
    ["Can I use it without touching the screen?", "Turn on hands-free mode and it keeps listening after each spoken reply."],
  ]],
  ["Privacy and data", "#fef08a", [
    ["Where is my history kept?", "History and phrases are saved in your browser. The text you send is processed by the app's server and the online services it uses."],
    ["Can I export or delete my history?", "Yes. Settings has options to export your history or delete all conversations."],
  ]],
  ["Safety and learning", "#a7f3d0", [
    ["What does SOS do?", "It speaks ready-made emergency phrases and shows them in large text. It does not call anyone, so dial 112 in India."],
    ["Is health mode medical advice?", "No. It gives general information only. See a doctor for anything serious."],
    ["What can I learn?", "Words for greetings, food, travel, shopping, health and numbers, with audio and a short quiz."],
  ]],
];

const STEPS = [
  ["Pick your language", "Choose the language you speak from the menu at the top of the dashboard.", "#3cc4b5"],
  ["Say it or write it", "Tap the microphone to talk, or type when you prefer a quiet moment.", "#f2a900"],
  ["Hear the answer", "The reply appears on screen and can be played back whenever you like.", "#ff8a5c"],
];

const AUDIENCE = [
  ["Travellers", "Ask the way, order a meal and chat with locals in a language you do not know yet.", "#7c9cff"],
  ["Families", "Bridge the gap between grandparents who speak one language and children who speak another.", "#ff6fa8"],
  ["Voice-first people", "Anyone who finds typing slow can do most things just by speaking.", "#5fd48a"],
];

const BUILT = ["React", "Vite", "Flask", "Web Speech API", "MyMemory translation", "Wikipedia", "OpenAI (optional)"];

const VOICE_TIPS = [
  "Speak in short, clear sentences.",
  "Find a quiet spot or move closer to the microphone.",
  "Allow microphone access when your browser asks.",
];

const FOOT_LINKS = [["lp-how", "How it works"], ["lp-who", "Who it helps"], ["lp-built", "Built with"]];

function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
      <path d="M3 22c3-10 23-10 26 0" fill="none" style={{ stroke: "var(--t1)" }} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M7 22c2.4-7 15.6-7 18 0" fill="none" style={{ stroke: "var(--t2)" }} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M11 22c1.6-4 8.4-4 10 0" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/* Tilts an element toward the mouse by setting two CSS variables. */
const tilt = {
  onPointerMove(e) {
    if (e.pointerType !== "mouse") return;
    const el = e.currentTarget, r = el.getBoundingClientRect();
    el.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 14}deg`);
    el.style.setProperty("--rx", `${(0.5 - (e.clientY - r.top) / r.height) * 14}deg`);
  },
  onPointerLeave(e) {
    e.currentTarget.style.removeProperty("--rx");
    e.currentTarget.style.removeProperty("--ry");
  },
};
const ORBIT = ["A", "அ", "अ", "అ", "അ", "ಅ", "Ñ", "Ç"];

function Count({ to }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(to); return; }
    let v = 0;
    const t = setInterval(() => { v++; setN(v); if (v >= to) clearInterval(t); }, 900 / to);
    return () => clearInterval(t);
  }, [to]);
  return <b>{n}</b>;
}

const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
const LINKS = [["lp-tools", "Tools"], ["lp-modes", "Modes"], ["lp-access", "Accessibility"], ["lp-faq", "FAQ"]];

export default function Landing() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tab, setTab] = useState(0);
  const [persona, setPersona] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const root = useRef(null);
  const [view, setView] = useState("cards");

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % GREETINGS.length), 2800);
    return () => clearInterval(t);
  }, [paused]);

  useEffect(() => {
    const f = () => {
      setScrolled(window.scrollY > 20);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      root.current?.style.setProperty("--progress", max > 0 ? window.scrollY / max : 0);
    };
    window.addEventListener("scroll", f, { passive: true });
    f();
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { threshold: 0.08 });
    root.current.querySelectorAll(".lp-reveal").forEach((el) => io.observe(el));
    return () => { window.removeEventListener("scroll", f); io.disconnect(); window.speechSynthesis?.cancel(); };
  }, []);

  const [name, word, code] = GREETINGS[i];
  const [key, title, summary, points, sample] = MODULES[tab];

  return (
    <div className="lp" ref={root}>
      <header className={"lp-bar" + (scrolled ? " solid" : "")}>
        <div className="lp-progress" aria-hidden="true" />
        <div className="lp-nav lp-wrap">
          <div className="lp-brand"><Logo /><b>EchoBridge</b></div>
          <nav aria-label="Home page">
            {LINKS.map(([id, label]) => <button type="button" key={id} onClick={() => jump(id)}>{label}</button>)}
            <a className="lp-btn small" href="#home">Get started</a>
          </nav>
        </div>
      </header>

      <div className="lp-top">
        <div className="lp-floor" aria-hidden="true" />
        <section className="lp-hero lp-wrap">
          <div>
            <h1>Speak your language.<br /><span>Be understood.</span></h1>
            <p>EchoBridge is a multilingual voice assistant for everyday conversations. Talk, type, translate, learn and ask for help across eight languages.</p>
            <div className="lp-actions">
              <a className="lp-btn" href="#home">Get started <span aria-hidden="true">→</span></a>
              <button type="button" className="lp-btn line" onClick={() => jump("lp-tools")}>Explore tools</button>
            </div>
            <small>Voice input needs Chrome or Edge.</small>
          </div>

          <div className={"lp-scene" + (paused ? " paused" : "")} {...tilt}>
            <div className="lp-orbit" aria-hidden="true">
              {ORBIT.map((c, n) => <span key={c} style={{ "--a": `${n * 45}deg` }}><em>{c}</em></span>)}
            </div>
            <div className="lp-stage">
              <div className="lp-bubble you"><small>You say · English</small><p>Good morning</p></div>
              <div className="lp-wave" aria-hidden="true">
                {Array.from({ length: 28 }, (_, n) => <i key={n} style={{ animationDelay: `${(n % 9) * -0.13}s` }} />)}
              </div>
              <div className="lp-bubble them" key={code}><small>They hear · {name}</small><p lang={code}>{word}</p></div>
              <div className="lp-stage-btns">
                <button type="button" onClick={() => { setPaused(true); speak(word, code, 0.9); }}>▶ Hear it</button>
                <button type="button" onClick={() => setPaused(!paused)}>{paused ? "Resume" : "Pause"}</button>
              </div>
            </div>
          </div>
        </section>

        <ul className="lp-stats lp-wrap">
          {STATS.map(([n, l]) => <li key={l}><Count to={Number(n)} /><span>{l}</span></li>)}
        </ul>
      </div>

      <div className="lp-line" aria-label="Supported languages">
        <div className="lp-line-track">
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1}>
              {["English", ...GREETINGS.map((g) => g[0])].map((l) => <li key={l}>{l}</li>)}
            </ul>
          ))}
        </div>
      </div>

      <section className="lp-section lp-wrap lp-reveal" id="lp-tools">
        <h2>Ten tools, one place</h2>
        <p className="lp-lead">Preview each tool here. Use them inside the dashboard.</p>
        <div className="lp-switch" role="group" aria-label="View">
          {[["cards", "Colour cards"], ["preview", "Preview"]].map(([v, l]) => (
            <button type="button" key={v} aria-pressed={view === v} onClick={() => setView(v)}>{l}</button>
          ))}
        </div>
        {view === "cards" ? (
          <ul className="lp-cards">
            {MODULES.map(([k, t, d], n) => (
              <li key={k} style={{ "--c": LOOK[k][0], "--d": `${n * 0.06}s` }}>
                <button type="button" {...tilt} onClick={() => { setTab(n); setView("preview"); }} aria-label={`Preview ${t}`}>
                  <span className="lp-ic">
                    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={LOOK[k][1]} /></svg>
                  </span>
                  <b>{t}</b>
                  <span>{d}</span>
                  <em>Preview →</em>
                </button>
              </li>
            ))}
          </ul>
        ) : (
        <div className="lp-explorer" style={{ "--c": LOOK[key][0] }}>
          <div className="lp-tabs" role="group" aria-label="Tools">
            {MODULES.map((m, n) => <button type="button" key={m[0]} aria-pressed={n === tab} onClick={() => setTab(n)}>{m[1]}</button>)}
          </div>
          <div className="lp-detail" key={key}>
            <div>
              <h3>{title}</h3>
              <p>{summary}</p>
              <ul>{points.map((p) => <li key={p}>{p}</li>)}</ul>
              <span className="lp-note">Available in the dashboard</span>
            </div>
            <figure>
              {sample.map(([side, text]) => <p key={text} className={side}>{text}</p>)}
              <figcaption>Illustration</figcaption>
            </figure>
          </div>
        </div>
        )}
      </section>

      <section className="lp-section lp-wrap lp-reveal" id="lp-modes">
        <h2>An assistant that adapts to you</h2>
        <p className="lp-lead">Five modes and a few spoken commands.</p>
        <div className="lp-two">
          <div className="lp-card" {...tilt}>
            <h3>Assistant modes</h3>
            <div className="lp-pills">
              {PERSONAS.map(([n], k) => <button type="button" key={n} aria-pressed={k === persona} onClick={() => setPersona(k)}>{n}</button>)}
            </div>
            <p aria-live="polite">{PERSONAS[persona][1]}</p>
          </div>
          <div className="lp-card dark" {...tilt}>
            <h3>Voice commands (English)</h3>
            <ul className="lp-cmds">
              {COMMANDS.map(([c, d]) => <li key={c}><code>{c}</code><span>{d}</span></li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className="lp-section lp-wrap lp-reveal" id="lp-access">
        <h2>Built to be easy to use</h2>
        <div className="lp-grid">
          {ACCESS.map(([t, d], n) => (
            <article key={t} {...tilt} style={{ "--d": `${n * 0.08}s`, "--c": Object.values(LOOK)[n][0] }}><h3>{t}</h3><p>{d}</p></article>
          ))}
        </div>
      </section>

      <section className="lp-section lp-wrap lp-reveal" id="lp-how">
        <h2>How it works</h2>
        <p className="lp-lead">Three steps from silence to a spoken answer.</p>
        <div className="lp-grid">
          {STEPS.map(([t, d, c], n) => (
            <article key={t} {...tilt} style={{ "--d": `${n * 0.08}s`, "--c": c }}><h3>{t}</h3><p>{d}</p></article>
          ))}
        </div>
      </section>

      <section className="lp-section lp-wrap lp-reveal" id="lp-who">
        <h2>Who it helps</h2>
        <p className="lp-lead">Made for people who think faster than they type.</p>
        <div className="lp-grid">
          {AUDIENCE.map(([t, d, c], n) => (
            <article key={t} {...tilt} style={{ "--d": `${n * 0.08}s`, "--c": c }}><h3>{t}</h3><p>{d}</p></article>
          ))}
        </div>
      </section>

      <section className="lp-section lp-wrap lp-reveal" id="lp-built">
        <h2>Ready from the first minute</h2>
        <div className="lp-two">
          <div className="lp-card" {...tilt}>
            <h3>No sign-up needed</h3>
            <p>EchoBridge answers common questions and translates with no account and no AI key. Add an OpenAI key later when you want open-ended conversation.</p>
          </div>
          <div className="lp-card dark" {...tilt}>
            <h3>Built with</h3>
            <ul className="lp-chips">{BUILT.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="lp-section lp-wrap lp-reveal lp-faq" id="lp-faq">
        <h2>Questions</h2>
        <p className="lp-lead">Quick answers before you start.</p>
        <div className="lp-faq-grid">
          {FAQ.map(([topic, colour, items]) => (
            <div className="lp-faq-card" key={topic} style={{ "--c": colour }}>
              <h3>{topic}</h3>
              {items.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
            </div>
          ))}
        </div>
      </section>

      <section className="lp-cta lp-wrap lp-reveal">
        <h2>Ready to start talking?</h2>
        <p>Open the dashboard and try your first conversation.</p>
        <a className="lp-btn" href="#home">Get started <span aria-hidden="true">→</span></a>
      </section>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-grid">
          <div>
            <div className="lp-brand"><Logo /><b>EchoBridge</b></div>
            <p>Made so that a conversation never has to stop at a language barrier.</p>
          </div>
          <nav aria-label="On this page">
            <h4>On this page</h4>
            {FOOT_LINKS.map(([id, label]) => <button type="button" key={id} onClick={() => jump(id)}>{label}</button>)}
          </nav>
          <div>
            <h4>Tips for clear voice results</h4>
            <ul className="lp-tips">{VOICE_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          <div>
            <h4>India emergency numbers</h4>
            <dl>
              {[["All emergencies", "112"], ["Ambulance", "108"], ["Police", "100"], ["Fire", "101"]].map(([n, v]) => (
                <div key={n}><dt>{n}</dt><dd><a href={`tel:${v}`}>{v}</a></dd></div>
              ))}
            </dl>
            <small className="lp-foot-note">Numbers can vary by state.</small>
          </div>
        </div>
        <div className="lp-wrap lp-foot-end">
          <span>© {new Date().getFullYear()} EchoBridge</span>
          <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>Back to top ↑</button>
        </div>
      </footer>
    </div>
  );
}