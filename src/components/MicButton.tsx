"use client";
import { useEffect, useRef, useState } from "react";
import { useApp } from "./AppProvider";

// the browser's own speech to text; not in the standard DOM types
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
const engine = (): (new () => Recognition) | undefined => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** Press and hold, speak in English, let go. Not shown on a phone or browser that cannot do it. */
export default function MicButton({ label, onText, onProblem }: { label: string; onText: (said: string) => void; onProblem: (text: string) => void }) {
  const { t } = useApp();
  const [able, setAble] = useState(false);
  const [on, setOn] = useState(false);
  const live = useRef<Recognition | null>(null);
  useEffect(() => {
    setAble(Boolean(engine()));
    return () => live.current?.stop();
  }, []);
  if (!able) return null;

  function start() {
    const Engine = engine();
    if (!Engine || live.current) return;
    const r = new Engine();
    r.lang = "en-IN";
    r.continuous = true; // a pause between the name and the number does not end it
    r.interimResults = false;
    let said = "";
    r.onresult = (e) => {
      said = Array.from(e.results, (x) => x[0].transcript).join(" ");
    };
    r.onerror = (e) => onProblem(t(e.error === "not-allowed" || e.error === "service-not-allowed" ? "micBlocked" : e.error === "network" ? "micNoNet" : "micAgain"));
    r.onend = () => {
      live.current = null;
      setOn(false);
      if (said.trim()) onText(said);
    };
    live.current = r;
    setOn(true);
    onProblem("");
    r.start();
  }
  const stop = () => live.current?.stop();

  return (
    <button
      type="button"
      className={"mic" + (on ? " on" : "")}
      aria-label={label}
      aria-pressed={on}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); start(); }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) start(); } }}
      onKeyUp={stop}
      onClick={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
    </button>
  );
}
