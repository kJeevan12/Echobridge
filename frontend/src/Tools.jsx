import { useState } from "react";
import { LANGS, langName, api, speak, useMic, MicIcon, Ico } from "./lib.jsx";
import "./tools.css";

const BASICS = ["Hello, how are you?", "Thank you very much", "Where is the bathroom?", "How much does this cost?", "I need help", "Please speak slowly"];

const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
function similarity(a, b) {
  a = norm(a); b = norm(b);
  const m = a.length, n = b.length;
  if (!m && !n) return 100;
  if (!m || !n) return 0;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.round((1 - prev[n] / Math.max(m, n)) * 100);
}

/* ----- Translate ----- */
export function TranslateTab({ prefs, addTurn }) {
  const [src, setSrc] = useState("");
  const [target, setTarget] = useState("ta-IN");
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const mic = useMic(prefs.lang, (t) => setSrc((s) => (s ? s + " " : "") + t), setError);

  const run = async () => {
    if (!src.trim() || busy) return;
    setBusy(true); setError(""); setOut("");
    try { const r = await api("/api/translate", { text: src, target, source: prefs.lang }); setOut(r); addTurn("translate", src.trim(), r, target); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(out); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    catch { setError("Copy isn't allowed in this browser."); }
  };

  return (
    <>
      <textarea className="box" rows={3} value={src} onChange={(e) => setSrc(e.target.value)}
        placeholder={`Text in ${langName(prefs.lang)}`} aria-label="Text to translate" />
      <div className="row">
        <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Translate to">
          {LANGS.map(([c, n]) => <option key={c} value={c}>To {n}</option>)}
        </select>
        <button className="icon-lg" onClick={mic.toggle} disabled={!mic.supported} aria-label="Dictate text"><MicIcon /></button>
        <button className={"primary" + (busy ? " is-busy" : "")} onClick={run} disabled={!src.trim() || busy}>Translate<Ico name="arrow" /></button>
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {out && (
        <div className="result">
          <p>{out}</p>
          <div className="row end">
            <button className="link" onClick={() => speak(out, target, prefs.rate)}><Ico name="volume" />Listen</button>
            <button className="link" onClick={copy}><Ico name={copied ? "check" : "copy"} />{copied ? "Copied" : "Copy"}</button>
          </div>
        </div>
      )}
    </>
  );
}

/* ----- Live interpreter (two-way) ----- */
export function Interpreter({ prefs, addTurn }) {
  const [other, setOther] = useState("ta-IN");
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (text, from, to) => {
    setBusy(true); setError("");
    try {
      const r = await api("/api/translate", { text, target: to, source: from });
      setLog((l) => [{ id: Date.now(), from, to, text, r }, ...l].slice(0, 15));
      addTurn("translate", text, r, to);
      speak(r, to, prefs.rate);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const micA = useMic(prefs.lang, (t) => run(t, prefs.lang, other), setError);
  const micB = useMic(other, (t) => run(t, other, prefs.lang), setError);
  const same = other === prefs.lang;

  return (
    <>
      <p className="muted">Two people, two languages. Press your button, speak, and the translation is spoken aloud.</p>
      <div className="row">
        <select value={other} onChange={(e) => setOther(e.target.value)} aria-label="Other person's language">
          {LANGS.map(([c, n]) => <option key={c} value={c}>Other: {n}</option>)}
        </select>
      </div>
      {same && <p className="notice">Pick a different language from yours.</p>}
      <div className="duo">
        <button className={micA.listening ? "on" : ""} onClick={micA.toggle} disabled={!micA.supported || busy || same}><MicIcon /> {langName(prefs.lang)}</button>
        <button className={micB.listening ? "on" : ""} onClick={micB.toggle} disabled={!micB.supported || busy || same}><MicIcon /> {langName(other)}</button>
      </div>
      {busy && <p className="muted">Translating…</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <ul className="tl-list">
        {log.map((x) => (
          <li key={x.id}>
            <small>{langName(x.from)}</small><p>{x.text}</p>
            <small>{langName(x.to)}</small><p className="tr">{x.r} <button className="link" onClick={() => speak(x.r, x.to, prefs.rate)}><Ico name="volume" />Play</button></p>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ----- Phrasebook ----- */
export function Phrasebook({ prefs, phrases, setPhrases }) {
  const [text, setText] = useState("");
  const [lang, setLang] = useState(prefs.lang);
  const add = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setPhrases((p) => [...p, { id: Date.now(), text: text.trim(), lang }]);
    setText("");
  };
  const addBasics = () => setPhrases((p) => [...p, ...BASICS.filter((b) => !p.some((x) => x.text === b)).map((b, i) => ({ id: Date.now() + i, text: b, lang: "en-IN" }))]);

  return (
    <>
      <form className="row" onSubmit={add}>
        <input className="tl-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a phrase" aria-label="New phrase" />
        <button className="primary" disabled={!text.trim()}><Ico name="plus" />Add</button>
      </form>
      <div className="row">
        <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Phrase language">
          {LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
        <button className="link" onClick={addBasics}><Ico name="plus" />Add travel basics</button>
      </div>
      {phrases.length === 0 && <p className="muted">Nothing saved. Star an assistant reply or add your own phrases.</p>}
      <ul className="tl-list">
        {phrases.map((p) => (
          <li key={p.id} className="phrase">
            <div><p>{p.text}</p><small>{langName(p.lang)}</small></div>
            <span>
              <button className="link" onClick={() => speak(p.text, p.lang, prefs.rate)}><Ico name="volume" />Play</button>
              <button className="link danger" onClick={() => setPhrases((ps) => ps.filter((x) => x.id !== p.id))}><Ico name="trash" />Remove</button>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ----- Pronunciation practice ----- */
export function Practice({ prefs, phrases }) {
  const [id, setId] = useState("");
  const [res, setRes] = useState(null);
  const [error, setError] = useState("");
  const p = phrases.find((x) => String(x.id) === id) || phrases[0];
  const mic = useMic(p?.lang || prefs.lang, (heard) => setRes({ heard, score: similarity(p.text, heard) }), setError);

  if (!phrases.length) return <p className="muted">Save a phrase in the Phrasebook first, then practise saying it here.</p>;
  const verdict = !res ? "" : res.score >= 85 ? "Great, that sounded right." : res.score >= 60 ? "Close. Listen again and retry." : "Not quite. Listen carefully, then try again.";

  return (
    <>
      <select className="tl-select" value={p.id} onChange={(e) => { setId(e.target.value); setRes(null); }} aria-label="Phrase to practise">
        {phrases.map((x) => <option key={x.id} value={x.id}>{x.text.slice(0, 40)}</option>)}
      </select>
      <p className="target">{p.text}</p>
      <div className="duo">
        <button onClick={() => speak(p.text, p.lang, prefs.rate)}><Ico name="volume" size={17} />Listen</button>
        <button className={mic.listening ? "on" : ""} onClick={() => { setRes(null); mic.toggle(); }} disabled={!mic.supported}><MicIcon /> Try it</button>
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {res && (
        <div className="score">
          <div className="meter"><i style={{ width: res.score + "%" }} /></div>
          <b>{res.score}% match</b>
          <p>{verdict}</p>
          <small>Heard: {res.heard}</small>
        </div>
      )}
    </>
  );
}

/* ----- SOS: speak emergency phrases for you ----- */
const SOS = ["I need a doctor", "Please call the police", "I am lost, please help me", "I need an ambulance", "I am allergic to this", "Where is the nearest hospital?"];

export function Sos({ prefs }) {
  const [target, setTarget] = useState(prefs.lang === "ta-IN" ? "hi-IN" : "ta-IN");
  const [cache, setCache] = useState({});
  const [show, setShow] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const say = async (p) => {
    setError("");
    const key = target + "|" + p;
    let t = cache[key];
    if (!t) {
      if (target === "en-IN") t = p;
      else {
        setBusy(p);
        try { t = await api("/api/translate", { text: p, target, source: "en-IN" }); setCache((c) => ({ ...c, [key]: t })); }
        catch (e) { setError(e.message); setBusy(""); return; }
        setBusy("");
      }
    }
    setShow({ src: p, text: t });
    speak(t, target, 0.9);
  };

  return (
    <>
      <p className="muted">Tap a phrase. It is spoken aloud and shown in large text for the person helping you.</p>
      <select className="tl-select" value={target} onChange={(e) => { setTarget(e.target.value); setShow(null); }} aria-label="Language of the helper">
        {LANGS.map(([c, n]) => <option key={c} value={c}>Helper speaks {n}</option>)}
      </select>
      <div className="sos-grid">
        {SOS.map((p) => <button key={p} onClick={() => say(p)} disabled={!!busy}>{busy === p ? "…" : p}</button>)}
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {show && (
        <div className="sos-show" role="status">
          <p>{show.text}</p>
          <small>{show.src}</small>
          <button className="link" onClick={() => speak(show.text, target, 0.9)}><Ico name="volume" />Play again</button>
        </div>
      )}
      <p className="muted">India: 112 all emergencies · 108 ambulance · 100 police</p>
    </>
  );
}