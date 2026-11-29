import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { LANGS, langName, read, useLocal, api, speak, useMic, MicIcon, SpeakerIcon, PERSONAS, parseCommand, DEFAULT_PREFS } from "./lib.jsx";
import { TranslateTab, Interpreter, Phrasebook, Practice, Sos } from "./Tools.jsx";
import { Learn, Roleplay, Reader } from "./Modules.jsx";
import "./nav.css";

/* ---------- Assistant: voice + text in ONE conversation ---------- */
function Assistant({ prefs, setPrefs, onNew, turns, addTurn, phrases, setPhrases }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);
  const micRef = useRef(null);
  const [info, setInfo] = useState("");
  const [detect, setDetect] = useState(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [turns.length, busy]);

  const again = () => {
    if (prefs.handsFree) setTimeout(() => { if (micRef.current && !micRef.current.listening) micRef.current.toggle(); }, 500);
  };

  const send = async (q, via) => {
    q = q.trim();
    if (!q || busy) return;
    setError(""); setInfo(""); setDetect(null);
    if (via === "voice") {
      const cmd = parseCommand(q);
      if (cmd) {
        if (cmd.type === "lang") { setPrefs({ ...prefs, lang: cmd.code }); setInfo(`Language switched to ${langName(cmd.code)}.`); }
        if (cmd.type === "new") { onNew(); setInfo("Started a new chat."); }
        if (cmd.type === "stop") { window.speechSynthesis?.cancel(); setPrefs({ ...prefs, handsFree: false }); setInfo("Stopped. Hands-free is off."); }
        return;
      }
    }
    setBusy(true);
    if (via === "voice") api("/api/analyze", { text: q }).then(setDetect).catch(() => setDetect(null));
    const msgs = turns.slice(-5).flatMap((t) => [
      { role: "user", content: t.q }, { role: "assistant", content: t.a },
    ]).concat({ role: "user", content: q });
    try {
      const a = await api("/api/chat", { messages: msgs, language: prefs.lang, mode: via, persona: prefs.persona, simple: prefs.simple });
      addTurn(via, q, a, prefs.lang);
      if (via === "voice" && prefs.autoSpeak) speak(a, prefs.lang, prefs.rate, again);
      else if (via === "voice") again();
    } catch (e) { setError(e.message); if (via === "chat") setText(q); }
    setBusy(false);
  };

  const mic = useMic(prefs.lang, (t) => send(t, "voice"), setError);
  micRef.current = mic;
  const submit = (e) => { e.preventDefault(); const q = text; setText(""); send(q, "chat"); };
  const ideas = ["What can you do?", "What is photosynthesis?", "Translate good morning to Tamil"];

  return (
    <section className="panel assistant" aria-label="Assistant">
      <header className="panel-head">
        <h2>Assistant</h2>
        <span className="muted">Speak or type, same conversation · {langName(prefs.lang)}</span>
      </header>

      <div className="personas" role="group" aria-label="Assistant mode">
        {PERSONAS.map(([k, n]) => <button key={k} className={prefs.persona === k ? "on" : ""} onClick={() => setPrefs({ ...prefs, persona: k })}>{n}</button>)}
      </div>

      <div className="thread" aria-live="polite">
        {turns.length === 0 && !busy && (
          <div className="welcome">
            <p>Tap the mic and talk, or type below. Replies come in {langName(prefs.lang)}.</p>
            <div className="chips">
              {ideas.map((i) => <button key={i} onClick={() => send(i, "chat")}>{i}</button>)}
            </div>
          </div>
        )}
        {turns.map((t) => (
          <div key={t.id} className="pair">
            <p className="msg me">{t.mode === "voice" && <small className="tag">voice</small>}{t.q}</p>
            <p className="msg ai">
              {t.a}
              <button className="icon" title="Read aloud" aria-label="Read aloud" onClick={() => speak(t.a, t.lang, prefs.rate)}><SpeakerIcon /></button>
              <button className={"icon star" + (phrases.some((p) => p.text === t.a) ? " on" : "")} title="Save to phrasebook" aria-label="Save to phrasebook"
                onClick={() => setPhrases((ps) => ps.some((p) => p.text === t.a) ? ps.filter((p) => p.text !== t.a) : [...ps, { id: Date.now(), text: t.a, lang: t.lang }])}>
                {phrases.some((p) => p.text === t.a) ? "★" : "☆"}
              </button>
            </p>
          </div>
        ))}
        {busy && <p className="msg ai pending">Thinking…</p>}
        <div ref={endRef} />
      </div>

      {error && <p className="notice error" role="alert">{error}</p>}
      {info && <p className="notice info">{info}</p>}
      {detect && <p className="detect">Detected: <b>{detect.language}</b>{detect.code_mixed ? " (mixed languages)" : ""} · {detect.intent}</p>}
      {detect?.intent === "emergency" && <p className="notice error" role="alert">This sounds urgent. In India call 112. The SOS tab can speak for you.</p>}
      {!mic.supported && <p className="notice">Voice input needs Chrome or Edge. You can still type.</p>}
      {mic.listening && <p className="listening" aria-live="polite">Listening… speak now</p>}

      <form className="composer" onSubmit={submit}>
        <button type="button" className={"micbtn" + (mic.listening ? " on" : "")} onClick={mic.toggle}
          disabled={!mic.supported || busy} aria-label={mic.listening ? "Stop listening" : "Start voice input"}>
          <MicIcon />
        </button>
        <textarea rows={1} value={text} placeholder="Type a message" aria-label="Message"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) submit(e); }} />
        <button type="submit" className="send" disabled={!text.trim() || busy}>Send</button>
      </form>
    </section>
  );
}

