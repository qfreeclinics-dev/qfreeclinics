"use client";
import { useEffect } from "react";

const SPLASH_MS = 1500;
const installed = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

/** What makes the installed app feel like an app: the opening screen, and a back button that does not close it. */
export default function AppShell() {
  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains("splashing")) return;
    const id = setTimeout(() => {
      root.classList.remove("splashing");
      try {
        sessionStorage.setItem("splashed", "1");
      } catch {
        /* storage blocked */
      }
    }, SPLASH_MS);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!installed()) return;
    let armed = false;
    // One extra history entry above the first screen: "back" lands on the first screen, and we step forward again.
    // Added on a tap, because phones skip entries a page adds by itself. The spread keeps the router's own state.
    const arm = () => {
      if (armed) return;
      armed = true;
      history.replaceState({ ...history.state, qfBase: true }, "");
      history.pushState({ ...history.state, qfBase: false }, "");
    };
    const back = (e: PopStateEvent) => {
      if (e.state?.qfBase) history.pushState({ ...e.state, qfBase: false }, "");
    };
    window.addEventListener("pointerup", arm, true);
    window.addEventListener("keydown", arm, true);
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("pointerup", arm, true);
      window.removeEventListener("keydown", arm, true);
      window.removeEventListener("popstate", back);
    };
  }, []);

  return (
    <div className="splash" aria-hidden="true">
      <i />
      <b />
      <small><span className="by">Powered by </span>QFree Clinics</small>
    </div>
  );
}
