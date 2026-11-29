import { useState, useRef, useEffect } from "react";
import { LANGS, langName, api, speak, useMic, MicIcon, Ico } from "./lib.jsx";

const TOPICS = [["Greetings", "Hello, thank you, goodbye"], ["Food", "Water, rice, tea"], ["Travel", "Bus, train, ticket"], ["Shopping", "Price, money, market"], ["Health", "Doctor, medicine, help"], ["Numbers", "One to ten"]];
const SCENES = [["market", "Vegetable market"], ["hospital", "Hospital reception"], ["bank", "Bank counter"], ["interview", "Job interview"], ["hotel", "Hotel check-in"]];

/* ----- Lessons ----- */
export function Learn({ prefs }) {
  const [target, setTarget] = useState(prefs.lang === "ta-IN" ? "hi-IN" : "ta-IN");
  const [topic, setTopic] = useState("");
  const [lesson, setLesson] = useState(null);
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = async (t) => {
    setTopic(t); setBusy(true); setError(""); setLesson(null); setPicked({});
    try { setLesson(await api("/api/lesson", { target, topic: t, known: prefs.lang })); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };
  const score = lesson ? lesson.quiz.filter((q, i) => picked[i] === q.answer).length : 0;
  const done = lesson && lesson.quiz.length > 0 && Object.keys(picked).length === lesson.quiz.length;

  return (
    <>
      <label className="field">Language to learn
        <select value={target} onChange={(e) => { setTarget(e.target.value); setLesson(null); }} aria-label="Language to learn">
          {LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
      </label>
      <h3 className="sub">Choose a topic</h3>
      <div className="topics">
        {TOPICS.map(([t, d]) => (
          <button key={t} className={"topic" + (topic === t ? " on" : "")} onClick={() => load(t)} disabled={busy}>
            <b>{t}</b><small>{d}</small>
          </button>
        ))}
      </div>
      {busy && <p className="muted pad">Preparing your {topic} lesson…</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
      {lesson && (
        <>
          <h3 className="sub">Words: {topic}</h3>
          <ul className="tl-list">
            {lesson.words.map((w, i) => (
              <li key={i} className="phrase">
                <div>
                  <p><b>{w.word}</b> <span className="muted">{w.meaning}</span></p>
                  {w.example && <small>{w.example}</small>}
                </div>
                <span><button className="link" onClick={() => speak(w.word, target, prefs.rate)}><Ico name="volume" />Word</button>
                  {w.example && <button className="link" onClick={() => speak(w.example, target, prefs.rate)}><Ico name="volume" />Sentence</button>}</span>
              </li>
            ))}
          </ul>
          {lesson.quiz.length > 0 && <h3 className="sub">Quick quiz</h3>}
          {lesson.quiz.map((q, qi) => (
            <div key={qi} className="quiz">
              <p>{q.q}</p>
              <div className="opts">
                {q.options.map((o, oi) => {
                  const state = picked[qi] === undefined ? "" : oi === q.answer ? "right" : oi === picked[qi] ? "wrong" : "";
                  return <button key={oi} className={state} disabled={picked[qi] !== undefined} onClick={() => setPicked((p) => ({ ...p, [qi]: oi }))}>{o}</button>;
                })}
              </div>
            </div>
          ))}
          {done && <p className="notice info">You scored {score} out of {lesson.quiz.length}. {score === lesson.quiz.length ? "Perfect!" : "Pick another topic to keep improving."}</p>}
        </>
      )}
    </>
  );
}

/* ----- Role-play ----- */
export function Roleplay({ prefs }) {
  const [scene, setScene] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.length, busy]);

  const turn = async (list, sc) => {
    setMsgs(list); setBusy(true); setError("");
    try {
      const r = await api("/api/chat", {
        messages: list.map((m) => ({ role: m.role, content: m.raw || m.content })),
        language: prefs.lang, mode: "voice", scenario: sc,
      });
      const parts = r.split(/\n?\s*Tip:/i);
      const main = parts[0].trim();
      setMsgs([...list, { role: "assistant", content: main, raw: r, tip: (parts[1] || "").trim() }]);
      speak(main, prefs.lang, prefs.rate);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const start = (sc) => { setScene(sc); turn([{ role: "user", content: "(Begin the scene.)", hidden: true }], sc); };
  const reply = (t) => { t = t.trim(); if (!t || busy) return; setText(""); turn([...msgs, { role: "user", content: t }], scene); };
  const mic = useMic(prefs.lang, reply, setError);

  if (!scene) {
    return (
      <>
        <p className="muted">Practise real situations in {langName(prefs.lang)}. Pick a scene, then speak your lines. You get a tip when you make a mistake.</p>
        <div className="scenes">{SCENES.map(([k, n]) => <button key={k} onClick={() => start(k)}>{n}</button>)}</div>
      </>
    );
  }
  return (
    <>
      <div className="row"><b>{SCENES.find((s) => s[0] === scene)?.[1]}</b>
        <button className="link" onClick={() => { setScene(null); setMsgs([]); window.speechSynthesis?.cancel(); }}>Change scene</button></div>
      <div className="rp-thread">
        {msgs.filter((m) => !m.hidden).map((m, i) => (
          <div key={i}>
            <p className={"msg " + (m.role === "user" ? "me" : "ai")}>{m.content}</p>
            {m.tip && <p className="tip">Tip: {m.tip}</p>}
          </div>
        ))}
        {busy && <p className="msg ai pending">…</p>}
        <div ref={endRef} />
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {mic.listening && <p className="listening">Listening… speak now</p>}
      <form className="composer" onSubmit={(e) => { e.preventDefault(); reply(text); }}>
        <button type="button" className={"micbtn" + (mic.listening ? " on" : "")} onClick={mic.toggle} disabled={!mic.supported || busy} aria-label="Speak your line"><MicIcon /></button>
        <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type your line" aria-label="Your line"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); reply(text); } }} />
        <button type="submit" className="send" disabled={!text.trim() || busy}>Send</button>
      </form>
    </>
  );
}

/* ----- Reader: read aloud + summarize ----- */
export function Reader({ prefs }) {
  const [text, setText] = useState("");
  const [src, setSrc] = useState(prefs.lang);
  const [out, setOut] = useState(prefs.lang);
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mic = useMic(src, (t) => setText((s) => (s ? s + " " : "") + t), setError);

  const onFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 200000) { setError("File is too large (max 200 KB)."); return; }
    const r = new FileReader();
    r.onload = () => { setText(String(r.result).slice(0, 8000)); setError(""); };
    r.onerror = () => setError("Could not read that file.");
    r.readAsText(f);
  };
  const run = async () => {
    setBusy(true); setError(""); setSummary("");
    try { setSummary(await api("/api/summarize", { text, language: out, source: src })); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <>
      <textarea className="box" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste text, upload a .txt file, or dictate" aria-label="Text to read" />
      <div className="row wrap">
        <select value={src} onChange={(e) => setSrc(e.target.value)} aria-label="Text language">
          {LANGS.map(([c, n]) => <option key={c} value={c}>Text: {n}</option>)}
        </select>
        <select value={out} onChange={(e) => setOut(e.target.value)} aria-label="Summary language">
          {LANGS.map(([c, n]) => <option key={c} value={c}>Summary: {n}</option>)}
        </select>
      </div>
      <div className="row wrap">
        <button className="icon-lg" onClick={mic.toggle} disabled={!mic.supported} aria-label="Dictate"><MicIcon /></button>
        <label className="ghost file">Upload .txt<input type="file" accept=".txt,text/plain" onChange={onFile} hidden /></label>
        <button className="ghost" onClick={() => speak(text, src, prefs.rate)} disabled={!text.trim()}><Ico name="volume" size={17} />Read aloud</button>
        <button className="ghost" onClick={() => window.speechSynthesis?.cancel()}>Stop</button>
        <button className={"primary" + (busy ? " is-busy" : "")} onClick={run} disabled={!text.trim() || busy}>Summarize<Ico name="arrow" /></button>
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {summary && (
        <div className="result">
          <p>{summary}</p>
          <div className="row end"><button className="link" onClick={() => speak(summary, out, prefs.rate)}><Ico name="volume" />Listen</button></div>
        </div>
      )}
    </>
  );
}