/* ---------- Activity ---------- */
function Activity({ history, compact }) {
  const stats = useMemo(() => {
    const days = [...Array(7)].map((_, i) => {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i));
      return { start: d.getTime(), label: d.toLocaleDateString([], { weekday: "short" }), n: 0 };
    });
    history.forEach((h) => { const d = days.find((x) => h.ts >= x.start && h.ts < x.start + 864e5); if (d) d.n++; });
    return {
      days, max: Math.max(1, ...days.map((d) => d.n)),
      voice: history.filter((h) => h.mode === "voice").length,
      chat: history.filter((h) => h.mode === "chat").length,
      tr: history.filter((h) => h.mode === "translate").length,
      langs: new Set(history.map((h) => h.lang)).size,
    };
  }, [history]);

  return (
    <section className="panel" aria-label="Activity">
      <header className="panel-head"><h2>Activity</h2><span className="muted">last 7 days</span></header>
      {!compact && <div className="stats">
        <div><b>{stats.voice}</b><span>voice</span></div>
        <div><b>{stats.chat}</b><span>typed</span></div>
        <div><b>{stats.tr}</b><span>translated</span></div>
        <div><b>{stats.langs}</b><span>languages</span></div>
      </div>}
      <div className="bars" role="img" aria-label="Messages per day for the last 7 days">
        {stats.days.map((d) => (
          <div key={d.start} className="bar">
            <i style={{ height: `${(d.n / stats.max) * 100}%` }} title={`${d.n}`} />
            <span>{d.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- Conversation history ---------- */
function Sessions({ history, sid, setSid, clearAll }) {
  const sessions = useMemo(() => {
    const map = new Map();
    history.filter((h) => h.mode !== "translate").forEach((h) => {
      const s = map.get(h.sid) || { sid: h.sid, title: h.q, last: 0, n: 0 };
      s.last = h.ts; s.n++; map.set(h.sid, s);
    });
    return [...map.values()].sort((a, b) => b.last - a.last);
  }, [history]);

  const exportTxt = () => {
    const txt = history.map((h) => `[${new Date(h.ts).toLocaleString()}] (${h.mode}, ${h.lang})\nQ: ${h.q}\nA: ${h.a}\n`).join("\n");
    const url = URL.createObjectURL(new Blob([txt], { type: "text/plain" }));
    const el = document.createElement("a");
    el.href = url; el.download = "echobridge-history.txt"; el.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="panel grow" aria-label="Conversation history">
      <header className="panel-head">
        <h2>History</h2>
        <span>
          <button className="link" onClick={() => setSid(Date.now())}>New chat</button>
          {history.length > 0 && <button className="link" onClick={exportTxt}>Export</button>}
          {history.length > 0 && <button className="link danger" onClick={clearAll}>Clear all</button>}
        </span>
      </header>
      {sessions.length === 0 && <p className="muted pad">Conversations are saved on this device.</p>}
      <ul className="sessions">
        {sessions.map((s) => (
          <li key={s.sid}>
            <button className={s.sid === sid ? "on" : ""} onClick={() => setSid(s.sid)}>
              <span className="t">{s.title}</span>
              <small>{s.n} {s.n === 1 ? "message" : "messages"}, {new Date(s.last).toLocaleDateString([], { day: "numeric", month: "short" })}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- Voice settings ---------- */
function Switch({ checked, onChange, label }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} /><i />
    </label>
  );
}
function SetRow({ title, desc, children }) {
  return <div className="set-row"><div><b>{title}</b>{desc && <small>{desc}</small>}</div>{children}</div>;
}
function exportHistory(history) {
  const txt = history.map((h) => `[${new Date(h.ts).toLocaleString()}] (${h.mode}, ${h.lang})\nQ: ${h.q}\nA: ${h.a}\n`).join("\n");
  const url = URL.createObjectURL(new Blob([txt], { type: "text/plain" }));
  const el = document.createElement("a");
  el.href = url; el.download = "echobridge-history.txt"; el.click();
  URL.revokeObjectURL(url);
}

function Settings({ prefs, setPrefs, history, clearAll }) {
  const set = (k, v) => setPrefs({ ...prefs, [k]: v });
  return (
    <div className="set-grid">
      <section className="panel">
        <header className="panel-head"><h2>Profile</h2></header>
        <SetRow title="Your name" desc="Shown in the sidebar.">
          <input className="name-input" value={prefs.name} maxLength={24} placeholder="Guest" onChange={(e) => set("name", e.target.value)} aria-label="Your name" />
        </SetRow>
        <SetRow title="Daily goal" desc="Messages and translations per day.">
          <select value={prefs.goal} onChange={(e) => set("goal", Number(e.target.value))} aria-label="Daily goal">
            {[3, 5, 10, 20].map((n) => <option key={n} value={n}>{n} a day</option>)}
          </select>
        </SetRow>
      </section>

      <section className="panel">
        <header className="panel-head"><h2>Language and voice</h2></header>
        <SetRow title="My language" desc="Used for speech recognition and replies.">
          <select value={prefs.lang} onChange={(e) => set("lang", e.target.value)} aria-label="My language">
            {LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select>
        </SetRow>
        <SetRow title="Read replies aloud" desc="Speak assistant answers after voice questions."><Switch checked={prefs.autoSpeak} onChange={(v) => set("autoSpeak", v)} label="Read replies aloud" /></SetRow>
        <SetRow title="Hands-free mode" desc="Keep listening after each reply."><Switch checked={prefs.handsFree} onChange={(v) => set("handsFree", v)} label="Hands-free mode" /></SetRow>
        <SetRow title={`Speaking speed ${prefs.rate.toFixed(1)}x`}>
          <input type="range" min="0.6" max="1.4" step="0.1" value={prefs.rate} onChange={(e) => set("rate", Number(e.target.value))} aria-label="Speaking speed" />
        </SetRow>
        <button className="ghost" onClick={() => speak("Hello, this is how I sound.", prefs.lang, prefs.rate)}>Test voice</button>
      </section>

      <section className="panel">
        <header className="panel-head"><h2>Assistant</h2></header>
        <SetRow title="Default mode" desc="Changes how the assistant answers.">
          <select value={prefs.persona} onChange={(e) => set("persona", e.target.value)} aria-label="Default mode">
            {PERSONAS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </SetRow>
        <SetRow title="Explain in simple words" desc="Short sentences and easy vocabulary."><Switch checked={prefs.simple} onChange={(v) => set("simple", v)} label="Explain in simple words" /></SetRow>
      </section>

      <section className="panel">
        <header className="panel-head"><h2>Accessibility</h2></header>
        <SetRow title="Large text" desc="Bigger text in chats and tools."><Switch checked={prefs.big} onChange={(v) => set("big", v)} label="Large text" /></SetRow>
        <SetRow title="High contrast" desc="Black and white colours with strong borders."><Switch checked={prefs.contrast} onChange={(v) => set("contrast", v)} label="High contrast" /></SetRow>
      </section>

      <section className="panel">
        <header className="panel-head"><h2>Your data</h2></header>
        <p className="muted">Conversations and phrases are stored only in this browser.</p>
        <div className="row wrap">
          <button className="ghost" onClick={() => exportHistory(history)} disabled={!history.length}>Export history</button>
          <button className="ghost danger-line" onClick={clearAll} disabled={!history.length}>Delete all conversations</button>
        </div>
      </section>
    </div>
  );
}

/* ---------- Page chrome ---------- */
const PAGES = {
  home: ["Dashboard", "Overview of your activity."],
  assistant: ["Assistant", "Talk or type in any language. Replies can be read aloud."],
  talk: ["Live Interpreter", "Two people, two languages. Each person presses their own button and speaks."],
  roleplay: ["Role-play", "Practise real situations with a spoken conversation partner."],
  translate: ["Translator", "Translate text or dictated speech and listen to the result."],
  reader: ["Reader", "Have any text read aloud, or get a short summary in your language."],
  phrases: ["Phrasebook", "Save useful phrases and replay them any time."],
  sos: ["SOS", "Speak emergency phrases in the local language and show them in large text."],
  learn: ["Lessons", "Learn new words with example audio and a short quiz."],
  practice: ["Pronunciation", "Listen to a saved phrase, say it back, and get a match score."],
  insights: ["Insights", "See how you use EchoBridge over time."],
  settings: ["Settings", "Language, voice, accessibility and your data."],
};
const GROUPS = [
  ["Overview", ["home", "assistant"]],
  ["Talk", ["talk", "roleplay"]],
  ["Tools", ["translate", "reader", "phrases", "sos"]],
  ["Learn", ["learn", "practice"]],
  ["More", ["insights", "settings"]],
];
const NAVCOL = {
  home: "#5aa9ff", assistant: "#3cc4b5", talk: "#f2a900", roleplay: "#ff8a5c",
  translate: "#7c9cff", reader: "#b48cff", phrases: "#ff6fa8", sos: "#ff5d5d",
  learn: "#5fd48a", practice: "#ffd166", insights: "#4dd0e1", settings: "#9fb3c8",
};
const ICONS = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  assistant: "M4 5h16v11H9l-5 4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01",
  talk: "M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4",
  roleplay: "M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM22 20v-2a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8",
  translate: "M4 5h9M8.5 3v2M6 5c0 4 3 7 6 8M12 5c-1 4-3 7-7 9M14 21l4-9 4 9M15.5 18h5",
  reader: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM6 19h13",
  phrases: "M6 3h12v18l-6-4-6 4z",
  sos: "M12 3 2.5 20h19zM12 10v4m0 3h.01",
  learn: "M2 9l10-5 10 5-10 5zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5",
  practice: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4",
  insights: "M5 20V10M12 20V4M19 20v-7",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M8 15v4",
};
function Icon({ d, size = 19 }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}
function Kpis({ kpi, streak }) {
  const items = [["t1", "Conversations", kpi.chats], ["t2", "Voice messages", kpi.voice], ["t3", "Translations", kpi.tr], ["t4", "Day streak", streak]];
  return <div className="kpis">{items.map(([t, l, v]) => <div key={l} className={"kpi " + t}><div><b>{v}</b><span>{l}</span></div></div>)}</div>;
}
function PageHeader({ k, actions }) {
  return (
    <header className="ph">
      <div className="ph-icon"><Icon d={ICONS[k]} size={24} /></div>
      <div className="ph-text"><h2>{PAGES[k][0]}</h2><p>{PAGES[k][1]}</p></div>
      <div className="ph-actions">{actions}</div>
    </header>
  );
}
function Page({ k, actions, side, children }) {
  return (
    <div className="pg">
      <PageHeader k={k} actions={actions} />
      <div className={"pg-body" + (side ? " has-side" : "")}>
        <section className="panel pg-main">{children}</section>
        {side && <aside className="pg-side">{side}</aside>}
      </div>
    </div>
  );
}

const TIPS = {
  translate: ["Choose the language to translate into.", "Type your text, or tap the mic to dictate.", "Press Translate, then Listen to hear it."],
  talk: ["Pick the other person's language.", "Press your own language button and speak.", "The translation is read aloud for the other person."],
  roleplay: ["Pick a scene such as a market or hospital.", "Speak or type your line.", "Watch for a Tip when you make a mistake."],
  reader: ["Paste text, upload a .txt file, or dictate.", "Choose the text language and summary language.", "Read it aloud or get a short summary."],
  phrases: ["Add your own phrases or travel basics.", "Star assistant replies to save them here.", "Tap Play to hear any phrase."],
  learn: ["Choose the language you want to learn.", "Pick a topic to get words with audio.", "Finish the quiz to check your score."],
  practice: ["Pick a phrase from your phrasebook.", "Press Listen to hear how it sounds.", "Press Try it, speak, and see your match score."],
  sos: ["Choose the language the helper speaks.", "Tap a phrase to hear it spoken.", "Show the large text on your screen."],
};
const SIDE_KEYS = new Set(["translate", "talk", "roleplay", "reader", "phrases", "learn", "practice", "sos"]);

function Side({ k, history, phrases, prefs }) {
  const recent = history.filter((h) => h.mode === "translate").slice(-5).reverse();
  return (
    <>
      {(k === "translate" || k === "talk") && (
        <section className="panel side-card">
          <h3>Recent translations</h3>
          {recent.length === 0 ? <p className="muted">Nothing translated yet.</p> : (
            <ul className="recent">
              {recent.map((h) => (
                <li key={h.id}><small>{h.q}</small><p>{h.a}</p><button className="link" onClick={() => speak(h.a, h.lang, prefs.rate)}>Play</button></li>
              ))}
            </ul>
          )}
        </section>
      )}
      {k === "phrases" && (
        <section className="panel side-card">
          <h3>Your phrasebook</h3>
          <p className="stat-line"><b>{phrases.length}</b> saved {phrases.length === 1 ? "phrase" : "phrases"}</p>
          <a className="primary" href="#practice">Practise pronunciation</a>
        </section>
      )}
      {k === "sos" && (
        <section className="panel side-card">
          <h3>India emergency numbers</h3>
          <ul className="numbers">
            <li><span>All emergencies</span><b>112</b></li><li><span>Ambulance</span><b>108</b></li>
            <li><span>Police</span><b>100</b></li><li><span>Fire</span><b>101</b></li><li><span>Child helpline</span><b>1098</b></li>
          </ul>
          <small>Numbers can vary by state. Check your local service.</small>
        </section>
      )}
      {TIPS[k] && (
        <section className="panel side-card">
          <h3>How it works</h3>
          <ol className="steps">{TIPS[k].map((t) => <li key={t}>{t}</li>)}</ol>
        </section>
      )}
    </>
  );
}

function LangBars({ history }) {
  const byLang = useMemo(() => {
    const m = {};
    history.forEach((h) => { m[h.lang] = (m[h.lang] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [history]);
  const max = byLang[0]?.[1] || 1;
  return (
    <section className="panel" aria-label="Languages used">
      <header className="panel-head"><h2>Languages used</h2><span className="muted">{byLang.length} total</span></header>
      {byLang.length === 0 && <p className="muted">Your language stats will appear here.</p>}
      <ul className="langbars">
        {byLang.map(([c, n]) => <li key={c}><span>{langName(c)}</span><div><i style={{ width: `${(n / max) * 100}%` }} /></div><b>{n}</b></li>)}
      </ul>
    </section>
  );
}

const QA = [
  ["assistant", "Ask the assistant", "Speak or type in any language."],
  ["talk", "Live Interpreter", "Translate a two-way conversation."],
  ["translate", "Translator", "Text and voice translation."],
  ["learn", "Lessons", "Learn words with a quiz."],
  ["roleplay", "Role-play", "Practise real-life scenes."],
  ["sos", "SOS phrases", "Get help in an emergency."],
];

function Dashboard({ history, kpi, streak, greet, setSid }) {
  const sessions = useMemo(() => {
    const map = new Map();
    history.filter((h) => h.mode !== "translate").forEach((h) => {
      const s = map.get(h.sid) || { sid: h.sid, title: h.q, last: 0, n: 0 };
      s.last = h.ts; s.n++; map.set(h.sid, s);
    });
    return [...map.values()].sort((a, b) => b.last - a.last).slice(0, 5);
  }, [history]);

  return (
    <div className="pg">
      <section className="hero">
        <svg className="arcs" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M3 22c3-10 23-10 26 0" fill="none" stroke="#f2a900" strokeWidth=".9" strokeLinecap="round" />
          <path d="M7 22c2.4-7 15.6-7 18 0" fill="none" stroke="#3cc4b5" strokeWidth=".9" strokeLinecap="round" />
          <path d="M11 22c1.6-4 8.4-4 10 0" fill="none" stroke="#fff" strokeWidth=".9" strokeLinecap="round" />
        </svg>
        <div>
          <h1>{greet}</h1>
          <p>Your multilingual voice assistant. Speak, type or translate across eight languages.</p>
          <div className="hero-btns">
            <a className="btn-amber" href="#assistant">Start talking</a>
            <a className="btn-line" href="#translate">Translate text</a>
          </div>
        </div>
      </section>

      <Kpis kpi={kpi} streak={streak} />

      <h3 className="sec-title">Quick actions</h3>
      <div className="qa">
        {QA.map(([k, t, d]) => (
          <a key={k} className="qa-tile" href={"#" + k}>
            <span className="qa-ic"><Icon d={ICONS[k]} size={22} /></span>
            <b>{t}</b><small>{d}</small><em>Open</em>
          </a>
        ))}
      </div>

      <div className="dash-cols">
        <section className="panel">
          <header className="panel-head"><h2>Recent conversations</h2><a className="link" href="#assistant">View all</a></header>
          {sessions.length === 0 ? (
            <div className="empty-state"><p className="muted">No conversations yet.</p><a className="primary" href="#assistant">Start your first chat</a></div>
          ) : (
            <ul className="convs">
              {sessions.map((s) => (
                <li key={s.sid}>
                  <div><b>{s.title}</b><small>{s.n} {s.n === 1 ? "message" : "messages"} · {new Date(s.last).toLocaleDateString([], { day: "numeric", month: "short" })}</small></div>
                  <a className="btn-sm" href="#assistant" onClick={() => setSid(s.sid)}>Open</a>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="col"><Activity history={history} compact /><LangBars history={history} /></div>
      </div>
    </div>
  );
}

/* ---------- App ---------- */
export default function App() {
  const [history, setHistory] = useLocal("eb_history", []);
  const [phrases, setPhrases] = useLocal("eb_phrases", []);
  const [stored, setPrefs] = useLocal("eb_prefs", DEFAULT_PREFS);
  const prefs = useMemo(() => ({ ...DEFAULT_PREFS, ...stored }), [stored]);
  const [sid, setSid] = useState(() => {
    const h = read("eb_history", []).filter((x) => x.mode !== "translate");
    return h.length ? h[h.length - 1].sid : Date.now();
  });
  const [server, setServer] = useState("checking");
  const [collapsed, setCollapsed] = useLocal("eb_nav", false);
  const [openGroups, setOpenGroups] = useLocal("eb_groups", {});
  const [route, setRoute] = useState(() => location.hash.slice(1) || "home");

  useEffect(() => {
    const f = () => setRoute(location.hash.slice(1) || "home");
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  useEffect(() => {
    fetch("/api/health").then((r) => r.json())
      .then((d) => setServer(d.key_set ? "online" : "nokey")).catch(() => setServer("offline"));
  }, []);

  const addTurn = useCallback((mode, q, a, lang) => {
    setHistory((h) => [...h, { id: Date.now() + Math.random(), mode, q, a, lang, sid, ts: Date.now() }].slice(-300));
  }, [setHistory, sid]);

  const clearAll = () => {
    if (window.confirm("Delete all saved conversations on this device?")) { setHistory([]); setSid(Date.now()); }
  };
  const turns = history.filter((h) => h.sid === sid && h.mode !== "translate");
  const pill = { checking: ["", "Checking server"], online: ["ok", "AI mode"], nokey: ["ok", "Free mode, no key needed"], offline: ["bad", "Server offline"] }[server];

  const streak = useMemo(() => {
    const days = new Set(history.map((h) => { const d = new Date(h.ts); d.setHours(0, 0, 0, 0); return d.getTime(); }));
    const d = new Date(); d.setHours(0, 0, 0, 0);
    if (!days.has(d.getTime())) d.setDate(d.getDate() - 1);
    let n = 0;
    while (days.has(d.getTime())) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }, [history]);
  const kpi = useMemo(() => ({
    chats: new Set(history.filter((h) => h.mode !== "translate").map((h) => h.sid)).size,
    voice: history.filter((h) => h.mode === "voice").length,
    tr: history.filter((h) => h.mode === "translate").length,
  }), [history]);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const badges = { assistant: kpi.chats, phrases: phrases.length };
  const todayStart = new Date().setHours(0, 0, 0, 0);
  const todayCount = history.filter((h) => h.ts >= todayStart).length;
  const goalPct = Math.min(100, Math.round((todayCount / prefs.goal) * 100));
  const toggleGroup = (g) => setOpenGroups({ ...openGroups, [g]: openGroups[g] === false });
  const page = PAGES[route] ? route : "home";
  const common = { prefs, addTurn, phrases, setPhrases };
  const side = SIDE_KEYS.has(page) ? <Side k={page} history={history} phrases={phrases} prefs={prefs} /> : null;

  return (
    <div className={"dash shell" + (collapsed ? " collapsed" : "") + (prefs.big ? " big" : "") + (prefs.contrast ? " hc" : "")}>
      <nav className="nav" aria-label="Modules">
        <div className="profile-row">
          <a className="profile" href="#settings" title="Profile and settings">
            <span className="avatar">{(prefs.name || "G").trim().charAt(0).toUpperCase()}</span>
            <span className="pf-text"><b>{prefs.name || "Guest"}</b></span>
          </a>
          <button className="nav-toggle" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand menu" : "Collapse menu"} title={collapsed ? "Expand menu" : "Collapse menu"}>
            <Icon d={collapsed ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} size={18} />
          </button>
        </div>

        <div className="nav-scroll">
          {GROUPS.map(([g, items]) => {
            const isClosed = openGroups[g] === false && !items.includes(page);
            return (
              <div key={g} className={"grp" + (isClosed ? " closed" : "")}>
                <button className="grp-head" onClick={() => toggleGroup(g)} aria-expanded={!isClosed}>
                  <span>{g}</span><Icon d="M6 9l6 6 6-6" size={14} />
                </button>
                <div className="grp-items">
                  {items.map((k) => (
                    <a key={k} href={"#" + k} title={PAGES[k][0]} style={{ "--c": NAVCOL[k] }} className={page === k ? "on" : ""} aria-current={page === k ? "page" : undefined}>
                      <span className="ni"><Icon d={ICONS[k]} size={18} /></span>
                      <span className="lbl">{PAGES[k][0]}</span>
                      {k === "sos" && <i className="sos-dot" aria-hidden="true" />}
                      {badges[k] > 0 && <em className="badge">{badges[k]}</em>}
                    </a>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </nav>

      <header className="top">
        <p className="crumbs">EchoBridge<span>/</span><b>{PAGES[page][0]}</b></p>
        <div className="top-right">
          {streak > 0 && <span className="pill ok">{streak} day streak</span>}
          <span className={"pill " + pill[0]}>{pill[1]}</span>
          <label className="lang">I speak
            <select value={prefs.lang} onChange={(e) => setPrefs({ ...prefs, lang: e.target.value })} aria-label="My language">
              {LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
            </select>
          </label>
        </div>
      </header>

      <div className="view">
        {page === "home" && <Dashboard history={history} kpi={kpi} streak={streak} greet={greet} setSid={setSid} />}
        {page === "assistant" && (
          <div className="pg full">
            <PageHeader k="assistant" actions={<button className="ghost" onClick={() => setSid(Date.now())}>New chat</button>} />
            <div className="home-grid">
              <div className="home-main">
                <Assistant prefs={prefs} setPrefs={setPrefs} onNew={() => setSid(Date.now())} turns={turns} addTurn={addTurn} phrases={phrases} setPhrases={setPhrases} />
              </div>
              <div className="col"><Sessions history={history} sid={sid} setSid={setSid} clearAll={clearAll} /></div>
            </div>
          </div>
        )}
        {page === "talk" && <Page k="talk" side={side} actions={<a className="ghost" href="#translate">Translator</a>}><Interpreter {...common} /></Page>}
        {page === "roleplay" && <Page k="roleplay" side={side} actions={<a className="ghost" href="#learn">Lessons</a>}><Roleplay prefs={prefs} /></Page>}
        {page === "translate" && <Page k="translate" side={side} actions={<a className="ghost" href="#phrases">Phrasebook</a>}><TranslateTab {...common} /></Page>}
        {page === "reader" && <Page k="reader" side={side} actions={<a className="ghost" href="#translate">Translator</a>}><Reader prefs={prefs} /></Page>}
        {page === "phrases" && <Page k="phrases" side={side} actions={<a className="ghost" href="#practice">Practise</a>}><Phrasebook {...common} /></Page>}
        {page === "sos" && <Page k="sos" side={side}><Sos prefs={prefs} /></Page>}
        {page === "learn" && <Page k="learn" side={side} actions={<a className="ghost" href="#practice">Pronunciation</a>}><Learn prefs={prefs} /></Page>}
        {page === "practice" && <Page k="practice" side={side} actions={<a className="ghost" href="#phrases">Phrasebook</a>}><Practice {...common} /></Page>}
        {page === "insights" && (
          <div className="pg">
            <PageHeader k="insights" actions={<button className="ghost" onClick={() => exportHistory(history)} disabled={!history.length}>Export history</button>} />
            <Kpis kpi={kpi} streak={streak} />
            <div className="dash-cols"><Activity history={history} compact /><LangBars history={history} /></div>
          </div>
        )}
        {page === "settings" && (
          <div className="pg">
            <PageHeader k="settings" />
            <Settings prefs={prefs} setPrefs={setPrefs} history={history} clearAll={clearAll} />
          </div>
        )}
      </div>
    </div>
  );
}