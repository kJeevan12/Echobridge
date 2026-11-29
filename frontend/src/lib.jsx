import { useState, useEffect, useRef, useCallback, useMemo } from "react";

export const LANGS = [
  ["en-IN", "English"], ["ta-IN", "தமிழ் (Tamil)"], ["hi-IN", "हिन्दी (Hindi)"],
  ["te-IN", "తెలుగు (Telugu)"], ["ml-IN", "മലയാളം (Malayalam)"], ["kn-IN", "ಕನ್ನಡ (Kannada)"],
  ["es-ES", "Español"], ["fr-FR", "Français"],
];
export const langName = (c) => LANGS.find((l) => l[0] === c)?.[1] ?? c;

export const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
export function useLocal(key, initial) {
  const [v, setV] = useState(() => read(key, initial));
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked */ } }, [key, v]);
  return [v, setV];
}

export async function api(path, body) {
  let res;
  try {
    res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Can't reach the server. Start the Flask backend on port 5000.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong on the server.");
  return data.reply !== undefined ? data.reply : data;
}

export function speak(text, lang, rate, onEnd) {
  if (!("speechSynthesis" in window)) { onEnd?.(); return; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang; u.rate = rate; u.onend = () => onEnd?.();
  window.speechSynthesis.speak(u);
}

export const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

export function useMic(lang, onText, onError) {
  const recRef = useRef(null);
  const [listening, setListening] = useState(false);
  const toggle = () => {
    if (!SR) return;
    if (listening) { recRef.current?.stop(); return; }
    window.speechSynthesis?.cancel();
    const rec = new SR();
    rec.lang = lang; rec.interimResults = false; rec.maxAlternatives = 1;
    rec.onresult = (e) => onText(e.results[0][0].transcript);
    rec.onerror = (e) => {
      onError(e.error === "not-allowed" ? "Microphone is blocked. Allow it in the browser address bar."
        : e.error === "no-speech" ? "Didn't catch anything. Tap the mic and try again."
        : `Voice input failed (${e.error}).`);
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try { rec.start(); setListening(true); } catch { setListening(false); }
  };
  return { listening, toggle, supported: !!SR };
}

export const MicIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path fill="currentColor" d="M12 15a4 4 0 0 0 4-4V6a4 4 0 0 0-8 0v5a4 4 0 0 0 4 4Zm-6-4a1 1 0 1 0-2 0 8 8 0 0 0 7 7.93V21H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-2.07A8 8 0 0 0 20 11a1 1 0 1 0-2 0 6 6 0 0 1-12 0Z" />
  </svg>
);
export const SpeakerIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path fill="currentColor" d="M3 10v4h4l5 4V6L7 10H3Zm13.5 2a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4Z" />
  </svg>
);


export const PERSONAS = [["general", "General"], ["health", "Health"], ["farmer", "Farmer"], ["student", "Student"], ["govt", "Govt services"]];
export const DEFAULT_PREFS = { lang: "en-IN", autoSpeak: true, rate: 1, persona: "general", simple: false, big: false, contrast: false, handsFree: false };

const NAMES = { english: "en-IN", tamil: "ta-IN", hindi: "hi-IN", telugu: "te-IN", malayalam: "ml-IN", kannada: "kn-IN", spanish: "es-ES", french: "fr-FR" };
export function parseCommand(text) {
  const s = text.toLowerCase().trim();
  const m = s.match(/(?:switch|change|set)(?: my)?(?: language)?(?: to)? (english|tamil|hindi|telugu|malayalam|kannada|spanish|french)/);
  if (m) return { type: "lang", code: NAMES[m[1]] };
  if (/^(new chat|new conversation|start over)/.test(s)) return { type: "new" };
  if (/^(stop|be quiet|stop speaking|stop listening)/.test(s)) return { type: "stop" };
  return null;
}

const ICO = {
  volume: "M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  plus: "M12 5v14M5 12h14",
  arrow: "M5 12h14m-5-5 5 5-5 5",
  check: "M5 12.5l4.5 4.5L19 7.5",
};
export function Ico({ name, size = 15 }) {
  return <svg className="ico" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICO[name]} /></svg>;
}